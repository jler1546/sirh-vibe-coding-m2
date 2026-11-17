import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addCalendarMonths, alertUrgency, buildAdpAnalytics, computeAlerts, filterVisits } from '../adp-rules.js';

test('ADP : période d’essai par famille et dates de calendrier', () => {
  const cases = [
    ['Employé', '2026-12-01'], ['Employé N3', '2026-12-01'],
    ['TAM', '2027-01-01'], ['TAM N1', '2027-01-01'], ['TAM N2', '2027-01-01'], ['TAM N3', '2027-01-01'],
    ['Cadre', '2027-01-01'], ['Cadre N2', '2027-01-01'], ['Cadre confirmé', '2027-01-01'], ['Cadre dirigeant', '2027-01-01'],
  ];
  for (const [classification, date] of cases) {
    const date_embauche = classification.startsWith('Cadre') ? '2026-09-01' : '2026-10-01';
    const alerts = computeAlerts([{ type_contrat: 'CDI', classification, date_embauche }], '2026-11-09');
    assert.equal(alerts.find(alert => alert.type.includes('essai'))?.date, date, classification);
  }
  assert.equal(addCalendarMonths('2026-12-31', 2), '2027-02-28');
  assert.equal(addCalendarMonths('2027-12-31', 2), '2028-02-29');
  assert.equal(addCalendarMonths('2027-02-15', 2), '2027-04-15');
  assert.equal(addCalendarMonths('2027-02-29', 2), null);
  assert.equal(computeAlerts([{ type_contrat: 'CDI', date_embauche: '2026-10-01' }], '2026-11-09')[0].type, 'Classification à vérifier');
});

test('ADP : une alerte de fin de contrat et couleurs aux bornes', () => {
  const today = '2026-11-09';
  for (const type_contrat of ['CDD', 'Stage']) {
    for (const [date, count, color] of [
      ['2027-01-09', 0], ['2027-01-08', 1, 'neutral'], ['2026-12-09', 1, 'green'],
      ['2026-12-08', 1, 'orange'], ['2026-11-24', 1, 'orange'], ['2026-11-23', 1, 'red'],
    ]) {
      const alerts = computeAlerts([{ type_contrat, date_fin_contrat: date }], today);
      assert.equal(alerts.length, count);
      if (count) assert.equal(alertUrgency(alerts[0].days), color);
    }
  }
});

test('ADP : âge exact à l’anniversaire et dénominateurs explicites', () => {
  const stats = buildAdpAnalytics([
    { date_naissance: '2001-11-09', date_embauche: '2021-11-09', classification: 'TAM N2', code_service: 'IT', type_contrat: 'CDI' },
    { date_naissance: '2001-11-10', date_embauche: '2026-11-09', classification: 'Employé N1', code_service: 'RH', type_contrat: 'CDD' },
    { date_naissance: null, date_embauche: null, code_service: 'IT', type_contrat: 'Freelance' },
  ], { IT: 'Informatique' }, '2026-11-09');
  assert.deepEqual(stats.ageBands, [['20–24 ans', 1], ['25–29 ans', 1]]);
  assert.equal(stats.unknownAge, 1);
  assert.equal(stats.precariousRate, 100 / 3);
  assert.deepEqual(stats.departments, [['Informatique', 2], ['RH', 1]]);
  assert.deepEqual(stats.tenureByClassification.map(([label]) => label), ['Employé N1', 'Non applicable', 'TAM N2']);
});

test('ADP : le filtre des visites est commun à l’écran et au CSV', () => {
  const rows = [
    { empId: '1', prenom: 'Élodie', nom: 'Exemple', status: 'upcoming' },
    { empId: '2', prenom: 'Camille', nom: 'Exemple', status: 'overdue' },
  ];
  assert.deepEqual(filterVisits(rows, 'upcoming', 'elodie'), [rows[0]]);
  assert.deepEqual(filterVisits(rows, 'overdue', '2'), [rows[1]]);
});

