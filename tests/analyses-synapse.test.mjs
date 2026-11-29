// Nouveautés à tester et Analyses Synapse : activation par compte, avis, garde-fous de l'agent,
// règle des 5 personnes, plans refusés, mode démonstration, traces au journal (sans résultats).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { copyFile, mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const SERVICES = { COMPTA: 'Finance', VENTE: 'Ventes', PAIE: 'Paie' };
// 14 fiches : 7 en Finance, 5 en Ventes, 2 en Paie (groupe trop petit, toujours masqué).
const person = (id, extra) => ({ id: String(id), nom: `Nom${id}`, prenom: `Prenom${id}`, email: `p${id}@example.org`, role: 'COLLABORATEUR', date_embauche: '2020-01-01',
  date_naissance: '1990-01-01', statut_collaborateur: 'Courant', compte_actif: 'Oui', type_contrat: 'CDI', taux_temps_travail: '1', salaire_brut_mensuel: 3000 + id, ...extra });
const people = [
  person(4812, { role: 'RH_ADMIN', nom: 'Gestion', prenom: 'Alice', code_service: 'COMPTA', sexe: 'Femme' }),
  person(4813, { role: 'RH_ADMIN', nom: 'Second', prenom: 'Bruno', code_service: 'COMPTA', sexe: 'Homme' }),
  person(4820, { role: 'MANAGER', nom: 'Chef', prenom: 'Carla', code_service: 'VENTE', sexe: 'Femme' }),
  ...[1, 2, 3, 4, 5].map(i => person(4900 + i, { code_service: 'COMPTA', id_manager: '4813', sexe: i % 2 ? 'Femme' : 'Homme' })),
  ...[1, 2, 3, 4].map(i => person(4950 + i, { code_service: 'VENTE', id_manager: '4820', sexe: i % 2 ? 'Femme' : 'Homme' })),
  person(4970, { code_service: 'PAIE', nom: 'Rare', prenom: 'Zoé', sexe: 'Femme' }),
  person(4971, { code_service: 'PAIE', sexe: 'Homme', date_sortie: '2026-03-31', statut_collaborateur: 'Ancien collaborateur', motif_sortie: 'Démission' }),
];

async function copyApp(prefix) {
  const dir = await mkdtemp(join(tmpdir(), prefix));
  for (const name of await readdir(root)) if (/\.(mjs|js|html|css)$/.test(name)) await copyFile(join(root, name), join(dir, name));
  await symlink(join(root, 'node_modules'), join(dir, 'node_modules'), 'dir');
  return dir;
}

