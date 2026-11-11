// Parcours d'activation des comptes collaborateurs à partir des dossiers Supabase.
// Réutilise les primitives OTP d'identity-onboarding.mjs et les requêtes REST
// de supabase-auth.mjs. Aucune clé n'est exposée au navigateur.
//
// Étapes :
//   1. resolveEmployee(personalEmail) : vérifie un dossier unique, actif, PRESENT.
//   2. sendActivationOtp(employee) : envoie un code OTP via Supabase Auth.
//   3. verifyActivationOtp(challenge, code) : valide le code côté serveur.
//   4. createAuthAccount(employee, password) : crée le compte Supabase Auth.

import {
  createEmailVerificationChallenge,
  verifyEmailVerificationCode,
  canResendEmailChallenge,
  normalizePersonalEmail,
} from './identity-onboarding.mjs';
import { findEmployeeByPersonalEmail, canEmployeeLogin, employeeRole } from './supabase-auth.mjs';

const SUPABASE_URL = process.env.SYNAPSE_SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SUPABASE_SECRET_KEY = process.env.SYNAPSE_SUPABASE_SECRET_KEY;
const SUPABASE_PUBLISHABLE_KEY = process.env.SYNAPSE_SUPABASE_PUBLISHABLE_KEY || process.env.VITE_SUPABASE_ANON_KEY;

// Clé HMAC serveur pour les challenges OTP : dérivée de la clé secrète Supabase.
import { createHash } from 'node:crypto';
function otpSecret() {
  if (!SUPABASE_SECRET_KEY) throw new Error('SYNAPSE_SUPABASE_SECRET_KEY manquante.');
  return createHash('sha256').update(SUPABASE_SECRET_KEY).digest();
}

// Challenges OTP en mémoire : Map<challengeId, { challenge, employeeId, personalEmail }>.
const pendingActivations = new Map();

function adminHeaders(json = false) {
  const headers = { apikey: SUPABASE_SECRET_KEY, Authorization: 'Bearer ' + SUPABASE_SECRET_KEY };
  if (json) headers['Content-Type'] = 'application/json';
  return headers;
}

function publishableHeaders(json = false) {
  const headers = { apikey: SUPABASE_PUBLISHABLE_KEY, Authorization: 'Bearer ' + SUPABASE_PUBLISHABLE_KEY };
  if (json) headers['Content-Type'] = 'application/json';
  return headers;
}

/**
 * Étape 1 : résout l'unique dossier collaborateur actif correspondant à l'adresse
 * e-mail personnelle. Retourne { ok, employee } ou { ok: false, code }.
 * code : 404 (aucun dossier), 409 (conflit — plusieurs dossiers), 503 (service).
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
 * Étape 2 : envoie un code OTP à l'adresse e-mail personnelle via Supabase Auth.
 * Supabase envoie l'e-mail lui-même ; le code est aussi retourné pour permettre
 * un envoi via un canal alternatif en développement (jamais exposé au navigateur).
 *
 * Stocke le challenge côté serveur et retourne { ok, challengeId }.
 */
export async function sendActivationOtp(employee, { now = Date.now() } = {}) {
  const personalEmail = normalizePersonalEmail(
    employee.personalEmail || employee.email_personnel || ''
  );
  const employeeId = employee.id_collaborateur || employee.id;
  if (!employeeId) return { ok: false, code: 400 };

  // Demander à Supabase d'envoyer un OTP à l'adresse personnelle.
  try {
    const response = await fetch(SUPABASE_URL.replace(/\/$/, '') + '/auth/v1/otp', {
      method: 'POST',
      headers: publishableHeaders(true),
      body: JSON.stringify({ email: personalEmail, create_user: false }),
    });
    if (!response.ok) return { ok: false, code: 503 };
  } catch {
    return { ok: false, code: 503 };
  }

  // Créer un challenge local pour valider le code saisi par l'utilisateur.
  const { code, challenge } = createEmailVerificationChallenge({
    subjectId: employeeId,
    email: personalEmail,
    source: 'employee_self_service',
    secret: otpSecret(),
    now,
  });
  pendingActivations.set(challenge.id, { challenge, employeeId, personalEmail, code });
  return { ok: true, challengeId: challenge.id, code };
}

/**
 * Étape 3 : vérifie le code OTP saisi par l'utilisateur.
 * Retourne { ok: true, challengeId } ou { ok: false, code, attempts }.
 */
export function verifyActivationOtp(challengeId, code, { now = Date.now() } = {}) {
  const entry = pendingActivations.get(challengeId);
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

export function canResendActivationOtp(challengeId, { now = Date.now() } = {}) {
  const entry = pendingActivations.get(challengeId);
  if (!entry) return false;
  return canResendEmailChallenge({ challenge: entry.challenge, now });
}

/**
 * Récupère les informations d'activation vérifiées (après OTP valide).
 * Retourne { employeeId, personalEmail } ou null si le challenge n'existe pas
 * ou n'est pas vérifié.
 */
export function getVerifiedActivation(challengeId) {
  const entry = pendingActivations.get(challengeId);
  if (!entry || entry.challenge.usedAt === null) return null;
  return { employeeId: entry.employeeId, personalEmail: entry.personalEmail };
}

/**
 * Étape 4 : crée le compte Supabase Auth avec l'adresse personnelle vérifiée
 * et le mot de passe choisi. Utilise l'Admin API (clé secrète).
 *
 * Si le compte existe déjà (signalé par Supabase), tente une mise à jour
 * du mot de passe via admin update.
 *
 * Retourne { ok: true, userId } ou { ok: false, code, error }.
 */
export async function createAuthAccount(personalEmail, password, { now = Date.now() } = {}) {
  const email = normalizePersonalEmail(personalEmail);
  if (typeof password !== 'string' || password.length < 8 || password.length > 256) {
    return { ok: false, code: 400, error: 'Le mot de passe doit comporter entre 8 et 256 caractères.' };
  }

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

    // Si l'utilisateur existe déjà, mettre à jour le mot de passe.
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
    // Rechercher l'utilisateur par e-mail via l'Admin API.
    const listUrl = new URL(SUPABASE_URL.replace(/\/$/, '') + '/auth/v1/admin/users');
    listUrl.searchParams.set('page', '1');
    listUrl.searchParams.set('per_page', '1');
    const listResponse = await fetch(listUrl, {
      headers: adminHeaders(),
    });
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
 * Nettoie un challenge d'activation après usage ou expiration.
 */
export function clearActivation(challengeId) {
  pendingActivations.delete(challengeId);
}

/**
 * Vérifie si un compte Supabase Auth existe déjà pour l'adresse personnelle.
 * Utile pour adapter le message affiché (activation vs réinitialisation).
 */
export async function authAccountExists(personalEmail) {
  const email = normalizePersonalEmail(personalEmail);
  try {
    // Tenter un appel Auth avec un mot de passe vide — si l'utilisateur existe,
    // Supabase retourne 400 "Invalid login credentials" plutôt que 404.
    // Plus fiable : utiliser l'Admin API pour lister et filtrer.
    const listUrl = new URL(SUPABASE_URL.replace(/\/$/, '') + '/auth/v1/admin/users');
    listUrl.searchParams.set('page', '1');
    listUrl.searchParams.set('per_page', '1000');
    const response = await fetch(listUrl, { headers: adminHeaders() });
    if (!response.ok) return null;
    const body = await response.json();
    const users = body.users || body || [];
    return users.some(u => String(u.email || '').toLowerCase() === email);
  } catch {
    return null;
  }
}
