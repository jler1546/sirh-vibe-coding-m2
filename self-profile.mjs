import { readFile, writeFile, rename, unlink } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dataFile } from './core-data.mjs';
import { canLogin, isFormer } from './staff-policy.mjs';
import { postalCodeValid } from './adp-rules.js';
import { readRosterForWrite, writeRoster, rosterFromSupabase } from './roster-store.mjs';
import { parseCSV, rowsToCSV } from './import-api.mjs';
import { REFERENTIAL_KINDS, seedReferentials } from './settings-admin.mjs';

const reject = (status, message) => Object.assign(new Error(message), { status });
const PERSONAL_FIELDS = ['nom', 'prenom', 'email', 'date_naissance',
  'telephone_professionnel', 'email_personnel', 'telephone_personnel',
  'adresse_personnelle', 'code_postal_personnel', 'ville_personnelle', 'pays_personnel'];
// Champs supplémentaires qu'un administrateur RH peut corriger sur la fiche de n'importe quel collaborateur.
export const HR_EDITABLE_FIELDS = Object.freeze([...PERSONAL_FIELDS,
  'intitule_poste', 'type_contrat', 'date_fin_contrat', 'niveau_formation', 'diplome', 'competences_cles',
  // Rattachements choisis parmi les valeurs des référentiels (page Administration) ; le libellé suit le code.
  'code_entite_juridique', 'entite_juridique', 'code_direction', 'libelle_direction', 'code_etablissement', 'libelle_etablissement', 'code_equipe', 'libelle_equipe']);
// Suivi des échéances (lot 2) : champs mis à jour quand la RH valide une décision sur une échéance.
export const ALERT_DECISION_FIELDS = Object.freeze(['type_contrat', 'date_fin_contrat', 'date_sortie', 'motif_sortie', 'date_fin_essai_renouvelee', 'date_confirmation_essai']);
const ORG_KINDS = ['juridique', 'direction', 'etablissement', 'equipe'];
const isIsoDate = value => { if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false; const date = new Date(value + 'T00:00:00Z'); return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value; };

