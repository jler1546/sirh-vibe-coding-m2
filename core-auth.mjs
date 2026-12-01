import { isFormer, canLogin, canReadDossier, population, isExcludedFromIndicators } from './staff-policy.mjs';
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { promisify } from 'node:util';
import bcrypt from 'bcryptjs';
import { dataFile, emptyData, isSandbox, runtimeDirectory } from './core-data.mjs';
import { isSupabaseAuthConfigured, verifySupabaseCredentials, findEmployeeByPersonalEmail, findEmployeeById, getTwoFactorEnabled, canEmployeeLogin, employeeRole, employeeToLocalUser } from './supabase-auth.mjs';
import { createPendingDeviceAuth, consumeVerifiedDeviceAuth } from './device-verification.mjs';
import { registerSharedMap } from './shared-state.mjs';
import { rosterFromSupabase } from './data-source.mjs';

const deriveLegacyHash = promisify(scrypt);
const bcryptCost = 12;
const dummyHash = '$2b$12$rRQRNuybly336QSS0JNM.uCDnShTXWBImA5GptkqRNZWderiK4Jea';
const accountsFile = process.env.SYNAPSE_ACCOUNTS_FILE || new URL('./.core-accounts.json', import.meta.url);
const roles = new Set(['COLLABORATEUR', 'MANAGER', 'RH_ADMIN']);
// Bac à sable (npm run dev, Bolt) : les sessions sont aussi écrites dans le dossier local de la démo,
// pour qu'un redémarrage du serveur ne déconnecte pas tout le monde. Hors bac à sable : mémoire seule.
const sessionsFile = isSandbox ? resolve(runtimeDirectory, '.core-sessions.json') : null;
class PersistentSessions extends Map {
  set(key, value) { super.set(key, value); persistSessions(); return this; }
  delete(key) { const removed = super.delete(key); if (removed) persistSessions(); return removed; }
}
const sessions = registerSharedMap('session', new PersistentSessions());
function persistSessions() {
  if (!sessionsFile || restoringSessions) return;
  try {
    mkdirSync(runtimeDirectory, { recursive: true, mode: 0o700 });
    const now = Date.now(), temporary = sessionsFile + '.tmp';
    writeFileSync(temporary, JSON.stringify([...sessions].filter(([, session]) => session.expires > now)), { mode: 0o600 });
    renameSync(temporary, sessionsFile);
  } catch (error) { console.warn('Sessions non enregistrées : ' + error.message); }
}
let restoringSessions = false;
if (sessionsFile) {
  restoringSessions = true;
  try {
    for (const [token, session] of JSON.parse(readFileSync(sessionsFile, 'utf8'))) {
      if (/^[a-f0-9]{64}$/.test(token) && session && typeof session.id === 'string' && session.expires > Date.now()) sessions.set(token, session);
    }
  } catch (error) { if (error.code !== 'ENOENT') console.warn('Sessions précédentes ignorées : ' + error.message); }
  finally { restoringSessions = false; }
}
const attempts = new Map();
const lifetime = 8 * 60 * 60;
const cookieName = 'synapse_session';

export const normalizeEmail = value => String(value ?? '').trim().toLowerCase();

// Chaque requête relit le référentiel (~700 Ko) pour connaître la personne connectée. Le texte du fichier est
// gardé en mémoire tant que le fichier ne change pas (même taille, même date) : plus de relecture disque à
// chaque appel. Chaque appel reçoit toujours sa propre copie (JSON.parse), qu'il peut modifier sans risque.
let rosterText = null, rosterStamp = '';

