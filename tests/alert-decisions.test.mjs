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
import { allowedActions, checkDecisionRequest, parseAlertKey, alertKey, stateOf, matchesEtat, checkParams, effectsOf, decisionDeadline, probationNoticeDays, reminderLevel, renewalChecks, isLate } from '../alert-decision-rules.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const today = civilToday();
const shift = (iso, days) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); };

test('règles : actions par rôle et par état, contrôles de la demande, clé d’alerte', () => {
  assert.deepEqual(allowedActions('MANAGER', 'finContrat', null), ['propose']);
  // L'ancienneté est une information : aucune décision possible.
  assert.deepEqual(allowedActions('MANAGER', 'anciennete', null), []);
  assert.deepEqual(allowedActions('RH_ADMIN', 'anciennete', null), []);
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
  // Lot 2 : dates demandées et effets sur la fiche.
  const ctx = { dateEcheance: '2026-12-10', today: '2026-11-26' };
  assert.equal(checkParams('finContrat', 'renouveler', { newEnd: '2026-12-10' }, ctx).code, 400);
  assert.deepEqual(checkParams('finContrat', 'renouveler', { newEnd: '2027-03-31' }, ctx).params, { newEnd: '2027-03-31' });
  assert.equal(checkParams('periodeEssai', 'rompre', { exitDate: '2026-12-11' }, ctx).code, 400);
  assert.equal(checkParams('periodeEssai', 'rompre', { exitDate: '2026-11-25' }, ctx).code, 400);
  assert.deepEqual(checkParams('finContrat', 'cdi', {}, ctx).params, {});
  assert.deepEqual(effectsOf('finContrat', 'cdi', {}, ctx).fields, { type_contrat: 'CDI', date_fin_contrat: '' });
  assert.deepEqual(effectsOf('finContrat', 'terminer', {}, { ...ctx, typeContrat: 'Stage' }).exit, { date: '2026-12-10', motif: 'Fin de stage', kind: 'stage' });
  assert.deepEqual(effectsOf('periodeEssai', 'confirmer', {}, ctx).fields, { date_confirmation_essai: '2026-11-26' });
  // Lot 3 : prévenance (art. L1221-25), date limite, retard, relances, plafonds de renouvellement.
  assert.equal(probationNoticeDays('2026-12-01', '2026-12-05'), 1);
  assert.equal(probationNoticeDays('2026-11-01', '2026-11-20'), 2);
  assert.equal(probationNoticeDays('2026-10-01', '2026-12-01'), 14);
  assert.equal(probationNoticeDays('2026-06-01', '2026-12-01'), 30);
  assert.equal(decisionDeadline('periodeEssai', '2026-12-10', { dateEmbauche: '2026-10-10' }).decideBy, '2026-11-26');
  assert.equal(decisionDeadline('finContrat', '2026-12-10').decideBy, '2026-11-25');
  assert.equal(decisionDeadline('anciennete', '2026-12-10').decideBy, '2026-12-10');
  assert.ok(isLate(null, { decideBy: '2026-11-25' }, '2026-11-26') && !isLate({ status: 'validated' }, { decideBy: '2026-11-25' }, '2026-11-26'));
  assert.deepEqual([45, 30, 20, 15, 10, 7, 0].map(reminderLevel), [null, 30, 30, 15, 15, 7, 7]);
  assert.ok(renewalChecks('periodeEssai', '2027-03-01', { dateEmbauche: '2026-10-10', categorie: 'Employé' }).some(item => item.blocking && /4 mois/.test(item.text)));
  assert.ok(renewalChecks('periodeEssai', '2026-12-20', { dateEmbauche: '2026-10-10', categorie: 'Employé', renewals: 1 }).some(item => item.blocking && /une seule fois/.test(item.text)));
  assert.ok(renewalChecks('finContrat', '2028-01-01', { dateEmbauche: '2026-01-01', typeContrat: 'CDD', renewals: 2 }).every(item => !item.blocking));
  assert.equal(renewalChecks('finContrat', '2028-01-01', { dateEmbauche: '2026-01-01', typeContrat: 'CDD', renewals: 2 }).length, 2);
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
  // Lot 2 : CDD à renouveler, fin d'essai à rompre.
  person(5013, { id_manager: '5002', type_contrat: 'CDD', date_embauche: shift(today, -150), date_fin_contrat: shift(today, 25) }),
  person(5014, { id_manager: '5002', type_contrat: 'CDI', classification: 'Employé', date_embauche: addCalendarMonths(shift(today, 15), -2) }),
  // Équipe de Denis : hors du périmètre de Carla.
  person(5020, { id_manager: '5003', type_contrat: 'CDD', date_embauche: shift(today, -100), date_fin_contrat: shift(today, 8) }),
];

async function copyApp(prefix) {
  const dir = await mkdtemp(join(tmpdir(), prefix));
  for (const name of await readdir(root)) if (/\.(mjs|js|html|css)$/.test(name)) await copyFile(join(root, name), join(dir, name));
  await symlink(join(root, 'node_modules'), join(dir, 'node_modules'), 'dir');
  return dir;
}

test('suivi des échéances : proposer, refuser, valider, décider ; fiche, démarches de sortie, filtres, journal, cloche', async t => {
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
  assert.deepEqual([...list.finContrat, ...list.periodeEssai, ...list.anciennete].map(a => a.salarieId).sort(), ['5010', '5011', '5012', '5013', '5014']);
  const byId = (rows, id) => rows.find(a => a.salarieId === id);
  const cdd = byId(list.finContrat, '5010'), essai = byId(list.periodeEssai, '5011'), seniority = list.anciennete[0];
  const cdd2 = byId(list.finContrat, '5013'), essai2 = byId(list.periodeEssai, '5014');
  assert.equal(cdd.etat, 'todo'); assert.equal(cdd.decision, null);
  assert.equal(list.compteurs.parEtat.aTraiter, 4, 'l’ancienneté n’entre pas dans le suivi');
  // Lot 3 : date limite de décision et retard (CDD à J-10 : décider 15 jours avant ; essai de 2 mois : prévenance de 2 semaines).
  assert.equal(cdd.echeance.decideBy, shift(cdd.dateEcheance, -15)); assert.equal(cdd.retard, true);
  assert.equal(essai.echeance.noticeDays, 14); assert.equal(essai.retard, true);
  assert.equal(cdd2.retard, false); assert.equal(cdd2.echeance.reminder, 30);
  assert.deepEqual((await json('/api/alertes?etat=en-retard', manager)).finContrat.map(a => a.salarieId), ['5010']);
  assert.ok(list.compteurs.parEtat.enRetard >= 2);
  const bellOf = async cookie => (await json('/api/notifications', cookie)).items.filter(item => !item.fictif && String(item.id).startsWith('contrats'));
  const managerBell = await bellOf(manager);
  assert.ok(managerBell.some(item => item.kind === 'todo' && /échéances à décider, dont \d+ en retard/.test(item.title) && item.priority === 'late'));
  const roster = async () => JSON.parse(await readFile(join(storage, '.core-roster.json'), 'utf8')).collaborateurs;
  const fiche = async id => (await roster()).find(p => p.id === id);
  const other = (await json('/api/alertes', rh)).finContrat.find(a => a.salarieId === '5020');

  // Droits : collaborateur refusé, échéance hors périmètre introuvable, décision directe interdite au manager.
  await decide(collaborator, { key: cdd.key, action: 'propose', decision: 'renouveler' }, 403);
  await decide(manager, { key: other.key, action: 'propose', decision: 'renouveler' }, 404);
  await decide(manager, { key: cdd.key, action: 'decide', decision: 'cdi' }, 409);
  await decide(manager, { key: cdd.key, action: 'propose', decision: 'rompre' }, 400);

  // Le manager propose ; la RH refuse (motif obligatoire) ; l'échéance revient « à décider ».
  await decide(manager, { key: cdd.key, action: 'propose', decision: 'renouveler' }, 400);
  const proposed = await decide(manager, { key: cdd.key, action: 'propose', decision: 'renouveler', params: { newEnd: shift(today, 100) }, comment: 'Accord du salarié' });
  assert.equal(proposed.decision.status, 'proposed'); assert.equal(proposed.decision.proposedBy.id, '5002');
  assert.equal(proposed.decision.params.newEnd, shift(today, 100));
  // Lot 3 : la RH voit la proposition à valider dans la cloche.
  assert.ok((await bellOf(rh)).some(item => /proposition de manager à valider/.test(item.title)));
  // Une proposition ne modifie pas la fiche.
  assert.equal((await fiche('5010')).date_fin_contrat, shift(today, 10));
  await decide(rh, { key: cdd.key, action: 'reject' }, 400);
  const rejected = await decide(rh, { key: cdd.key, action: 'reject', comment: 'Budget non reconduit' });
  assert.equal(rejected.decision.state, 'todo'); assert.equal(rejected.decision.reviewComment, 'Budget non reconduit');
  // Lot 3 : le manager est informé du refus et du motif.
  assert.ok((await bellOf(manager)).some(item => item.kind === 'info' && /Proposition refusée par la RH/.test(item.title) && /Budget non reconduit/.test(item.detail)));

  // Nouvelle proposition, validée par la RH : l'échéance est traitée et sort de la liste « à traiter ».
  await decide(manager, { key: cdd.key, action: 'propose', decision: 'terminer' });
  const validated = await decide(rh, { key: cdd.key, action: 'validate' });
  assert.equal(validated.decision.state, 'done'); assert.equal(validated.decision.decisionLabel, 'Laisser le contrat se terminer');
  // Lot 2 : la fiche porte la sortie et les démarches de sortie sont ouvertes.
  assert.equal((await fiche('5010')).date_sortie, shift(today, 10)); assert.equal((await fiche('5010')).motif_sortie, 'Fin de contrat');
  assert.match(validated.decision.applied.label, /Sortie enregistrée le/);
  const offboarding = (await json('/api/offboarding/get', manager, { empId: '5010' })).offboarding;
  assert.equal(offboarding.kind, 'cdd'); assert.equal(offboarding.done, 0); assert.ok(offboarding.steps.some(step => step.key === 'indemnite'));
  await json('/api/offboarding/get', collaborator, { empId: '5010' }, 403);
  await json('/api/offboarding/check', manager, { empId: '5010', key: 'inconnue', done: true }, 400);
  assert.equal((await json('/api/offboarding/check', manager, { empId: '5010', key: 'materiel', done: true })).offboarding.done, 1);
  await decide(manager, { key: cdd.key, action: 'propose', decision: 'cdi' }, 409);
  const pending = await json('/api/alertes?etat=a-traiter', manager);
  assert.ok(!pending.finContrat.some(a => a.key === cdd.key));
  assert.equal(pending.compteurs.parEtat.traitees, 1);
  assert.deepEqual((await json('/api/alertes?etat=traitees', manager)).finContrat.map(a => a.key), [cdd.key]);
  await json('/api/alertes?etat=inconnu', manager, undefined, 400);

  // Ancienneté : information sans suivi (aucune décision possible) ; fin d'essai décidée directement par la RH.
  await decide(manager, { key: seniority.key, action: 'decide', decision: 'pris-en-compte' }, 409);
  await decide(rh, { key: seniority.key, action: 'decide', decision: 'pris-en-compte' }, 409);
  assert.ok((await json('/api/alertes?etat=a-traiter', manager)).anciennete.some(a => a.key === seniority.key));
  assert.equal((await json('/api/alertes?etat=traitees', manager)).anciennete.length, 0);
  assert.equal((await decide(rh, { key: essai.key, action: 'decide', decision: 'confirmer' })).decision.state, 'done');
  assert.equal((await fiche('5011')).date_confirmation_essai, today);

  // Renouvellement de CDD validé : nouvelle date de fin ; l'ancienne échéance disparaît (la nouvelle est hors des 60 jours).
  await decide(manager, { key: cdd2.key, action: 'propose', decision: 'renouveler', params: { newEnd: shift(today, 120) } });
  await decide(rh, { key: cdd2.key, action: 'validate', params: { newEnd: shift(today, 150) } });
  assert.equal((await fiche('5013')).date_fin_contrat, shift(today, 150), 'la RH peut corriger la date en validant');
  assert.ok(!(await json('/api/alertes', manager)).finContrat.some(a => a.salarieId === '5013'));

  // Fin de période d'essai : dernier jour après la fin de l'essai refusé ; rupture enregistrée sinon.
  // Lot 3 : renouvellement d'essai au-delà du maximum (Employé : 4 mois au total) refusé.
  const tooLong = await decide(rh, { key: essai2.key, action: 'decide', decision: 'renouveler', params: { newEnd: addCalendarMonths((await fiche('5014')).date_embauche, 5) } }, 400);
  assert.match(tooLong.error, /maximum de 4 mois/);
  await decide(rh, { key: essai2.key, action: 'decide', decision: 'rompre', params: { exitDate: shift(today, 30) } }, 400);
  await decide(rh, { key: essai2.key, action: 'decide', decision: 'rompre', params: { exitDate: shift(today, 5) } });
  assert.equal((await fiche('5014')).date_sortie, shift(today, 5)); assert.equal((await fiche('5014')).motif_sortie, 'Fin de période d’essai');
  assert.equal((await json('/api/offboarding/get', rh, { empId: '5014' })).offboarding.kind, 'essai');

  // Accueil en tuiles : /api/core/alerts porte aussi la décision.
  const tiles = await json('/api/core/alerts', manager);
  assert.equal(tiles.alerts.find(a => a.key === cdd.key).decision.status, 'validated');

  // « En tant que » : mêmes droits que le profil choisi ; hors de son périmètre, l'échéance est introuvable.
  assert.equal((await call('/api/auth/proxy/start', rh, { targetId: '5002' })).status, 200);
  await decide(rh, { key: other.key, action: 'decide', decision: 'renouveler' }, 404);
  assert.equal((await call('/api/auth/proxy/stop', rh, {})).status, 200);

  // Cloche du manager : plus aucune échéance de contrat à signaler, toutes sont traitées.
  const bell = await json('/api/notifications', manager);
  assert.ok(!bell.items.some(item => String(item.id).startsWith('contrats') && item.kind === 'todo' && !item.fictif));

  // Journal : propositions et décisions tracées, avec la personne concernée et la décision.
  const journal = (await readFile(join(storage, '.core-runtime/journal-modifications.jsonl'), 'utf8')).trim().split('\n').map(line => JSON.parse(line));
  const proposals = journal.filter(entry => entry.type === 'alert-decision-proposed');
  const reviews = journal.filter(entry => entry.type === 'alert-decision-reviewed');
  assert.equal(proposals.length, 3); assert.equal(reviews.length, 5);
  assert.equal(proposals[0].targetId, '5010'); assert.equal(proposals[0].actorId, '5002');
  assert.match(proposals[0].summary, /Fin de CDD ou de stage au .* · Renouveler le contrat \(proposée\) · « Accord du salarié »/);
  assert.ok(reviews.some(entry => /refusée/.test(entry.summary) && /Budget non reconduit/.test(entry.summary)));
  // Lot 2 : la décision validée porte le détail « avant → après » des champs de la fiche.
  const exit = reviews.find(entry => entry.targetId === '5010' && /validée/.test(entry.summary));
  assert.ok(exit.changes.some(change => change.field === 'date_sortie' && change.after === shift(today, 10)));
  assert.match(exit.summary, /fiche : Sortie enregistrée/);
  assert.ok(journal.some(entry => entry.type === 'offboarding-step' && entry.targetId === '5010' && /Matériel et badge restitués : fait/.test(entry.summary)));
});
