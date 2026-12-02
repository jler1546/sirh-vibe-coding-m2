// Dossier collaborateur · Essai et suivi médical : visites historisées, période d'essai historisée,
// étapes automatiques du parcours d'arrivée et tâches RH avec raccourci vers la bonne rubrique.
// Stockage isolé : bac à sable dans un dossier temporaire, hors du projet (aucune donnée partagée touchée).
import test from 'node:test';
import assert from 'node:assert/strict';
import { rm } from 'node:fs/promises';

process.env.SYNAPSE_SANDBOX_MODE = '1';
process.env.SYNAPSE_SANDBOX_ID = `suivi-${process.pid}`;
process.env.SYNAPSE_SANDBOX_OUTSIDE_PROJECT = '1';
delete process.env.SYNAPSE_DATA_SOURCE;

const { storageDirectory } = await import('../core-data.mjs');
const medical = await import('../adp-medical.mjs');
const essai = await import('../adp-essai.mjs');
const { ONBOARDING_STEPS, suiviHref } = await import('../onboarding-checklist.mjs');
const { arrivalFollowItems } = await import('../notifications-api.mjs');
const { addCalendarMonths, civilToday } = await import('../alert-dates.js');

test.after(() => rm(storageDirectory, { recursive: true, force: true }));

const today = civilToday();
const shift = (iso, days) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); };
const person = (id, extra = {}) => ({ id, nom: 'NOM' + id, prenom: 'Test', intitule_poste: 'Poste', type_contrat: 'CDI', classification: 'Cadre', date_embauche: shift(today, -20), ...extra });

test('Visites : chaque saisie s’ajoute à l’historique (plus d’écrasement)', async () => {
  const a = person('A', { date_embauche: '2015-03-01' });
  assert.ok((await medical.saveVisit('A', { date: '2020-01-10', type: 'périodique' }, today, 'Nadia RH')).ok);
  assert.ok((await medical.saveVisit('A', { date: shift(today, -3), type: 'demande', commentaire: 'Convocation envoyée' }, today, 'Nadia RH')).ok);
  const history = await medical.visitHistory(a, today);
  assert.equal(history.length, 2);
  assert.deepEqual(history.map(v => v.type), ['demande', 'périodique'], 'la plus récente en premier');
  assert.equal(history[0].createdBy, 'Nadia RH');
  assert.equal(history[0].commentaire, 'Convocation envoyée');
  // La visite à la demande ne fait pas disparaître l'échéance périodique (dernière visite + 5 ans).
  const [row] = await medical.listVisits([a], today);
  assert.equal(row.type, 'demande');
  assert.equal(row.nextDate, addCalendarMonths('2020-01-10', 60));
  assert.equal(row.count, 2);
});

test('Visites : nouveaux types, contrôles, suppression d’une saisie erronée', async () => {
  for (const type of ['pre-reprise', 'mi-carriere', 'aptitude', 'intermediaire']) assert.ok(medical.VISIT_TYPE_LABELS[type]);
  assert.match((await medical.saveVisit('B', { date: shift(today, 1), type: 'embauche' }, today)).error, /au plus tard aujourd/);
  assert.match((await medical.saveVisit('B', { date: today, type: 'inconnu' }, today)).error, /type de visite/);
  assert.match((await medical.saveVisit('B', { date: today, type: 'embauche', commentaire: 'x'.repeat(301) }, today)).error, /300/);
  const saved = await medical.saveVisit('B', { date: today, type: 'reprise', nextDate: shift(today, 30) }, today);
  assert.equal((await medical.deleteVisit(saved.visit.id, new Set(['A']))).code, 404, 'hors périmètre');
  assert.ok((await medical.deleteVisit(saved.visit.id, new Set(['B']))).ok);
  assert.equal((await medical.visitHistory(person('B'), today)).length, 0);
});