// Source du référentiel : Supabase sur Vercel (clés présentes), ou si SYNAPSE_DATA_SOURCE=supabase ;
// sinon le fichier local (npm run dev, Bolt, tests), comme avant. Le bac à sable de démo reste toujours sur fichiers.
export { rosterFromSupabase };
// Lecture Supabase gardée en mémoire. Toutes les 2 s au plus, une petite requête lit le numéro de version
// du référentiel (changé à chaque enregistrement, par n'importe quelle copie du serveur) : si une autre copie
// a modifié une fiche, le référentiel est relu. Au-delà de 5 min, relecture complète par sécurité.
// Les requêtes simultanées partagent la même lecture. invalidateRoster() force la relecture.
const VERSION_CHECK_MS = 2_000, ROSTER_MAX_AGE_MS = 300_000;
let supabaseRoster = null; // { text, at, checkedAt, version } ou { pending }
export function invalidateRoster() { supabaseRoster = null; }
async function rosterVersion() {
  try { const { readAppRecord } = await import('./roster-store.mjs'); return (await readAppRecord('referentiel', 'version'))?.version || 'initiale'; }
  catch { return null; } // version illisible : on relit le référentiel par prudence
}
async function loadEmployeesFromSupabase() {
  const now = Date.now();
  const cached = supabaseRoster?.text ? supabaseRoster : null;
  if (cached && now - cached.at < ROSTER_MAX_AGE_MS) {
    if (now - cached.checkedAt < VERSION_CHECK_MS) return JSON.parse(cached.text);
    const version = await rosterVersion();
    if (version && version === cached.version) { cached.checkedAt = Date.now(); return JSON.parse(cached.text); }
  }
  if (!supabaseRoster?.pending) {
    const pending = Promise.all([rosterVersion(), import('./supabase-roster.mjs').then(module => module.loadRosterFromSupabase())])
      .then(([version, roster]) => { supabaseRoster = { text: JSON.stringify(roster), at: Date.now(), checkedAt: Date.now(), version }; return supabaseRoster.text; })
      .catch(error => { supabaseRoster = null; throw error; });
    supabaseRoster = { pending };
  }
  return JSON.parse(await supabaseRoster.pending);
}

export async function loadEmployees() {
  if (rosterFromSupabase()) return loadEmployeesFromSupabase();
  try {
    const info = await stat(dataFile);
    const stamp = info.size + ':' + info.mtimeMs + ':' + info.ctimeMs;
    if (stamp !== rosterStamp || rosterText === null) { rosterText = await readFile(dataFile, 'utf8'); rosterStamp = stamp; }
    return JSON.parse(rosterText);
  }
  catch (error) { if (error.code === 'ENOENT') { rosterText = null; rosterStamp = ''; return emptyData; } throw error; }
}

export async function hashPassword(password) {
  if (bcrypt.truncates(password)) throw new Error('Mot de passe trop long.');
  return { hash: await bcrypt.hash(password, bcryptCost) };
}

async function verifyPassword(password, account) {
  // Les comptes déjà générés par Node conservent leurs empreintes scrypt.
  if (account?.salt && /^[a-f0-9]{128}$/.test(account.hash)) {
    const candidate = await deriveLegacyHash(password, account.salt, 64);
    return timingSafeEqual(Buffer.from(account.hash, 'hex'), candidate);
  }
  if (bcrypt.truncates(password)) return false;
  const hash = account?.hash;
  // Coût 12 pour les comptes courants, 8 à 11 pour les comptes fictifs individuels de la démo.
  const validHash = typeof hash === 'string' && /^\$2[aby]\$(0[89]|1[0-2])\$[./A-Za-z0-9]{53}$/.test(hash);
  const matches = await bcrypt.compare(password, validHash ? hash : dummyHash);
  return validHash && matches;
}

function cookieToken(req) {
  return req.headers.cookie?.match(/(?:^|;\s*)synapse_session=([a-f0-9]{64})(?:;|$)/)?.[1];
}

function setCookie(req, res, token, maxAge) {
  const secure = req.socket.encrypted || req.headers['x-forwarded-proto'] === 'https';
  res.setHeader('Set-Cookie', `${cookieName}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure ? '; Secure' : ''}`);
}

export function logout(req, res) {
  sessions.delete(cookieToken(req));
  setCookie(req, res, '', 0);
}

