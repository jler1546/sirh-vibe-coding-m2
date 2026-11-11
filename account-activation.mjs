// Parcours d'activation des comptes collaborateurs à partir des dossiers Supabase.
//
// Un seul code par parcours : généré par createEmailVerificationChallenge,
// vérifié par verifyEmailVerificationCode. L'activationToken (opaque) est
// stocké côté serveur et lie le parcours au bon collaborateur.
//
// Le navigateur ne reçoit jamais l'adresse e-mail ni l'identité du collaborateur
// depuis l'API : seul le nom/prénom/intitulé sont retournés à l'étape resolve
// pour confirmation visuelle. L'envoi et la vérification de l'OTP utilisent
// l'identité stockée côté serveur.
//
// Flux d'activation (le compte Auth n'existe pas encore) :
//   1. resolveEmployee(personalEmail) → vérifie dossier unique, actif, PRESENT.
//   2. startActivation(employee) → crée l'activationToken + génère l'OTP.
//   3. verifyActivationOtp(activationToken, code) → valide le code.
//   4. createAuthAccount(activationToken, password) → crée le compte via Admin API.
//
// IMPORTANT : l'envoi du code par e-mail doit être configuré dans le projet
// Supabase externe (SYNAPSE_SUPABASE_*), PAS dans le projet Bolt (VITE_SUPABASE_*).
// Voir les commentaires dans .env.

import {
  createEmailVerificationChallenge,
  verifyEmailVerificationCode,
  canResendEmailChallenge,
  normalizePersonalEmail,
} from './identity-onboarding.mjs';
import { findEmployeeByPersonalEmail, canEmployeeLogin } from './supabase-auth.mjs';
import { createHash, randomBytes } from 'node:crypto';

const SUPABASE_URL = process.env.SYNAPSE_SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SUPABASE_SECRET_KEY = process.env.SYNAPSE_SUPABASE_SECRET_KEY;
const SUPABASE_PUBLISHABLE_KEY = process.env.SYNAPSE_SUPABASE_PUBLISHABLE_KEY || process.env.VITE_SUPABASE_ANON_KEY;

function otpSecret() {
  if (!SUPABASE_SECRET_KEY) throw new Error('SYNAPSE_SUPABASE_SECRET_KEY manquante.');
  return createHash('sha256').update(SUPABASE_SECRET_KEY).digest();
}

const ACTIVATION_LIFETIME_MS = 10 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;

// Activations en attente : Map<activationToken, { employee, personalEmail, otpChallenge, otpVerified, expires, lastSentAt }>.
const pendingActivations = new Map();

function adminHeaders(json = false) {
  const headers = { apikey: SUPABASE_SECRET_KEY, Authorization: 'Bearer ' + SUPABASE_SECRET_KEY };
  if (json) headers['Content-Type'] = 'application/json';
  return headers;
}

/**
 * Étape 1 : résout l'unique dossier collaborateur actif correspondant à l'adresse
 * e-mail personnelle. Retourne { ok, employee } ou { ok: false, code }.
 */
export async function resolveEmployee(personalEmail) {
  let employee;
  try {
    employee = await findEmployeeByPersonalEmail(personalEmail);
  } catch {
    return { ok: false, code: 503 };
  }
  if (!employee) return { ok: false, code: 404 };
  if (employee.conflict) return { ok: false, code: 409 };
  if (!canEmployeeLogin(employee)) return { ok: false, code: 404 };
  return { ok: true, employee };
}

/**
 * Étape 2 : démarre l'activation. Crée un activationToken (opaque pour le
 * navigateur), génère l'OTP unique et le stocke côté serveur.
 *
 * Retourne { ok, activationToken } ou { ok: false, code, error }.
 * Le champ `code` (6 chiffres) est destiné au service d'envoi d'e-mails,
 * jamais au navigateur.
 */
export function startActivation(employee, { now = Date.now() } = {}) {
  const personalEmail = normalizePersonalEmail(
    employee.email_personnel || employee.personalEmail || ''
  );
  const employeeId = employee.id_collaborateur || employee.id;
  if (!employeeId) return { ok: false, code: 400, error: 'Dossier incomplet.' };

  const token = randomBytes(32).toString('hex');
  const { code, challenge } = createEmailVerificationChallenge({
    subjectId: employeeId,
    email: personalEmail,
    source: 'employee_self_service',
    secret: otpSecret(),
    now,
  });

  pendingActivations.set(token, {
    employee,
    personalEmail,
    otpChallenge: challenge,
    otpVerified: false,
    expires: now + ACTIVATION_LIFETIME_MS,
    lastSentAt: now,
  });

  // TODO(envoi-e-mail) : envoyer `code` à `personalEmail` via un service e-mail.
  // Supabase Auth n'envoie pas de codes personnalisés à 6 chiffres. L'envoi
  // doit être géré par un service externe (SMTP, Resend, etc.) configuré pour
  // le projet Supabase externe (SYNAPSE_SUPABASE_*).
  console.info(JSON.stringify({ event: 'activation-otp-sent', employeeId, email: personalEmail, at: new Date(now).toISOString() }));

  return { ok: true, activationToken: token, code };
}

/**
 * Renvoie le code OTP (respecte le cooldown).
 * Retourne { ok, code } ou { ok: false, code: httpCode, error }.
 */
