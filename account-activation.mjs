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
// Envoi du code selon le fournisseur (server-env.mjs) :
//   - « supabase » (par défaut) : le compte Auth est créé sans mot de passe pour ce
//     dossier vérifié, puis Supabase envoie le code (SMTP Resend du projet) et le
//     vérifie ; le mot de passe choisi est ensuite posé sur ce compte ;
//   - « resend » : code généré ici et envoyé par l'API Resend (SYNAPSE_OTP_EMAIL_*).

import {
  createEmailVerificationChallenge,
  verifyEmailVerificationCode,
  canResendEmailChallenge,
  normalizePersonalEmail,
} from './identity-onboarding.mjs';
import {
  findEmployeeByPersonalEmail, canEmployeeLogin,
  ensureSupabaseAuthUser, sendSupabaseEmailOtp, verifySupabaseEmailOtp, setSupabaseUserPassword,
} from './supabase-auth.mjs';
import { sendOtpEmail } from './otp-mailer.mjs';
import { otpProvider, supabaseUrl, supabaseSecretKey } from './server-env.mjs';
import { createHash, randomBytes } from 'node:crypto';
import { registerSharedMap } from './shared-state.mjs';

const SUPABASE_URL = supabaseUrl();
const SUPABASE_SECRET_KEY = supabaseSecretKey();
const MAX_ATTEMPTS = 5;

function otpSecret() {
  if (!SUPABASE_SECRET_KEY) throw new Error('SYNAPSE_SUPABASE_SECRET_KEY manquante.');
  return createHash('sha256').update(SUPABASE_SECRET_KEY).digest();
}

const ACTIVATION_LIFETIME_MS = 10 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;

// Activations en attente : Map<activationToken, { employee, personalEmail, otpChallenge, otpVerified, expires, lastSentAt }>.
const pendingActivations = registerSharedMap('activation', new Map());

