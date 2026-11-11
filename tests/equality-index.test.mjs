import test from 'node:test';
import assert from 'node:assert/strict';
import { computeEqualityIndex, payGapPoints, cspOf } from '../equality-index.js';

const DATE = '2026-11-11';
let n = 0;
const person = (sexe, classification, salary, extra = {}) => ({
  id: String(++n), sexe, classification, salaire_brut_mensuel: salary, taux_temps_travail: 1,
  date_naissance: '1985-01-01', date_embauche: '2020-01-01', type_contrat: 'CDI', statut_collaborateur: 'Courant', ...extra
});
const team = (women, men, classification = 'ETAM', salaryW = 3000, salaryM = 3000) => [
  ...Array.from({ length: women }, () => person('Femme', classification, salaryW)),
  ...Array.from({ length: men }, () => person('Homme', classification, salaryM))
];

test('égalité : barème de l’écart de rémunération et correspondance des CSP', () => {
  assert.equal(payGapPoints(0), 40); assert.equal(payGapPoints(0.8), 39); assert.equal(payGapPoints(7.5), 31); assert.equal(payGapPoints(20.1), 0);
  assert.equal(cspOf('Cadre dirigeant'), 'C'); assert.equal(cspOf('ETAM'), 'T'); assert.equal(cspOf('Employé'), 'E'); assert.equal(cspOf(''), null);
});

test('égalité : seuil de pertinence de 5 % (non-cadres) et 2 % (cadres)', () => {
  const nonCadres = computeEqualityIndex(team(5, 5, 'ETAM', 2880, 3000), [], DATE); // écart 4 % < 5 %
  assert.equal(nonCadres.indicators[0].gap, 0); assert.equal(nonCadres.indicators[0].points, 40);
  const cadres = computeEqualityIndex(team(5, 5, 'Cadre', 4800, 5000), [], DATE); // écart 4 % - 2 % = 2 %
  assert.equal(cadres.indicators[0].gap, 2); assert.equal(cadres.indicators[0].favours, 'hommes'); assert.equal(cadres.indicators[0].points, 38);
});

test('égalité : effectif hors stagiaires, alternants, prestataires et présents moins de 6 mois', () => {
  const people = [...team(5, 5), person('Femme', 'ETAM', 3000, { type_contrat: 'Stage' }), person('Homme', 'ETAM', 3000, { type_contrat: 'Alternance' }), person('Homme', 'ETAM', 3000, { date_embauche: '2026-09-01' })];
  const report = computeEqualityIndex(people, [], DATE);
  assert.equal(report.size, 10); assert.equal(report.excluded.contract, 2); assert.equal(report.excluded.presence, 1); assert.equal(report.bracket, 'medium');
});

test('égalité : retour de congé maternité binaire et index non calculable sous 75 points', () => {
  const people = team(5, 5), mother = people[0].id, other = people[1].id;
  const events = [{ id: mother, type: 'RETOUR_MATERNITE', date: '2026-03-01' }, { id: mother, type: 'AUGMENTATION', date: '2026-04-01' }, { id: other, type: 'RETOUR_MATERNITE', date: '2026-05-01' }];
  const report = computeEqualityIndex(people, events, DATE);
  const maternity = report.indicators.find(i => i.key === 'maternity');
  assert.equal(maternity.points, 0); assert.deepEqual(maternity.missingIds, [other]);
  const tiny = computeEqualityIndex(team(2, 2), [], DATE);
  assert.equal(tiny.calculable, false); assert.equal(tiny.score, null);
});

test('égalité : 250 salariés et plus, augmentations et promotions par CSP et parité du top 10', () => {
  const people = [...team(70, 70, 'ETAM'), ...team(60, 60, 'Cadre', 5000, 5000)];
  people.slice(-10).forEach((p, i) => { p.salaire_brut_mensuel = 9000 + i; });
  const events = people.filter(p => p.sexe === 'Homme').map(p => ({ id: p.id, type: 'AUGMENTATION', date: '2026-06-01' }));
  const report = computeEqualityIndex(people, events, DATE);
  assert.equal(report.bracket, 'large');
  const raises = report.indicators.find(i => i.key === 'raises'), promotions = report.indicators.find(i => i.key === 'promotions'), top = report.indicators.find(i => i.key === 'top10');
  assert.equal(raises.max, 20); assert.equal(raises.gap, 100); assert.equal(raises.points, 0);
  assert.equal(promotions.max, 15); assert.equal(promotions.points, 15);
  assert.equal(top.women, 0); assert.equal(top.points, 0);
});
