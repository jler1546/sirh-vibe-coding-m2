// Vérification d'appareil au login : OTP unique + appareil de confiance.
//
// Un seul code par parcours : généré par createEmailVerificationChallenge,
// vérifié par verifyEmailVerificationCode. Aucun appel à /auth/v1/otp —
// l'envoi du code par e-mail doit être configuré séparément (voir .env).
//
// L'identité en attente (pendingDeviceAuth) est stockée côté serveur.
// Le navigateur ne reçoit que le pendingToken (opaque). L'adresse e-mail
// et le rôle sont lus depuis l'état serveur, jamais depuis le navigateur.
//
// La finalisation (completeDeviceLogin) exige otpVerified === true.
// Un appel direct avec le seul pendingToken ne peut pas ouvrir de session.
//
// IMPORTANT : les appareils de confiance sont stockés en mémoire serveur.
// Ils sont temporaires : toute redémarrage du serveur les efface. Tant que
// les jetons ne sont pas persistés (table dédiée ou cookie signé), la
// confiance d'appareil ne survit pas à un redémarrage.

import {
  createEmailVerificationChallenge,
  verifyEmailVerificationCode,
  canResendEmailChallenge,
  issueTrustedDevice,
  isTrustedDevice,
  trustedDeviceDurationMs,
  normalizePersonalEmail,
} from './identity-onboarding.mjs';

const SUPABASE_SECRET_KEY = process.env.SYNAPSE_SUPABASE_SECRET_KEY;

import { createHash } from 'node:crypto';
function otpSecret() {
  if (!SUPABASE_SECRET_KEY) throw new Error('SYNAPSE_SUPABASE_SECRET_KEY manquante.');
  return createHash('sha256').update(SUPABASE_SECRET_KEY).digest();
}

const trustedDeviceCookie = 'synapse_trusted_device';

// Authentifications en attente de vérification d'appareil.
// Map<pendingToken, { employee, auth, otpChallenge, otpVerified, expires, lastSentAt }>.
// L'accès à cette Map est réservé au module device-verification + core-auth.
const pendingDeviceAuth = new Map();

// Jetons d'appareils de confiance en mémoire : Map<tokenDigest, record>.
// TEMPORAIRE : perdus au redémarrage du serveur. Persistance non implémentée.
const trustedDevices = new Map();

const PENDING_LIFETIME_MS = 5 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;

/**
 * Crée une entrée d'authentification en attente de vérification d'appareil.
 * Appelée par core-auth.mjs après vérification du mot de passe.
 * Retourne le pendingToken (opaque pour le navigateur).
 */
