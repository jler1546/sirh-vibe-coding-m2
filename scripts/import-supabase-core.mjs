import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { parseCSV } from '../import-api.mjs';
import { isFormer } from '../staff-policy.mjs';

const source = process.argv[2];
const apply = process.argv.includes('--apply');
if (!source) throw new Error('Usage : node scripts/import-supabase-core.mjs <csv> [--apply]');
if (apply && process.env.SYNAPSE_SUPABASE_CONFIRM !== 'Synapse360-dev') {
  throw new Error('Pour écrire, définissez SYNAPSE_SUPABASE_CONFIRM=Synapse360-dev et relancez avec --apply.');
}

const csv = await readFile(source, 'utf8');
const [headers, ...rows] = parseCSV(csv);
const required = [
  'id_collaborateur','nom','prenom','email','date_naissance','date_embauche','type_contrat',
  'code_service','intitule_poste','niveau_classification','salaire_brut_mensuel',
  'taux_temps_travail','solde_cp','solde_rtt','id_manager','profil_acces',
  'niveau_formation','competences_cles','date_fin_contrat','matricule_paie',
  'statut_collaborateur','date_entree','date_sortie','motif_sortie','date_fin_alternance',
  'libelle_service','code_etablissement','libelle_etablissement','adresse_professionnelle',
  'code_postal_professionnel','ville_professionnelle','pays_professionnel',
  'telephone_professionnel','email_personnel','telephone_personnel','adresse_personnelle',
  'code_postal_personnel','ville_personnelle','pays_personnel','categorie_professionnelle',
  'niveau_grille_interne','coefficient_interne_simule','regime_temps_travail',
  'quotite_activite','jours_travailles','heures_hebdomadaires_contractuelles',
  'forfait_jours_annuel','eligible_rtt','date_reference_soldes','debut_periode_cp',
  'fin_periode_cp','salaire_base_reference','date_fin_periode_essai_simulee',
  'diplome','sexe','code_direction','libelle_direction'
];
if (!headers || required.some(name => !headers.includes(name)) || new Set(headers).size !== headers.length) {
  throw new Error('Le CSV doit contenir les 57 colonnes du fichier enrichi 01, sans doublons.');
}

const records = rows.filter(row => row.some(value => value.trim() !== '')).map((row, index) => {
  if (row.length !== headers.length) throw new Error('Ligne ' + (index + 2) + ' : nombre de cellules incorrect.');
  return Object.fromEntries(headers.map((header, i) => [header, row[i].trim()]));
});
// Effectif variable (embauches, sorties) : on refuse seulement un fichier vide.
if (!records.length) throw new Error('Le fichier ne contient aucune personne.');
if (records.some(row => !['FEMME','HOMME'].includes(row.sexe))) {
  throw new Error('Chaque profil doit avoir un sexe fictif renseigné avec FEMME ou HOMME.');
}

const text = (row, field) => row[field] || null;
const number = (row, field) => {
  const value = text(row, field);
  if (value === null) return null;
  const parsed = Number(value.replace('%', '').replace(',', '.'));
  if (!Number.isFinite(parsed)) throw new Error('Valeur numérique invalide dans ' + field + '.');
  return field === 'quotite_activite' && value.includes('%') ? parsed / 100 : parsed;
};
const date = (row, field) => {
  const value = text(row, field);
  if (value === null) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || new Date(value + 'T00:00:00Z').toISOString().slice(0, 10) !== value) {
    throw new Error('Date invalide dans ' + field + '.');
  }
  return value;
};
const boolOui = (row, field) => {
  const value = text(row, field);
  if (value === null) return null;
  if (value === 'OUI') return true;
  if (value === 'NON') return false;
  throw new Error('Valeur attendue OUI/NON dans ' + field + '.');
};

const ids = new Set(records.map(row => row.id_collaborateur));
const emails = records.map(row => (row.email || '').toLowerCase());
if (ids.size !== records.length || new Set(emails).size !== records.length || emails.some(email => !email.includes('@'))) {
  throw new Error('Identifiants ou emails manquants/en doublon.');
}
for (const row of records) {
  if (!['PRESENT', 'SORTI'].includes(row.statut_collaborateur)) throw new Error('Statut invalide.');
  if (!['COLLABORATEUR', 'MANAGER', 'RH_ADMIN'].includes(row.profil_acces)) throw new Error('Profil d’accès invalide.');
  if (row.id_manager && (!ids.has(row.id_manager) || row.id_manager === row.id_collaborateur)) throw new Error('Manager absent ou auto-rattachement.');
  if (number(row, 'taux_temps_travail') < 0 || number(row, 'taux_temps_travail') > 1) throw new Error('Taux de temps de travail hors plage.');
  for (const field of ['date_naissance','date_embauche','date_fin_contrat','date_entree','date_sortie','date_fin_alternance','date_reference_soldes','debut_periode_cp','fin_periode_cp','date_fin_periode_essai_simulee']) date(row, field);
}

