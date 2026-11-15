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
