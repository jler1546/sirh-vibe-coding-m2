import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EMAIL_COLLECTION_CHANNELS, EMAIL_VERIFICATION_TTL_MS,
  EMAIL_RESEND_COOLDOWN_MS, EMAIL_MAX_ATTEMPTS,
  normalizePersonalEmail, planPersonalEmailCollection,
  createEmailVerificationChallenge, verifyEmailVerificationCode,
  canResendEmailChallenge, trustedDeviceDurationMs,
  issueTrustedDevice, isTrustedDevice, revokeTrustedDevice,
} from '../identity-onboarding.mjs';

const secret = Buffer.alloc(32, 31);
const now = Date.UTC(2026, 10, 9, 10, 0, 0);
const valid = { subjectId: 'CAND-123', email: 'alice@example.org', source: 'candidate_portal', secret, now };

test('Collecte : distinguer adresse personnelle, source et autorisations', () => {
  assert.equal(Object.keys(EMAIL_COLLECTION_CHANNELS).length, 6);
  assert.equal(normalizePersonalEmail('  Alice@example.ORG '), 'alice@example.org');
  assert.throws(() => normalizePersonalEmail('alice@synapse360.fr'), /invalide/);
  assert.throws(() => normalizePersonalEmail('mauvais'), /invalide/);
  assert.throws(() => planPersonalEmailCollection({ channel: 'employee_self_service', actorRole: 'MANAGER', email: 'a@example.org' }), /non autorisé/);
  const candidate = planPersonalEmailCollection({ channel: 'candidate_portal', actorRole: 'CANDIDAT', email: 'alice@example.org' });
  assert.equal(candidate.queueVerification, true);
  assert.equal(candidate.canCreateEmployeeAccount, false);
  assert.equal(planPersonalEmailCollection({ channel: 'preboarding_form', actorRole: 'CANDIDAT', email: 'alice@example.org' }).queueVerification, false);
  assert.equal(planPersonalEmailCollection({ channel: 'preboarding_form', actorRole: 'CANDIDAT', email: 'alice@example.org', recordApproved: true }).queueVerification, true);
  const imported = planPersonalEmailCollection({ channel: 'bulk_import', actorRole: 'RH_ADMIN', email: 'a@example.org' });
  assert.equal(imported.queueVerification, false);
  assert.equal(imported.status, 'pending_manual_review');
  assert.equal(planPersonalEmailCollection({ channel: 'rh_manual', actorRole: 'RH_ADMIN', email: 'a@example.org' }).queueVerification, false);
});

test('OTP : durée de 10 minutes, code à usage unique, sans secret en clair dans le stockage', () => {
  const { code, challenge } = createEmailVerificationChallenge(valid);
  assert.match(code, /^\d{6}$/);
  assert.equal(challenge.expiresAt - challenge.createdAt, EMAIL_VERIFICATION_TTL_MS);
  assert.equal(challenge.resendAfter - challenge.createdAt, EMAIL_RESEND_COOLDOWN_MS);
  assert.equal(JSON.stringify(challenge).includes(code), false);
  assert.equal(canResendEmailChallenge({ challenge, now }), false);
  assert.equal(canResendEmailChallenge({ challenge, now: now + 60_000 }), true);
  const accepted = verifyEmailVerificationCode({ challenge, code, secret, now: now + 60_000 });
  assert.equal(accepted.status, 'verified');
  assert.equal(verifyEmailVerificationCode({ challenge: accepted.challenge, code, secret, now: now + 61_000 }).status, 'invalid');
  assert.equal(canResendEmailChallenge({ challenge: accepted.challenge, now: now + 61_000 }), false);
});

test('OTP : limite à cinq essais et rejet à expiration', () => {
  const { code, challenge } = createEmailVerificationChallenge(valid);
  let current = challenge;
  for (let i = 0; i < EMAIL_MAX_ATTEMPTS; i++) {
    const tried = verifyEmailVerificationCode({ challenge: current, code: 'mauvais', secret, now: now + 100 });
    current = tried.challenge;
    assert.equal(tried.status, i + 1 === EMAIL_MAX_ATTEMPTS ? 'locked' : 'invalid');
  }
  assert.equal(verifyEmailVerificationCode({ challenge: current, code, secret, now: now + 200 }).status, 'invalid');
  assert.equal(verifyEmailVerificationCode({ challenge, code, secret, now: now + EMAIL_VERIFICATION_TTL_MS }).status, 'invalid');
  assert.throws(() => createEmailVerificationChallenge({ ...valid, secret: Buffer.alloc(6) }), /32 octets/);
});

test('Appareil reconnu : uniquement sur demande après MFA, expiration et révocation', () => {
  const context = { subjectId: '1001', role: 'COLLABORATEUR', privateDevice: true, mfaVerified: true, userRequestedTrust: true, now, secret };
  assert.equal(trustedDeviceDurationMs(context), 30 * 24 * 60 * 60 * 1000);
  assert.equal(trustedDeviceDurationMs({ ...context, role: 'MANAGER' }), 7 * 24 * 60 * 60 * 1000);
  assert.equal(trustedDeviceDurationMs({ ...context, role: 'RH_ADMIN' }), 0);
  assert.equal(issueTrustedDevice({ ...context, mfaVerified: false }), null);
  assert.equal(issueTrustedDevice({ ...context, userRequestedTrust: false }), null);
  assert.equal(issueTrustedDevice({ ...context, privateDevice: false }), null);
  const issued = issueTrustedDevice(context);
  assert.ok(issued);
  assert.equal(issued.record.tokenDigest.length, 64);
  assert.equal(JSON.stringify(issued.record).includes(issued.token), false);
  assert.equal(isTrustedDevice({ ...context, token: issued.token, record: issued.record }), true);
  assert.equal(isTrustedDevice({ ...context, token: 'faux', record: issued.record }), false);
  assert.equal(isTrustedDevice({ ...context, subjectId: '1002', token: issued.token, record: issued.record }), false);
  assert.equal(isTrustedDevice({ ...context, token: issued.token, record: issued.record, now: issued.record.expiresAt }), false);
  assert.equal(isTrustedDevice({ ...context, token: issued.token, record: revokeTrustedDevice(issued.record, now + 1000) }), false);
});