function adminHeaders(json = false) {
  const headers = { apikey: SUPABASE_SECRET_KEY };
  if (SUPABASE_SECRET_KEY.startsWith('eyJ')) headers.Authorization = 'Bearer ' + SUPABASE_SECRET_KEY;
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
  // Le dossier sirh_employees ne contient pas l'adresse personnelle : on garde
  // celle qui vient de correspondre dans sirh_employee_private_data.
  return { ok: true, employee: { ...employee, personalEmail: String(personalEmail).trim().toLowerCase() } };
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

  // L'appelant serveur remet le code à Resend sans l'exposer au navigateur.
  return { ok: true, activationToken: token, code, email: personalEmail };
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

  return { ok: true, code, email: entry.personalEmail };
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
  const employee = entry.employee;
  pendingActivations.delete(activationToken);

  if (entry.userId) {
    const updated = await setSupabaseUserPassword(entry.userId, password);
    return updated.ok
      ? { ok: true, userId: entry.userId, employee, personalEmail: email }
      : { ok: false, code: updated.code === 400 ? 400 : 503, error: updated.code === 400 ? 'Mot de passe refusé par Supabase : choisissez-en un plus robuste.' : 'Impossible de créer le compte.' };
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
      return { ok: true, userId: body.id, employee, personalEmail: email };
    }

    if (response.status === 400 || response.status === 409 || response.status === 422) {
      const updateResult = await updateExistingUserPassword(email, password);
      if (updateResult.ok) return { ...updateResult, employee, personalEmail: email };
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

/* ---------- Envoi et vérification selon le fournisseur ---------- */
const activationErrors = {
  400: 'Adresse e-mail personnelle invalide.',
  404: 'Session expirée. Recommencez l’activation.',
  409: 'Code déjà vérifié.',
  429: 'Un code vient d’être envoyé. Patientez une minute avant d’en demander un autre.',
  503: 'Envoi du code indisponible. Réessayez dans un instant.',
};
const fail = code => ({ ok: false, code, error: activationErrors[code] });

/**
 * Étapes 1-2 réunies : démarre l'activation d'un dossier vérifié et envoie le code.
 * Retourne { ok: true, activationToken } ou { ok: false, code, error }.
 */
export async function beginActivation(employee, { now = Date.now() } = {}) {
  let personalEmail;
  try { personalEmail = normalizePersonalEmail(employee.personalEmail || employee.email_personnel || ''); }
  catch { return fail(400); }
  const employeeId = employee.id_collaborateur || employee.id;
  if (!employeeId) return { ok: false, code: 400, error: 'Dossier incomplet.' };

  if (otpProvider() === 'resend') {
    const started = startActivation({ ...employee, email_personnel: personalEmail }, { now });
    if (!started.ok) return started;
    const sent = await sendOtpEmail({ to: started.email, code: started.code, purpose: 'activation' });
    if (!sent.ok) { clearActivation(started.activationToken); return fail(503); }
    return { ok: true, activationToken: started.activationToken };
  }

  const ensured = await ensureSupabaseAuthUser(personalEmail);
  if (!ensured.ok) return fail(503);
  const sent = await sendSupabaseEmailOtp(personalEmail);
  if (!sent.ok) return fail(sent.code === 429 ? 429 : 503);
  const token = randomBytes(32).toString('hex');
  pendingActivations.set(token, {
    employee, personalEmail, provider: 'supabase', otpChallenge: null, otpVerified: false,
    attempts: 0, userId: null, expires: now + ACTIVATION_LIFETIME_MS, lastSentAt: now,
  });
  return { ok: true, activationToken: token };
}

/** Renvoie le code (60 secondes au moins entre deux envois). */
export async function resendActivationCode(activationToken, { now = Date.now() } = {}) {
  const entry = pendingActivations.get(activationToken);
  if (!entry || entry.expires <= now) { if (entry) pendingActivations.delete(activationToken); return fail(404); }
  if (entry.provider !== 'supabase') {
    const result = resendActivationOtp(activationToken, { now });
    if (!result.ok) return result;
    const sent = await sendOtpEmail({ to: result.email, code: result.code, purpose: 'activation' });
    return sent.ok ? { ok: true } : fail(503);
  }
  if (entry.otpVerified) return fail(409);
  if (now < entry.lastSentAt + RESEND_COOLDOWN_MS) return fail(429);
  const previous = entry.lastSentAt;
  entry.lastSentAt = now;
  const sent = await sendSupabaseEmailOtp(entry.personalEmail);
  if (!sent.ok) { entry.lastSentAt = previous; return fail(sent.code === 429 ? 429 : 503); }
  entry.attempts = 0;
  return { ok: true };
}

/** Étape 3 : vérifie le code. Retourne { ok: true } ou { ok: false, code, error }. */
export async function checkActivationCode(activationToken, userCode, { now = Date.now() } = {}) {
  const entry = pendingActivations.get(activationToken);
  if (!entry || entry.expires <= now) { if (entry) pendingActivations.delete(activationToken); return fail(404); }
  if (entry.provider !== 'supabase') return verifyActivationOtp(activationToken, userCode, { now });
  if (entry.otpVerified) return fail(409);
  const code = String(userCode ?? '').trim();
  const result = /^\d{6}$/.test(code) ? await verifySupabaseEmailOtp(entry.personalEmail, code) : { ok: false, code: 401 };
  if (result.ok) {
    entry.otpVerified = true;
    entry.userId = result.user.id;
    return { ok: true };
  }
  if (result.code === 503 || result.code === 429) return { ok: false, code: result.code, error: result.code === 429 ? 'Trop de vérifications. Patientez une minute.' : 'Vérification indisponible. Réessayez dans un instant.' };
  entry.attempts += 1;
  if (entry.attempts >= MAX_ATTEMPTS) {
    pendingActivations.delete(activationToken);
    return { ok: false, code: 423, error: 'Trop de tentatives. Recommencez l\'activation.' };
  }
  return { ok: false, code: 401, error: 'Code incorrect.' };
}

/**
 * Nettoie une activation (annulation, expiration).
 */
export function clearActivation(activationToken) {
  pendingActivations.delete(activationToken);
}
