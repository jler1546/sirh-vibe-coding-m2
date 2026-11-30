// Lien de connexion envoyé par un administrateur RH : un lien à usage unique, valable 7 jours,
// avec lequel la personne choisit elle-même son mot de passe (aucun mot de passe ne circule).
// Le lien active le compte (compte_actif = Oui) et crée ou remplace l'accès de connexion.
// Fichier : <runtime>/liens-connexion.json (seule l'empreinte SHA-256 du jeton est conservée).
import { readFile, writeFile, rename, mkdir, unlink } from 'node:fs/promises';
import { randomBytes, createHash, randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { dataFile, runtimeDirectory } from './core-data.mjs';
import { hashPassword } from './core-auth.mjs';
import { isFormer } from './staff-policy.mjs';
import { rosterFromSupabase } from './data-source.mjs';
// Sur Vercel (référentiel Supabase) : liens, mots de passe choisis et fiche dans Supabase (étape 12f).
const ONLINE = () => rosterFromSupabase();
const store = () => import('./roster-store.mjs');
const onlineAccountsFile = fileURLToPath(new URL('./data/comptes-connexion.json', import.meta.url));
const loadLinks = async () => ONLINE() ? (await store()).loadJsonStore(LINKS_FILE, []) : readJson(LINKS_FILE, []);
const saveLinks = async links => ONLINE() ? (await store()).saveJsonStore(LINKS_FILE, links) : writeJson(LINKS_FILE, links);
async function hasOnlineAccount(personId) {
  if ((await (await store()).readAppRecord('comptes', personId).catch(() => null))?.hash) return true;
  return (await readJson(onlineAccountsFile, [])).some(a => a.id === personId);
}

const LINKS_FILE = path.resolve(runtimeDirectory, 'liens-connexion.json');
const VALIDITY_DAYS = 7;
const MIN_PASSWORD = 12;
const reject = (status, message) => Object.assign(new Error(message), { status });
const digest = token => createHash('sha256').update(String(token)).digest('hex');
const accountsFile = () => process.env.SYNAPSE_ACCOUNTS_FILE ? path.resolve(process.env.SYNAPSE_ACCOUNTS_FILE) : fileURLToPath(new URL('./.core-accounts.json', import.meta.url));
const normalizeEmail = value => String(value || '').trim().toLowerCase();
// Même verrou que les autres écritures du fichier collaborateurs (modification de fiche, import).
async function withRosterLock(action) {
  const lock = dataFile + '.profile.lock';
  for (let attempt = 0; ; attempt++) {
    try { await writeFile(lock, '', { flag: 'wx', mode: 0o600 }); break; }
    catch (error) {
      if (error.code !== 'EEXIST') throw error;
      if (attempt === 79) throw reject(409, 'Le référentiel est occupé. Réessayez dans quelques secondes.');
      await new Promise(resolve => setTimeout(resolve, 50));
    }
  }
  try { return await action(); } finally { await unlink(lock).catch(() => {}); }
}
const fullName = p => [p?.prenom, p?.nom].filter(Boolean).join(' ');

async function readJson(file, fallback) {
  try { return JSON.parse(await readFile(file, 'utf8')); } catch (error) { if (error.code === 'ENOENT') return fallback; throw error; }
}
async function writeJson(file, value) {
  await mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
  const temporary = `${file}.${randomUUID()}.tmp`;
  await writeFile(temporary, JSON.stringify(value, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
  await rename(temporary, file);
}

/** L'envoi par e-mail est possible si un service d'envoi est configuré (hors démo et bac à sable). */
export function accessEmailAvailable() {
  return process.env.SYNAPSE_ADP_DEMO !== '1' && process.env.SYNAPSE_SANDBOX_MODE !== '1'
    && Boolean(process.env.RESEND_API_KEY?.trim() && process.env.SYNAPSE_EMAIL_FROM?.trim());
}

/** État de l'accès d'une personne, affiché dans sa fiche. */
export async function accessStatus(personId) {
  const [hasAccount, links] = await Promise.all([ONLINE() ? hasOnlineAccount(personId) : readJson(accountsFile(), []).then(accounts => accounts.some(a => a.id === personId)), loadLinks()]);
  const now = Date.now();
  const pending = links.filter(l => l.personId === personId && !l.usedAt && !l.revokedAt && Date.parse(l.expiresAt) > now).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  const last = links.filter(l => l.personId === personId).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  return { hasAccount, pendingLink: pending ? { createdAt: pending.createdAt, expiresAt: pending.expiresAt, createdByName: pending.createdByName } : null,
    lastActivation: links.filter(l => l.personId === personId && l.usedAt).map(l => l.usedAt).sort().at(-1) || null, lastLinkAt: last?.createdAt || null, emailAvailable: accessEmailAvailable() };
}

/** Crée un lien de connexion (les liens précédents non utilisés sont révoqués) et l'envoie par e-mail si possible. */
export async function createAccessLink({ actor, person, origin }) {
  if (!person) throw reject(404, 'Collaborateur introuvable.');
  if (isFormer(person)) throw reject(409, 'Cette personne a quitté l’entreprise : aucun accès ne peut être ouvert.');
  if (!person.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(person.email)) throw reject(400, 'Renseignez d’abord un e-mail professionnel valide dans la fiche.');
  const token = randomBytes(32).toString('base64url');
  const now = new Date(), expiresAt = new Date(now.getTime() + VALIDITY_DAYS * 86400000).toISOString();
  const links = await loadLinks();
  for (const link of links) if (link.personId === person.id && !link.usedAt && !link.revokedAt) link.revokedAt = now.toISOString();
  links.push({ id: randomUUID(), hash: digest(token), personId: person.id, email: normalizeEmail(person.email), createdAt: now.toISOString(), expiresAt,
    createdBy: actor.id, createdByName: fullName(actor), usedAt: null, revokedAt: null });
  await saveLinks(links.slice(-2000));
  const link = `${origin.replace(/\/$/, '')}/activation.html#${token}`;
  let emailed = false;
  if (accessEmailAvailable()) {
    const text = `Bonjour ${person.prenom || ''},\n\nVotre accès à Synapse 360 est prêt. Pour choisir votre mot de passe et vous connecter, ouvrez ce lien (valable ${VALIDITY_DAYS} jours, utilisable une seule fois) :\n${link}\n\nVotre identifiant est votre adresse e-mail professionnelle : ${person.email}\n\nSi vous n’attendiez pas ce message, ignorez-le.\n\n${fullName(actor)} · Ressources humaines`;
    const response = await fetch('https://api.resend.com/emails', { method: 'POST',
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY.trim()}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: process.env.SYNAPSE_EMAIL_FROM.trim(), to: [person.email], subject: 'Votre accès à Synapse 360', text }) }).catch(() => null);
    emailed = Boolean(response?.ok);
  }
  return { link, expiresAt, emailed, email: person.email, name: fullName(person), validityDays: VALIDITY_DAYS };
}