// Comptes locaux fictifs autorisés seulement sans Supabase, en bac à sable de
// démonstration (npm run dev, Bolt) ou avec l'option explicite des tests.
// Version en ligne : empreintes des mots de passe du fichier collaborateurs (scripts/preparer-comptes-en-ligne.mjs).
const onlineAccountsFile = new URL('./data/comptes-connexion.json', import.meta.url);
let onlineAccounts = null;
async function loginWithOnlineAccount(req, res, loginEmail, password, address, now) {
  if (!onlineAccounts) {
    try { onlineAccounts = JSON.parse(await readFile(onlineAccountsFile, 'utf8')); }
    catch (error) { if (error.code === 'ENOENT') return 401; throw error; }
  }
  // L'adresse vient de la fiche (modifiable par la RH) ; le mot de passe est retrouvé par l'identifiant.
  const data = await loadEmployees();
  const matches = data.collaborateurs.filter(emp => normalizeEmail(emp.email) === loginEmail);
  // Mot de passe choisi avec un lien de connexion de la RH (sirh_app_records « comptes ») : il remplace celui du fichier.
  const chosen = matches.length === 1 ? (await (await import('./roster-store.mjs')).readAppRecord('comptes', matches[0].id).catch(() => null)) : null;
  const account = matches.length === 1 ? (chosen?.hash ? { id: matches[0].id, hash: chosen.hash } : onlineAccounts.find(item => item.id === matches[0].id)) : null;
  if (!await verifyPassword(password, account)) return 401;
  if (!roles.has(matches[0].role) || !canLogin(matches[0])) return 401;
  sessions.delete(cookieToken(req));
  const token = randomBytes(32).toString('hex');
  sessions.set(token, { id: account.id, email: loginEmail, expires: now + lifetime * 1000 });
  setCookie(req, res, token, lifetime);
  attempts.delete(address);
  return 200;
}

export function localLoginAllowed() {
  return !isSupabaseAuthConfigured() && (isSandbox || process.env.SYNAPSE_ALLOW_LOCAL_FALLBACK === '1');
}

// Mode de connexion affiché par la page de connexion (aucune valeur secrète).
export function loginMode() {
  if (isSupabaseAuthConfigured()) return 'supabase';
  return localLoginAllowed() ? 'local' : 'unavailable';
}

export async function login(req, res, { email, password }) {
  const now = Date.now();
  for (const [key, value] of attempts) if (value.until <= now) attempts.delete(key);
  for (const [key, value] of sessions) if (value.expires <= now) sessions.delete(key);
  const address = req.socket.remoteAddress;
  const attempt = attempts.get(address) || { count: 0, until: now + 60_000 };
  if (attempt.count >= 12) return 429;
  attempt.count++;
  attempts.set(address, attempt);
  if (typeof password !== 'string' || !password || password.length > 256 || typeof email !== 'string') return 401;

  const loginEmail = normalizeEmail(email);

  // --- Parcours Supabase Auth ---
  // L'adresse e-mail saisie est l'adresse personnelle vérifiée (identifiant Auth).
  // On vérifie l'identité auprès de Supabase Auth (clé publique), puis on relie
  // cette identité à un unique dossier sirh_employees actif via l'email_personnel
  // de sirh_employee_private_data. Les contrôles de rôle restent côté serveur.
  if (isSupabaseAuthConfigured()) {
    const auth = await verifySupabaseCredentials(loginEmail, password);
    if (!auth.ok) {
      if (auth.code === 429) { attempts.delete(address); return 429; }
      // Comptes du fichier collaborateurs (adresse professionnelle + mot de passe du Google Sheet),
      // comme avant Supabase : utilisés quand l'adresse n'est pas un compte Supabase Auth.
      return await loginWithOnlineAccount(req, res, loginEmail, password, address, now);
    }
    const employee = await findEmployeeByPersonalEmail(auth.personalEmail);
    if (!employee || employee.conflict || !canEmployeeLogin(employee)) return 401;

    // Double authentification (two_factor_enabled dans sirh_employee_private_data) :
    //   - false : la session s'ouvre directement ;
    //   - true, ou préférence illisible (null) : un code à 6 chiffres est envoyé à
    //     l'adresse personnelle et exigé avant d'ouvrir la session.
    // L'identité en attente reste côté serveur (device-verification.mjs) ; le
    // navigateur ne reçoit que le pendingToken (opaque), sans donnée personnelle.
    const twoFactor = await getTwoFactorEnabled(employee.id_collaborateur);
    if (twoFactor !== false) {
      const pendingToken = createPendingDeviceAuth(employee, { ...auth, role: employeeRole(employee) });
      res.setHeader('X-Device-Verification', 'required');
      res.setHeader('X-Pending-Token', pendingToken);
      res.setHeader('X-Two-Factor-Required', 'true');
      attempts.delete(address);
      return 200;
    }

    openSupabaseSession(req, res, { employee, userId: auth.user.id, personalEmail: auth.personalEmail });
    attempts.delete(address);
    return 200;
  }

  // --- Parcours local (fichier .core-accounts.json) ---
  // Uniquement pour les tests, le développement local et le bac à sable de démo
  // (comptes fictifs) sans Supabase. Hors de ces cas, sans configuration Supabase,
  // le login réel est refusé (503) plutôt que de basculer silencieusement vers les
  // comptes locaux. Supabase configuré : jamais de bascule (voir plus haut).
  if (!localLoginAllowed()) {
    return 503;
  }

  let accounts;
  try { accounts = JSON.parse(await readFile(accountsFile, 'utf8')); }
  catch (error) { if (error.code === 'ENOENT') return 503; throw error; }

  const account = accounts.find(item => item.email === loginEmail);
  if (!await verifyPassword(password, account)) return 401;

  const data = await loadEmployees();
  const matches = data.collaborateurs.filter(emp => normalizeEmail(emp.email) === loginEmail);
  if (matches.length !== 1 || matches[0].id !== account.id || (!roles.has(matches[0].role) || !canLogin(matches[0]))) return 401;

  sessions.delete(cookieToken(req));
  const token = randomBytes(32).toString('hex');
  sessions.set(token, { id: account.id, email: loginEmail, expires: now + lifetime * 1000 });
  setCookie(req, res, token, lifetime);
  attempts.delete(address);
  return 200;
}