test('Visites : l’ancien format (une ligne par salarié) et le référentiel restent lus', async () => {
  await medical.updateVisits(entries => [...entries, { empId: 'L', date: '2023-05-02', type: 'embauche', nextDate: '2028-05-02' }]);
  const [row] = await medical.listVisits([person('L')], today);
  assert.equal(row.nextDate, '2028-05-02');
  assert.equal((await medical.visitHistory(person('L'), today))[0].source, 'saisie');
  const legacy = person('R', { date_derniere_visite_medicale: '2022-02-01', type_visite_medicale: 'périodique' });
  const [fromCsv] = await medical.visitHistory(legacy, today);
  assert.equal(fromCsv.source, 'référentiel');
  assert.equal(fromCsv.nextDate, '2027-02-01');
  assert.equal((await medical.listVisits([legacy], today))[0].nextDate, '2027-02-01');
});

test('Période d’essai : situation calculée (classification, saisie, renouvellement, confirmation)', () => {
  const p = person('E', { date_embauche: '2026-01-05' });
  assert.equal(essai.trialSummary(p, [], '2026-02-01').end, '2026-05-05', 'Cadre : 4 mois');
  assert.equal(essai.trialSummary(p, [], '2026-02-01').status, 'en-cours');
  assert.equal(essai.trialSummary(p, [], '2026-06-01').status, 'terminee');
  const events = [{ empId: 'E', kind: 'debut', date: '2026-01-05', dateFin: '2026-04-05' }, { empId: 'E', kind: 'renouvellement', date: '2026-03-20', dateFin: '2026-07-05' }];
  const renewed = essai.trialSummary(p, events, '2026-04-01');
  assert.deepEqual([renewed.initialEnd, renewed.renewedEnd, renewed.status, renewed.renewals], ['2026-04-05', '2026-07-05', 'renouvelee', 1]);
  assert.equal(essai.trialSummary({ ...p, date_confirmation_essai: '2026-04-01' }, events, '2026-04-02').status, 'confirmee');
  assert.equal(essai.trialSummary(person('S', { type_contrat: 'Stage' })).status, 'sans-objet');
});

test('Période d’essai : contrôles des événements et champs de fiche mis à jour', () => {
  const p = person('E', { date_embauche: '2026-01-05' });
  const current = essai.trialSummary(p, [], '2026-02-01');
  assert.deepEqual(essai.checkTrialEvent(p, current, { kind: 'confirmation', date: '2026-02-01' }, '2026-02-01').fields, { date_confirmation_essai: '2026-02-01' });
  assert.equal(essai.checkTrialEvent(p, current, { kind: 'confirmation', date: '2026-03-01' }, '2026-02-01').code, 400, 'pas de confirmation future');
  assert.deepEqual(essai.checkTrialEvent(p, current, { kind: 'renouvellement', date: '2026-02-01', dateFin: '2026-08-05' }, '2026-02-01').fields, { date_fin_essai_renouvelee: '2026-08-05' });
  assert.match(essai.checkTrialEvent(p, current, { kind: 'renouvellement', date: '2026-02-01', dateFin: '2026-10-05' }, '2026-02-01').error, /maximum de 8 mois/);
  assert.match(essai.checkTrialEvent(p, current, { kind: 'debut', date: '2025-12-01', dateFin: '2026-03-01' }, '2026-02-01').error, /embauche/);
  assert.deepEqual(essai.checkTrialEvent(p, current, { kind: 'rupture', date: '2026-02-10' }, '2026-02-01').fields, { date_sortie: '2026-02-10', motif_sortie: 'Fin de période d’essai' });
  assert.equal(essai.checkTrialEvent(p, current, { kind: 'rupture', date: '2026-06-10' }, '2026-02-01').code, 400, 'après la fin de l’essai');
  const renewedOnce = essai.trialSummary({ ...p, date_fin_essai_renouvelee: '2026-07-05' }, [], '2026-02-01');
  assert.equal(essai.checkTrialEvent(p, renewedOnce, { kind: 'renouvellement', date: '2026-02-01', dateFin: '2026-08-05' }, '2026-02-01').code, 409, 'un seul renouvellement');
  const closed = essai.trialSummary({ ...p, date_confirmation_essai: '2026-02-01' }, [], '2026-02-02');
  assert.equal(essai.checkTrialEvent(p, closed, { kind: 'rupture', date: '2026-02-03' }, '2026-02-02').code, 409);
  assert.ok(essai.checkTrialEvent(p, closed, { kind: 'note', date: '2026-02-03', commentaire: 'RAS' }, '2026-02-02').event);
});

