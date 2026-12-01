// Entretiens & performance dans Supabase (étape 12c du plan de finalisation).
//
// Sur Vercel, le disque est en lecture seule : le module lit et écrit ses tables Supabase
// (campagnes, entretiens, compétences, objectifs, suivis, potentiels, notifications, échelle).
// entretiens-store.mjs garde toute la logique métier sur le même état en mémoire qu'avant ;
// ici, on remet les lignes de la base au format de cet état, et on n'écrit que ce qui a changé.
// Serveur uniquement (clé secrète).
import { randomUUID } from 'node:crypto';
import { supabaseUrl, supabaseSecretKey } from './server-env.mjs';

const PAGE = 1000;
// Clé de l'état en mémoire → table, identifiant, colonnes de la table (les autres champs ne sont pas enregistrés).
export const TABLES = {
  campagnes: { table: 'campagnes', key: 'id', columns: ['id', 'nom', 'type', 'annee', 'date_debut', 'date_cloture', 'population_type', 'population_valeurs', 'statut', 'cree_par', 'date_creation', 'date_demarrage', 'date_cloture_effective', 'cloturee_par', 'donnee_test'] },
  entretiens: { table: 'entretiens', key: 'id', columns: ['id', 'campagne_id', 'collaborateur_id', 'evaluateur_id', 'type', 'annee', 'statut', 'date_prevue', 'date_entretien', 'bilan_manager', 'bilan_collaborateur', 'souhaits_evolution', 'evaluation_globale', 'commentaire_collaborateur', 'approuve_par_collaborateur', 'finalise_par_manager', 'date_creation', 'date_soumission', 'date_approbation_collaborateur', 'date_finalisation_manager', 'date_signature', 'rouvert_le', 'document_pdf_ref', 'donnee_test'] },
  competences: { table: 'entretien_competences', key: 'id', columns: ['id', 'entretien_id', 'ordre', 'competence', 'note', 'commentaire_manager', 'commentaire_collaborateur'] },
  objectifs: { table: 'entretien_objectifs', key: 'id', columns: ['id', 'entretien_id', 'collaborateur_id', 'annee', 'ordre', 'libelle', 'indicateur', 'echeance', 'poids', 'statut_suivi', 'commentaire_suivi', 'date_derniere_maj', 'ajoute_par', 'a_valider', 'donnee_test'] },
  suivis: { table: 'objectif_suivis', key: 'id', columns: ['id', 'objectif_id', 'ancien_statut', 'nouveau_statut', 'commentaire', 'auteur_id', 'auteur_role', 'date_maj', 'donnee_test'] },
  potentiels: { table: 'potentiels', key: 'collaborateur_id', columns: ['collaborateur_id', 'potentiel', 'defini_par', 'date_evaluation', 'commentaire', 'donnee_test'] },
  notifications: { table: 'entretien_notifications', key: 'id', columns: ['id', 'type', 'destinataire_id', 'entretien_id', 'campagne_id', 'message', 'created_at', 'lu_at'] }
};
// Champs gardés dans leur type (les autres sont du texte, vide = '').
const NUMBERS = new Set(['annee', 'ordre', 'poids', 'potentiel', 'valeur', 'colonne_9box']);
const NULLABLE_NUMBERS = new Set(['note']);
const BOOLEANS = new Set(['approuve_par_collaborateur', 'finalise_par_manager']);
// Champs facultatifs absents du jeu d'origine : ajoutés à l'état seulement quand ils ont une valeur.
const OPTIONAL = new Set(['rouvert_le', 'date_demarrage', 'date_cloture_effective', 'cloturee_par', 'collaborateur_id', 'annee', 'ajoute_par', 'a_valider', 'donnee_test']);
const NOT_REQUIRED_IN = { objectifs: new Set(['collaborateur_id', 'annee', 'ajoute_par', 'a_valider', 'donnee_test']), campagnes: new Set(['date_demarrage', 'date_cloture_effective', 'cloturee_par']), entretiens: new Set(['rouvert_le']) };
const TIMESTAMPS = new Set(['date_creation', 'date_soumission', 'date_approbation_collaborateur', 'date_finalisation_manager', 'date_signature', 'rouvert_le', 'date_derniere_maj', 'date_maj', 'created_at', 'lu_at']);
const DATES = new Set(['date_debut', 'date_cloture', 'date_demarrage', 'date_cloture_effective', 'date_prevue', 'date_entretien', 'echeance', 'date_evaluation']);