function findLink(links, token) {
  if (typeof token !== 'string' || token.length < 20 || token.length > 100) return null;
  const hash = digest(token);
  return links.find(l => l.hash === hash) || null;
}
function usable(link) {
  if (!link) return 'Ce lien de connexion n’est pas valable. Demandez-en un nouveau au service RH.';
  if (link.usedAt) return 'Ce lien a déjà été utilisé. Connectez-vous avec votre mot de passe, ou demandez un nouveau lien au service RH.';
  if (link.revokedAt) return 'Ce lien a été remplacé par un lien plus récent. Utilisez le dernier e-mail reçu.';
  if (Date.parse(link.expiresAt) <= Date.now()) return 'Ce lien a expiré. Demandez-en un nouveau au service RH.';
  return null;
}

/** Vérifie un lien avant d'afficher le formulaire (prénom et e-mail masqué seulement). */
export async function inspectAccessLink(token, loadPeople) {
  const link = findLink(await loadLinks(), token);
  const problem = usable(link);
  if (problem) return { valid: false, error: problem };
  const person = (await loadPeople()).collaborateurs.find(p => p.id === link.personId);
  if (!person || isFormer(person)) return { valid: false, error: 'Ce compte n’est plus disponible.' };
  const [user, domain] = String(person.email).split('@');
  return { valid: true, prenom: person.prenom || '', email: `${user.slice(0, 2)}${'•'.repeat(Math.max(1, user.length - 2))}@${domain}`, expiresAt: link.expiresAt, minLength: MIN_PASSWORD };
}

/** Utilise le lien : enregistre le mot de passe choisi et active le compte. */
export async function activateAccess(token, password) {
  if (typeof password !== 'string' || password.length < MIN_PASSWORD) throw reject(400, `Le mot de passe doit contenir au moins ${MIN_PASSWORD} caractères.`);
  if (password.length > 200 || !/[a-zA-ZÀ-ÿ]/.test(password) || !/\d/.test(password)) throw reject(400, 'Le mot de passe doit contenir au moins une lettre et un chiffre.');
  const links = await loadLinks();
  const link = findLink(links, token);
  const problem = usable(link);
  if (problem) throw reject(410, problem);
  const { hash } = await hashPassword(password);
  let person;
  if (ONLINE()) {
    // Vercel : mot de passe chiffré dans sirh_app_records (« comptes »), compte activé dans la fiche Supabase.
    const { readRosterForWrite, writeRoster, writeAppRecord } = await store();
    const data = await readRosterForWrite();
    person = data.collaborateurs.find(p => p.id === link.personId);
    if (!person || isFormer(person)) throw reject(410, 'Ce compte n’est plus disponible.');
    await writeAppRecord('comptes', person.id, { hash, mode: 'activation', activatedAt: new Date().toISOString() });
    if (person.compte_actif !== 'Oui') { person.compte_actif = 'Oui'; await writeRoster(data); }
    link.usedAt = new Date().toISOString();
    await saveLinks(links);
    return { ok: true, email: person.email };
  }
  await withRosterLock(async () => {
    const data = JSON.parse(await readFile(dataFile, 'utf8'));
    person = data.collaborateurs.find(p => p.id === link.personId);
    if (!person || isFormer(person)) throw reject(410, 'Ce compte n’est plus disponible.');
    const accounts = await readJson(accountsFile(), []);
    const account = accounts.find(a => a.id === person.id);
    if (account) Object.assign(account, { email: person.email, hash, mode: 'activation', activatedAt: new Date().toISOString() });
    else accounts.push({ id: person.id, email: person.email, profile: person.role || person.profil_acces || 'COLLABORATEUR', mode: 'activation', activatedAt: new Date().toISOString(), hash });
    await writeJson(accountsFile(), accounts);
    if (person.compte_actif !== 'Oui') {
      person.compte_actif = 'Oui';
      Object.assign(person, { adminUpdatedAt: new Date().toISOString(), adminUpdatedBy: { id: link.createdBy, name: link.createdByName } });
      await writeJson(dataFile, data);
    }
  });
  link.usedAt = new Date().toISOString();
  await writeJson(LINKS_FILE, links);
  return { ok: true, email: person.email };
}