function uniqueByCode(codeField, labelField, addressFields) {
  const byCode = new Map();
  for (const row of records) {
    const code = row[codeField];
    if (!code) throw new Error('Code manquant dans ' + codeField + '.');
    const item = {
      code,
      label: row[labelField],
      ...Object.fromEntries(addressFields.map(field => [field, row[field] || null]))
    };
    if (!item.label) throw new Error('Libellé manquant pour ' + code + '.');
    const prior = byCode.get(code);
    if (prior && JSON.stringify(prior) !== JSON.stringify(item)) throw new Error('Libellés/adresses incohérents pour ' + code + '.');
    byCode.set(code, item);
  }
  return [...byCode.values()];
}

const services = uniqueByCode('code_service','libelle_service',[]);
// Directions et rattachement service → direction (une seule direction par service).
const directions = uniqueByCode('code_direction','libelle_direction',[]);
const directionOfService = new Map();
for (const row of records) {
  const prior = directionOfService.get(row.code_service);
  if (prior && prior !== row.code_direction) throw new Error('Le service ' + row.code_service + ' est rattaché à plusieurs directions.');
  directionOfService.set(row.code_service, row.code_direction);
}
// Structure juridique, équipe et avatar de secours : fichier « identité visuelle » (43), facultatif.
const visualSource = process.env.SYNAPSE_VISUAL_SOURCE
  || new URL('../data/demo-sirh-complet/43_core_identite_visuelle.csv', import.meta.url);
