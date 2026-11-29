// Fenêtre « Besoin d'aide ? Contactez les RH » de la page de connexion.
// Les messages sont enregistrés côté serveur dans le dossier d'exécution (ignoré par
// Git, isolé en bac à sable). Ils sont aussi envoyés par e-mail à l'équipe RH quand
// SYNAPSE_SUPPORT_EMAIL_TO et l'envoi Resend (SYNAPSE_OTP_EMAIL_*) sont configurés.
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { resolve } from 'node:path';
import { runtimeDirectory } from './core-data.mjs';

export const HELP_TOPICS = Object.freeze([
  'Problème de connexion ou d’accès',
  'Question sur mon contrat ou mes documents',
  'Congés et absences',
  'Nouvel arrivant ou prise de poste',
  'Accompagnement manager',
  'Autre demande',
]);
export const HELP_MESSAGE_MAX = 1000;
const MAX_STORED = 500;
const file = resolve(runtimeDirectory, 'support-messages.json');

export function validateHelpRequest({ topic, email, message } = {}) {
  if (!HELP_TOPICS.includes(topic)) return 'Choisissez une rubrique.';
  const address = String(email || '').trim();
  if (address.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) return 'Saisissez une adresse e-mail valide.';
  const text = String(message || '').trim();
  if (!text) return 'Saisissez votre message.';
  if (text.length > HELP_MESSAGE_MAX) return `Votre message dépasse ${HELP_MESSAGE_MAX} caractères.`;
  return null;
}

/** Enregistre la demande (les 500 dernières sont conservées) et retourne son identifiant. */
export async function storeHelpRequest({ topic, email, message }, { now = new Date() } = {}) {
  const store = (await import('./roster-store.mjs'));
  const online = store.rosterFromSupabase();
  if (!online) await mkdir(runtimeDirectory, { recursive: true, mode: 0o700 });
  let list = [];
  try {
    const parsed = online ? await store.loadJsonStore(file, []) : JSON.parse(await readFile(file, 'utf8'));
    if (Array.isArray(parsed)) list = parsed;
  } catch (error) { if (error.code !== 'ENOENT') throw error; }
  const entry = {
    id: 'AIDE-' + now.toISOString().slice(0, 10).replaceAll('-', '') + '-' + randomBytes(3).toString('hex'),
    receivedAt: now.toISOString(),
    topic,
    email: String(email).trim().toLowerCase(),
    message: String(message).trim(),
  };
  list.push(entry);
  if (online) { await store.saveJsonStore(file, list.slice(-MAX_STORED)); return entry; }
  const temporary = file + '.tmp';
  await writeFile(temporary, JSON.stringify(list.slice(-MAX_STORED), null, 1), { mode: 0o600 });
  await rename(temporary, file);
  return entry;
}
