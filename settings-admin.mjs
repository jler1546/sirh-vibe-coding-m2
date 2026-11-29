// Administration (Administrateur RH) : effacement RGPD d'un profil (avec information du collaborateur)
// et valeurs des référentiels (structures juridiques, directions, services, établissements, équipes).
// Écrit dans le référentiel de travail (.core-roster.json), jamais dans le CSV source versionné.
import { readFile, writeFile, rename } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { randomUUID, createHash } from 'node:crypto';
import { dataFile, runtimeDirectory } from './core-data.mjs';
import { readRosterForWrite, writeRoster, rosterFromSupabase } from './roster-store.mjs';

// Données personnelles effacées lors d'une anonymisation (identité, coordonnées, vie privée).
export const PERSONAL_FIELDS = ['nom', 'prenom', 'email', 'email_personnel', 'telephone_professionnel', 'telephone_personnel',
  'adresse_personnelle', 'code_postal_personnel', 'ville_personnelle', 'pays_personnel', 'date_naissance', 'sexe',
  'photo', 'photoMime', 'avatar_initiales', 'diplome', 'competences_cles', 'documents'];
export const GDPR_REASONS = {
  conservation: 'Fin de la durée de conservation',
  effacement: 'Demande d’effacement de la personne (article 17 du RGPD)',
  doublon: 'Doublon ou fiche créée par erreur',
};
const today = () => new Date().toISOString().slice(0, 10);

// Fichier local ou Supabase selon l'environnement (roster-store.mjs).
async function saveRoster(data) {
  await writeRoster(data);
}

// Retire les noms et valeurs de la personne des entrées passées du journal des modifications.
// Même nettoyage pour une entrée du journal (fichier ou Supabase).
function scrubEntry(entry, id) {
  if (String(entry.targetId) === String(id)) { entry.targetName = 'Profil anonymisé'; entry.changes = (entry.changes || []).map(c => ({ field: c.field, label: c.label, before: '(effacé)', after: '(effacé)' })); entry.summary = ''; }
  if (Array.isArray(entry.changes)) entry.changes = entry.changes.map(c => String(c.personId) === String(id) ? { ...c, personName: 'Profil anonymisé', before: '(effacé)', after: '(effacé)' } : c);
  return entry;
}

async function scrubJournal(id) {
  if (rosterFromSupabase()) { const { rewriteJournalEntries } = await import('./audit-log.mjs'); await rewriteJournalEntries(entry => scrubEntry(entry, id)); return; }
  const file = path.resolve(runtimeDirectory, 'journal-modifications.jsonl');
  const candidates = existsSync(file) ? [file] : [];
  for (const target of candidates) {
    const lines = (await readFile(target, 'utf8')).split('\n').filter(Boolean);
    const cleaned = lines.map(line => {
      try { return JSON.stringify(scrubEntry(JSON.parse(line), id)); }
      catch { return line; }
    });
    await writeFile(target, cleaned.join('\n') + '\n', { mode: 0o600 });
  }
}

const frDate = iso => { const [y, m, d] = String(iso).split('-'); return `${d}/${m}/${y}`; };
const fullName = p => `${p?.prenom || ''} ${p?.nom || ''}`.trim();

/** Adresse à utiliser pour informer la personne : e-mail personnel, sinon professionnel. */
export function noticeRecipient(person) {
  const valid = value => /^\S+@\S+\.\S+$/.test(String(value || '').trim());
  if (valid(person?.email_personnel)) return { to: String(person.email_personnel).trim(), source: 'personnel' };
  if (valid(person?.email)) return { to: String(person.email).trim(), source: 'professionnel' };
  return { to: '', source: null };
}

export const ERASURE_SUBJECT = 'Suppression de vos données personnelles — Synapse 360';

/** Modèle d'e-mail (modifiable par la RH avant envoi) prévenant la personne de l'effacement. */
export function erasureNotice({ person, reason, method = 'anonymize', actor, date = today() }) {
  const action = method === 'delete' ? 'supprimées' : 'anonymisées';
  const contact = [fullName(actor) || 'Le service RH', actor?.email].filter(Boolean).join(' — ');
  const message = [
    `Bonjour ${fullName(person)},`,
    '',
    `Nous vous informons que, le ${frDate(date)}, vos données personnelles enregistrées dans le SIRH Synapse 360 seront ${action}.`,
    '',
    `Motif : ${GDPR_REASONS[reason] || reason}.`,
    '',
    'Ce qui est effacé ou anonymisé : votre identité (nom, prénom, date de naissance, sexe), vos coordonnées (e-mails, téléphones, adresse personnelle), votre photo, vos diplômes et compétences, ainsi que les documents de votre dossier.',
    '',
    'Ce qui est conservé : les seuls éléments que la loi nous oblige à garder (paie, contrat, dates d’emploi, déclarations sociales), sans votre nom, pendant les durées légales de conservation.',
    '',
    `Pour toute question, vous pouvez contacter le service RH : ${contact}.`,
    '',
    'Cordialement,',
    'Le service Ressources humaines'
  ].join('\n');
  return { subject: ERASURE_SUBJECT, message };
}