// La démo reste une session de CONSULTATION (les API d'écriture continuent
// d'être refusées). En mode ADP, elle utilise le jeu isolé de 250 profils.
// Démo : une personne fixe par profil, prise dans le fichier collaborateurs (Google Sheet SYNAPSE).
// Sophie ROUSSEAU manage Laura FONTAINE : le manager voit le collaborateur dans son équipe.
export const DEMO_PEOPLE = Object.freeze({
  RH_ADMIN: '1002',      // Adam BERNARD, Responsable développement RH
  MANAGER: '1035',       // Sophie ROUSSEAU, Responsable contrôle de gestion
  COLLABORATEUR: '1034', // Laura FONTAINE, Chargée de contrôle de gestion
});

export async function loginDemo(req, res, role) {
  if (!roles.has(role)) return { status: 400 };
  const now = Date.now();
  for (const [key, value] of sessions) if (value.expires <= now) sessions.delete(key);
  const data = await loadEmployees();
  const today = new Date().toISOString().slice(0, 10);
  const eligible = emp => emp.role === role && canLogin(emp) && (!emp.date_embauche || emp.date_embauche <= today);
  // Si la personne prévue n'est plus utilisable (sortie, changement de profil), première personne valide du profil.
  const user = data.collaborateurs.find(emp => emp.id === DEMO_PEOPLE[role] && eligible(emp))
    || data.collaborateurs.find(eligible);
  if (!user) return { status: 400 };
  sessions.delete(cookieToken(req));
  const token = randomBytes(32).toString('hex');
  sessions.set(token, { id: user.id, demo: true, demoAdp: true, expires: now + lifetime * 1000 });
  setCookie(req, res, token, lifetime);
  return { status: 200, user: { id: user.id, prenom: user.prenom, nom: user.nom, role: user.role } };
}

export async function getIdentity(req) {
  const token = cookieToken(req);
  const session = sessions.get(token);
  if (!session || session.expires <= Date.now()) {
    if (token) sessions.delete(token);
    return null;
  }

  // --- Session Supabase : identité résolue depuis sirh_employees (pas le roster JSON) ---
  if (session.supabase) {
    const employee = await findEmployeeById(session.id);
    if (!employee || !canEmployeeLogin(employee)) { sessions.delete(token); return null; }
    const actor = employeeToLocalUser(employee);
    const role = employeeRole(employee);
    if (!role || !roles.has(role)) { sessions.delete(token); return null; }
    // Le roster JSON local reste nécessaire pour les données organisationnelles
    // (services, organigramme, périmètre) — mais l'identité et le rôle proviennent
    // exclusivement de Supabase, vérifiés côté serveur à chaque requête.
    const data = await loadEmployees();
    const proxyId = session.proxyId;
    let user = actor;
    if (proxyId) {
      const proxyEmployee = await findEmployeeById(proxyId);
      if (!proxyEmployee || !canEmployeeLogin(proxyEmployee)) { sessions.delete(token); return null; }
      user = employeeToLocalUser(proxyEmployee);
    }
    const proxyAllowed = !proxyId || (actor.role === 'RH_ADMIN' && roles.has(user?.role) && canLogin(user));
    return { actor, user: proxyAllowed ? user : null, proxyId, data, demo: false, demoAdp: false, supabase: true };
  }

  // --- Session démo ou locale : parcours existant via roster JSON ---
  const data = await loadEmployees();
  const actor = data.collaborateurs.find(emp => emp.id === session.id && (session.demo || normalizeEmail(emp.email) === session.email));
  if (!actor || !roles.has(actor.role) || !canLogin(actor)) { sessions.delete(token); return null; }
  const proxyId = session.proxyId;
  const user = proxyId ? data.collaborateurs.find(emp => emp.id === proxyId) : actor;
  const proxyAllowed = !proxyId || (actor.role === 'RH_ADMIN' && roles.has(user?.role) && canLogin(user));
  return { actor, user: proxyAllowed ? user : null, proxyId, data, demo: Boolean(session.demo), demoAdp: Boolean(session.demoAdp) };
}

