import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

// Première brique, sans endpoint ni envoi réel : contrôles métier réutilisables.
// Les vérifications d'identité, autorisations et écritures atomiques seront
// réalisées dans l'API lors de l'intégration ultérieure.
export const EMAIL_VERIFICATION_TTL_MS = 10 * 60 * 1000;
export const EMAIL_RESEND_COOLDOWN_MS = 60 * 1000;
export const EMAIL_MAX_ATTEMPTS = 5;
const DAY_MS = 24 * 60 * 60 * 1000;
const EMAIL_REGEXP = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;

export const EMAIL_COLLECTION_CHANNELS = Object.freeze({
  candidate_portal: Object.freeze({ actor: 'CANDIDAT', purpose: 'communication_recrutement', automaticVerification: true, grantsEmployeeAccount: false }),
  preboarding_form: Object.freeze({ actor: 'CANDIDAT', purpose: 'formalites_preembauche', automaticVerification: true, grantsEmployeeAccount: false }),
  rh_manual: Object.freeze({ actor: 'RH_ADMIN', purpose: 'preparation_dossier', automaticVerification: false, grantsEmployeeAccount: false }),
  employee_self_service: Object.freeze({ actor: 'COLLABORATEUR', purpose: 'contact_et_recuperation', automaticVerification: true, grantsEmployeeAccount: false }),
  bulk_import: Object.freeze({ actor: 'RH_ADMIN', purpose: 'migration_donnees', automaticVerification: false, grantsEmployeeAccount: false }),
  account_recovery: Object.freeze({ actor: 'COLLABORATEUR', purpose: 'recuperation_apres_controle', automaticVerification: false, grantsEmployeeAccount: false }),
});

export function normalizePersonalEmail(value) {
  if (typeof value !== 'string') throw new TypeError('Une adresse e-mail est attendue.');
  const email = value.trim().toLowerCase();
  if (email.length > 254 || !EMAIL_REGEXP.test(email) || email.endsWith('@synapse360.fr')) {
    throw new RangeError('Adresse e-mail personnelle invalide.');
  }
  return email;
}

// Ne déclenche aucun envoi ni aucune création de compte.
export function planPersonalEmailCollection({ channel, actorRole, email, recordApproved = false }) {
  const config = EMAIL_COLLECTION_CHANNELS[channel];
  if (!config || config.actor !== actorRole) throw new RangeError('Canal ou profil non autorisé.');
  return {
    email: normalizePersonalEmail(email),
    source: channel, purpose: config.purpose,
    status: config.automaticVerification ? 'pending_email_verification' : 'pending_manual_review',
    queueVerification: config.automaticVerification && (channel !== 'preboarding_form' || recordApproved),
    canCreateEmployeeAccount: false,
  };
}

function requireSecret(secret) {
  if (!Buffer.isBuffer(secret) || secret.length < 32) throw new TypeError('Une clé serveur secrète d’au moins 32 octets est nécessaire.');
}
function nowMs(now) {
  if (!Number.isSafeInteger(now) || now < 0) throw new RangeError('Horodatage invalide.');
  return now;
}
function digest(secret, payload) {
  return createHmac('sha256', secret).update(payload).digest('hex');
}
function equalHex(a, b) {
  if (!/^[0-9a-f]{64}$/.test(String(a)) || !/^[0-9a-f]{64}$/.test(String(b))) return false;
  return timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
}

// Retourne le code seulement pour un service d'envoi privé : ni navigateur
// ni journalisation. L'objet challenge seul peut être stocké côté serveur.
export function createEmailVerificationChallenge({ subjectId, email, source, secret, now = Date.now() }) {
  requireSecret(secret);
  nowMs(now);
  if (typeof subjectId !== 'string' || !/^[\w-]{1,80}$/.test(subjectId)) throw new RangeError('Identifiant invalide.');
  if (!Object.hasOwn(EMAIL_COLLECTION_CHANNELS, source)) throw new RangeError('Source inconnue.');
  const target = normalizePersonalEmail(email);
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  const id = randomBytes(16).toString('hex');
  return {
    code,
    challenge: {
      id, subjectId, email: target, source,
      codeDigest: digest(secret, id + ':' + subjectId + ':' + target + ':' + code),
      createdAt: now, expiresAt: now + EMAIL_VERIFICATION_TTL_MS,
      resendAfter: now + EMAIL_RESEND_COOLDOWN_MS,
      attempts: 0, usedAt: null,
    },
  };
}

// Persister chaque résultat atomiquement afin d'éviter les validations multiples.
export function verifyEmailVerificationCode({ challenge, code, secret, now = Date.now() }) {
  requireSecret(secret);
  nowMs(now);
  if (!challenge || typeof challenge !== 'object') return { status: 'invalid', challenge };
  if (challenge.usedAt !== null || now >= challenge.expiresAt || challenge.attempts >= EMAIL_MAX_ATTEMPTS) {
    return { status: 'invalid', challenge };
  }
  const proposed = typeof code === 'string' && /^\d{6}$/.test(code)
    ? digest(secret, challenge.id + ':' + challenge.subjectId + ':' + challenge.email + ':' + code)
    : digest(secret, 'format-invalide');
  const attempts = challenge.attempts + 1;
  if (!equalHex(challenge.codeDigest, proposed)) {
    return { status: attempts >= EMAIL_MAX_ATTEMPTS ? 'locked' : 'invalid', challenge: { ...challenge, attempts } };
  }
  return { status: 'verified', challenge: { ...challenge, attempts, usedAt: now } };
}

export function canResendEmailChallenge({ challenge, now = Date.now() }) {
  nowMs(now);
  return Boolean(challenge && challenge.usedAt === null && now < challenge.expiresAt &&
    now >= challenge.resendAfter && challenge.attempts < EMAIL_MAX_ATTEMPTS);
}

// Politique de sécurité proposée, à arbitrer avec le groupe :
// collaborateur 30j, manager 7j, RH_ADMIN sans contournement MFA.
export function trustedDeviceDurationMs({ role, userRequestedTrust, privateDevice, mfaVerified }) {
  if (!userRequestedTrust || !privateDevice || !mfaVerified) return 0;
  if (role === 'COLLABORATEUR') return 30 * DAY_MS;
  if (role === 'MANAGER') return 7 * DAY_MS;
  return 0;
}

// Seul le HMAC du jeton est conservé côté serveur. Jeton brut exclusivement
// dans un cookie HttpOnly, Secure, SameSite après vérification MFA.
export function issueTrustedDevice({ subjectId, role, userRequestedTrust, privateDevice, mfaVerified, secret, now = Date.now() }) {
  requireSecret(secret);
  nowMs(now);
  if (typeof subjectId !== 'string' || !/^[\w-]{1,80}$/.test(subjectId)) throw new RangeError('Identifiant invalide.');
  const duration = trustedDeviceDurationMs({ role, userRequestedTrust, privateDevice, mfaVerified });
  if (!duration) return null;
  const token = randomBytes(32).toString('base64url');
  return {
    token,
    record: { subjectId, tokenDigest: digest(secret, token), issuedAt: now, expiresAt: now + duration, revokedAt: null },
  };
}

export function isTrustedDevice({ subjectId, token, record, secret, now = Date.now() }) {
  requireSecret(secret);
  nowMs(now);
  return Boolean(record && record.subjectId === subjectId && record.revokedAt === null &&
    now < record.expiresAt && typeof token === 'string' && token.length > 0 &&
    equalHex(record.tokenDigest, digest(secret, token)));
}

export function revokeTrustedDevice(record, now = Date.now()) {
  nowMs(now);
  return record && { ...record, revokedAt: now };
}