test('Période d’essai : l’événement n’est enregistré que si la fiche accepte la mise à jour', async () => {
  const p = person('F', { date_embauche: shift(today, -40) });
  const actor = { prenom: 'Nadia', nom: 'RH' };
  const refused = await essai.addTrialEvent({ actor, person: p, payload: { kind: 'confirmation', date: today }, applyFields: async () => { throw Object.assign(new Error('Fiche archivée'), { status: 409 }); } });
  assert.equal(refused.code, 409);
  assert.equal((await essai.listTrialEvents('F')).length, 0);
  let applied = null;
  const ok = await essai.addTrialEvent({ actor, person: p, payload: { kind: 'confirmation', date: today, commentaire: 'Bon démarrage' }, applyFields: async fields => { applied = fields; } });
  assert.ok(ok.success);
  assert.deepEqual(applied, { date_confirmation_essai: today });
  const [event] = await essai.listTrialEvents('F');
  assert.equal(event.createdBy, 'Nadia RH');
  assert.equal((await essai.deleteTrialEvent(event.id, new Set(['F']))).code, 409, 'une confirmation s’annule depuis l’historique de la fiche');
  assert.ok((await essai.trialFilledIds()).has('F'));
});

test('Parcours d’arrivée : visite médicale et période d’essai, cochées automatiquement', () => {
  const auto = ONBOARDING_STEPS.filter(step => step.auto);
  assert.deepEqual(auto.map(step => [step.key, step.anchor]), [['visite-medicale', 'medical'], ['periode-essai', 'essai']]);
  const href = suiviHref('E42', 'medical');
  assert.match(href, /^\/core-rh\.html\?/);
  const params = new URL(href, 'http://x').searchParams;
  assert.deepEqual([params.get('view'), params.get('employee'), params.get('section'), params.get('focus')], ['adp', 'E42', 'suivi', 'medical']);
});

test('Tâches RH : un raccourci par nouvel arrivant tant que la visite ou l’essai manquent', () => {
  const rh = { id: 'RH', role: 'RH_ADMIN' };
  const people = [
    person('N1'), // rien de renseigné
    person('N2'), // visite faite
    person('N3', { date_confirmation_essai: today }), // essai renseigné
    person('N4', { type_contrat: 'Stage' }), // sans objet
    person('OLD', { date_embauche: shift(today, -200) }), // arrivée ancienne
  ];
  const items = arrivalFollowItems(rh, people, [{ empId: 'N2', date: today }], [], {}, today);
  assert.deepEqual(items.map(item => item.id), ['arrivee-suivi-N1-11', 'arrivee-suivi-N2-01', 'arrivee-suivi-N3-10']);
  assert.match(items[0].title, /visite médicale et période d’essai à renseigner/);
  assert.equal(items[0].action, 'Renseigner');
  assert.equal(new URL(items[0].href, 'http://x').searchParams.get('focus'), 'medical');
  assert.equal(new URL(items[1].href, 'http://x').searchParams.get('focus'), 'essai');
  assert.equal(items[0].dueDate, shift(people[0].date_embauche, 14), 'la plus proche échéance (essai : 14 jours)');
  assert.deepEqual(arrivalFollowItems(rh, people, [], [{ empId: 'N1' }, { empId: 'N2' }, { empId: 'N3' }], {}, today).map(i => i.id), ['arrivee-suivi-N1-10', 'arrivee-suivi-N2-10', 'arrivee-suivi-N3-10']);
  assert.deepEqual(arrivalFollowItems({ id: 'M', role: 'MANAGER' }, people, [], [], {}, today), [], 'réservé au RH');
  assert.deepEqual(arrivalFollowItems(rh, people, [], [], { demo: true }, today), [], 'démo classique');
});
