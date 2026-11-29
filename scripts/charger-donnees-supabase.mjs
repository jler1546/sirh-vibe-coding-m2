// Phase 2 · Chargement des données existantes dans Supabase Synapse360-dev.
//
// Charge, à partir des fichiers versionnés du dépôt :
//   - Entretiens & performance : data/entretiens/02 à 10 (échelle, référentiel, campagnes, entretiens,
//     compétences évaluées, objectifs, suivis, potentiels, notifications) ;
//   - Temps & activités : gta/historique-absences.json (demandes, événements) et les soldes CP/RTT
//     au 31/10/2026 dans sirh_leave_balance_snapshots (décision D3) ;
//   - Administration du personnel : data/adp-demo/visites.csv (visites médicales).
// Le registre des positions n'est pas chargé : l'application le reconstruit elle-même, comme aujourd'hui.
//
// Sans --apply : simulation, aucune écriture, affiche les volumes.
// Avec --apply : exige SYNAPSE_SUPABASE_CONFIRM=Synapse360-dev et une clé serveur.
// Écritures en « ajout ou mise à jour » par identifiant : jamais de suppression, relance sans doublon.
// --sql : écrit les mêmes opérations en SQL sur la sortie standard (tests sur une base locale).
import { readFile } from 'node:fs/promises';
import { parseCSV } from '../import-api.mjs';

const apply = process.argv.includes('--apply');
const sqlMode = process.argv.includes('--sql');
if (apply && process.env.SYNAPSE_SUPABASE_CONFIRM !== 'Synapse360-dev') {
  throw new Error('Pour écrire, définissez SYNAPSE_SUPABASE_CONFIRM=Synapse360-dev et relancez avec --apply.');
}
const root = new URL('../', import.meta.url);
const BATCH = 500;

// ---------------------------------------------------------------- lecture des fichiers
async function csv(path) {
  const [headers, ...rows] = parseCSV(await readFile(new URL(path, root), 'utf8'));
  return rows.filter(row => row.some(value => String(value).trim() !== ''))
    .map(row => Object.fromEntries(headers.map((header, i) => [header, row[i] ?? ''])));
}
const empty = value => value === undefined || value === null || String(value).trim() === '';
const text = value => empty(value) ? null : String(value);
const int = value => empty(value) ? null : Number.parseInt(value, 10);
const bool = value => value === true || value === 'true';
// Toutes les lignes d'un envoi ont les mêmes clés (exigence de l'API Supabase).
const pick = (row, columns) => Object.fromEntries(columns.map(column => [column, row[column] ?? null]));

const steps = [];
const step = (label, table, conflict, rows, mode = 'merge') => steps.push({ label, table, conflict, rows, mode });

// ---------------------------------------------------------------- Entretiens & performance
const echelle = (await csv('data/entretiens/02_echelle_evaluation.csv'))
  .map(r => ({ libelle: r.libelle, valeur: int(r.valeur), colonne_9box: int(r.colonne_9box), description: text(r.description) }));
const referentiel = (await csv('data/entretiens/03_referentiel_competences.csv'))
  .map(r => ({ libelle: r.libelle, domaine: r.domaine, nb_collaborateurs: int(r.nb_collaborateurs) ?? 0, libelle_harmonise_propose: text(r.libelle_harmonise_propose) }));
const campagnes = (await csv('data/entretiens/04_campagnes.csv')).map(r => ({
  id: r.id, nom: r.nom, type: r.type, annee: int(r.annee), date_debut: r.date_debut, date_cloture: r.date_cloture,
  population_type: r.population_type, population_valeurs: text(r.population_valeurs), statut: r.statut,
  cree_par: r.cree_par, date_creation: text(r.date_creation), donnee_test: bool(r.donnee_test)
}));
const ENTRETIEN_COLUMNS = ['id', 'campagne_id', 'collaborateur_id', 'evaluateur_id', 'type', 'annee', 'statut', 'date_prevue',
  'date_entretien', 'bilan_manager', 'bilan_collaborateur', 'souhaits_evolution', 'evaluation_globale', 'commentaire_collaborateur',
  'approuve_par_collaborateur', 'finalise_par_manager', 'date_creation', 'date_soumission', 'date_approbation_collaborateur',
  'date_finalisation_manager', 'date_signature', 'document_pdf_ref', 'donnee_test'];
