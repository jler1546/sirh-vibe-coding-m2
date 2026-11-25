import test from 'node:test';
import assert from 'node:assert/strict';
import { countWorkingDays, computeBalance, workingDaysWithin, validateLeaveRequest, STATUS, LEAVE_TYPE_MAP } from '../leave-rules.js';

test('GTA : jours ouvrés hors week-ends et jours fériés', () => {
  assert.equal(countWorkingDays('2026-12-24', '2026-12-31'), 5); // 25/12 férié, week-end exclu
  assert.equal(countWorkingDays('2026-11-09', '2026-11-13'), 4); // 11/11 férié
  assert.equal(countWorkingDays('2026-11-17', '2026-11-17', 'matin', 'matin'), 0.5);
  assert.equal(countWorkingDays('2026-11-14', '2026-11-15'), 0);
});

test('GTA : le solde du CSV diminue à la validation, les demandes en attente sont réservées', () => {
  const employee = { solde_cp: '17', solde_rtt: 3 };
  const requests = [
    { leave_type: 'CP', status: STATUS.VALIDATED, days: 2, start_date: '2026-11-17' },
    { leave_type: 'CP', status: STATUS.PENDING_MANAGER, days: 1, start_date: '2026-12-01' },
    { leave_type: 'CP', status: STATUS.REFUSED, days: 5, start_date: '2026-12-07' },
    { leave_type: 'RTT', status: STATUS.CANCELLED, days: 1, start_date: '2026-11-20' }
  ];
  const b = computeBalance(employee, requests, '2026-11-15');
  assert.deepEqual(b.cp, { initial: 17, used: 2, pending: 1, remaining: 15, available: 14 });
  assert.equal(b.rtt.remaining, 3);
  assert.equal(computeBalance({ solde_cp: '' }, [], '2026-11-15').cp.initial, 25);
});

test('GTA : jours d\'absence comptés dans le mois uniquement', () => {
  const r = { start_date: '2026-11-27', end_date: '2026-12-04', start_half: 'matin', end_half: 'apres-midi' };
  assert.equal(workingDaysWithin(r, '2026-11-01', '2026-11-30'), 2);
  assert.equal(workingDaysWithin(r, '2026-12-01', '2026-12-31'), 4);
});

test('GTA : types du cahier des charges et justificatif obligatoire pour la maladie', () => {
  for (const type of ['CP', 'RTT', 'MALADIE', 'SANS_SOLDE', 'AUTRE']) assert.ok(LEAVE_TYPE_MAP[type], type);
  assert.equal(LEAVE_TYPE_MAP.MALADIE.justificatif, 'obligatoire');
  const check = validateLeaveRequest({ leaveType: 'CP', startDate: '2026-11-20', endDate: '2026-11-18' });
  assert.equal(check.valid, false);
});

test('GTA : pas de demande dans le passé, sauf arrêt maladie déclaré sous 30 jours', () => {
  const base = { startHalf: 'matin', endHalf: 'apres-midi', today: '2026-11-16' };
  assert.equal(validateLeaveRequest({ ...base, leaveType: 'CP', startDate: '2026-11-13', endDate: '2026-11-13' }).valid, false);
  assert.equal(validateLeaveRequest({ ...base, leaveType: 'CP', startDate: '2026-11-16', endDate: '2026-11-16' }).valid, true);
  assert.equal(validateLeaveRequest({ ...base, leaveType: 'MALADIE', startDate: '2026-11-02', endDate: '2026-11-03' }).valid, true);
  assert.equal(validateLeaveRequest({ ...base, leaveType: 'MALADIE', startDate: '2026-10-01', endDate: '2026-10-02' }).valid, false);
});

test('GTA : les jours de CP recrédités pour arrêt maladie ne sont pas décomptés', () => {
  const b = computeBalance({ solde_cp: 17, solde_rtt: 0 }, [
    { leave_type: 'CP', status: STATUS.VALIDATED, days: 5, recredit_days: 2, start_date: '2026-11-16' },
    { leave_type: 'MALADIE', status: STATUS.RECORDED, days: 2, start_date: '2026-11-18' }
  ], '2026-11-16');
  assert.equal(b.cp.remaining, 14);
});