const base = () => String(supabaseUrl() || '').replace(/\/$/, '');
function headers(extra = {}) {
  const key = supabaseSecretKey();
  const result = { apikey: key, 'Content-Type': 'application/json', Accept: 'application/json', ...extra };
  if (!key.startsWith('sb_secret_')) result.Authorization = 'Bearer ' + key;
  return result;
}
async function call(method, table, params = {}, body, extra = {}) {
  const url = new URL(base() + '/rest/v1/' + table);
  for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value);
  const response = await fetch(url, { method, headers: headers(extra), body: body === undefined ? undefined : JSON.stringify(body) });
  if (!response.ok) {
    const detail = (await response.text().catch(() => '')).slice(0, 300);
    throw Object.assign(new Error(`Entretiens : enregistrement impossible (${table}, HTTP ${response.status}) ${detail}`), { status: 502 });
  }
  return method === 'GET' ? response.json() : null;
}
async function readAll(table, order) {
  const url = new URL(base() + '/rest/v1/' + table);
  url.searchParams.set('select', '*');
  url.searchParams.set('order', order);
  const first = await fetch(url, { headers: headers({ Range: `0-${PAGE - 1}`, Prefer: 'count=exact' }) });
  if (!first.ok) throw new Error(`Entretiens : lecture impossible (${table}, HTTP ${first.status}).`);
  const rows = await first.json();
  const total = Number(String(first.headers.get('content-range') || '').split('/')[1]) || rows.length;
  const pages = [];
  for (let from = PAGE; from < total; from += PAGE) {
    pages.push(fetch(url, { headers: headers({ Range: `${from}-${from + PAGE - 1}` }) }).then(r => {
      if (!r.ok) throw new Error(`Entretiens : lecture impossible (${table}, HTTP ${r.status}).`);
      return r.json();
    }));
  }
  for (const page of await Promise.all(pages)) rows.push(...page);
  return rows;
}

// ---- Types de notification absents de la contrainte de la base ----
// La table entretien_notifications n'accepte qu'une liste fermée de types (contrainte « check »). Les relances
// (manager → collaborateur, RH → manager) sont donc enregistrées sous le type autorisé « relance_campagne »,
// avec une marque en tête du message, et retrouvent leur type à la lecture. Fonctionne avec ou sans la
// migration 20261201120000_entretiens_notifications_relances.sql (qui autorise directement ces types).
const STORED_AS = 'relance_campagne';
const MARKED_TYPES = ['relance_signature', 'relance_rh'];
const mark = type => `[${type}] `;
export function notificationToDb(row) {
  if (!MARKED_TYPES.includes(row.type)) return row;
  return { ...row, type: STORED_AS, message: `${mark(row.type)}${row.message ?? ''}` };
}
export function notificationFromDb(row) {
  if (row.type !== STORED_AS) return row;
  const type = MARKED_TYPES.find(t => String(row.message || '').startsWith(mark(t)));
  return type ? { ...row, type, message: String(row.message).slice(mark(type).length) } : row;
}

