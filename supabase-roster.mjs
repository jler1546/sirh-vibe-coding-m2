// Lecture du référentiel des collaborateurs depuis Supabase (étape 12a du plan de finalisation).
//
// Les tables Supabase sont relues puis remises au format du fichier collaborateurs, et passent par la
// même construction que l'import CSV (roster-build.mjs) : les écrans reçoivent exactement les mêmes fiches.
// Serveur uniquement : la clé secrète n'est jamais envoyée au navigateur.
import { supabaseUrl, supabaseSecretKey } from './server-env.mjs';
import { buildRoster } from './roster-build.mjs';

const PAGE = 1000;

function headersFor(key) {
  const headers = { apikey: key, Accept: 'application/json' };
  // Anciennes clés JWT : elles passent aussi dans Authorization. Les clés sb_secret_ seulement dans apikey.
  if (!key.startsWith('sb_secret_')) headers.Authorization = 'Bearer ' + key;
  return headers;
}

/** Lit toutes les lignes d'une table, page par page (PostgREST limite chaque réponse). */
async function readTable(base, key, table, order) {
  const rows = [];
  for (let from = 0; ; from += PAGE) {
    const url = new URL(base + '/rest/v1/' + table);
    url.searchParams.set('select', '*');
    url.searchParams.set('order', order);
    const response = await fetch(url, { headers: { ...headersFor(key), Range: `${from}-${from + PAGE - 1}` } });
    if (!response.ok) throw new Error(`Lecture Supabase impossible (${table}, HTTP ${response.status}).`);
    const page = await response.json();
    rows.push(...page);
    if (page.length < PAGE) return rows;
  }
}

const text = value => value === null || value === undefined ? '' : String(value);
const ouiNon = value => value === true ? 'OUI' : value === false ? 'NON' : '';
// Quotité : enregistrée en décimal dans Supabase (0.8), écrite en pourcentage dans le fichier (80%).
const percent = value => value === null || value === undefined ? '' : `${String(Math.round(Number(value) * 10000) / 100).replace('.', ',')}%`;

/** Dernier relevé de soldes par collaborateur (date de référence la plus récente). */
function latestBalances(rows) {
  const byId = new Map();
  for (const row of rows) {
    const prior = byId.get(row.id_collaborateur);
    if (!prior || String(row.date_reference_soldes) > String(prior.date_reference_soldes)) byId.set(row.id_collaborateur, row);
  }
  return byId;
}

