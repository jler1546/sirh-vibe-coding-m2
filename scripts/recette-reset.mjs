// Réinitialise la base de RECETTE avant chaque campagne : vide les tables, puis recharge les données fictives
// versionnées du dépôt (fichier collaborateurs de démonstration, entretiens, congés, visites, référentiels).
//
// Garde-fous (le script refuse de s'exécuter sinon) :
//   - SYNAPSE_ENV=recette ;
//   - SYNAPSE_SUPABASE_URL pointe sur un projet Supabase qui n'est PAS la production (kkdsvdwwohynoraqkqez,
//     ou la liste SYNAPSE_PRODUCTION_SUPABASE_REFS) ;
//   - SYNAPSE_RECETTE_CONFIRM = la référence du projet de recette (sous-domaine de l'adresse Supabase) ;
//   - --apply pour écrire. Sans --apply : simulation, rien n'est modifié.
//
// Usage :
//   SYNAPSE_ENV=recette SYNAPSE_SUPABASE_URL=https://<ref>.supabase.co SYNAPSE_SUPABASE_SECRET_KEY=sb_secret_… \
//   SYNAPSE_RECETTE_CONFIRM=<ref> npm run recette:reset -- --apply
// Les documents de la GED (stockage de fichiers) ne sont pas rechargés : la recette part d'une GED vide.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { recetteConfigError, supabaseRef, productionSupabaseRefs } from '../recette-env.mjs';

const apply = process.argv.includes('--apply');
const root = fileURLToPath(new URL('../', import.meta.url));
const url = (process.env.SYNAPSE_SUPABASE_URL || '').trim().replace(/\/$/, '');
const key = (process.env.SYNAPSE_SUPABASE_SECRET_KEY || '').trim();
const ref = supabaseRef(url);

/** Contrôles avant toute écriture ; renvoie la liste des problèmes (vide si tout est en ordre). */
export function resetProblems(env = process.env) {
  const problems = [];
  const target = supabaseRef(env.SYNAPSE_SUPABASE_URL);
  if (String(env.SYNAPSE_ENV || '').trim().toLowerCase() !== 'recette') problems.push('SYNAPSE_ENV doit valoir « recette ».');
  if (!target) problems.push('SYNAPSE_SUPABASE_URL doit être l’adresse du projet Supabase de recette (https://<ref>.supabase.co).');
  else if (productionSupabaseRefs().includes(target) || recetteConfigError(env)) problems.push(`Refusé : ${target} est la base de PRODUCTION.`);
  if (target && env.SYNAPSE_RECETTE_CONFIRM !== target) problems.push(`Confirmez la base visée : SYNAPSE_RECETTE_CONFIRM=${target || '<ref>'}.`);
  if (!/^(sb_secret_|eyJ)/.test(String(env.SYNAPSE_SUPABASE_SECRET_KEY || ''))) problems.push('SYNAPSE_SUPABASE_SECRET_KEY (clé serveur du projet de recette) est absente.');
  return problems;
}

// Tables vidées, des plus dépendantes aux plus générales, avec une colonne toujours renseignée
// (l'API refuse une suppression sans filtre). L'organisation (sirh_organizations) est conservée.
export const PURGE = [
  ['entretien_notifications', 'id'], ['objectif_suivis', 'id'], ['entretien_objectifs', 'id'], ['entretien_competences', 'id'],
  ['potentiels', 'collaborateur_id'], ['entretiens', 'id'], ['campagnes', 'id'], ['referentiel_competences', 'libelle'], ['echelle_evaluation', 'libelle'],
  ['sirh_leave_events', 'id'], ['sirh_leave_requests', 'id'], ['sirh_leave_balance_snapshots', 'id_collaborateur'], ['sirh_medical_visits', 'id_collaborateur'],
  ['sirh_document_audit', 'id'], ['sirh_documents', 'doc_id'], ['sirh_positions', 'position_id'],
  ['sirh_employee_compensation', 'id_collaborateur'], ['sirh_employee_work_conditions', 'id_collaborateur'], ['sirh_employee_private_data', 'id_collaborateur'],
  ['sirh_employment_details', 'id_collaborateur'], ['sirh_employees', 'id_collaborateur'],
  ['sirh_teams', 'team_code'], ['sirh_services', 'service_code'], ['sirh_establishments', 'establishment_code'], ['sirh_directions', 'direction_code'], ['sirh_legal_entities', 'entity_code'],
  ['sirh_app_records', 'store'], ['sirh_audit_log', 'id'], ['sirh_auth_state', 'kind'],
];

async function purge(table, column) {
  const headers = { apikey: key, Prefer: 'return=minimal', ...(key.startsWith('eyJ') ? { Authorization: `Bearer ${key}` } : {}) };
  const response = await fetch(`${url}/rest/v1/${table}?${column}=not.is.null`, { method: 'DELETE', headers });
  if (!response.ok && response.status !== 404) throw new Error(`${table} : suppression refusée (HTTP ${response.status}) ${await response.text()}`);
}

function run(label, args) {
  console.log(`→ ${label}`);
  // Les scripts de chargement exigent leur propre confirmation : donnée ici, après les contrôles de recette.
  const result = spawnSync(process.execPath, args, { cwd: root, stdio: 'inherit', env: { ...process.env, SYNAPSE_SUPABASE_CONFIRM: 'Synapse360-dev' } });
  if (result.status !== 0) throw new Error(`${label} : échec (code ${result.status}).`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const problems = resetProblems();
  if (problems.length) { console.error('Réinitialisation de la recette refusée :\n- ' + problems.join('\n- ')); process.exit(1); }
  console.log(`Base de recette : ${ref}${apply ? '' : ' (simulation : ajoutez --apply pour écrire)'}`);
  if (!apply) {
    console.log(`Tables vidées : ${PURGE.map(([table]) => table).join(', ')}.`);
    console.log('Puis rechargées : data/adp-demo/collaborateurs.csv, entretiens, congés, visites, référentiels.');
    process.exit(0);
  }
  for (const [table, column] of PURGE) { await purge(table, column); console.log(`  vidée : ${table}`); }
  run('Collaborateurs de démonstration', ['scripts/import-supabase-core.mjs', 'data/adp-demo/collaborateurs.csv', '--apply']);
  run('Entretiens, congés, visites médicales', ['scripts/charger-donnees-supabase.mjs', '--apply']);
  console.log('Base de recette réinitialisée.');
}