export function proxyTargets(identity){
  if(identity?.actor?.role!=='RH_ADMIN')return null;
  return identity.data.collaborateurs.filter(person=>roles.has(person.role)&&canLogin(person))
    .map(({id,prenom,nom,role,intitule_poste,code_service})=>({id,prenom,nom,role,poste:intitule_poste||'',service:identity.data.services?.[code_service]||code_service||''}))
    .sort((a,b)=>(a.nom+' '+a.prenom).localeCompare(b.nom+' '+b.prenom,'fr'));
}

export function startProxy(req, identity, targetId) {
  if (identity.actor.role !== 'RH_ADMIN') return 403;
  const session = sessions.get(cookieToken(req));
  if (!session || session.expires <= Date.now()) return 401;
  if (session.proxyId) return 409;
  // Pour les sessions Supabase, la vérification du collaborateur cible se fait
  // côté serveur dans getIdentity (findEmployeeById) au moment de la consultation.
  // Ici on vérifie juste que l'identifiant est présent dans le périmètre local.
  const target = identity.data.collaborateurs.find(emp => emp.id === targetId);
  if (!target || !roles.has(target.role) || !canLogin(target)) return 404;
  session.proxyId = target.id;
  persistSessions();
  console.info(JSON.stringify({ event: 'proxy-start', actorId: identity.actor.id, targetId: target.id, at: new Date().toISOString() }));
  return 200;
}

export function stopProxy(req, identity) {
  const session = sessions.get(cookieToken(req));
  if (!identity.proxyId || session?.proxyId !== identity.proxyId) return;
  delete session.proxyId;
  persistSessions();
  console.info(JSON.stringify({ event: 'proxy-stop', actorId: identity.actor.id, targetId: identity.proxyId, at: new Date().toISOString() }));
}

export function scopedEmployees(user, data, selection = 'courants') {
  // Fiches anonymisées ou créées par erreur : jamais servies (ni listes ni indicateurs, voir isExcludedFromIndicators).
  const candidates = population(data.collaborateurs, user.role === 'RH_ADMIN' ? selection : 'courants').filter(person => !isExcludedFromIndicators(person));
  const visible = candidates.filter(emp => canReadDossier(user, emp, data.collaborateurs));
  const byId = new Map(data.collaborateurs.map(emp => [emp.id, emp]));
  return visible.map(({ documents, ...emp }) => {
    const manager = byId.get(emp.id_manager);
    return { ...emp, managerName: manager ? [manager.prenom, manager.nom].filter(Boolean).join(' ') : '' };
  });
}

// Annuaire professionnel minimal pour l’organigramme, commun à tous les rôles.
export function organizationEmployees(data) {
  return population(data.collaborateurs).map(({ id, prenom, nom, intitule_poste, code_service, id_manager }) =>
    ({ id, prenom, nom, intitule_poste, code_service, id_manager }));
}

