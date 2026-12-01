// Enregistrement des modifications du référentiel dans Supabase (étape 12b du plan de finalisation).
//
// Les modules de l'application modifient toujours le référentiel au même format (fiches, services,
// directions, établissements, structures, équipes). Ici, on compare l'avant et l'après et on écrit
// seulement ce qui a changé, colonne par colonne, dans la bonne table Supabase. Serveur uniquement.
import { supabaseUrl, supabaseSecretKey } from './server-env.mjs';

const ORG = 'SYNAPSE';
const empty = value => value === undefined || value === null || value === '';
const text = value => empty(value) ? null : String(value);
const num = value => {
  if (empty(value)) return null;
  const parsed = Number(String(value).replace('%', '').replace(',', '.').replace(/[\s  ]/g, ''));
  return Number.isFinite(parsed) ? parsed : null;
};
const date = value => empty(value) ? null : String(value).slice(0, 10);
const bool = (value, yes, no) => value === yes ? true : value === no ? false : null;

// Champ du référentiel → [table, colonne, conversion].
const FIELDS = {
  nom: ['sirh_employees', 'nom', text], prenom: ['sirh_employees', 'prenom', text],
  email: ['sirh_employees', 'email_professionnel', value => empty(value) ? null : String(value).toLowerCase()],
  telephone_professionnel: ['sirh_employees', 'telephone_professionnel', text], intitule_poste: ['sirh_employees', 'intitule_poste', text],
  code_service: ['sirh_employees', 'code_service', text], id_manager: ['sirh_employees', 'id_manager', text],
  role: ['sirh_employees', 'profil_acces', text],
  // La base n'accepte que PRESENT et SORTI : un profil anonymisé (RGPD) y est SORTI ; la mention « Anonymisé »
  // est gardée à part (sirh_app_records « rgpd ») et remise au chargement (supabase-roster.mjs).
  statut_collaborateur: ['sirh_employees', 'statut_collaborateur', value => value === 'Ancien collaborateur' || value === 'Anonymisé' || value === 'Archivé' ? 'SORTI' : value === 'Courant' ? 'PRESENT' : text(value)],
  compte_actif: ['sirh_employees', 'compte_actif', value => bool(value, 'Oui', 'Non')],
  code_direction: ['sirh_employees', 'code_direction', text], code_entite_juridique: ['sirh_employees', 'code_entite_juridique', text],
  code_equipe: ['sirh_employees', 'code_equipe', text], avatar_initiales: ['sirh_employees', 'avatar_initiales', text],
  avatar_couleur: ['sirh_employees', 'avatar_couleur', text],
  date_naissance: ['sirh_employee_private_data', 'date_naissance', date],
  sexe: ['sirh_employee_private_data', 'sexe', value => value === 'Femme' ? 'FEMME' : value === 'Homme' ? 'HOMME' : text(value)],
  email_personnel: ['sirh_employee_private_data', 'email_personnel', text], telephone_personnel: ['sirh_employee_private_data', 'telephone_personnel', text],
  adresse_personnelle: ['sirh_employee_private_data', 'adresse_personnelle', text], code_postal_personnel: ['sirh_employee_private_data', 'code_postal_personnel', text],
  ville_personnelle: ['sirh_employee_private_data', 'ville_personnelle', text], pays_personnel: ['sirh_employee_private_data', 'pays_personnel', text],
  type_contrat: ['sirh_employment_details', 'type_contrat', text], date_embauche: ['sirh_employment_details', 'date_embauche', date],
  date_entree: ['sirh_employment_details', 'date_entree', date], date_sortie: ['sirh_employment_details', 'date_sortie', date],
  motif_sortie: ['sirh_employment_details', 'motif_sortie', text], date_fin_contrat: ['sirh_employment_details', 'date_fin_contrat', date],
  date_fin_alternance: ['sirh_employment_details', 'date_fin_alternance', date], classification: ['sirh_employment_details', 'niveau_classification', text],
  categorie_personnel: ['sirh_employment_details', 'categorie_personnel', text], categorie_professionnelle: ['sirh_employment_details', 'categorie_professionnelle', text],
  niveau_formation: ['sirh_employment_details', 'niveau_formation', text], diplome: ['sirh_employment_details', 'niveau_formation_complet', text],
  competences_cles: ['sirh_employment_details', 'competences_cles', text], code_etablissement: ['sirh_employment_details', 'code_etablissement', text],
  date_fin_periode_essai_simulee: ['sirh_employment_details', 'date_fin_periode_essai_simulee', date],
  date_fin_essai_renouvelee: ['sirh_employment_details', 'date_fin_essai_renouvelee', date],
  date_confirmation_essai: ['sirh_employment_details', 'date_confirmation_essai', date],
  matricule_paie: ['sirh_employee_compensation', 'matricule_paie', text], salaire_brut_mensuel: ['sirh_employee_compensation', 'salaire_brut_mensuel', num],
  salaire_base_reference: ['sirh_employee_compensation', 'reference_base_remuneration', text], honoraires_mensuels: ['sirh_employee_compensation', 'honoraires_mensuels', num],
  coefficient_interne_simule: ['sirh_employee_compensation', 'coefficient_interne_simule', num],
  taux_temps_travail: ['sirh_employee_work_conditions', 'taux_temps_travail', num],
  quotite_activite: ['sirh_employee_work_conditions', 'quotite_activite', value => { const n = num(value); return n === null ? null : String(value).includes('%') ? n / 100 : n; }],
  regime_temps_travail: ['sirh_employee_work_conditions', 'regime_temps_travail', text], jours_travailles: ['sirh_employee_work_conditions', 'jours_travailles', text],
  heures_hebdomadaires_contractuelles: ['sirh_employee_work_conditions', 'heures_hebdomadaires_contractuelles', num],
  forfait_jours_annuel: ['sirh_employee_work_conditions', 'forfait_jours_annuel', num],
  eligible_rtt: ['sirh_employee_work_conditions', 'eligible_rtt', value => bool(value, 'OUI', 'NON')],
  niveau_grille_interne: ['sirh_employee_work_conditions', 'niveau_grille_interne', text]
};
const BALANCE_FIELDS = ['solde_cp', 'solde_rtt', 'date_reference_soldes', 'debut_periode_cp', 'fin_periode_cp'];
// Ordre d'écriture : la fiche principale avant les tables liées (et l'inverse pour une suppression).
const TABLES = ['sirh_employees', 'sirh_employee_private_data', 'sirh_employment_details', 'sirh_employee_compensation', 'sirh_employee_work_conditions'];