async function updateProfile(userId, targetId, fields, requireSelf, allowed = PERSONAL_FIELDS) {
  if (!targetId || (requireSelf && targetId !== userId)) throw reject(403, 'Vous pouvez modifier uniquement vos propres informations.');
  if (!fields || typeof fields !== 'object' || Array.isArray(fields) || Object.keys(fields).some(key => !allowed.includes(key))) throw reject(400, 'Champ personnel non autorisé.');
  const values = {};
  for (const [key, value] of Object.entries(fields)) {
    if (typeof value !== 'string' || value.length > 200) throw reject(400, 'Valeur personnelle invalide.');
    values[key] = value.trim();
  }
  for (const key of ['nom', 'prenom']) if (key in values && !values[key]) throw reject(400, 'Le nom et le prénom sont obligatoires.');
  if ('email' in values) {
    values.email = values.email.toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) throw reject(400, 'Adresse e-mail invalide.');
  }
  if (values.date_naissance) {
    const date = new Date(values.date_naissance + 'T00:00:00Z');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(values.date_naissance) || !Number.isFinite(date.getTime()) || date.toISOString().slice(0,10) !== values.date_naissance || values.date_naissance > new Date().toISOString().slice(0,10)) throw reject(400, 'Date de naissance invalide.');
  }
  if (values.email_personnel && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email_personnel)) throw reject(400, 'Adresse e-mail personnelle invalide.');
  if (values.telephone_professionnel && !/^[\d\s+().-]{4,20}$/.test(values.telephone_professionnel)) throw reject(400, 'Téléphone professionnel invalide.');
  if (values.telephone_personnel && !/^[\d\s+().-]{4,20}$/.test(values.telephone_personnel)) throw reject(400, 'Téléphone personnel invalide.');
  if ('intitule_poste' in values && !values.intitule_poste) throw reject(400, 'L’intitulé de poste est obligatoire.');
  if (values.date_fin_contrat && !isIsoDate(values.date_fin_contrat)) throw reject(400, 'Date de fin de contrat invalide.');
  for (const key of ['date_sortie', 'date_fin_essai_renouvelee', 'date_confirmation_essai']) if (values[key] && !isIsoDate(values[key])) throw reject(400, 'Date invalide.');
  if (values.code_postal_personnel && !/^[\dA-Za-z\s-]{2,10}$/.test(values.code_postal_personnel)) throw reject(400, 'Code postal personnel invalide.');
  // Supabase (Vercel) : la fiche est lue et enregistrée dans la base, sans fichier verrou (disque en lecture seule).
  const inSupabase = rosterFromSupabase();
  const lock = dataFile + '.profile.lock';
  if (!inSupabase) {
    try { await writeFile(lock, '', { flag: 'wx', mode: 0o600 }); }
    catch (error) { if (error.code === 'EEXIST') throw reject(409, 'Une modification est en cours. Réessayez.'); throw error; }
  }
  const updates = [], temporaries = [], applied = [];
  try {
    const original = inSupabase ? null : await readFile(dataFile, 'utf8');
    const data = inSupabase ? await readRosterForWrite() : JSON.parse(original);
    const actor = data.collaborateurs.find(person => person.id === userId);
    const user = data.collaborateurs.find(person => person.id === targetId);
    if (!canLogin(actor) || actor.role !== 'RH_ADMIN') throw reject(403, 'Modification réservée au service RH.');
    if (!user || (allowed === PERSONAL_FIELDS && !canLogin(user))) throw reject(403, 'Compte collaborateur indisponible.');
    // Fiche archivée ou anonymisée (RGPD) : consultation seule, plus aucune modification.
    if (['Archivé', 'Anonymisé'].includes(user.statut_collaborateur)) throw reject(409, user.statut_collaborateur === 'Archivé' ? 'Fiche archivée : consultation seule (RGPD), aucune modification possible.' : 'Fiche anonymisée : aucune modification possible.');
    if ('code_postal_personnel' in values && !postalCodeValid(values.code_postal_personnel, values.pays_personnel ?? user.pays_personnel)) throw reject(400, 'Code postal personnel invalide (5 chiffres en France).');
    if ('type_contrat' in values) {
      const known = new Set(data.collaborateurs.map(person => person.type_contrat).filter(Boolean));
      if (!known.has(values.type_contrat)) throw reject(400, 'Type de contrat inconnu.');
    }
    if ('date_fin_contrat' in values && values.date_fin_contrat && user.date_embauche && values.date_fin_contrat < user.date_embauche) throw reject(400, 'La fin de contrat précède la date d’embauche.');
    for (const key of ['date_sortie', 'date_fin_essai_renouvelee']) if (values[key] && user.date_embauche && values[key] < user.date_embauche) throw reject(400, 'La date précède la date d’embauche.');
    // Rattachements : le code doit exister dans le référentiel ; le libellé est recopié depuis le référentiel.
    if (ORG_KINDS.some(kind => REFERENTIAL_KINDS[kind].codeField in values || REFERENTIAL_KINDS[kind].labelField in values)) {
      const lists = structuredClone({ collaborateurs: data.collaborateurs, services: data.services, directions: data.directions, entitesJuridiques: data.entitesJuridiques, etablissements: data.etablissements, equipes: data.equipes, serviceDirections: data.serviceDirections });
      seedReferentials(lists);
      for (const kind of ORG_KINDS) {
        const { codeField, labelField, store } = REFERENTIAL_KINDS[kind];
        if (!(codeField in values) && !(labelField in values)) continue;
        const code = codeField in values ? values[codeField] : user[codeField] || '';
        if (code && !Object.hasOwn(lists[store], code)) throw reject(400, `Valeur inconnue du référentiel : ${code}.`);
        const stored = lists[store][code];
        values[codeField] = code;
        values[labelField] = code ? (typeof stored === 'string' ? stored : stored?.label || code) : '';
      }
    }
    const emailChanged = values.email && values.email !== user.email?.toLowerCase();
    if (emailChanged && data.collaborateurs.some(person => person.id !== targetId && person.email?.toLowerCase() === values.email)) throw reject(409, 'Cette adresse e-mail est déjà utilisée.');
    // Comptes locaux (fichiers) : seulement hors Supabase. En ligne, le compte suit l'adresse de la fiche.
    if (emailChanged && !inSupabase) {
      const accountsFile = process.env.SYNAPSE_ACCOUNTS_FILE ? resolve(process.env.SYNAPSE_ACCOUNTS_FILE) : fileURLToPath(new URL('./.core-accounts.json', import.meta.url));
      let originalAccounts;
      try { originalAccounts = await readFile(accountsFile, 'utf8'); } catch { throw reject(503, 'Les comptes sont indisponibles ; adresse e-mail non modifiée.'); }
      const accounts = JSON.parse(originalAccounts);
      const account = accounts.find(item => item.id === targetId);
      if (!account && canLogin(user)) throw reject(409, 'Compte de connexion introuvable.');
      if (accounts.some(item => item.id !== targetId && item.email?.toLowerCase() === values.email)) throw reject(409, 'Cette adresse e-mail est déjà utilisée.');
      if (account) account.email = values.email;
      if (account) updates.push({ file: accountsFile, old: originalAccounts, content: JSON.stringify(accounts,null,2)+'\n' });
      const credentialsFile = resolve(dirname(accountsFile), '.core-credentials.csv');
      try {
        const content = await readFile(credentialsFile,'utf8');const [headers,...rows] = parseCSV(content);
        const id = headers.indexOf('id_collaborateur'), email = headers.indexOf('email');
        if (id>=0 && email>=0) {
          for (const row of rows) if (row[id] === targetId) row[email] = values.email;
          updates.push({ file: credentialsFile, old: content, content: rowsToCSV(rows.map(row=>Object.fromEntries(headers.map((h,i)=>[h,row[i]]))), headers) });
        }
      } catch (error) { if (error.code !== 'ENOENT') throw error; }
    }
    Object.assign(user, values, {
      adminUpdatedAt: new Date().toISOString(),
      adminUpdatedBy: { id: actor.id, name: [actor.prenom, actor.nom].filter(Boolean).join(' ') }
    });
    if (inSupabase) {
      // Contrat prolongé ou terminé : le compte suit, comme à l'import (présent et contrat en cours = compte actif).
      if (['type_contrat', 'date_fin_contrat', 'date_sortie'].some(key => key in values) && user.statut_collaborateur === 'Courant') {
        user.compte_actif = isFormer(user) ? 'Non' : 'Oui';
      }
      await writeRoster(data);
      return { success: true, id: user.id, email: user.email, fields: values };
    }
    updates.push({ file: dataFile, old: original, content: JSON.stringify(data,null,2)+'\n' });
    // Préparer tous les fichiers avant de remplacer les originaux.
    for (const update of updates) { update.temp=update.file+'.'+randomUUID();temporaries.push(update.temp);await writeFile(update.temp,update.content,{flag:'wx',mode:0o600}); }
    try { for (const update of updates) { await rename(update.temp,update.file);applied.push(update); } }
    catch (error) { for (const update of applied.reverse()) await writeFile(update.file,update.old,'utf8'); throw error; }
    return { success: true, id: user.id, email: user.email, fields: values };
  } finally {
    for (const temporary of temporaries) await unlink(temporary).catch(()=>{});
    if (!inSupabase) await unlink(lock).catch(()=>{});
  }
}

export async function updateOwnProfile(userId, targetId, fields) {
  return updateProfile(userId, targetId || userId, fields, true);
}

export async function applyReviewedProfile(userId, targetId, fields) {
  return updateProfile(userId, targetId, fields, false);
}

/** Décision validée sur une échéance : contrat, sortie, période d'essai (suivi des échéances, lot 2). */
export async function applyAlertDecisionFields(userId, targetId, fields) {
  return updateProfile(userId, targetId, fields, false, ALERT_DECISION_FIELDS);
}

/** Modification directe d'une fiche par un administrateur RH (identité, coordonnées, poste, contrat, formation). */
export async function updatePersonByHr(userId, targetId, fields) {
  return updateProfile(userId, targetId, fields, false, HR_EDITABLE_FIELDS);
}