const entretiens = (await csv('data/entretiens/05_entretiens.csv')).map(r => {
  const row = Object.fromEntries(ENTRETIEN_COLUMNS.map(column => [column, text(r[column])]));
  return { ...row, annee: int(r.annee), approuve_par_collaborateur: bool(r.approuve_par_collaborateur),
    finalise_par_manager: bool(r.finalise_par_manager), donnee_test: bool(r.donnee_test) };
});
// La base vérifie qu'un entretien annuel « Soumis » ou « Signé » a 3 à 5 objectifs totalisant 100 %.
// Chaque envoi étant une transaction, ces entretiens sont d'abord ajoutés « En cours » (sans toucher
// à ceux déjà présents), puis passés à leur statut réel une fois leurs objectifs chargés.
const needsObjectives = e => e.type === 'Annuel' && ['Soumis', 'Signé'].includes(e.statut);
const entretiensProvisoires = entretiens.map(e => needsObjectives(e) ? { ...e, statut: 'En cours' } : e);
const competences = (await csv('data/entretiens/06_entretien_competences.csv')).map(r => ({
  id: r.id, entretien_id: r.entretien_id, ordre: int(r.ordre) ?? 0, competence: r.competence, note: int(r.note),
  commentaire_manager: text(r.commentaire_manager), commentaire_collaborateur: text(r.commentaire_collaborateur)
}));
const objectifs = (await csv('data/entretiens/07_entretien_objectifs.csv')).map(r => ({
  id: r.id, entretien_id: r.entretien_id, ordre: int(r.ordre) ?? 0, libelle: r.libelle, indicateur: text(r.indicateur),
  echeance: text(r.echeance), poids: int(r.poids), statut_suivi: r.statut_suivi || 'Non démarré',
  commentaire_suivi: text(r.commentaire_suivi), date_derniere_maj: text(r.date_derniere_maj)
}));
const suivis = (await csv('data/entretiens/08_objectif_suivis.csv')).map(r => ({
  id: r.id, objectif_id: r.objectif_id, ancien_statut: text(r.ancien_statut), nouveau_statut: r.nouveau_statut,
  commentaire: text(r.commentaire), auteur_id: r.auteur_id, auteur_role: r.auteur_role, date_maj: r.date_maj,
  donnee_test: bool(r.donnee_test)
}));
const potentiels = (await csv('data/entretiens/09_potentiels.csv')).map(r => ({
  collaborateur_id: r.collaborateur_id, potentiel: int(r.potentiel), defini_par: r.defini_par,
  date_evaluation: r.date_evaluation, commentaire: text(r.commentaire), donnee_test: bool(r.donnee_test)
}));
const notifications = (await csv('data/entretiens/10_entretien_notifications.csv')).map(r => ({
  id: r.id, type: r.type, destinataire_id: r.destinataire_id, entretien_id: text(r.entretien_id),
  campagne_id: text(r.campagne_id), message: r.message, created_at: r.created_at, lu_at: text(r.lu_at)
}));

step('Échelle d’évaluation', 'echelle_evaluation', 'libelle', echelle);
step('Référentiel de compétences', 'referentiel_competences', 'libelle', referentiel);
step('Campagnes', 'campagnes', 'id', campagnes);
step('Entretiens (ajout des nouveaux)', 'entretiens', 'id', entretiensProvisoires, 'ignore');
step('Compétences évaluées', 'entretien_competences', 'id', competences);
step('Objectifs', 'entretien_objectifs', 'id', objectifs);
step('Suivis d’objectifs', 'objectif_suivis', 'id', suivis);
step('Entretiens (statut réel)', 'entretiens', 'id', entretiens);
step('Potentiels', 'potentiels', 'collaborateur_id', potentiels);
step('Notifications d’entretien', 'entretien_notifications', 'id', notifications);

// ---------------------------------------------------------------- Temps & activités
const gta = JSON.parse(await readFile(new URL('gta/historique-absences.json', root), 'utf8'));
// Même lecture que leave-store.mjs : format « colonnes », champs vides retirés.
const seedRows = table => Array.isArray(table) ? table : table.rows.map(row =>
  Object.fromEntries(table.columns.map((column, i) => [column, row[i]]).filter(([, value]) => value !== null && value !== undefined)));
const demandes = seedRows(gta.requests).map(r => ({
  id: String(r.id), employee_id: String(r.employee_id), manager_id: text(r.manager_id), leave_type: r.leave_type,
  start_date: r.start_date, end_date: r.end_date, status: r.status, days: r.days ?? null,
  created_at: text(r.created_at), updated_at: text(r.updated_at), donnees: r
}));
const evenements = seedRows(gta.events).map(r => ({
  id: String(r.id), request_id: String(r.request_id), actor_id: text(r.actor_id), action: r.action,
  created_at: r.created_at, donnees: r
}));
const soldes = Object.entries(gta.soldes || {}).map(([id, s]) => ({
  id_collaborateur: id, date_reference_soldes: s.date_reference_soldes, solde_cp: s.solde_cp ?? null, solde_rtt: s.solde_rtt ?? null
}));
if (soldes.some(s => !s.date_reference_soldes)) throw new Error('Un solde GTA n’a pas de date de référence.');
step('Demandes d’absence', 'sirh_leave_requests', 'id', demandes);
step('Événements d’absence', 'sirh_leave_events', 'id', evenements);
step('Soldes CP et RTT', 'sirh_leave_balance_snapshots', 'id_collaborateur,date_reference_soldes', soldes);