export function resendActivationOtp(activationToken, { now = Date.now() } = {}) {
  const entry = pendingActivations.get(activationToken);
  if (!entry || entry.expires <= now) {
    if (entry) pendingActivations.delete(activationToken);
    return { ok: false, code: 404, error: 'Session expirée. Recommencez l\'activation.' };
  }
  if (entry.otpVerified) {
    return { ok: false, code: 409, error: 'Code déjà vérifié.' };
  }
  if (!canResendEmailChallenge({ challenge: entry.otpChallenge, now })) {
    return { ok: false, code: 429, error: 'Veuillez attendre avant de demander un nouveau code.' };
  }

  const { code, challenge } = createEmailVerificationChallenge({
    subjectId: entry.employee.id_collaborateur,
    email: entry.personalEmail,
    source: 'employee_self_service',
    secret: otpSecret(),
    now,
  });
  entry.otpChallenge = challenge;
  entry.lastSentAt = now;

  console.info(JSON.stringify({ event: 'activation-otp-resent', employeeId: entry.employee.id_collaborateur, at: new Date(now).toISOString() }));

  return { ok: true, code };
}

/**
 * Étape 3 : vérifie le code OTP saisi par l'utilisateur.
 * Le code vérifié est exactement celui généré par startActivation/resend (même challenge).
 * Si valide, marque l'activation comme otpVerified.
 *
 * Retourne { ok: true } ou { ok: false, code, error }.
 */
export function verifyActivationOtp(activationToken, userCode, { now = Date.now() } = {}) {
  const entry = pendingActivations.get(activationToken);
  if (!entry || entry.expires <= now) {
    if (entry) pendingActivations.delete(activationToken);
    return { ok: false, code: 404, error: 'Session expirée. Recommencez l\'activation.' };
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
      ? 'Trop de tentatives. Recommencez l\'activation.'
      : 'Code incorrect.',
  };
}

/**
 * Étape 4 : crée le compte Supabase Auth avec le mot de passe choisi.
 * Exige otpVerified === true. Consomme l'activationToken.
 * Utilise l'Admin API (clé secrète) côté serveur.
 *
 * Retourne { ok: true, userId } ou { ok: false, code, error }.
 */
export async function createAuthAccount(activationToken, password, { now = Date.now() } = {}) {
  const entry = pendingActivations.get(activationToken);
  if (!entry || entry.expires <= now) {
    if (entry) pendingActivations.delete(activationToken);
    return { ok: false, code: 403, error: 'Activation expirée. Recommencez.' };
  }
  if (!entry.otpVerified) {
    return { ok: false, code: 403, error: 'Vérification du code requise.' };
  }

  if (typeof password !== 'string' || password.length < 8 || password.length > 256) {
    return { ok: false, code: 400, error: 'Le mot de passe doit comporter entre 8 et 256 caractères.' };
  }

  const email = entry.personalEmail;
  pendingActivations.delete(activationToken);

  try {
    const response = await fetch(SUPABASE_URL.replace(/\/$/, '') + '/auth/v1/admin/users', {
      method: 'POST',
      headers: adminHeaders(true),
      body: JSON.stringify({
        email,
        password,
        email_confirm: true,
        user_metadata: { source: 'activation', activated_at: new Date(now).toISOString() },
      }),
    });

    if (response.status === 201 || response.status === 200) {
      const body = await response.json();
      return { ok: true, userId: body.id };
    }

    if (response.status === 400 || response.status === 409 || response.status === 422) {
      const updateResult = await updateExistingUserPassword(email, password);
      if (updateResult.ok) return updateResult;
    }

    return { ok: false, code: 503, error: 'Impossible de créer le compte.' };
  } catch {
    return { ok: false, code: 503, error: 'Service d\'authentification indisponible.' };
  }
}

async function updateExistingUserPassword(email, password) {
  try {
    const listUrl = new URL(SUPABASE_URL.replace(/\/$/, '') + '/auth/v1/admin/users');
    listUrl.searchParams.set('page', '1');
    listUrl.searchParams.set('per_page', '1000');
    const listResponse = await fetch(listUrl, { headers: adminHeaders() });
    if (!listResponse.ok) return { ok: false, code: 503 };
    const listBody = await listResponse.json();
    const existing = (listBody.users || listBody || []).find(
      u => String(u.email || '').toLowerCase() === email
    );
    if (!existing) return { ok: false, code: 404, error: 'Compte existant introuvable.' };

    const updateResponse = await fetch(
      SUPABASE_URL.replace(/\/$/, '') + '/auth/v1/admin/users/' + existing.id,
      {
        method: 'PUT',
        headers: adminHeaders(true),
        body: JSON.stringify({ password, email_confirm: true }),
      }
    );
    if (updateResponse.ok) {
      const body = await updateResponse.json();
      return { ok: true, userId: body.id };
    }
    return { ok: false, code: 503, error: 'Impossible de mettre à jour le mot de passe.' };
  } catch {
    return { ok: false, code: 503, error: 'Service d\'authentification indisponible.' };
  }
}

/**
 * Nettoie une activation (annulation, expiration).
 */
export function clearActivation(activationToken) {
  pendingActivations.delete(activationToken);
}
