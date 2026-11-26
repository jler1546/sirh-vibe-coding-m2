// Suivi des échéances (lot 1) : le manager propose, la RH valide, refuse ou décide ; l'ancienneté se
// clôture directement ; périmètre, proxy, filtres « à traiter / traitées », journal et cloche.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { copyFile, mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { civilToday } from '../adp-rules.js';
import { addCalendarMonths } from '../alert-dates.js';
import { allowedActions, checkDecisionRequest, parseAlertKey, alertKey, stateOf, matchesEtat } from '../alert-decision-rules.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const today = civilToday();
const shift = (iso, days) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); };

test('règles : actions par rôle et par état, contrôles de la demande, clé d’alerte', () => {
  assert.deepEqual(allowedActions('MANAGER', 'finContrat', null), ['propose']);
  assert.deepEqual(allowedActions('MANAGER', 'anciennete', null), ['decide']);
  assert.deepEqual(allowedActions('MANAGER', 'finContrat', { status: 'validated' }), []);
  assert.deepEqual(allowedActions('RH_ADMIN', 'periodeEssai', { status: 'proposed' }), ['validate', 'reject', 'decide']);
  assert.deepEqual(allowedActions('RH_ADMIN', 'periodeEssai', { status: 'rejected' }), ['decide']);
  assert.deepEqual(allowedActions('COLLABORATEUR', 'finContrat', null), []);
  assert.equal(stateOf({ status: 'rejected' }), 'todo');
  assert.ok(matchesEtat(null, 'a-traiter') && !matchesEtat({ status: 'validated' }, 'a-traiter') && matchesEtat({ status: 'validated' }, 'traitees'));
  assert.equal(checkDecisionRequest({ role: 'MANAGER', type: 'finContrat', record: null, action: 'propose', decision: 'rompre' }).code, 400);
  assert.equal(checkDecisionRequest({ role: 'MANAGER', type: 'finContrat', record: null, action: 'propose', decision: 'renouveler' }), null);
  assert.equal(checkDecisionRequest({ role: 'RH_ADMIN', type: 'finContrat', record: { status: 'proposed' }, action: 'reject', comment: ' ' }).code, 400);
  assert.equal(checkDecisionRequest({ role: 'MANAGER', type: 'finContrat', record: null, action: 'decide', decision: 'cdi' }).code, 409);
  const key = alertKey({ salarieId: '7', type: 'periodeEssai', dateEcheance: '2026-12-01' });
  assert.deepEqual(parseAlertKey(key), { salarieId: '7', type: 'periodeEssai', dateEcheance: '2026-12-01' });
  assert.equal(parseAlertKey('7:autre:2026-12-01'), null);
  // Une date d'échéance modifiée donne une autre clé : l'ancienne décision ne s'applique plus.
  assert.notEqual(alertKey({ salarieId: '7', type: 'periodeEssai', dateEcheance: '2026-12-02' }), key);
});

const person = (id, extra) => ({ id: String(id), nom: `Nom${id}`, prenom: `Prenom${id}`, email: `p${id}@example.org`, role: 'COLLABORATEUR', date_embauche: '2018-01-15',
  date_naissance: '1990-01-01', statut_collaborateur: 'Courant', compte_actif: 'Oui', type_contrat: 'CDI', classification: 'Cadre', code_service: 'VENTE', ...extra });
const people = [
  person(5001, { role: 'RH_ADMIN', nom: 'Gestion', prenom: 'Alice' }),
  person(5002, { role: 'MANAGER', nom: 'Chef', prenom: 'Carla' }),
  person(5003, { role: 'MANAGER', nom: 'Autre', prenom: 'Denis' }),
  // Équipe de Carla : fin de CDD dans 10 jours, fin d'essai dans 12 jours, 5 ans d'ancienneté dans 20 jours.
  person(5010, { id_manager: '5002', type_contrat: 'CDD', date_embauche: shift(today, -200), date_fin_contrat: shift(today, 10) }),
  person(5011, { id_manager: '5002', type_contrat: 'CDI', classification: 'Employé', date_embauche: addCalendarMonths(shift(today, 12), -2) }),
  person(5012, { id_manager: '5002', date_embauche: addCalendarMonths(shift(today, 20), -60) }),
  // Équipe de Denis : hors du périmètre de Carla.
  person(5020, { id_manager: '5003', type_contrat: 'CDD', date_embauche: shift(today, -100), date_fin_contrat: shift(today, 8) }),
];