/**
 * Effacement RGPD. Si `notify` est demandé, l'e-mail d'information part AVANT l'effacement
 * (via `notifier({ to, subject, message })`) ; en cas d'échec, rien n'est effacé.
 */
export async function eraseProfile({ actor, empId, reason, method, confirmName, notify = false, subject, message, notifier }) {
  if (actor?.role !== 'RH_ADMIN') return { error: 'Réservé à l’administrateur RH.', code: 403 };
  if (!GDPR_REASONS[reason]) return { error: 'Choisissez un motif.', code: 400 };
  if (!['anonymize', 'delete'].includes(method)) return { error: 'Choisissez anonymiser ou supprimer.', code: 400 };
  const data = await readRosterForWrite();
  const person = data.collaborateurs.find(p => String(p.id) === String(empId));
  if (!person) return { error: 'Profil introuvable.', code: 404 };
  if (String(person.id) === String(actor.id)) return { error: 'Vous ne pouvez pas effacer votre propre profil.', code: 400 };
  const expected = `${person.prenom} ${person.nom}`.trim().toLocaleLowerCase('fr-FR');
  if (String(confirmName || '').trim().toLocaleLowerCase('fr-FR') !== expected) return { error: 'Recopiez exactement le prénom et le nom pour confirmer.', code: 400 };
  const reports = data.collaborateurs.filter(p => String(p.id_manager) === String(person.id));
  if (method === 'delete' && reports.length) return { error: `Suppression impossible : ${reports.length} personne(s) sont rattachées à ce profil. Changez d’abord leur manager, ou anonymisez.`, code: 409 };
  if (method === 'delete' && !['doublon'].includes(reason)) return { error: 'La suppression définitive est réservée aux doublons : pour les autres motifs, la loi impose de conserver les éléments de paie, donc on anonymise.', code: 400 };
  let email = { status: 'none' };
  if (notify) {
    if (reason === 'doublon') return { error: 'Pas d’e-mail pour un doublon : la fiche a été créée par erreur.', code: 400 };
    const { to } = noticeRecipient(person);
    if (!to) return { error: 'Aucune adresse e-mail (personnelle ou professionnelle) sur ce profil : décochez « Informer le collaborateur ».', code: 400 };
    const text = String(message || '').trim(), title = String(subject || '').trim();
    if (!title || title.length > 200) return { error: 'Renseignez l’objet de l’e-mail (200 caractères au plus).', code: 400 };
    if (text.length < 20 || text.length > 6000) return { error: 'Le message doit faire entre 20 et 6 000 caractères.', code: 400 };
    const sent = await (notifier || (async () => ({ ok: true, simulated: true })))({ to, subject: title, message: text, replyTo: actor?.email });
    if (!sent?.ok) return { error: 'L’e-mail d’information n’a pas pu être envoyé : rien n’a été effacé. Réessayez, ou effacez sans informer.', code: 502, emailFailed: true };
    email = { status: sent.simulated ? 'simulated' : 'sent', at: new Date().toISOString() };
  }
  if (method === 'delete') {
    data.collaborateurs = data.collaborateurs.filter(p => p !== person);
  } else {
    const code = createHash('sha256').update(String(person.id)).digest('hex').slice(0, 6).toUpperCase();
    for (const field of PERSONAL_FIELDS) if (Object.hasOwn(person, field)) person[field] = field === 'documents' ? [] : '';
    Object.assign(person, {
      nom: 'ANONYME', prenom: `Profil ${code}`, statut_collaborateur: 'Anonymisé', compte_actif: 'Non',
      date_sortie: person.date_sortie || today(), motif_sortie: person.motif_sortie || 'Anonymisation RGPD',
      anonymise_le: today(), anonymise_motif: GDPR_REASONS[reason],
    });
  }
  await saveRoster(data);
  await scrubJournal(person.id);
  return { ok: true, method, empId: String(empId), reason: GDPR_REASONS[reason], email };
}