test('Agent : question nominative refusée, plan invalide refusé, aucun nom envoyé à l’agent, groupes < 5 masqués', async t => {
  const dir = await copyApp('synapse-analyses-unit-');
  t.after(() => rm(dir, { recursive: true, force: true }));
  await mkdir(join(dir, 'data'), { recursive: true });
  const data = { services: SERVICES, directions: {}, collaborateurs: people };
  await writeFile(join(dir, 'data/.core-roster.json'), JSON.stringify(data));
  const agent = await import(pathToFileURL(join(dir, 'analytics-agent.mjs')));
  const lake = await import(pathToFileURL(join(dir, 'analytics-lake.mjs')));

  // Questions visant une personne : refusées avant tout appel à l'agent.
  let called = 0;
  const spy = async () => { called++; return '{}'; };
  for (const question of ['Pourquoi Zoé Rare est souvent absente ?', 'Salaire de Gestion par mois', 'Absences du matricule 4901'])
    assert.equal((await agent.analyze({ data, question, llm: spy })).refused, true, question);
  assert.equal(called, 0);
  assert.equal(agent.personalTarget('Turnover par service en 2026', people), false);

  // Plans invalides : table, axe ou mesure inconnus, écriture, trop d'axes.
  for (const plan of [{ dims: ['nom'], measures: ['effectif'] }, { dims: ['service'], measures: ['salaire_individuel'] }, { dims: ['service'], measures: ['effectif'], sql: 'DELETE' },
    { dims: ['service', 'mois', 'competence'], measures: ['effectif'] }, { dims: ['competence'], measures: ['turnover'] }])
    assert.ok(lake.validatePlan(plan).error, JSON.stringify(plan));

  // Faux agent : on enregistre tout ce qu'il reçoit (plan puis lecture).
  const inputs = [];
  const fake = async ({ system, user }) => { inputs.push(user); return /plan d'analyse JSON/.test(system) ? JSON.stringify({ title: 'Salaire médian par service', dims: ['service'], measures: ['salaire_median', 'effectif'], view: 'bar' }) : 'Constat clair. Question de suite : Croiser avec le sexe.'; };
  const answer = await agent.analyze({ data, question: 'Salaire médian par service', llm: fake });
  assert.equal(answer.mode, 'agent');
  assert.equal(inputs.length, 2);
  const sent = inputs.join('\n');
  for (const p of people) for (const value of [p.nom, p.prenom, p.email, p.id]) assert.ok(!sent.includes(`"${value}"`) && !sent.includes(value + '@'), `fuite : ${value}`);
  assert.doesNotMatch(sent, /Nom49|Prenom49|Gestion|Alice|4812|3001/);
  const paie = answer.result.rows.find(r => r.keys.service === 'Paie');
  assert.equal(paie.masked, true);
  assert.equal(paie.values.salaire_median, null);
  assert.equal(answer.reading.followUp, 'Croiser avec le sexe.');
  assert.match(answer.journalSummary, /tables : collaborateurs/);
  assert.doesNotMatch(answer.journalSummary, /\d{4} €|Paie : /);

  // Mode démonstration (pas d'agent) : les questions proposées ont toutes un plan valide et un résultat.
  for (const question of agent.SUGGESTIONS.map(s => s.question)) {
    const demo = await agent.analyze({ data, question });
    assert.equal(demo.ok, true, question + ' ' + demo.error);
    assert.equal(demo.mode, 'demo');
    assert.ok(demo.result.views.length >= 2);
  }
  assert.match((await agent.analyze({ data, question: 'Quelle est la météo ?' })).error, /mode démonstration/);
});

test('Nouveautés à tester et Analyses : accès, activation, avis, journal, export', async t => {
  const dir = await copyApp('synapse-analyses-');
  let server;
  t.after(async () => {
    if (server && server.exitCode === null) { const closed = new Promise(resolve => server.once('exit', resolve)); server.kill(); await closed; }
    await rm(dir, { recursive: true, force: true });
  });
  const storage = join(dir, 'data/.sandbox-demo/analyses');
  await mkdir(storage, { recursive: true });
  await writeFile(join(storage, '.core-roster.json'), JSON.stringify({ services: SERVICES, directions: {}, collaborateurs: people }));
  const socket = createServer();
  await new Promise(resolve => socket.listen(0, '127.0.0.1', resolve));
  const { port } = socket.address();
  await new Promise(resolve => socket.close(resolve));
  server = spawn(process.execPath, ['server.mjs'], { cwd: dir, env: { ...process.env, SYNAPSE_PORT: String(port), SYNAPSE_SANDBOX_MODE: '1', SYNAPSE_SANDBOX_ID: 'analyses', SYNAPSE_GTA_SEED: '0', SYNAPSE_ANALYSES_API_KEY: '' } });
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error('Le serveur ne démarre pas.')), 10000);
    server.once('exit', code => { clearTimeout(timer); reject(Error('Serveur arrêté : ' + code)); });
    server.stdout.once('data', () => { clearTimeout(timer); resolve(); });
  });
  const origin = 'http://127.0.0.1:' + port;
  const call = (path, cookie, body) => fetch(origin + path, { redirect: 'manual', headers: { ...(cookie && { cookie }), 'Content-Type': 'application/json' }, ...(body && { method: 'POST', body: JSON.stringify(body) }) });
  const login = async role => (await call('/api/auth/demo', undefined, { role })).headers.get('set-cookie').split(';')[0];
  const json = async (path, cookie, body, status = 200) => { const res = await call(path, cookie, body); const data = await res.json(); assert.equal(res.status, status, path + ' ' + JSON.stringify(data)); return data; };
  const rh = await login('RH_ADMIN'), manager = await login('MANAGER'), collaborator = await login('COLLABORATEUR');

  // Accès : RH seulement ; le manager et le collaborateur sont refusés.
  for (const cookie of [manager, collaborator]) {
    assert.equal((await call('/api/adp/preview', cookie)).status, 403);
    assert.equal((await call('/api/adp/analyses/suggestions', cookie)).status, 403);
    assert.equal((await call('/api/adp/analyses/ask', cookie, { question: 'Turnover par service' })).status, 403);
  }
  // Badge « Nouveau » tant que les nouveautés n'ont pas été vues.
  assert.equal((await json('/api/core/context', rh)).previewUnseen, 3);
  const list = await json('/api/adp/preview', rh);
  assert.deepEqual(list.features.map(f => [f.id, f.status, f.enabled]), [['analyses', 'beta', false], ['accueil-tuiles', 'beta', false], ['organigramme-anime', 'bientot', false]]);
  // Accueil en tuiles : désactivé par défaut, activé pour ce compte seulement depuis les nouveautés.
  assert.equal((await json('/api/core/context', rh)).previewHomeTiles, false);
  await json('/api/adp/preview', rh, { action: 'enable', id: 'accueil-tuiles' });
  assert.equal((await json('/api/core/context', rh)).previewHomeTiles, true);
  assert.equal((await json('/api/core/context', manager)).previewHomeTiles, false);
  await json('/api/adp/preview', rh, { action: 'disable', id: 'accueil-tuiles' });
  assert.equal((await json('/api/core/context', rh)).previewHomeTiles, false);
  // Nouveauté non activée : ses API sont refusées.
  assert.match((await json('/api/adp/analyses/ask', rh, { question: 'Turnover par service' }, 403)).error, /Activez/);
  await json('/api/adp/preview', rh, { action: 'enable', id: 'organigramme-anime' }, 409);
  await json('/api/adp/preview', rh, { action: 'enable', id: 'analyses' });
  await json('/api/adp/preview', rh, { action: 'notify', id: 'organigramme-anime' });
  await json('/api/adp/preview', rh, { action: 'seen' });
  assert.equal((await json('/api/core/context', rh)).previewUnseen, 0);
  // L'activation est propre au compte : un autre RH ne l'a pas.
  assert.equal(JSON.parse(await readFile(join(storage, '.core-runtime/preview-features.json'), 'utf8'))['4812'].enabled.analyses, true);
  // Avis : note obligatoire de 1 à 5.
  await json('/api/adp/preview/feedback', rh, { id: 'analyses', note: 7 }, 400);
  await json('/api/adp/preview/feedback', rh, { id: 'analyses', note: 5, comment: 'Très utile pour le comité' });
  assert.match(await readFile(join(storage, '.core-runtime/preview-feedback.jsonl'), 'utf8'), /"note":5/);

  // Analyses (mode démonstration, sans clé).
  const meta = await json('/api/adp/analyses/suggestions', rh);
  assert.equal(meta.mode, 'demo');
  assert.ok(meta.dictionary.tables.some(table => table.id === 'absences' && table.sensitivity === 'santé'));
  const answer = await json('/api/adp/analyses/ask', rh, { question: 'Turnover et effectif par service' });
  assert.equal(answer.result.rows.find(r => r.keys.service === 'Paie').masked, true);
  assert.ok(!JSON.stringify(answer).includes('Rare') && !JSON.stringify(answer).includes('4970'));
  await json('/api/adp/analyses/ask', rh, { question: 'Pourquoi Zoé Rare est partie ?' }, 422);
  await json('/api/adp/analyses/ask', rh, { plan: { dims: ['nom'], measures: ['effectif'] } }, 422);
  await json('/api/adp/analyses/export-log', rh, { question: 'Turnover et effectif par service', format: 'csv', rows: answer.result.rows.length });
  await json('/api/adp/analyses/export-log', rh, { question: 'x', format: 'xlsx', rows: 1 }, 400);
  const pinned = await json('/api/adp/analyses/pins', rh, { action: 'add', question: answer.question, plan: answer.result.plan, view: 'bar' });
  assert.equal(pinned.pins.length, 1);

  // « En tant que » : mêmes droits que le profil choisi (statuts relevés ci-dessous).
  assert.equal((await call('/api/auth/proxy/start', rh, { targetId: '4813' })).status, 200);
  // Nouveautés et Analyses restent accessibles (activation : celle du compte RH qui agit).
  assert.equal((await call('/api/adp/preview', rh)).status, 200);
  assert.equal((await call('/api/adp/analyses/ask', rh, { question: 'Turnover par service' })).status, 200);
  assert.equal((await call('/api/auth/proxy/stop', rh, {})).status, 200);

  // Journal : activation, avis, analyse et export tracés ; jamais les résultats ; « vu » non tracé.
  const journal = (await readFile(join(storage, '.core-runtime/journal-modifications.jsonl'), 'utf8')).trim().split('\n').map(line => JSON.parse(line));
  const types = journal.map(entry => entry.type);
  for (const key of ['preview-toggle', 'preview-feedback', 'analysis-run', 'analysis-export']) assert.ok(types.includes(key), key);
  assert.equal(journal.filter(entry => entry.type === 'preview-toggle').length, 4); // analyses, notify, accueil-tuiles activé puis désactivé
  const run = journal.find(entry => entry.type === 'analysis-run');
  assert.match(run.summary, /« Turnover et effectif par service » · tables : collaborateurs · \d+ groupes agrégés · démonstration/);
  assert.doesNotMatch(JSON.stringify(journal.filter(entry => entry.type.startsWith('analysis'))), /Rare|4970|%|"values"/);
  assert.match(journal.find(entry => entry.type === 'preview-feedback').summary, /Analyses Synapse · note 5\/5 · « Très utile/);
});