// Nouvel arrivant : embauche dans les 90 derniers jours. Seul ce repère est partagé, jamais la date.
export const NEW_HIRE_DAYS = 90;
export function isNewHire(dateEmbauche, today = new Date()) {
  const start = new Date(`${String(dateEmbauche || '').slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(start.getTime())) return false;
  const day = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const age = (day - start.getTime()) / 86400000;
  return age >= 0 && age <= NEW_HIRE_DAYS;
}
// Anniversaire d'ancienneté (CDC 8.2 : 1, 5, 10, 15, 20 ans, puis tous les 5 ans) dans les 30 prochains jours.
// Seuls le nombre d'années et la date de l'anniversaire sont partagés, et seulement à l'approche du jalon.
const SENIORITY_MILESTONES = [1, 5, 10, 15, 20, 25, 30, 35, 40];
export function upcomingSeniorityMilestone(dateEmbauche, today = new Date(), windowDays = 30) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dateEmbauche || ''));
  if (!match) return null;
  const [, y, m, d] = match.map(Number);
  const day = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  for (const years of SENIORITY_MILESTONES) {
    const anniversary = Date.UTC(y + years, m - 1, d);
    const gap = (anniversary - day) / 86400000;
    if (gap >= 0 && gap <= windowDays) return { annees: years, date: new Date(anniversary).toISOString().slice(0, 10) };
  }
  return null;
}
// Anniversaire de naissance dans les 7 prochains jours : seule la date du jour anniversaire est partagée,
// jamais l'année ni l'âge (vie d'équipe, Mon espace).
export function upcomingBirthday(dateNaissance, today = new Date(), windowDays = 7) {
  const match = /^\d{4}-(\d{2})-(\d{2})/.exec(String(dateNaissance || ''));
  if (!match) return null;
  const [, m, d] = match.map(Number);
  const day = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  for (const year of [today.getFullYear(), today.getFullYear() + 1]) {
    const next = Date.UTC(year, m - 1, d);
    const gap = (next - day) / 86400000;
    if (gap >= 0 && gap <= windowDays) return new Date(next).toISOString().slice(0, 10);
  }
  return null;
}
const skillList = value => String(value || '').split('|').map(skill => skill.trim()).filter(Boolean);

export function directoryEmployees(data, selection = 'courants', today = new Date()) {
  // Champs professionnels uniquement (le site de travail sert au filtre « Site » de l'annuaire).
  // Annuaire : jamais les fiches archivées ou anonymisées (RGPD).
  return population(data.collaborateurs, selection).filter(person => !['Archivé', 'Anonymisé'].includes(person.statut_collaborateur)).map(({ id, prenom, nom, intitule_poste, email, telephone_professionnel, code_service, code_direction, code_etablissement, libelle_etablissement, ville_professionnelle, competences_cles, date_embauche, date_naissance }) =>
    ({ id, prenom, nom, intitule_poste, email, telephone_professionnel: telephone_professionnel || null, code_service, code_direction: code_direction || null,
      code_etablissement: code_etablissement || null, libelle_etablissement: libelle_etablissement || null, ville_professionnelle: ville_professionnelle || null,
      competences: skillList(competences_cles), nouvel_arrivant: isNewHire(date_embauche, today),
      jalon_anciennete: upcomingSeniorityMilestone(date_embauche, today), anniversaire: upcomingBirthday(date_naissance, today) }));
}

export function refreshOwnSessionEmail(req,email) {
  const session=sessions.get(cookieToken(req));
  if(session && !session.proxyId){session.email=email;persistSessions();}
}

/**
 * Finalise une connexion après vérification d'appareil réussie.
 * Exige un OTP validé via consumeVerifiedDeviceAuth — un appel direct
 * avec le seul pendingToken (sans OTP) ne peut jamais ouvrir de session.
 */
export function completeDeviceLogin(req, res, pendingToken) {
  const verified = consumeVerifiedDeviceAuth(pendingToken);
  if (!verified) return 401;
  openSupabaseSession(req, res, { employee: verified.employee, userId: verified.auth.user.id, personalEmail: verified.auth.personalEmail });
  return 200;
}

/**
 * Ouvre la session Synapse d'un collaborateur Supabase dont l'identité vient
 * d'être prouvée (mot de passe, code e-mail validé ou activation terminée).
 */
export function openSupabaseSession(req, res, { employee, userId, personalEmail }) {
  const now = Date.now();
  sessions.delete(cookieToken(req));
  const token = randomBytes(32).toString('hex');
  sessions.set(token, {
    id: employee.id_collaborateur,
    supabase: true,
    supabaseUserId: userId,
    personalEmail,
    role: employeeRole(employee),
    expires: now + lifetime * 1000,
  });
  setCookie(req, res, token, lifetime);
}