export function createPendingDeviceAuth(employee, auth) {
  const now = Date.now();
  const token = createHash('sha256')
    .update(employee.id_collaborateur + ':' + auth.user.id + ':' + now + ':' + Math.random())
    .digest('hex');
  pendingDeviceAuth.set(token, {
    employee,
    auth,
    otpChallenge: null,
    otpVerified: false,
    expires: now + PENDING_LIFETIME_MS,
    lastSentAt: 0,
  });
  return token;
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
 */
export function hasValidTrustedDevice(req, employeeId) {
  const token = getTrustedDeviceToken(req);
  return checkTrustedDevice(employeeId, token);
}

/**
 * Envoie un OTP de vérification d'appareil.
 * L'adresse e-mail et le rôle sont lus depuis l'identité en attente côté serveur.
 * Le navigateur ne fournit que le pendingToken.
 *
 * Rate limiting : 60 secondes entre chaque envoi.
 *
 * Retourne { ok, code } ou { ok: false, code, error }.
 * Le champ `code` (6 chiffres) est retourné pour permettre l'envoi par le
 * serveur via un service e-mail. Il n'est JAMAIS envoyé au navigateur.
 */
export function sendDeviceOtp(pendingToken, { now = Date.now() } = {}) {
  const entry = pendingDeviceAuth.get(pendingToken);
  if (!entry || entry.expires <= now) {
    if (entry) pendingDeviceAuth.delete(pendingToken);
    return { ok: false, code: 404, error: 'Session expirée. Reconnectez-vous.' };
  }
  if (entry.otpVerified) {
    return { ok: false, code: 409, error: 'Code déjà vérifié.' };
  }
  if (now < entry.lastSentAt + RESEND_COOLDOWN_MS) {
    return { ok: false, code: 429, error: 'Veuillez attendre avant de demander un nouveau code.' };
  }

  const personalEmail = normalizePersonalEmail(entry.auth.personalEmail);
  const employeeId = entry.employee.id_collaborateur;

  const { code, challenge } = createEmailVerificationChallenge({
    subjectId: employeeId,
    email: personalEmail,
    source: 'account_recovery',
    secret: otpSecret(),
    now,
  });
  entry.otpChallenge = challenge;
  entry.lastSentAt = now;
  // TODO(envoi-e-mail) : envoyer `code` à `personalEmail` via un service e-mail
  // configuré (SMTP, Resend, etc.). Supabase Auth n'envoie pas de codes
  // personnalisés — son endpoint /auth/v1/otp envoie un magic link, pas un
  // code à 6 chiffres. L'envoi du code doit donc être géré hors Supabase Auth.
  // En développement, le code est journalisé côté serveur.
  console.info(JSON.stringify({ event: 'device-otp-sent', employeeId, email: personalEmail, at: new Date(now).toISOString() }));
  return { ok: true, code };
}

/**
 * Vérifie le code OTP de vérification d'appareil.
 * Le code vérifié est exactement celui généré par sendDeviceOtp (même challenge).
 * Si valide, marque l'authentification en attente comme otpVerified.
 *
 * Retourne { ok: true } ou { ok: false, code, error }.
 */
export function verifyDeviceOtp(pendingToken, userCode, { now = Date.now() } = {}) {
  const entry = pendingDeviceAuth.get(pendingToken);
  if (!entry || entry.expires <= now) {
    if (entry) pendingDeviceAuth.delete(pendingToken);
    return { ok: false, code: 404, error: 'Session expirée. Reconnectez-vous.' };
  }
  if (!entry.otpChallenge) {
    return { ok: false, code: 400, error: "Aucun code envoyé. Demandez un code d'abord." };
  }
  if (entry.otpVerified) {
    return { ok: false, code: 409, error: 'Code déjà vérifié.' };
  }

  const result = verifyEmailVerificationCode({
    challenge: entry.otpChallenge,
    code: userCode,
    secret: otpSecret(),
    now,
  });

  if (result.status === 'verified') {
    entry.otpVerified = true;
    entry.otpChallenge = result.challenge;
    return { ok: true };
  }

  entry.otpChallenge = result.challenge;
  return {
    ok: false,
    code: result.status === 'locked' ? 423 : 401,
    error: result.status === 'locked'
      ? 'Trop de tentatives. Reconnectez-vous.'
      : 'Code incorrect.',
  };
}

/**
 * Consomme l'authentification vérifiée : retourne les données si l'OTP a été
 * validé, sinon null. Supprime l'entrée après consommation.
 *
 * C'est le SEUL point d'accès aux données d'authentification pour
 * completeDeviceLogin. Un appel direct avec le pendingToken sans OTP validé
 * retourne toujours null.
 */
export function consumeVerifiedDeviceAuth(pendingToken, { now = Date.now() } = {}) {
  const entry = pendingDeviceAuth.get(pendingToken);
  if (!entry || entry.expires <= now) {
    if (entry) pendingDeviceAuth.delete(pendingToken);
    return null;
  }
  if (!entry.otpVerified) {
    return null;
  }
  pendingDeviceAuth.delete(pendingToken);
  return { employee: entry.employee, auth: entry.auth };
}

/**
 * Émet un jeton d'appareil de confiance après OTP validé.
 * Retourne { ok: true, cookie, maxAge } ou { ok: false, error }.
 */
export function trustCurrentDevice(pendingToken, { privateDevice, now = Date.now() } = {}) {
  const entry = pendingDeviceAuth.get(pendingToken);
  if (!entry || !entry.otpVerified) {
    return { ok: false, error: 'Vérification OTP requise.' };
  }

  const role = entry.auth.role || 'COLLABORATEUR';
  const issued = issueTrustedDevice({
    subjectId: entry.employee.id_collaborateur,
    role,
    userRequestedTrust: true,
    privateDevice: Boolean(privateDevice),
    mfaVerified: true,
    secret: otpSecret(),
    now,
  });
  if (!issued) return { ok: false, error: 'Confiance non autorisée pour ce rôle.' };

  trustedDevices.set(issued.record.tokenDigest, issued.record);
  const maxAge = Math.floor((issued.record.expiresAt - now) / 1000);
  return {
    ok: true,
    maxAge,
    cookie: `${trustedDeviceCookie}=${issued.token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}`,
  };
}

/**
 * Définit le cookie d'appareil de confiance sur la réponse.
 */
export function setTrustedDeviceCookie(res, cookie) {
  res.setHeader('Set-Cookie', cookie + (res.socket?.encrypted ? '; Secure' : ''));
}

/**
 * Nettoie une authentification en attente (annulation, expiration).
 */
export function clearPendingDeviceAuth(pendingToken) {
  pendingDeviceAuth.delete(pendingToken);
}

export { trustedDeviceDurationMs };