let visualById = new Map();
try {
  const [visualHeaders, ...visualRows] = parseCSV(await readFile(visualSource, 'utf8'));
  for (const name of ['id_collaborateur','code_entite_juridique','libelle_entite_juridique','code_equipe','libelle_equipe','avatar_initiales','avatar_couleur']) {
    if (!visualHeaders.includes(name)) throw new Error('Fichier identité visuelle : colonne ' + name + ' absente.');
  }
  visualById = new Map(visualRows.filter(row => row.some(value => value.trim()))
    .map(row => Object.fromEntries(visualHeaders.map((header, i) => [header, (row[i] || '').trim()])))
    .map(item => [item.id_collaborateur, item]));
} catch (error) { if (error.code !== 'ENOENT') throw error; }
for (const id of visualById.keys()) if (!ids.has(id)) throw new Error('Fichier identité visuelle : collaborateur inconnu ' + id + '.');
function uniqueVisual(codeField, labelField, extra = () => ({})) {
  const byCode = new Map();
  for (const row of records) {
    const visual = visualById.get(row.id_collaborateur);
    const code = visual?.[codeField];
    if (!code) continue;
    const item = { code, label: visual[labelField] || code, ...extra(row) };
    const prior = byCode.get(code);
    if (prior && JSON.stringify(prior) !== JSON.stringify(item)) throw new Error('Libellés incohérents pour ' + code + '.');
    byCode.set(code, item);
  }
  return [...byCode.values()];
}
const legalEntities = uniqueVisual('code_entite_juridique', 'libelle_entite_juridique');
const teams = uniqueVisual('code_equipe', 'libelle_equipe', row => ({ service: row.code_service }));
const establishments = uniqueByCode('code_etablissement','libelle_etablissement',[
  'adresse_professionnelle','code_postal_professionnel','ville_professionnelle','pays_professionnel'
]);
const employees = records.map(row => ({
  id_collaborateur: row.id_collaborateur,
  nom: row.nom,
  prenom: row.prenom,
  email_professionnel: row.email || null,
  telephone_professionnel: text(row,'telephone_professionnel'),
  intitule_poste: row.intitule_poste,
  code_service: row.code_service,
  id_manager: text(row,'id_manager'),
  profil_acces: row.profil_acces,
  statut_collaborateur: row.statut_collaborateur,
  compte_actif: row.statut_collaborateur === 'PRESENT' && !isFormer({ date_fin_contrat: date(row, 'date_fin_contrat') }),
  code_direction: text(row,'code_direction'),
  code_entite_juridique: visualById.get(row.id_collaborateur)?.code_entite_juridique || null,
  code_equipe: visualById.get(row.id_collaborateur)?.code_equipe || null,
  avatar_initiales: visualById.get(row.id_collaborateur)?.avatar_initiales || null,
  avatar_couleur: visualById.get(row.id_collaborateur)?.avatar_couleur || null
}));
const privateData = records.map(row => ({
  id_collaborateur: row.id_collaborateur,
  date_naissance: date(row,'date_naissance'),
  sexe: text(row,'sexe'),
  email_personnel: text(row,'email_personnel'),
  telephone_personnel: text(row,'telephone_personnel'),
  adresse_personnelle: text(row,'adresse_personnelle'),
  code_postal_personnel: text(row,'code_postal_personnel'),
  ville_personnelle: text(row,'ville_personnelle'),
  pays_personnel: text(row,'pays_personnel')
}));
const employment = records.map(row => ({
  id_collaborateur: row.id_collaborateur,
  type_contrat: row.type_contrat,
  date_embauche: date(row,'date_embauche'),
  date_entree: date(row,'date_entree'),
  date_sortie: date(row,'date_sortie'),
  motif_sortie: text(row,'motif_sortie'),
  date_fin_contrat: date(row,'date_fin_contrat'),
  date_fin_alternance: date(row,'date_fin_alternance'),
  niveau_classification: text(row,'niveau_classification'),
  categorie_personnel: text(row,'categorie_personnel'),
  categorie_professionnelle: text(row,'categorie_professionnelle'),
  niveau_formation: text(row,'niveau_formation'),
  niveau_formation_complet: text(row,'diplome'), // colonne « diplome » du fichier collaborateurs
  competences_cles: text(row,'competences_cles'),
  code_etablissement: row.code_etablissement,
  date_fin_periode_essai_simulee: date(row,'date_fin_periode_essai_simulee')
}));
const compensation = records.map(row => ({
  id_collaborateur: row.id_collaborateur,
  matricule_paie: text(row,'matricule_paie'),
  salaire_brut_mensuel: number(row,'salaire_brut_mensuel'),
  reference_base_remuneration: text(row,'salaire_base_reference'),
  honoraires_mensuels: null,
  coefficient_interne_simule: number(row,'coefficient_interne_simule'),
  devise: 'EUR'
}));
const workConditions = records.map(row => ({
  id_collaborateur: row.id_collaborateur,
  taux_temps_travail: number(row,'taux_temps_travail'),
  quotite_activite: number(row,'quotite_activite'),
  regime_temps_travail: text(row,'regime_temps_travail'),
  jours_travailles: text(row,'jours_travailles'),
  heures_hebdomadaires_contractuelles: number(row,'heures_hebdomadaires_contractuelles'),
  forfait_jours_annuel: number(row,'forfait_jours_annuel'),
  eligible_rtt: boolOui(row,'eligible_rtt'),
  niveau_grille_interne: text(row,'niveau_grille_interne')
}));
const balances = records.map(row => ({
  id_collaborateur: row.id_collaborateur,
  date_reference_soldes: date(row,'date_reference_soldes'),
  solde_cp: number(row,'solde_cp'),
  solde_rtt: number(row,'solde_rtt'),
  debut_periode_cp: date(row,'debut_periode_cp'),
  fin_periode_cp: date(row,'fin_periode_cp')
}));
if (balances.some(row => !row.date_reference_soldes)) throw new Error('La date de référence CP/RTT est obligatoire.');
const formerCount = employees.filter(row => row.statut_collaborateur === 'SORTI').length;
const plan = { source: basename(source), lignes: records.length, present: records.length - formerCount, sortis: formerCount, services: services.length, etablissements: establishments.length, directions: directions.length, structures: legalEntities.length, equipes: teams.length, snapshots: balances.length };
console.log(JSON.stringify({ mode: apply ? 'application' : 'simulation à blanc', ...plan }, null, 2));
if (!apply) {
  console.log('Aucune écriture effectuée. Ajoutez --apply après vérification pour importer.');
  process.exit(0);
}

