import test from 'node:test';
import assert from 'node:assert/strict';
import { computeTurnover, computeAbsenteeism, workingDays, selectPeriodPopulation } from '../hr-rates.js';
import { selectAnalyticsPeople } from '../adp-rules.js';

const person = (id, extra = {}) => ({ id, sexe: 'Femme', type_contrat: 'CDI', code_service: 'RH', date_embauche: '2020-01-01', taux_temps_travail: 1, statut_collaborateur: 'Courant', ...extra });

test('jours ouvrés : week-ends et jours fériés exclus', () => {
  assert.equal(workingDays('2026-05-04', '2026-05-08'), 4); // 8 mai férié
  assert.equal(workingDays('2026-04-06', '2026-04-06'), 0); // lundi de Pâques
  assert.equal(workingDays('2026-11-14', '2026-11-15'), 0);
});

test('turnover : ((entrées + sorties) / 2) / effectif moyen, prestataires exclus', () => {
  const people = [...Array.from({ length: 10 }, (_, i) => person('p' + i)),
    person('in', { date_embauche: '2026-03-01' }),
    person('out', { date_sortie: '2026-06-30', motif_sortie: 'Démission', statut_collaborateur: 'Ancien collaborateur' }),
    person('cdd', { type_contrat: 'CDD', date_fin_contrat: '2026-04-30' }),
    person('free', { type_contrat: 'Freelance', date_embauche: '2026-02-01' })];
  const report = computeTurnover(people, '2026-01-01', '2026-11-11');
  assert.equal(report.initial, 12); assert.equal(report.entrants, 1); assert.equal(report.leavers, 2); assert.equal(report.resignations, 1);
  assert.equal(report.final, 11); assert.equal(report.average, 11.5);
  assert.equal(report.turnover, 1.5 / 11.5 * 100); assert.equal(report.annualized, report.turnover * 365 / report.days);
  assert.equal(report.earlyLeavers, 0);
  assert.deepEqual(report.reasons.map(r => r.label).sort(), ['Démission', 'Fin de contrat']);
});

test('absentéisme : jours ouvrés d’absence au prorata de la quotité, motifs hors périmètre ignorés', () => {
  const people = [person('a'), person('b', { taux_temps_travail: 0.5 })];
  const absences = [{ id: 'a', reason: 'MALADIE', start: '2026-03-02', end: '2026-03-06' }, { id: 'b', reason: 'MALADIE', start: '2026-03-02', end: '2026-03-03' }, { id: 'a', reason: 'CP', start: '2026-03-09', end: '2026-03-13' }];
  const report = computeAbsenteeism(people, absences, '2026-03-01', '2026-03-31');
  assert.equal(report.expected, 22 * 1.5); assert.equal(report.absent, 5 + 1); assert.equal(report.stops, 2);
  assert.equal(report.rate, 6 / 33 * 100); assert.equal(report.frequency, 100);
});

test('filtres : sélection par sexe', () => {
  const people = [person('f'), person('h', { sexe: 'Homme' }), person('x', { sexe: null })];
  assert.deepEqual(selectAnalyticsPeople(people, { population: 'tous', sexe: ['homme'] }, '2026-11-11').map(p => p.id), ['h']);
  assert.deepEqual(selectAnalyticsPeople(people, { population: 'tous', sexe: ['femme', 'inconnu'] }, '2026-11-11').map(p => p.id), ['f', 'x']);
});

test('turnover : filtre par motif de départ, entrées toujours comptées', () => {
  const base = { sexe: 'Femme', type_contrat: 'CDI', code_service: 'RH', date_embauche: '2020-01-01', taux_temps_travail: 1, statut_collaborateur: 'Courant' };
  const people = [...Array.from({ length: 8 }, (_, i) => ({ ...base, id: 'p' + i })),
    { ...base, id: 'in', date_embauche: '2026-03-01' },
    { ...base, id: 'dem', date_sortie: '2026-06-30', motif_sortie: 'Démission' },
    { ...base, id: 'cdd', type_contrat: 'CDD', date_fin_contrat: '2026-04-30' }];
  const report = computeTurnover(people, '2026-01-01', '2026-11-11', {}, { reasons: ['Démission'] });
  assert.equal(report.leavers, 1); assert.equal(report.entrants, 1); assert.deepEqual(report.reasons.map(r => r.label), ['Démission']);
});

test('population sur la période, départs de moins d’un an, jours par salarié et coût', () => {
  const base = { sexe: 'Femme', type_contrat: 'CDI', code_service: 'RH', date_embauche: '2020-01-01', taux_temps_travail: 1, statut_collaborateur: 'Courant', salaire_brut_mensuel: 2167 };
  const people = [{ ...base, id: 'a' }, { ...base, id: 'old', date_sortie: '2025-06-30' }, { ...base, id: 'left', date_sortie: '2026-05-31' }, { ...base, id: 'new', date_embauche: '2026-01-15', date_sortie: '2026-09-30', motif_sortie: 'Démission' }];
  assert.deepEqual(selectPeriodPopulation(people, ['courants'], '2026-01-01', '2026-11-11').map(p => p.id), ['a', 'left', 'new']);
  assert.deepEqual(selectPeriodPopulation(people, ['anciens'], '2026-01-01', '2026-11-11').map(p => p.id), ['old', 'left', 'new']);
  assert.equal(computeTurnover(people, '2026-01-01', '2026-11-11').earlyLeavers, 1);
  const absences = computeAbsenteeism([{ ...base, id: 'a' }, { ...base, id: 'b', taux_temps_travail: 0.5, salaire_brut_mensuel: 1083.5 }],
    [{ id: 'a', reason: 'MALADIE', start: '2026-03-02', end: '2026-03-03' }, { id: 'b', reason: 'MALADIE', start: '2026-03-02', end: '2026-03-03' }], '2026-03-01', '2026-03-31');
  assert.equal(absences.daysPerEmployee, 1.5); assert.ok(Math.abs(absences.cost - 300) < 0.01);
});