/** Remet les tables Supabase au format du fichier collaborateurs (en-têtes + lignes). */
export function supabaseRowsToRoster(tables, { warn = () => {} } = {}) {
  const index = (rows, key) => new Map(rows.map(row => [row[key], row]));
  const privateData = index(tables.private, 'id_collaborateur');
  const employment = index(tables.employment, 'id_collaborateur');
  const compensation = index(tables.compensation, 'id_collaborateur');
  const work = index(tables.work, 'id_collaborateur');
  const balances = latestBalances(tables.balances);
  const services = index(tables.services, 'service_code');
  const directions = index(tables.directions, 'direction_code');
  const establishments = index(tables.establishments, 'establishment_code');
  const entities = index(tables.entities, 'entity_code');
  const teams = index(tables.teams, 'team_code');

  const headers = ['id_collaborateur', 'matricule_paie', 'nom', 'prenom', 'sexe', 'date_naissance', 'email', 'telephone_professionnel',
    'profil_acces', 'code_direction', 'libelle_direction', 'code_service', 'libelle_service', 'intitule_poste', 'id_manager',
    'code_etablissement', 'libelle_etablissement', 'adresse_professionnelle', 'code_postal_professionnel', 'ville_professionnelle',
    'pays_professionnel', 'type_contrat', 'statut_collaborateur', 'compte_actif', 'categorie_personnel', 'date_embauche', 'date_entree',
    'date_fin_periode_essai_simulee', 'date_fin_contrat', 'date_fin_alternance', 'date_sortie', 'motif_sortie', 'niveau_classification',
    'categorie_professionnelle', 'niveau_grille_interne', 'coefficient_interne_simule', 'salaire_brut_mensuel', 'honoraires_mensuels',
    'salaire_base_reference', 'regime_temps_travail', 'taux_temps_travail', 'quotite_activite', 'jours_travailles',
    'heures_hebdomadaires_contractuelles', 'forfait_jours_annuel', 'eligible_rtt', 'solde_cp', 'solde_rtt', 'date_reference_soldes',
    'debut_periode_cp', 'fin_periode_cp', 'niveau_formation', 'diplome', 'competences_cles', 'email_personnel', 'telephone_personnel',
    'adresse_personnelle', 'code_postal_personnel', 'ville_personnelle', 'pays_personnel'];

  const visualById = new Map();
  const rows = tables.employees.map(person => {
    const id = person.id_collaborateur;
    const p = privateData.get(id) || {}, e = employment.get(id) || {}, c = compensation.get(id) || {};
    const w = work.get(id) || {}, b = balances.get(id) || {};
    const service = services.get(person.code_service) || {};
    const directionCode = person.code_direction || service.code_direction || '';
    const site = establishments.get(e.code_etablissement) || {};
    if (!employment.has(id)) warn(`Fiche ${id} : contrat absent dans Supabase.`);
    if (person.code_entite_juridique || person.code_equipe || person.avatar_initiales || person.avatar_couleur) {
      visualById.set(id, {
        id_collaborateur: id,
        code_entite_juridique: text(person.code_entite_juridique),
        libelle_entite_juridique: text(entities.get(person.code_entite_juridique)?.entity_label),
        code_equipe: text(person.code_equipe),
        libelle_equipe: text(teams.get(person.code_equipe)?.team_label),
        avatar_initiales: text(person.avatar_initiales),
        avatar_couleur: text(person.avatar_couleur)
      });
    }
    const values = {
      id_collaborateur: id, matricule_paie: c.matricule_paie, nom: person.nom, prenom: person.prenom, sexe: p.sexe,
      date_naissance: p.date_naissance, email: person.email_professionnel, telephone_professionnel: person.telephone_professionnel,
      profil_acces: person.profil_acces, code_direction: directionCode, libelle_direction: directions.get(directionCode)?.direction_label,
      code_service: person.code_service, libelle_service: service.service_label, intitule_poste: person.intitule_poste,
      id_manager: person.id_manager, code_etablissement: e.code_etablissement, libelle_etablissement: site.establishment_label,
      adresse_professionnelle: site.address, code_postal_professionnel: site.postal_code, ville_professionnelle: site.city,
      pays_professionnel: site.country, type_contrat: e.type_contrat, statut_collaborateur: person.statut_collaborateur,
      // Le compte actif est lu dans Supabase : c'est lui qui autorise la connexion.
      compte_actif: person.compte_actif === true ? 'Oui' : person.compte_actif === false ? 'Non' : '',
      categorie_personnel: e.categorie_personnel, date_embauche: e.date_embauche, date_entree: e.date_entree,
      date_fin_periode_essai_simulee: e.date_fin_periode_essai_simulee, date_fin_contrat: e.date_fin_contrat,
      date_fin_alternance: e.date_fin_alternance, date_sortie: e.date_sortie, motif_sortie: e.motif_sortie,
      niveau_classification: e.niveau_classification, categorie_professionnelle: e.categorie_professionnelle,
      niveau_grille_interne: w.niveau_grille_interne, coefficient_interne_simule: c.coefficient_interne_simule,
      salaire_brut_mensuel: c.salaire_brut_mensuel, honoraires_mensuels: c.honoraires_mensuels,
      salaire_base_reference: c.reference_base_remuneration, regime_temps_travail: w.regime_temps_travail,
      taux_temps_travail: w.taux_temps_travail, quotite_activite: percent(w.quotite_activite), jours_travailles: w.jours_travailles,
      heures_hebdomadaires_contractuelles: w.heures_hebdomadaires_contractuelles, forfait_jours_annuel: w.forfait_jours_annuel,
      eligible_rtt: ouiNon(w.eligible_rtt), solde_cp: b.solde_cp, solde_rtt: b.solde_rtt, date_reference_soldes: b.date_reference_soldes,
      debut_periode_cp: b.debut_periode_cp, fin_periode_cp: b.fin_periode_cp, niveau_formation: e.niveau_formation,
      diplome: e.niveau_formation_complet, competences_cles: e.competences_cles, email_personnel: p.email_personnel,
      telephone_personnel: p.telephone_personnel, adresse_personnelle: p.adresse_personnelle, code_postal_personnel: p.code_postal_personnel,
      ville_personnelle: p.ville_personnelle, pays_personnel: p.pays_personnel
    };
    return headers.map(header => header === 'quotite_activite' || header === 'eligible_rtt' || header === 'compte_actif' ? values[header] : text(values[header]));
  });
  return { headers, rows, visualById };
}

const readPhotoIndex = (base, key) => readAppRecordValue(base, key, 'photos', 'index');
async function readAppRecordValue(base, key, store, recordId) {
  const url = new URL(base + '/rest/v1/sirh_app_records');
  url.searchParams.set('select', 'donnees'); url.searchParams.set('store', 'eq.' + store); url.searchParams.set('record_id', 'eq.' + recordId);
  const response = await fetch(url, { headers: headersFor(key) }).catch(() => null);
  if (!response?.ok) return {};
  return (await response.json())[0]?.donnees || {};
}