// ---- Valeurs des référentiels ----
// Listes administrées par la RH, rangées dans le référentiel de travail à côté de `services` et `directions`.
// Au premier affichage, elles reprennent les valeurs déjà présentes dans les fiches. Les natures de contrat
// (CDI, CDD, Stage, Alternance, Freelance) restent figées : elles ne figurent volontairement pas ici.
export const REFERENTIAL_KINDS = Object.freeze({
  juridique: { label: 'Structure juridique', plural: 'Structures juridiques', store: 'entitesJuridiques', codeField: 'code_entite_juridique', labelField: 'entite_juridique' },
  direction: { label: 'Direction', plural: 'Directions', store: 'directions', codeField: 'code_direction', labelField: 'libelle_direction' },
  service: { label: 'Service', plural: 'Services', store: 'services', codeField: 'code_service', labelField: 'libelle_service' },
  etablissement: { label: 'Établissement', plural: 'Établissements', store: 'etablissements', codeField: 'code_etablissement', labelField: 'libelle_etablissement' },
  equipe: { label: 'Équipe', plural: 'Équipes', store: 'equipes', codeField: 'code_equipe', labelField: 'libelle_equipe' },
});
const CODE_RULE = /^[A-Z0-9]{2,10}$/;
const clean = (value, max = 120) => String(value ?? '').trim().slice(0, max);
const labelOf = entry => typeof entry === 'string' ? entry : entry?.label || '';

/** Valeur stockée → objet homogène { code, label, … }. */
function entryOf(kind, code, stored, data) {
  const label = labelOf(stored);
  if (kind === 'etablissement') return { code, label, adresse: stored?.adresse || '', code_postal: stored?.code_postal || '', ville: stored?.ville || '' };
  if (kind === 'equipe') return { code, label, service: stored?.service || '' };
  if (kind === 'service') return { code, label, direction: data.serviceDirections?.[code] || '' };
  return { code, label };
}

/** Complète les listes avec les valeurs déjà présentes dans les fiches (sans rien retirer). Renvoie true si une liste a changé. */
export function seedReferentials(data) {
  let changed = false;
  const people = data.collaborateurs || [];
  for (const [kind, spec] of Object.entries(REFERENTIAL_KINDS)) {
    const store = data[spec.store] ||= {};
    for (const person of people) {
      const code = clean(person[spec.codeField], 40);
      if (!code || Object.hasOwn(store, code)) continue;
      const label = clean(person[spec.labelField], 120) || code;
      if (kind === 'etablissement') store[code] = { label, adresse: clean(person.adresse_professionnelle), code_postal: clean(person.code_postal_professionnel, 10), ville: clean(person.ville_professionnelle, 80) };
      else if (kind === 'equipe') store[code] = { label, service: clean(person.code_service, 40) };
      else store[code] = label;
      changed = true;
    }
  }
  // Rattachement service → direction : repris des fiches quand il n'est pas encore connu.
  data.serviceDirections ||= {};
  for (const person of people) {
    const service = clean(person.code_service, 40), direction = clean(person.code_direction, 40);
    if (service && direction && !data.serviceDirections[service] && Object.hasOwn(data.services || {}, service)) { data.serviceDirections[service] = direction; changed = true; }
  }
  return changed;
}

/** Nombre de fiches (actuelles et anciennes) rattachées à chaque valeur, et listes prêtes à afficher. */
export function listReferentials(source) {
  const data = structuredClone(source);
  seedReferentials(data);
  const lists = {};
  for (const [kind, spec] of Object.entries(REFERENTIAL_KINDS)) {
    const counts = {};
    for (const person of data.collaborateurs || []) { const code = person[spec.codeField]; if (code) counts[code] = (counts[code] || 0) + 1; }
    lists[kind] = Object.entries(data[spec.store] || {}).map(([code, stored]) => ({ ...entryOf(kind, code, stored, data), count: counts[code] || 0 }))
      .sort((a, b) => a.label.localeCompare(b.label, 'fr'));
  }
  for (const direction of lists.direction) direction.services = lists.service.filter(service => service.direction === direction.code).length;
  for (const service of lists.service) service.equipes = lists.equipe.filter(team => team.service === service.code).length;
  return { kinds: Object.fromEntries(Object.entries(REFERENTIAL_KINDS).map(([kind, spec]) => [kind, { label: spec.label, plural: spec.plural }])), lists };
}

/** Codes connus pour un champ de fiche (utilisé par les contrôles d'import et la fiche collaborateur). */
export function referentialCodes(data, kind) {
  const copy = { ...data, [REFERENTIAL_KINDS[kind].store]: { ...(data[REFERENTIAL_KINDS[kind].store] || {}) }, serviceDirections: { ...(data.serviceDirections || {}) } };
  seedReferentials(copy);
  return Object.keys(copy[REFERENTIAL_KINDS[kind].store]);
}

