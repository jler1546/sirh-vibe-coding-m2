// Connexion par code reçu par e-mail (onglet « Code par e-mail » de la page de connexion).
//
// Réutilise les briques existantes de la vérification d'appareil : recherche du
// dossier Supabase par adresse personnelle vérifiée, défi OTP à 6 chiffres
// (identity-onboarding.mjs), envoi par Resend (otp-mailer.mjs) et ouverture de
// session par completeDeviceLogin (core-auth.mjs). Aucune clé ni aucun code n'est
// transmis au navigateur.
//
// Anti-énumération : une adresse inconnue reçoit exactement la même réponse
// (jeton opaque, adresse masquée) ; aucune e-mail n'est envoyé et toute saisie de
// code est refusée comme « Code incorrect », avec le même verrouillage après 5 essais.
import { randomBytes } from 'node:crypto';
import { isSupabaseAuthConfigured, findEmployeeByPersonalEmail, canEmployeeLogin, employeeRole } from './supabase-auth.mjs';
import { createPendingDeviceAuth } from './device-verification.mjs';
import { registerSharedMap } from './shared-state.mjs';

export const CODE_LOGIN_MINUTES = 5; // durée de la demande en attente (device-verification.mjs)
export const CODE_RESEND_SECONDS = 60;
const MAX_ATTEMPTS = 5;
const decoys = registerSharedMap('code_connexion', new Map());

/** Masque une adresse : « a•••••••@domaine.fr ». Retourne '' pour une adresse invalide. */
export function maskEmail(email) {
  const [local, domain] = String(email || '').trim().toLowerCase().split('@');
  if (!local || !domain) return '';
  return local.slice(0, 1) + '•'.repeat(Math.max(3, Math.min(9, local.length - 1))) + '@' + domain;
}

export function isValidEmail(email) {
  const value = String(email || '').trim();
  return value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

/**
 * Démarre une connexion par code. Retourne { ok, pendingToken, maskedEmail, known }
 * ou { ok: false, code } (400 adresse invalide, 503 Supabase non configuré).
 * `known` ne doit jamais être transmis au navigateur.
 */
export async function startCodeLogin(email, { now = Date.now() } = {}) {
  if (!isSupabaseAuthConfigured()) return { ok: false, code: 503 };
  if (!isValidEmail(email)) return { ok: false, code: 400 };
  const normalized = String(email).trim().toLowerCase();
  for (const [token, entry] of decoys) if (entry.expires <= now) decoys.delete(token);
  let employee = null;
  try { employee = await findEmployeeByPersonalEmail(normalized); } catch { employee = null; }
  const maskedEmail = maskEmail(normalized);
  if (employee && !employee.conflict && canEmployeeLogin(employee)) {
    const pendingToken = createPendingDeviceAuth(employee, {
      user: { id: 'code-login:' + employee.id_collaborateur },
      personalEmail: normalized,
      role: employeeRole(employee),
    });
    return { ok: true, pendingToken, maskedEmail, known: true };
  }
  const pendingToken = randomBytes(32).toString('hex');
  decoys.set(pendingToken, { attempts: 0, expires: now + CODE_LOGIN_MINUTES * 60_000, lastSentAt: now });
  return { ok: true, pendingToken, maskedEmail, known: false };
}

export function isDecoyCodeLogin(token) {
  return typeof token === 'string' && decoys.has(token);
}

/** Même réponse qu'un code erroné ; verrouillage identique après 5 essais. */
export function verifyDecoyCodeLogin(token, { now = Date.now() } = {}) {
  const entry = decoys.get(token);
  if (!entry || entry.expires <= now) { decoys.delete(token); return { ok: false, code: 404 }; }
  entry.attempts += 1;
  if (entry.attempts >= MAX_ATTEMPTS) { decoys.delete(token); return { ok: false, code: 423 }; }
  return { ok: false, code: 401 };
}

export function resendDecoyCodeLogin(token, { now = Date.now() } = {}) {
  const entry = decoys.get(token);
  if (!entry || entry.expires <= now) { decoys.delete(token); return { ok: false, code: 404 }; }
  if (now < entry.lastSentAt + CODE_RESEND_SECONDS * 1000) return { ok: false, code: 429 };
  entry.lastSentAt = now;
  return { ok: true };
}

/** Délai aléatoire pour ne pas distinguer une adresse inconnue par le temps de réponse. */
export function decoyDelay() {
  return new Promise(resolve => setTimeout(resolve, 250 + Math.floor(Math.random() * 450)));
}
