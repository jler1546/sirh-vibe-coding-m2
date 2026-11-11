// Vérification d'appareil au login : OTP + appareil de confiance.
// Réutilise les primitives OTP et trusted-device d'identity-onboarding.mjs.
// Aucune clé n'est exposée au navigateur.

import {
  createEmailVerificationChallenge,
  verifyEmailVerificationCode,
  canResendEmailChallenge,
  issueTrustedDevice,
  isTrustedDevice,
  trustedDeviceDurationMs,
} from './identity-onboarding.mjs';

const SUPABASE_SECRET_KEY = process.env.SYNAPSE_SUPABASE_SECRET_KEY;
const SUPABASE_URL = process.env.SYNAPSE_SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SUPABASE_PUBLISHABLE_KEY = process.env.SYNAPSE_SUPABASE_PUBLISHABLE_KEY || process.env.VITE_SUPABASE_ANON_KEY;

import { createHash } from 'node:crypto';
function otpSecret() {
  if (!SUPABASE_SECRET_KEY) throw new Error('SYNAPSE_SUPABASE_SECRET_KEY manquante.');
  return createHash('sha256').update(SUPABASE_SECRET_KEY).digest();
}

const trustedDeviceCookie = 'synapse_trusted_device';

// Challenges OTP de vérification d'appareil en mémoire : Map<challengeId, { challenge, employeeId, personalEmail, role }>.
const pendingDeviceChallenges = new Map();
// Jetons d'appareils de confiance en mémoire : Map<tokenDigest, record>.
const trustedDevices = new Map();

function publishableHeaders(json = false) {
  const headers = { apikey: SUPABASE_PUBLISHABLE_KEY, Authorization: 'Bearer ' + SUPABASE_PUBLISHABLE_KEY };
  if (json) headers['Content-Type'] = 'application/json';
  return headers;
}

/**
 * Extrait le jeton d'appareil de confiance depuis les cookies de la requête.
 */
export function getTrustedDeviceToken(req) {
  return req.headers.cookie?.match(
    new RegExp('(?:^|;\\s*)' + trustedDeviceCookie + '=([A-Za-z0-9_-]{40,})(?:;|$)')
  )?.[1];
}

/**
 * Vérifie si un appareil de confiance est valide pour un collaborateur donné.
 */
export function checkTrustedDevice(employeeId, token) {
  if (!token) return false;
  for (const record of trustedDevices.values()) {
    if (isTrustedDevice({ subjectId: employeeId, token, record, secret: otpSecret() })) {
      return true;
    }
  }
  return false;
}

/**
 * Détermine si un appareil de confiance est présent et valide pour l'employé.
 * Si oui, la vérification OTP peut être sautée.
 */
export function hasValidTrustedDevice(req, employeeId) {
  const token = getTrustedDeviceToken(req);
  return checkTrustedDevice(employeeId, token);
}

/**
 * Envoie un OTP de vérification d'appareil à l'adresse personnelle de l'employé.
 * Retourne { ok, challengeId } ou { ok: false, code }.
 */
export async function sendDeviceOtp(employeeId, personalEmail, role, { now = Date.now() } = {}) {
  const email = personalEmail.trim().toLowerCase();
  if (!email || !employeeId) return { ok: false, code: 400 };

  try {
    const response = await fetch(SUPABASE_URL.replace(/\/$/, '') + '/auth/v1/otp', {
      method: 'POST',
      headers: publishableHeaders(true),
      body: JSON.stringify({ email, create_user: false }),
    });
    if (!response.ok) return { ok: false, code: 503 };
  } catch {
    return { ok: false, code: 503 };
  }

  const { code, challenge } = createEmailVerificationChallenge({
    subjectId: employeeId,
    email,
    source: 'account_recovery',
    secret: otpSecret(),
    now,
  });
  pendingDeviceChallenges.set(challenge.id, { challenge, employeeId, personalEmail: email, role, code });
  return { ok: true, challengeId: challenge.id, code };
}

/**
 * Vérifie le code OTP de vérification d'appareil.
 * Retourne { ok: true, challengeId } ou { ok: false, code, attempts }.
 */
export function verifyDeviceOtp(challengeId, code, { now = Date.now() } = {}) {
  const entry = pendingDeviceChallenges.get(challengeId);
  if (!entry) return { ok: false, code: 404 };
  const result = verifyEmailVerificationCode({
    challenge: entry.challenge,
    code,
    secret: otpSecret(),
    now,
  });
  if (result.status === 'verified') {
    entry.challenge = result.challenge;
    return { ok: true, challengeId };
  }
  entry.challenge = result.challenge;
  return {
    ok: false,
    code: result.status === 'locked' ? 423 : 401,
    attempts: result.challenge.attempts,
  };
}

export function canResendDeviceOtp(challengeId, { now = Date.now() } = {}) {
  const entry = pendingDeviceChallenges.get(challengeId);
  if (!entry) return false;
  return canResendEmailChallenge({ challenge: entry.challenge, now });
}

/**
 * Récupère les informations du challenge vérifié.
 */
export function getVerifiedDeviceChallenge(challengeId) {
  const entry = pendingDeviceChallenges.get(challengeId);
  if (!entry || entry.challenge.usedAt === null) return null;
  return {
    employeeId: entry.employeeId,
    personalEmail: entry.personalEmail,
    role: entry.role,
  };
}

/**
 * Émet un jeton d'appareil de confiance et prépare le cookie à définir.
 * Retourne { ok: true, cookie } ou { ok: false } si la confiance n'est pas possible.
 */
export function trustCurrentDevice(challengeId, { privateDevice, now = Date.now() } = {}) {
  const entry = pendingDeviceChallenges.get(challengeId);
  if (!entry || entry.challenge.usedAt === null) return { ok: false };

  const issued = issueTrustedDevice({
    subjectId: entry.employeeId,
    role: entry.role,
    userRequestedTrust: true,
    privateDevice: Boolean(privateDevice),
    mfaVerified: true,
    secret: otpSecret(),
    now,
  });
  if (!issued) return { ok: false };

  trustedDevices.set(issued.record.tokenDigest, issued.record);
  const maxAge = Math.floor((issued.record.expiresAt - now) / 1000);
  return {
    ok: true,
    token: issued.token,
    maxAge,
    cookie: `${trustedDeviceCookie}=${issued.token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}`,
  };
}

export function clearDeviceChallenge(challengeId) {
  pendingDeviceChallenges.delete(challengeId);
}

/**
 * Définit le cookie d'appareil de confiance sur la réponse.
 */
export function setTrustedDeviceCookie(res, cookie) {
  res.setHeader('Set-Cookie', cookie + (res.socket?.encrypted ? '; Secure' : ''));
}

export { trustedDeviceDurationMs };