const endpoint = process.env.SYNAPSE_SUPABASE_URL || process.env.SUPABASE_URL;
const key = process.env.SYNAPSE_SUPABASE_SECRET_KEY || process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!endpoint || !key || !/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(endpoint) || (!key.startsWith('sb_secret_') && !key.startsWith('eyJ'))) {
  throw new Error('SYNAPSE_SUPABASE_URL ou clé secrète serveur absente/invalide. Utilisez SYNAPSE_SUPABASE_SECRET_KEY (recommandé).');
}
const baseUrl = endpoint.replace(/\/$/, '') + '/rest/v1';
function authHeaders(json = false) {
  const headers = { apikey: key };
  if (!key.startsWith('sb_secret_')) headers.Authorization = 'Bearer ' + key;
  if (json) headers['Content-Type'] = 'application/json';
  return headers;
}
async function upsert(table, values, conflict) {
  const url = new URL(baseUrl + '/' + table);
  url.searchParams.set('on_conflict', conflict);
  const response = await fetch(url, {
    method: 'POST',
    headers: { ...authHeaders(true), Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify(values)
  });
  if (!response.ok) throw new Error('Échec PostgREST sur ' + table + ' (HTTP ' + response.status + '). Les écritures précédentes peuvent être conservées ; relancer après correction est sans doublon.');
}
const organizationUrl = new URL(baseUrl + '/sirh_organizations');
organizationUrl.searchParams.set('organization_id', 'eq.SYNAPSE');
const check = await fetch(organizationUrl, { headers: authHeaders() });
if (!check.ok) throw new Error('Impossible de vérifier sirh_organizations (HTTP ' + check.status + '). Appliquez d’abord la migration Core RH.');
const orgRows = await check.json();
if (!Array.isArray(orgRows) || orgRows.length !== 1) throw new Error('Organisation SYNAPSE absente : appliquez la migration avant l’import.');

await upsert('sirh_directions', directions.map(item => ({direction_code:item.code,organization_id:'SYNAPSE',direction_label:item.label})), 'direction_code');
if (legalEntities.length) await upsert('sirh_legal_entities', legalEntities.map(item => ({entity_code:item.code,organization_id:'SYNAPSE',entity_label:item.label})), 'entity_code');
await upsert('sirh_services', services.map(item => ({service_code:item.code,organization_id:'SYNAPSE',service_label:item.label,code_direction:directionOfService.get(item.code) || null})), 'service_code');
if (teams.length) await upsert('sirh_teams', teams.map(item => ({team_code:item.code,organization_id:'SYNAPSE',team_label:item.label,service_code:item.service})), 'team_code');
await upsert('sirh_establishments', establishments.map(item => ({
  establishment_code:item.code, organization_id:'SYNAPSE', establishment_label:item.label,
  address:item.adresse_professionnelle, postal_code:item.code_postal_professionnel,
  city:item.ville_professionnelle, country:item.pays_professionnel
})), 'establishment_code');
// Les e-mails professionnels sont uniques. Si le jeu fictif a réattribué une ancienne
// adresse à un autre matricule, libérer uniquement les collisions internes au roster
// avant l'upsert, sans toucher aux employés hors jeu.
const existingEmployeesUrl = new URL(baseUrl + '/sirh_employees');
existingEmployeesUrl.searchParams.set('select', 'id_collaborateur,email_professionnel');
existingEmployeesUrl.searchParams.set('limit', '1000');
const existingEmployeesResponse = await fetch(existingEmployeesUrl, { headers: authHeaders() });
if (!existingEmployeesResponse.ok) {
  throw new Error('Impossible de vérifier les e-mails existants dans sirh_employees (HTTP ' + existingEmployeesResponse.status + ').');
}
const existingEmployees = await existingEmployeesResponse.json();
const incomingIds = new Set(employees.map(row => row.id_collaborateur));
const incomingOwnerByEmail = new Map(employees
  .filter(row => row.email_professionnel)
  .map(row => [row.email_professionnel.toLowerCase(), row.id_collaborateur]));
const emailsToRelease = [];
for (const current of existingEmployees) {
  const email = String(current.email_professionnel || '').toLowerCase();
  const nextOwner = incomingOwnerByEmail.get(email);
  if (nextOwner && nextOwner !== current.id_collaborateur) {
    if (!incomingIds.has(current.id_collaborateur)) {
      throw new Error('Une adresse professionnelle cible est déjà attribuée hors du roster importé ; import bloqué.');
    }
    emailsToRelease.push(current.id_collaborateur);
  }
}
if (emailsToRelease.length) {
  const releaseUrl = new URL(baseUrl + '/sirh_employees');
  releaseUrl.searchParams.set('id_collaborateur', 'in.(' + emailsToRelease.join(',') + ')');
  const releaseResponse = await fetch(releaseUrl, {
    method: 'PATCH',
    headers: { ...authHeaders(true), Prefer: 'return=minimal' },
    body: JSON.stringify({ email_professionnel: null })
  });
  if (!releaseResponse.ok) {
    throw new Error('Impossible de libérer les e-mails réattribués dans sirh_employees (HTTP ' + releaseResponse.status + ').');
  }
  console.log('E-mails réattribués libérés avant synchronisation : ' + emailsToRelease.length + '.');
}
await upsert('sirh_employees', employees, 'id_collaborateur');
await upsert('sirh_employee_private_data', privateData, 'id_collaborateur');
await upsert('sirh_employment_details', employment, 'id_collaborateur');
await upsert('sirh_employee_compensation', compensation, 'id_collaborateur');
await upsert('sirh_employee_work_conditions', workConditions, 'id_collaborateur');
await upsert('sirh_leave_balance_snapshots', balances, 'id_collaborateur,date_reference_soldes');
console.log('Import terminé : ' + records.length + ' dossiers SYNAPSE synchronisés. Les comptes Supabase Auth ne sont pas créés par cet import.');