/** Lit Supabase et construit le référentiel au même format que .core-roster.json. */
export async function loadRosterFromSupabase({ warn = message => console.warn('Référentiel Supabase :', message) } = {}) {
  const base = String(supabaseUrl() || '').replace(/\/$/, '');
  const key = supabaseSecretKey();
  if (!base || !key) throw new Error('Supabase non configuré.');
  const [employees, privateRows, employment, compensation, work, balances, services, directions, establishments, entities, teams] = await Promise.all([
    readTable(base, key, 'sirh_employees', 'id_collaborateur'),
    readTable(base, key, 'sirh_employee_private_data', 'id_collaborateur'),
    readTable(base, key, 'sirh_employment_details', 'id_collaborateur'),
    readTable(base, key, 'sirh_employee_compensation', 'id_collaborateur'),
    readTable(base, key, 'sirh_employee_work_conditions', 'id_collaborateur'),
    readTable(base, key, 'sirh_leave_balance_snapshots', 'id_collaborateur'),
    readTable(base, key, 'sirh_services', 'service_code'),
    readTable(base, key, 'sirh_directions', 'direction_code'),
    readTable(base, key, 'sirh_establishments', 'establishment_code'),
    readTable(base, key, 'sirh_legal_entities', 'entity_code'),
    readTable(base, key, 'sirh_teams', 'team_code')
  ]);
  const { headers, rows, visualById } = supabaseRowsToRoster({
    employees, private: privateRows, employment, compensation, work, balances, services, directions, establishments, entities, teams
  }, { warn });
  const roster = buildRoster({ headers, rows, visualById, tolerant: true, warn });
  // Photos déposées sur Vercel (espace « photos », index tenu par ged-api.mjs).
  const photos = await readPhotoIndex(base, key);
  for (const person of roster.collaborateurs) if (photos[person.id]) Object.assign(person, { photo: photos[person.id].photo, photoMime: photos[person.id].photoMime });
  // Profils anonymisés (RGPD) : SORTI dans la base, « Anonymisé » dans l'application (voir supabase-roster-write.mjs).
  // Fiches archivées (nominatives, lecture seule), durées de conservation et trace des suppressions : même espace « rgpd ».
  const [anonymized, archived, conservation, suppressions] = await Promise.all(['anonymises', 'archives', 'conservation', 'suppressions']
    .map(record => readAppRecordValue(base, key, 'rgpd', record)));
  for (const person of roster.collaborateurs) {
    if (anonymized[person.id]) Object.assign(person, { statut_collaborateur: 'Anonymisé', ...anonymized[person.id] });
    else if (archived[person.id]) Object.assign(person, { statut_collaborateur: 'Archivé', compte_actif: 'Non', ...archived[person.id] });
  }
  roster.rgpd = { conservation: conservation || {}, suppressions: suppressions || {} };
  return withReferentials(roster, { employment, services, directions, establishments, entities, teams });
}

/**
 * Référentiels de la page Administration lus dans Supabase (y compris les valeurs sans collaborateur,
 * pour qu'un service créé et encore vide ne disparaisse pas), et dates de période d'essai décidées
 * dans le suivi des échéances. Les 4 anciens services sans direction ni collaborateur restent masqués.
 */
export function withReferentials(roster, { employment = [], services = [], directions = [], establishments = [], entities = [], teams = [] }) {
  const used = new Set(roster.collaborateurs.map(person => person.code_service));
  roster.services = Object.fromEntries(services.filter(s => used.has(s.service_code) || s.code_direction)
    .map(s => [s.service_code, s.service_label || s.service_code]));
  roster.directions = Object.fromEntries(directions.map(d => [d.direction_code, d.direction_label || d.direction_code]));
  roster.serviceDirections = Object.fromEntries(services.filter(s => s.code_direction && Object.hasOwn(roster.services, s.service_code))
    .map(s => [s.service_code, s.code_direction]));
  roster.entitesJuridiques = Object.fromEntries(entities.map(e => [e.entity_code, e.entity_label || e.entity_code]));
  roster.etablissements = Object.fromEntries(establishments.map(e => [e.establishment_code,
    { label: e.establishment_label || e.establishment_code, adresse: e.address || '', code_postal: e.postal_code || '', ville: e.city || '' }]));
  roster.equipes = Object.fromEntries(teams.map(e => [e.team_code, { label: e.team_label || e.team_code, service: e.service_code || '' }]));
  const trial = new Map(employment.map(e => [e.id_collaborateur, e]));
  for (const person of roster.collaborateurs) {
    const e = trial.get(person.id) || {};
    person.date_fin_essai_renouvelee = e.date_fin_essai_renouvelee || null;
    person.date_confirmation_essai = e.date_confirmation_essai || null;
  }
  return roster;
}