// ---- Base → état en mémoire (même format que le jeu d'origine en CSV) ----
const isoZ = value => String(value).replace(/\.\d+(?=[+Z])/, '').replace(/\+00:00$/, 'Z');
function toState(name, row) {
  if (name === 'notifications') row = notificationFromDb(row);
  const out = {};
  for (const [field, value] of Object.entries(row)) {
    if (OPTIONAL.has(field) && NOT_REQUIRED_IN[name]?.has(field) && (value === null || value === false)) continue;
    if (NUMBERS.has(field)) out[field] = value === null ? null : Number(value);
    else if (NULLABLE_NUMBERS.has(field)) out[field] = value === null ? null : Number(value);
    else if (BOOLEANS.has(field) || field === 'a_valider') out[field] = Boolean(value);
    else if (field === 'donnee_test') out[field] = value === null ? '' : String(value);
    else if (value === null || value === undefined) out[field] = '';
    else if (TIMESTAMPS.has(field)) out[field] = isoZ(value);
    else out[field] = String(value);
  }
  return out;
}
// ---- État → ligne de la base ----
function toRow(name, item) {
  const { columns } = TABLES[name];
  const row = {};
  for (const column of columns) {
    if (!Object.hasOwn(item, column)) continue;
    const value = item[column];
    if (NUMBERS.has(column) || NULLABLE_NUMBERS.has(column)) row[column] = value === '' || value === null || value === undefined ? null : Number(value);
    else if (BOOLEANS.has(column) || column === 'a_valider' || column === 'donnee_test') row[column] = value === true || value === 'true';
    else if (DATES.has(column)) row[column] = value ? String(value).slice(0, 10) : null;
    else row[column] = value === '' || value === undefined ? null : value;
  }
  return name === 'notifications' ? notificationToDb(row) : row;
}

// ---- Version partagée entre les copies du serveur ----
async function version() {
  const rows = await call('GET', 'sirh_app_records', { select: 'donnees', store: 'eq.entretiens', record_id: 'eq.version' });
  return rows[0]?.donnees?.version || 'initiale';
}
async function bumpVersion() {
  const value = randomUUID();
  await call('POST', 'sirh_app_records', { on_conflict: 'store,record_id' },
    [{ store: 'entretiens', record_id: 'version', donnees: { version: value, at: new Date().toISOString() }, updated_at: new Date().toISOString() }],
    { Prefer: 'resolution=merge-duplicates,return=minimal' });
  return value;
}

let cache = null; // { version, state }
/** État complet du module, relu seulement si une autre copie du serveur l'a modifié. */
export async function loadEntretiensDb() {
  const current = await version();
  if (cache?.version === current) return { state: cache.state, fresh: false };
  const [echelle, ...lists] = await Promise.all([
    readAll('echelle_evaluation', 'valeur'),
    ...Object.entries(TABLES).map(([, def]) => readAll(def.table, def.key))
  ]);
  const state = { signature: 'supabase', echelle: echelle.map(row => toState('echelle', row)) };
  Object.keys(TABLES).forEach((name, i) => { state[name] = lists[i].map(row => toState(name, row)); });
  cache = { version: current, state };
  return { state, fresh: true };
}

/** Écrit les différences entre deux états (lignes créées ou modifiées, lignes retirées). */
export async function saveEntretiensDb(before, after) {
  let writes = 0;
  // Ordre : parents avant enfants pour les créations, enfants avant parents pour les suppressions.
  const order = ['campagnes', 'entretiens', 'competences', 'objectifs', 'suivis', 'potentiels', 'notifications'];
  for (const name of order) {
    const { table, key } = TABLES[name];
    const prior = new Map((before[name] || []).map(item => [String(item[key]), JSON.stringify(toRow(name, item))]));
    const changed = (after[name] || []).map(item => toRow(name, item)).filter(row => prior.get(String(row[key])) !== JSON.stringify(row));
    for (let i = 0; i < changed.length; i += 500) {
      await call('POST', table, { on_conflict: key }, changed.slice(i, i + 500), { Prefer: 'resolution=merge-duplicates,return=minimal' });
    }
    writes += changed.length;
  }
  for (const name of [...order].reverse()) {
    const { table, key } = TABLES[name];
    const kept = new Set((after[name] || []).map(item => String(item[key])));
    for (const item of before[name] || []) {
      if (!kept.has(String(item[key]))) { await call('DELETE', table, { [key]: 'eq.' + item[key] }); writes++; }
    }
  }
  if (writes) cache = { version: await bumpVersion(), state: after };
  return writes;
}

/** Pour les tests : oublie la mémoire. */
export function resetEntretiensDb() { cache = null; }