function headers(extra = {}) {
  const key = supabaseSecretKey();
  const result = { apikey: key, 'Content-Type': 'application/json', Prefer: 'return=minimal', ...extra };
  if (!key.startsWith('sb_secret_')) result.Authorization = 'Bearer ' + key;
  return result;
}
async function call(method, table, params, body, prefer) {
  const url = new URL(String(supabaseUrl()).replace(/\/$/, '') + '/rest/v1/' + table);
  for (const [key, value] of Object.entries(params || {})) url.searchParams.set(key, value);
  const response = await fetch(url, { method, headers: headers(prefer ? { Prefer: prefer } : {}), body: body === undefined ? undefined : JSON.stringify(body) });
  if (!response.ok) {
    const detail = (await response.text().catch(() => '')).slice(0, 300);
    throw Object.assign(new Error(`Enregistrement impossible dans la base (${table}, HTTP ${response.status}) ${detail}`), { status: 502 });
  }
}
const upsert = (table, rows, conflict) => call('POST', table, { on_conflict: conflict }, rows, 'resolution=merge-duplicates,return=minimal');
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** Colonnes Supabase d'une fiche complète, par table. */
function personRows(person) {
  const rows = Object.fromEntries(TABLES.map(table => [table, { id_collaborateur: String(person.id) }]));
  for (const [field, [table, column, convert]] of Object.entries(FIELDS)) if (Object.hasOwn(person, field)) rows[table][column] = convert(person[field]);
  // Colonnes obligatoires de la base, avec des valeurs par défaut quand la fiche ne les renseigne pas.
  const employee = rows.sirh_employees;
  employee.intitule_poste ??= '';
  employee.profil_acces ??= 'COLLABORATEUR';
  employee.statut_collaborateur ??= 'PRESENT';
  employee.compte_actif ??= false;
  rows.sirh_employee_private_data.two_factor_enabled ??= false;
  rows.sirh_employee_compensation.devise ??= 'EUR';
  return rows;
}