test('GTA : un congé de l\'historique déjà compté dans le solde de référence n\'est pas re-déduit', () => {
  const b = computeBalance({ solde_cp: 17, solde_rtt: 4 }, [
    { leave_type: 'CP', status: STATUS.VALIDATED, days: 10, start_date: '2026-07-06', balance_already_deducted: true },
    { leave_type: 'CP', status: STATUS.VALIDATED, days: 3, start_date: '2026-12-21' },
    { leave_type: 'RTT', status: STATUS.PENDING_MANAGER, days: 1, start_date: '2026-11-27' }
  ], '2026-11-15');
  assert.equal(b.cp.remaining, 14);
  assert.equal(b.rtt.available, 3);
});

test('GTA : compteur CP à une date — acquisition mensuelle et congés pris depuis la référence', async () => {
  const { balanceAt } = await import('../leave-rules.js');
  const emp = { solde_cp: 17, solde_rtt: 3, date_reference_soldes: '2026-10-31', type_contrat: 'CDI', date_entree: '2020-01-01' };
  const reqs = [
    { leave_type: 'CP', status: STATUS.VALIDATED, days: 5, start_date: '2026-12-21', end_date: '2026-12-28', start_half: 'matin', end_half: 'apres-midi' },
    { leave_type: 'CP', status: STATUS.VALIDATED, days: 10, start_date: '2026-07-06', end_date: '2026-07-17', start_half: 'matin', end_half: 'apres-midi', balance_already_deducted: true },
    { leave_type: 'RTT', status: STATUS.VALIDATED, days: 1, start_date: '2026-11-20', end_date: '2026-11-20', start_half: 'matin', end_half: 'apres-midi' }
  ];
  const nov = balanceAt(emp, reqs, '2026-11-16');
  assert.equal(nov.cp.balance, 17);
  assert.equal(nov.cp.upcoming, 5);
  const jan = balanceAt(emp, reqs, '2027-01-04');
  assert.equal(jan.cp.acquired, 4.17);            // fin novembre + fin décembre
  assert.equal(jan.cp.balance, 16.17);            // 17 + 4,17 − 5
  assert.equal(jan.rtt.balance, 2);
  const sept = balanceAt(emp, reqs, '2026-09-15'); // avant la référence : congés de juillet déjà pris
  assert.equal(sept.cp.balance, 12.83);           // 17 − acquisitions de fin septembre et fin octobre
});

test('GTA : manager absent (absence validée ou arrêt, hors télétravail) → validation RH seule possible', async () => {
  const { managerAbsenceOn } = await import('../leave-store.mjs');
  const reqs = [
    { employee_id: 'M', leave_type: 'TELETRAVAIL', status: STATUS.VALIDATED, start_date: '2026-11-18', end_date: '2026-11-18' },
    { employee_id: 'M', leave_type: 'CP', status: STATUS.PENDING_MANAGER, start_date: '2026-11-18', end_date: '2026-11-19' },
    { employee_id: 'M', leave_type: 'CP', status: STATUS.VALIDATED, start_date: '2026-11-23', end_date: '2026-11-27' },
    { employee_id: 'M', leave_type: 'MALADIE', status: STATUS.RECORDED, start_date: '2026-12-01', end_date: '2026-12-02' }
  ];
  assert.equal(managerAbsenceOn(reqs, 'M', '2026-11-18'), null);   // télétravail ou CP non validé : présent
  assert.deepEqual(managerAbsenceOn(reqs, 'M', '2026-11-25'), { start_date: '2026-11-23', end_date: '2026-11-27' });
  assert.ok(managerAbsenceOn(reqs, 'M', '2026-12-02'));            // arrêt maladie enregistré
  assert.equal(managerAbsenceOn(reqs, null, '2026-11-25'), null);  // sans manager
});

test('GTA : une demande commencée ne peut plus être annulée par le collaborateur', async () => {
  const { hasStarted } = await import('../leave-store.mjs');
  assert.equal(hasStarted({ start_date: '2026-11-20' }, '2026-11-22'), true);
  assert.equal(hasStarted({ start_date: '2026-11-22' }, '2026-11-22'), false); // le jour même : encore annulable
  assert.equal(hasStarted({ start_date: '2026-12-01' }, '2026-11-22'), false);
});