function validateExtras(kind, payload, data) {
  if (kind === 'etablissement') {
    const codePostal = clean(payload.code_postal, 10);
    if (codePostal && !/^\d{5}$/.test(codePostal)) return 'Le code postal doit faire 5 chiffres.';
    return { adresse: clean(payload.adresse), code_postal: codePostal, ville: clean(payload.ville, 80) };
  }
  if (kind === 'equipe') {
    const service = clean(payload.service, 40);
    if (!service) return 'Choisissez le service de rattachement de l’équipe.';
    if (!Object.hasOwn(data.services || {}, service)) return 'Service de rattachement inconnu.';
    return { service };
  }
  if (kind === 'service') {
    const direction = clean(payload.direction, 40);
    if (direction && !Object.hasOwn(data.directions || {}, direction)) return 'Direction inconnue.';
    return { direction };
  }
  return {};
}

function storeValue(kind, data, code, label, extras) {
  const spec = REFERENTIAL_KINDS[kind];
  if (kind === 'etablissement' || kind === 'equipe') data[spec.store][code] = { label, ...extras };
  else data[spec.store][code] = label;
  if (kind === 'service') { if (extras.direction) data.serviceDirections[code] = extras.direction; else delete data.serviceDirections[code]; }
}

/**
 * Ajoute, renomme ou supprime une valeur d'un référentiel.
 * - ajout : code unique de 2 à 10 lettres ou chiffres ; libellé de 2 à 80 caractères ;
 * - modification : libellé (et adresse, service ou direction de rattachement), recopié dans les fiches rattachées ;
 * - suppression : refusée tant qu'une fiche (ou un service, une équipe) l'utilise.
 */
export async function changeReferential({ actor, action, kind, code, label, ...payload }) {
  if (actor?.role !== 'RH_ADMIN') return { error: 'Réservé à l’administrateur RH.', code: 403 };
  const spec = REFERENTIAL_KINDS[kind];
  if (!spec) return { error: 'Référentiel inconnu. Les natures de contrat ne sont pas modifiables.', code: 400 };
  if (!['add', 'update', 'delete'].includes(action)) return { error: 'Action inconnue.', code: 400 };
  const data = await readRosterForWrite();
  seedReferentials(data);
  const store = data[spec.store];
  const cleanCode = clean(code, 40).toUpperCase();
  const existing = Object.keys(store).find(key => key.toUpperCase() === cleanCode);
  if (action === 'add') {
    if (!CODE_RULE.test(cleanCode)) return { error: 'Le code doit faire 2 à 10 lettres ou chiffres, sans espace ni tiret.', code: 400 };
    if (existing) return { error: `Le code ${cleanCode} existe déjà dans « ${spec.plural} ».`, code: 409 };
  } else if (!existing) return { error: 'Valeur introuvable.', code: 404 };
  const key = existing || cleanCode;
  const used = (data.collaborateurs || []).filter(person => person[spec.codeField] === key);
  if (action === 'delete') {
    if (used.length) return { error: `Suppression impossible : ${used.length} fiche(s) utilisent « ${labelOf(store[key])} ». Modifiez d’abord ces fiches.`, code: 409 };
    if (kind === 'direction') {
      const services = Object.entries(data.serviceDirections || {}).filter(([, direction]) => direction === key).length;
      if (services) return { error: `Suppression impossible : ${services} service(s) sont rattachés à cette direction.`, code: 409 };
    }
    if (kind === 'service') {
      const teams = Object.values(data.equipes || {}).filter(team => team?.service === key).length;
      if (teams) return { error: `Suppression impossible : ${teams} équipe(s) sont rattachées à ce service.`, code: 409 };
      delete data.serviceDirections?.[key];
    }
    const removed = labelOf(store[key]);
    delete store[key];
    await saveRoster(data);
    return { ok: true, action, kind, code: key, label: removed };
  }
  const cleanLabel = clean(label, 200);
  if (cleanLabel.length < 2 || cleanLabel.length > 80) return { error: 'Le libellé doit faire entre 2 et 80 caractères.', code: 400 };
  const extras = validateExtras(kind, payload, data);
  if (typeof extras === 'string') return { error: extras, code: 400 };
  const before = labelOf(store[key]);
  storeValue(kind, data, key, cleanLabel, extras);
  // Libellé renommé : les fiches rattachées affichent le nouveau libellé.
  if (action === 'update') for (const person of used) person[spec.labelField] = cleanLabel;
  await saveRoster(data);
  return { ok: true, action, kind, code: key, label: cleanLabel, ...(action === 'update' ? { previousLabel: before, updatedPeople: used.length } : {}), ...extras };
}

/** Création d'un service (ancienne route conservée) : même contrôle que le référentiel des services. */
export async function createService({ actor, code, label, direction }) {
  const result = await changeReferential({ actor, action: 'add', kind: 'service', code, label, direction });
  if (result.error) return result;
  return { ok: true, service: { code: result.code, label: result.label, direction: result.direction || null } };
}
