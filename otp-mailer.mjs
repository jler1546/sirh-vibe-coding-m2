// Envoi serveur des codes OTP via l'API Resend (fournisseur « resend », voir
// server-env.mjs). Par défaut, les codes passent par Supabase Auth et le SMTP
// Resend configuré dans Supabase : ce module ne sert alors qu'à « Besoin d'aide ? ».
// Les variables sont des secrets serveur : ne jamais les exposer au navigateur.
import { routeEmail } from './recette-env.mjs';
import { otpEmailApiKey, otpEmailFrom, supportEmailTo } from './server-env.mjs';

const RESEND_API_KEY = otpEmailApiKey();
const RESEND_FROM = otpEmailFrom();

export function isOtpEmailConfigured() {
  return Boolean(RESEND_API_KEY && RESEND_FROM);
}

export function missingOtpEmailEnvVars() {
  const missing = [];
  if (!RESEND_API_KEY) missing.push('SYNAPSE_OTP_EMAIL_API_KEY');
  if (!RESEND_FROM) missing.push('SYNAPSE_OTP_EMAIL_FROM');
  return missing;
}

export async function sendOtpEmail({ to, code, purpose }) {
  if (!isOtpEmailConfigured()) return { ok: false, reason: 'not_configured' };
  if (typeof to !== 'string' || !/^\S+@\S+\.\S+$/.test(to) ||
      typeof code !== 'string' || !/^\d{6}$/.test(code) ||
      !['activation', 'device'].includes(purpose)) {
    return { ok: false, reason: 'invalid_input' };
  }

  const subject = purpose === 'activation'
    ? 'Votre code d’activation Synapse 360'
    : 'Votre code de connexion Synapse 360';
  const title = purpose === 'activation' ? 'Activation de votre compte' : 'Vérification de votre connexion';
  const ttlMinutes = purpose === 'activation' ? 10 : 5;
  const text = `${title}\n\nVotre code Synapse 360 est : ${code}\n\nIl expire dans ${ttlMinutes} minutes. Si vous n’êtes pas à l’origine de cette demande, ignorez ce message.`;
  const html = `<div style="font-family:Arial,sans-serif;line-height:1.5;color:#263238"><h2>${title}</h2><p>Votre code Synapse 360 est :</p><p style="font-size:28px;font-weight:700;letter-spacing:6px">${code}</p><p>Il expire dans ${ttlMinutes} minutes. Si vous n’êtes pas à l’origine de cette demande, ignorez ce message.</p></div>`;

  // Recette : code envoyé à la boîte de test, jamais à l'adresse du collaborateur ; sans boîte de test, pas d'envoi.
  const route = routeEmail(to, subject);
  if (route.blocked) return { ok: false, reason: 'recette_blocked' };
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ from: RESEND_FROM, to: [route.to], subject: route.subject, text, html }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) return { ok: false, reason: 'provider_error' };
    return { ok: true };
  } catch {
    return { ok: false, reason: 'provider_unavailable' };
  }
}

// Demandes « Besoin d'aide ? » : envoi à l'équipe RH si une adresse est configurée.
const SUPPORT_TO = supportEmailTo();

export function isSupportEmailConfigured() {
  return Boolean(RESEND_API_KEY && RESEND_FROM && SUPPORT_TO && /^\S+@\S+\.\S+$/.test(SUPPORT_TO));
}

const escapeHtml = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export async function sendSupportEmail({ id, topic, replyTo, message }) {
  if (!isSupportEmailConfigured()) return { ok: false, reason: 'not_configured' };
  const subject = `[Synapse 360] ${topic} (${id})`;
  const text = `Rubrique : ${topic}\nRépondre à : ${replyTo}\nRéférence : ${id}\n\n${message}`;
  const html = `<div style="font-family:Arial,sans-serif;line-height:1.5"><p><strong>Rubrique :</strong> ${escapeHtml(topic)}<br><strong>Répondre à :</strong> ${escapeHtml(replyTo)}<br><strong>Référence :</strong> ${escapeHtml(id)}</p><p style="white-space:pre-wrap">${escapeHtml(message)}</p></div>`;
  const route = routeEmail(SUPPORT_TO, subject);
  if (route.blocked) return { ok: true, simulated: true };
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: RESEND_FROM, to: [route.to], reply_to: replyTo, subject: route.subject, text, html }),
      signal: AbortSignal.timeout(10_000),
    });
    return response.ok ? { ok: true } : { ok: false, reason: 'provider_error' };
  } catch {
    return { ok: false, reason: 'provider_unavailable' };
  }
}

// E-mail d'information simple (texte libre rédigé par la RH), par exemple avant un effacement RGPD.
// Même fournisseur (Resend) que les codes et le support ; renvoie { ok, reason } sans lever d'erreur.
// Recette sans boîte de test : l'e-mail d'information est simulé (jamais envoyé).
export const isNoticeEmailConfigured = () => isOtpEmailConfigured() && !routeEmail('test@example.org').blocked;

export async function sendNoticeEmail({ to, subject, message, replyTo }) {
  if (!isNoticeEmailConfigured()) return { ok: false, reason: 'not_configured' };
  if (!/^\S+@\S+\.\S+$/.test(String(to || ''))) return { ok: false, reason: 'invalid_recipient' };
  const html = `<div style="font-family:Arial,sans-serif;line-height:1.5"><p style="white-space:pre-wrap">${escapeHtml(message)}</p></div>`;
  const route = routeEmail(to, subject);
  if (route.blocked) return { ok: true, simulated: true };
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: RESEND_FROM, to: [route.to], ...(replyTo ? { reply_to: replyTo } : {}), subject: route.subject, text: message, html }),
      signal: AbortSignal.timeout(10_000),
    });
    return response.ok ? { ok: true } : { ok: false, reason: 'provider_error' };
  } catch {
    return { ok: false, reason: 'provider_unavailable' };
  }
}
