// « Mot de passe oublié ? » : réinitialisation par code à 6 chiffres.
//
// 1. Le collaborateur saisit son adresse e-mail personnelle.
// 2. Si elle correspond à un dossier RH actif, Supabase Auth envoie un code
//    (modèle « Reset Password » avec {{ .Token }}, SMTP Resend du projet).
//    Le compte Auth est créé sans mot de passe s'il n'existait pas encore.
// 3. Il saisit le code et son nouveau mot de passe : le serveur vérifie le code
//    auprès de Supabase (type « recovery ») puis enregistre le mot de passe.
//
// Pas de lien : l'aperçu Bolt n'a pas d'adresse stable vers laquelle revenir.
// Anti-énumération : une adresse inconnue reçoit la même réponse (jeton opaque,
// adresse masquée) ; aucun e-mail n'est envoyé et tout code est refusé comme
// « Code incorrect », avec le même verrouillage après 5 essais.
import { randomBytes } from 'node:crypto';
import {
  isSupabaseAuthConfigured, findEmployeeByPersonalEmail, canEmployeeLogin,
  ensureSupabaseAuthUser, sendSupabaseRecoveryCode, verifySupabaseRecoveryCode, setSupabaseUserPassword,
} from './supabase-auth.mjs';
import { maskEmail, isValidEmail } from './code-login.mjs';
import { registerSharedMap } from './shared-state.mjs';

export const RESET_CODE_MINUTES = 10;
export const RESET_RESEND_SECONDS = 60;
const MAX_ATTEMPTS = 5;
const pending = registerSharedMap('mot_de_passe_oublie', new Map()); // jeton → { email, known, attempts, expires, lastSentAt }

function purge(now) {
  for (const [token, entry] of pending) if (entry.expires <= now) pending.delete(token);
}

/** Règle commune avec « Activer mon compte ». Retourne un message d'erreur ou null. */
export function passwordProblem(password) {
  if (typeof password !== 'string' || password.length < 8 || password.length > 256) {
    return 'Le mot de passe doit comporter entre 8 et 256 caractères.';
  }
  return null;
}

async function sendFor(entry) {
  if (!entry.known) return { ok: true };
  const account = await ensureSupabaseAuthUser(entry.email);
  if (!account.ok) return { ok: false, code: 503 };
  return sendSupabaseRecoveryCode(entry.email);
}

/**
 * Démarre une réinitialisation. Retourne { ok, resetToken, maskedEmail, known }
 * ou { ok: false, code } (400 adresse invalide, 429 envoi limité, 503 indisponible).
 * `known` ne doit jamais être transmis au navigateur.
 */
export async function startPasswordReset(email, { now = Date.now() } = {}) {
  if (!isSupabaseAuthConfigured()) return { ok: false, code: 503 };
  if (!isValidEmail(email)) return { ok: false, code: 400 };
  purge(now);
  const address = String(email).trim().toLowerCase();
  let employee = null;
  try { employee = await findEmployeeByPersonalEmail(address); } catch { employee = null; }
  const entry = {
    email: address,
    known: Boolean(employee && !employee.conflict && canEmployeeLogin(employee)),
    attempts: 0,
    expires: now + RESET_CODE_MINUTES * 60_000,
    lastSentAt: now,
  };
  const sent = await sendFor(entry);
  if (!sent.ok) return { ok: false, code: sent.code === 429 ? 429 : 503 };
  const resetToken = randomBytes(32).toString('hex');
  pending.set(resetToken, entry);
  return { ok: true, resetToken, maskedEmail: maskEmail(address), known: entry.known };
}

/** Renvoie le code (une fois par minute). { ok } ou { ok: false, code } : 404, 429, 503. */
export async function resendPasswordReset(token, { now = Date.now() } = {}) {
  const entry = typeof token === 'string' ? pending.get(token) : null;
  if (!entry || entry.expires <= now) { pending.delete(token); return { ok: false, code: 404 }; }
  if (now < entry.lastSentAt + RESET_RESEND_SECONDS * 1000) return { ok: false, code: 429 };
  const sent = await sendFor(entry);
  if (!sent.ok) return { ok: false, code: sent.code === 429 ? 429 : 503 };
  entry.lastSentAt = now;
  entry.attempts = 0;
  entry.expires = now + RESET_CODE_MINUTES * 60_000;
  return { ok: true };
}

/**
 * Vérifie le code puis enregistre le nouveau mot de passe.
 * { ok: true } ou { ok: false, code, error? } : 400 mot de passe refusé,
 * 401 code incorrect, 404 demande expirée, 423 trop d'essais, 429/503 Supabase.
 */
export async function completePasswordReset(token, code, password, { now = Date.now() } = {}) {
  const entry = typeof token === 'string' ? pending.get(token) : null;
  if (!entry || entry.expires <= now) { pending.delete(token); return { ok: false, code: 404 }; }
  const problem = passwordProblem(password);
  if (problem) return { ok: false, code: 400, error: problem };

  const refuse = () => {
    entry.attempts += 1;
    if (entry.attempts >= MAX_ATTEMPTS) { pending.delete(token); return { ok: false, code: 423 }; }
    return { ok: false, code: 401 };
  };
  if (typeof code !== 'string' || !/^\d{6}$/.test(code) || !entry.known) return refuse();

  const verified = await verifySupabaseRecoveryCode(entry.email, code);
  if (!verified.ok) return verified.code === 401 ? refuse() : { ok: false, code: verified.code === 429 ? 429 : 503 };
  const saved = await setSupabaseUserPassword(verified.user.id, password);
  if (!saved.ok) return { ok: false, code: saved.code === 400 ? 400 : 503, error: saved.code === 400 ? 'Ce mot de passe est refusé. Choisissez-en un autre, plus long ou moins courant.' : undefined };
  pending.delete(token);
  return { ok: true };
}