/** Écrit dans Supabase les différences entre deux états du référentiel. */
export async function saveRosterToSupabase(before, after) {
  const beforeById = new Map((before?.collaborateurs || []).map(p => [String(p.id), p]));
  const afterById = new Map((after?.collaborateurs || []).map(p => [String(p.id), p]));
  const created = [], patches = [], balances = [];
  for (const [id, person] of afterById) {
    const prior = beforeById.get(id);
    if (!prior) { created.push(person); continue; }
    const changes = {};
    for (const [field, [table, column, convert]] of Object.entries(FIELDS)) {
      if (!same(prior[field], person[field])) (changes[table] ||= {})[column] = convert(person[field]);
    }
    for (const [table, values] of Object.entries(changes)) patches.push({ table, id, values });
    if (BALANCE_FIELDS.some(field => !same(prior[field], person[field])) && person.date_reference_soldes) balances.push(person);
  }
  const removed = [...beforeById.keys()].filter(id => !afterById.has(id));

  // Référentiels de la page Administration (avant les fiches : une fiche peut utiliser un nouveau code).
  await saveReferentials(before || {}, after || {});
  if (created.length) {
    for (const table of TABLES) {
      // Toutes les lignes d'un même envoi doivent avoir les mêmes colonnes (règle de la base).
      const rows = created.map(person => personRows(person)[table]);
      const columns = [...new Set(rows.flatMap(row => Object.keys(row)))];
      await upsert(table, rows.map(row => Object.fromEntries(columns.map(column => [column, row[column] ?? null]))), 'id_collaborateur');
    }
    balances.push(...created.filter(person => person.date_reference_soldes));
  }
  for (const table of TABLES) {
    await Promise.all(patches.filter(p => p.table === table).map(p => call('PATCH', table, { id_collaborateur: 'eq.' + p.id }, p.values)));
  }
  if (balances.length) {
    await upsert('sirh_leave_balance_snapshots', balances.map(p => ({
      id_collaborateur: String(p.id), date_reference_soldes: date(p.date_reference_soldes), solde_cp: num(p.solde_cp), solde_rtt: num(p.solde_rtt),
      debut_periode_cp: date(p.debut_periode_cp), fin_periode_cp: date(p.fin_periode_cp)
    })), 'id_collaborateur,date_reference_soldes');
  }
  // RGPD : la base ne connaît que PRESENT / SORTI. Les statuts « Anonymisé » et « Archivé » (date, motif), les durées
  // de conservation et la trace des fiches supprimées sont gardés à part (sirh_app_records, store « rgpd »).
  const rgpdMaps = data => {
    const people = data?.collaborateurs || [];
    return {
      anonymises: Object.fromEntries(people.filter(p => p.statut_collaborateur === 'Anonymisé').map(p => [p.id, { anonymise_le: p.anonymise_le || null, anonymise_motif: p.anonymise_motif || null }])),
      archives: Object.fromEntries(people.filter(p => p.statut_collaborateur === 'Archivé').map(p => [p.id, { archive_le: p.archive_le || null, archive_motif: p.archive_motif || null }])),
      conservation: data?.rgpd?.conservation || null,
      suppressions: data?.rgpd?.suppressions || null,
    };
  };
  const rgpdBefore = rgpdMaps(before), rgpdAfter = rgpdMaps(after);
  const rgpdRows = Object.keys(rgpdAfter).filter(key => rgpdAfter[key] && JSON.stringify(rgpdBefore[key]) !== JSON.stringify(rgpdAfter[key]))
    .map(key => ({ store: 'rgpd', record_id: key, donnees: rgpdAfter[key], updated_at: new Date().toISOString() }));
  if (rgpdRows.length) await upsert('sirh_app_records', rgpdRows, 'store,record_id');
  // Suppression (RGPD, doublon) : les tables liées d'abord, la fiche principale ensuite.
  for (const id of removed) {
    for (const table of ['sirh_leave_balance_snapshots', ...TABLES.slice(1), 'sirh_employees']) await call('DELETE', table, { id_collaborateur: 'eq.' + id });
  }
  return { created: created.length, updated: new Set(patches.map(p => p.id)).size, removed: removed.length };
}

const labelOf = value => typeof value === 'string' ? value : value?.label || '';
async function saveStore(beforeStore = {}, afterStore = {}, table, codeColumn, toRow) {
  const rows = Object.entries(afterStore).filter(([code, value]) => !same(beforeStore[code], value)).map(([code, value]) => ({ [codeColumn]: code, organization_id: ORG, ...toRow(code, value) }));
  if (rows.length) await upsert(table, rows, codeColumn);
  for (const code of Object.keys(beforeStore)) if (!Object.hasOwn(afterStore, code)) await call('DELETE', table, { [codeColumn]: 'eq.' + code });
}
async function saveReferentials(before, after) {
  await saveStore(before.directions, after.directions, 'sirh_directions', 'direction_code', (code, value) => ({ direction_label: labelOf(value) || code }));
  await saveStore(before.entitesJuridiques, after.entitesJuridiques, 'sirh_legal_entities', 'entity_code', (code, value) => ({ entity_label: labelOf(value) || code }));
  await saveStore(before.etablissements, after.etablissements, 'sirh_establishments', 'establishment_code', (code, value) => ({
    establishment_label: labelOf(value) || code, address: value?.adresse || null, postal_code: value?.code_postal || null, city: value?.ville || null
  }));
  // Services : libellé et direction de rattachement.
  const serviceRows = (data) => Object.fromEntries(Object.entries(data.services || {}).map(([code, label]) => [code, { label: labelOf(label), direction: data.serviceDirections?.[code] || null }]));
  await saveStore(serviceRows(before), serviceRows(after), 'sirh_services', 'service_code', (code, value) => ({ service_label: value.label || code, code_direction: value.direction }));
  await saveStore(before.equipes, after.equipes, 'sirh_teams', 'team_code', (code, value) => ({ team_label: labelOf(value) || code, service_code: value?.service || null }));
}