async function copyApp(prefix) {
  const dir = await mkdtemp(join(tmpdir(), prefix));
  for (const name of await readdir(root)) if (/\.(mjs|js|html|css)$/.test(name)) await copyFile(join(root, name), join(dir, name));
  await symlink(join(root, 'node_modules'), join(dir, 'node_modules'), 'dir');
  return dir;
}

test('suivi des échéances : proposer, refuser, valider, décider ; filtres, journal, cloche', async t => {
  const dir = await copyApp('synapse-decisions-');
  let server;
  t.after(async () => {
    if (server && server.exitCode === null) { const closed = new Promise(resolve => server.once('exit', resolve)); server.kill(); await closed; }
    await rm(dir, { recursive: true, force: true });
  });
  const storage = join(dir, 'data/.sandbox-demo/decisions');
  await mkdir(storage, { recursive: true });
  await writeFile(join(storage, '.core-roster.json'), JSON.stringify({ services: { VENTE: 'Ventes' }, directions: {}, collaborateurs: people }));
  const socket = createServer();
  await new Promise(resolve => socket.listen(0, '127.0.0.1', resolve));
  const { port } = socket.address();
  await new Promise(resolve => socket.close(resolve));
  server = spawn(process.execPath, ['server.mjs'], { cwd: dir, env: { ...process.env, SYNAPSE_PORT: String(port), SYNAPSE_SANDBOX_MODE: '1', SYNAPSE_SANDBOX_ID: 'decisions', SYNAPSE_GTA_SEED: '0' } });
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error('Le serveur ne démarre pas.')), 10000);
    server.once('exit', code => { clearTimeout(timer); reject(Error('Serveur arrêté : ' + code)); });
    server.stdout.once('data', () => { clearTimeout(timer); resolve(); });
  });
  const origin = 'http://127.0.0.1:' + port;
  const call = (path, cookie, body) => fetch(origin + path, { redirect: 'manual', headers: { ...(cookie && { cookie }), 'Content-Type': 'application/json' }, ...(body && { method: 'POST', body: JSON.stringify(body) }) });
  const json = async (path, cookie, body, status = 200) => { const res = await call(path, cookie, body); const data = await res.json(); assert.equal(res.status, status, path + ' ' + JSON.stringify(data)); return data; };
  const login = async role => (await call('/api/auth/demo', undefined, { role })).headers.get('set-cookie').split(';')[0];
  const rh = await login('RH_ADMIN'), manager = await login('MANAGER'), collaborator = await login('COLLABORATEUR');
  const decide = (cookie, body, status) => json('/api/core/alerts/decision', cookie, body, status);

  // Liste du manager : son équipe uniquement, chaque alerte porte sa clé et son état.
  const list = await json('/api/alertes', manager);
  assert.deepEqual([...list.finContrat, ...list.periodeEssai, ...list.anciennete].map(a => a.salarieId).sort(), ['5010', '5011', '5012']);
  const cdd = list.finContrat[0], essai = list.periodeEssai[0], seniority = list.anciennete[0];
  assert.equal(cdd.etat, 'todo'); assert.equal(cdd.decision, null);
  assert.equal(list.compteurs.parEtat.aTraiter, 3);
  const other = (await json('/api/alertes', rh)).finContrat.find(a => a.salarieId === '5020');

  // Droits : collaborateur refusé, échéance hors périmètre introuvable, décision directe interdite au manager.
  await decide(collaborator, { key: cdd.key, action: 'propose', decision: 'renouveler' }, 403);
  await decide(manager, { key: other.key, action: 'propose', decision: 'renouveler' }, 404);
  await decide(manager, { key: cdd.key, action: 'decide', decision: 'cdi' }, 409);
  await decide(manager, { key: cdd.key, action: 'propose', decision: 'rompre' }, 400);

  // Le manager propose ; la RH refuse (motif obligatoire) ; l'échéance revient « à décider ».
  const proposed = await decide(manager, { key: cdd.key, action: 'propose', decision: 'renouveler', comment: 'Accord du salarié' });
  assert.equal(proposed.decision.status, 'proposed'); assert.equal(proposed.decision.proposedBy.id, '5002');
  await decide(rh, { key: cdd.key, action: 'reject' }, 400);
  const rejected = await decide(rh, { key: cdd.key, action: 'reject', comment: 'Budget non reconduit' });
  assert.equal(rejected.decision.state, 'todo'); assert.equal(rejected.decision.reviewComment, 'Budget non reconduit');

  // Nouvelle proposition, validée par la RH : l'échéance est traitée et sort de la liste « à traiter ».
  await decide(manager, { key: cdd.key, action: 'propose', decision: 'terminer' });
  const validated = await decide(rh, { key: cdd.key, action: 'validate' });
  assert.equal(validated.decision.state, 'done'); assert.equal(validated.decision.decisionLabel, 'Laisser le contrat se terminer');
  await decide(manager, { key: cdd.key, action: 'propose', decision: 'cdi' }, 409);
  const pending = await json('/api/alertes?etat=a-traiter', manager);
  assert.ok(!pending.finContrat.some(a => a.key === cdd.key));
  assert.equal(pending.compteurs.parEtat.traitees, 1);
  assert.deepEqual((await json('/api/alertes?etat=traitees', manager)).finContrat.map(a => a.key), [cdd.key]);
  await json('/api/alertes?etat=inconnu', manager, undefined, 400);

  // Ancienneté : prise en compte directe par le manager ; fin d'essai décidée directement par la RH.
  assert.equal((await decide(manager, { key: seniority.key, action: 'decide', decision: 'pris-en-compte' })).decision.state, 'done');
  assert.equal((await decide(rh, { key: essai.key, action: 'decide', decision: 'confirmer' })).decision.state, 'done');

  // Accueil en tuiles : /api/core/alerts porte aussi la décision.
  const tiles = await json('/api/core/alerts', manager);
  assert.equal(tiles.alerts.find(a => a.key === cdd.key).decision.status, 'validated');

  // « En tant que » : refusé.
  assert.equal((await call('/api/auth/proxy/start', rh, { targetId: '5002' })).status, 200);
  await decide(rh, { key: other.key, action: 'decide', decision: 'renouveler' }, 403);
  assert.equal((await call('/api/auth/proxy/stop', rh, {})).status, 200);

  // Cloche du manager : plus aucune échéance de contrat à signaler, toutes sont traitées.
  const bell = await json('/api/notifications', manager);
  assert.ok(!bell.items.some(item => item.id === 'contrats' && !item.fictif));

  // Journal : propositions et décisions tracées, avec la personne concernée et la décision.
  const journal = (await readFile(join(storage, '.core-runtime/journal-modifications.jsonl'), 'utf8')).trim().split('\n').map(line => JSON.parse(line));
  const proposals = journal.filter(entry => entry.type === 'alert-decision-proposed');
  const reviews = journal.filter(entry => entry.type === 'alert-decision-reviewed');
  assert.equal(proposals.length, 2); assert.equal(reviews.length, 4);
  assert.equal(proposals[0].targetId, '5010'); assert.equal(proposals[0].actorId, '5002');
  assert.match(proposals[0].summary, /Fin de CDD ou de stage au .* · Renouveler le contrat \(proposée\) · « Accord du salarié »/);
  assert.ok(reviews.some(entry => /refusée/.test(entry.summary) && /Budget non reconduit/.test(entry.summary)));
  // La fiche du salarié n'est pas modifiée (lot 1).
  assert.deepEqual(JSON.parse(await readFile(join(storage, '.core-roster.json'), 'utf8')).collaborateurs.find(p => p.id === '5010').date_fin_contrat, shift(today, 10));
});