// ---------------------------------------------------------------- Visites médicales (même lecture que la démo ADP)
const today = new Date().toISOString().slice(0, 10);
const visitTypes = { EMBAUCHE: 'embauche', PERIODIQUE: 'périodique', REPRISE: 'reprise' };
const isDate = value => /^\d{4}-\d{2}-\d{2}$/.test(String(value || ''));
const visites = (await csv('data/adp-demo/visites.csv'))
  .filter(r => isDate(r.date_derniere_visite) && r.date_derniere_visite <= today && Object.hasOwn(visitTypes, r.type_derniere_visite))
  .map(r => {
    const type = visitTypes[r.type_derniere_visite];
    const next = type !== 'périodique' && isDate(r.date_prochaine_echeance) && r.date_prochaine_echeance > r.date_derniere_visite
      ? r.date_prochaine_echeance : null;
    return { id_collaborateur: r.id_collaborateur, date_derniere_visite: r.date_derniere_visite, type_visite: type,
      date_prochaine_echeance: next, statut: text(r.statut) };
  });
step('Visites médicales', 'sirh_medical_visits', 'id_collaborateur', visites);

// ---------------------------------------------------------------- simulation, SQL de test ou écriture
const summary = Object.fromEntries(steps.filter(s => !s.label.includes('ajout des nouveaux')).map(s => [s.label.replace(' (statut réel)', ''), s.rows.length]));
if (sqlMode) {
  const quote = value => '$q$' + JSON.stringify(value) + '$q$';
  for (const { table, conflict, rows, mode } of steps) {
    for (let i = 0; i < rows.length; i += BATCH) {
      const columns = Object.keys(rows[0]);
      const list = columns.join(', ');
      const updates = columns.filter(c => !conflict.split(',').includes(c)).map(c => `${c} = excluded.${c}`).join(', ');
      const action = mode === 'ignore' || !updates ? 'do nothing' : `do update set ${updates}`;
      const batch = rows.slice(i, i + BATCH).map(row => pick(row, columns));
      console.log(`insert into public.${table} (${list}) select ${list} from jsonb_populate_recordset(null::public.${table}, ${quote(batch)}) on conflict (${conflict}) ${action};`);
    }
  }
  process.exit(0);
}
console.log(JSON.stringify({ mode: apply ? 'application' : 'simulation à blanc', volumes: summary }, null, 2));
if (!apply) {
  console.log('Aucune écriture effectuée. Ajoutez --apply après vérification pour charger.');
  process.exit(0);
}

const endpoint = process.env.SYNAPSE_SUPABASE_URL || process.env.SUPABASE_URL;
const key = process.env.SYNAPSE_SUPABASE_SECRET_KEY || process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!endpoint || !key || !/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(endpoint) || (!key.startsWith('sb_secret_') && !key.startsWith('eyJ'))) {
  throw new Error('URL Supabase ou clé secrète serveur absente/invalide.');
}
const baseUrl = endpoint.replace(/\/$/, '') + '/rest/v1';
const headers = { apikey: key, 'Content-Type': 'application/json' };
if (!key.startsWith('sb_secret_')) headers.Authorization = 'Bearer ' + key;

for (const { label, table, conflict, rows, mode } of steps) {
  for (let i = 0; i < rows.length; i += BATCH) {
    const columns = Object.keys(rows[0]);
    const url = new URL(baseUrl + '/' + table);
    url.searchParams.set('on_conflict', conflict);
    const response = await fetch(url, {
      method: 'POST',
      headers: { ...headers, Prefer: `resolution=${mode === 'ignore' ? 'ignore' : 'merge'}-duplicates,return=minimal` },
      body: JSON.stringify(rows.slice(i, i + BATCH).map(row => pick(row, columns)))
    });
    if (!response.ok) {
      const detail = (await response.text()).slice(0, 400);
      throw new Error(`Échec sur ${label} (${table}, lignes ${i + 1} à ${Math.min(i + BATCH, rows.length)}, HTTP ${response.status}) : ${detail}. `
        + 'Les étapes précédentes sont conservées ; une relance après correction ne crée pas de doublon.');
    }
  }
  console.log(`${label} : ${rows.length} ligne(s) envoyée(s).`);
}
console.log('Chargement terminé. Aucune donnée existante n’a été supprimée.');
