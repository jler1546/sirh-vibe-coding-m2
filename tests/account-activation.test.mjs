import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createEmailVerificationChallenge,
  verifyEmailVerificationCode,
  issueTrustedDevice,
  isTrustedDevice,
  revokeTrustedDevice,
  trustedDeviceDurationMs,
} from '../identity-onboarding.mjs';

// Tests pour le module device-verification.mjs — primitives OTP et trusted device.
// Les appels réseau à Supabase (sendDeviceOtp) ne sont pas testés ici car ils
// nécessitent une connexion live. Les primitives sous-jacentes sont couvertes.

const secret = Buffer.alloc(32, 7);
const now = Date.UTC(2026, 10, 11, 12, 0, 0);

test('device-verification : un challenge OTP peut être créé et vérifié', () => {
  const { code, challenge } = createEmailVerificationChallenge({
    subjectId: 'EMP-001',
    email: 'alice@perso.fr',
    source: 'account_recovery',
    secret,
    now,
  });
  assert.match(code, /^\d{6}$/);
  assert.equal(challenge.subjectId, 'EMP-001');
  assert.equal(challenge.email, 'alice@perso.fr');

  // Mauvais code rejeté.
  const bad = verifyEmailVerificationCode({ challenge, code: '000000', secret, now: now + 100 });
  assert.equal(bad.status, 'invalid');

  // Bon code accepté.
  const good = verifyEmailVerificationCode({ challenge, code, secret, now: now + 200 });
  assert.equal(good.status, 'verified');
  assert.equal(good.challenge.usedAt, now + 200);

  // Code déjà utilisé rejeté.
  const reused = verifyEmailVerificationCode({ challenge: good.challenge, code, secret, now: now + 300 });
  assert.equal(reused.status, 'invalid');
});

test('device-verification : le code expire après 10 minutes', () => {
  const { code, challenge } = createEmailVerificationChallenge({
    subjectId: 'EMP-002',
    email: 'bob@perso.fr',
    source: 'account_recovery',
    secret,
    now,
  });
  const expired = verifyEmailVerificationCode({
    challenge, code, secret,
    now: now + 11 * 60 * 1000,
  });
  assert.equal(expired.status, 'invalid');
});

test("device-verification : confiance d'appareil selon le rôle", () => {
  const ctx = { userRequestedTrust: true, privateDevice: true, mfaVerified: true };
  assert.equal(trustedDeviceDurationMs({ ...ctx, role: 'COLLABORATEUR' }), 30 * 24 * 60 * 60 * 1000);
  assert.equal(trustedDeviceDurationMs({ ...ctx, role: 'MANAGER' }), 7 * 24 * 60 * 60 * 1000);
  assert.equal(trustedDeviceDurationMs({ ...ctx, role: 'RH_ADMIN' }), 0);
});

test("device-verification : émission et validation d'un jeton d'appareil de confiance", () => {
  const issued = issueTrustedDevice({
    subjectId: 'EMP-003',
    role: 'COLLABORATEUR',
    userRequestedTrust: true,
    privateDevice: true,
    mfaVerified: true,
    secret,
    now,
  });
  assert.ok(issued);
  assert.ok(issued.token.length > 30);
  assert.equal(
    isTrustedDevice({ subjectId: 'EMP-003', token: issued.token, record: issued.record, secret, now }),
    true
  );
  // Jeton incorrect rejeté.
  assert.equal(
    isTrustedDevice({ subjectId: 'EMP-003', token: 'faux-jeton', record: issued.record, secret, now }),
    false
  );
  // Sujet incorrect rejeté.
  assert.equal(
    isTrustedDevice({ subjectId: 'EMP-999', token: issued.token, record: issued.record, secret, now }),
    false
  );
  // Jeton révoqué rejeté.
  const revoked = revokeTrustedDevice(issued.record, now + 1000);
  assert.equal(
    isTrustedDevice({ subjectId: 'EMP-003', token: issued.token, record: revoked, secret, now: now + 2000 }),
    false
  );
});

test("device-verification : pas de confiance sans MFA, sans demande, ou sur appareil partagé", () => {
  assert.equal(issueTrustedDevice({
    subjectId: 'EMP-004', role: 'COLLABORATEUR',
    userRequestedTrust: true, privateDevice: true, mfaVerified: false, secret, now,
  }), null);
  assert.equal(issueTrustedDevice({
    subjectId: 'EMP-004', role: 'COLLABORATEUR',
    userRequestedTrust: false, privateDevice: true, mfaVerified: true, secret, now,
  }), null);
  assert.equal(issueTrustedDevice({
    subjectId: 'EMP-004', role: 'COLLABORATEUR',
    userRequestedTrust: true, privateDevice: false, mfaVerified: true, secret, now,
  }), null);
});
