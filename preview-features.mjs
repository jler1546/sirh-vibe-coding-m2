// Nouveautés à tester (page Administration, RH uniquement) : fonctions en avant-première,
// activées compte par compte, avec avis des testeurs avant la livraison.
// État par compte et avis : dossier runtime (jamais dans les données collaborateurs).
import { readFile, writeFile, rename, mkdir, appendFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { runtimeDirectory } from './core-data.mjs';

// Registre unique. statut : beta (à tester), bientot (annoncée), livree (fonction normale, hors bandeau).
export const PREVIEW_FEATURES = Object.freeze([
  { id: 'analyses', name: 'Analyses Synapse', status: 'beta', endDate: '2027-01-31', owner: 'Équipe Core RH',
    description: 'Posez une question : l’agent croise toutes les données du SIRH et répond avec des graphiques.' },
  { id: 'accueil-tuiles', name: 'Accueil en tuiles', status: 'beta', endDate: '2027-01-31', owner: 'Équipe Core RH',
    description: 'L’Accueil et Mon espace réunis en une grille de tuiles : chaque tuile montre l’essentiel et s’agrandit sur place. Retour à l’accueil actuel en un clic.' },
  { id: 'organigramme-anime', name: 'Organigramme animé', status: 'bientot', endDate: null, owner: 'Équipe Core RH',
    description: 'Parcourir l’organisation en zoomant d’une direction à une équipe, avec les mouvements de l’année.' },
]);

const STATE_FILE = path.resolve(runtimeDirectory, 'preview-features.json');
const FEEDBACK_FILE = path.resolve(runtimeDirectory, 'preview-feedback.jsonl');

// Fichier en local ; sur Vercel, enregistrement Supabase (roster-store.mjs).
const readState = async () => (await import('./roster-store.mjs')).loadJsonStore(STATE_FILE, {});
const writeState = async state => (await import('./roster-store.mjs')).saveJsonStore(STATE_FILE, state);
const userState = (state, userId) => state[userId] ||= { enabled: {}, seen: {}, notify: {} };
const visible = feature => feature.status !== 'livree';

/** Nouveautés du bandeau pour ce compte : activée, vue, « me prévenir ». */
export async function listPreviewFeatures(userId) {
  const mine = userState(await readState(), String(userId));
  const features = PREVIEW_FEATURES.filter(visible).map(feature => ({ ...feature,
    enabled: feature.status === 'beta' && Boolean(mine.enabled[feature.id]), seen: Boolean(mine.seen[feature.id]), notify: Boolean(mine.notify[feature.id]) }));
  return { features, unseen: features.filter(feature => !feature.seen).length };
}

export async function unseenPreviewCount(userId) {
  try { return (await listPreviewFeatures(userId)).unseen; } catch { return 0; }
}

/** Une nouveauté en test est-elle activée pour ce compte ? (garde des API de la nouveauté) */
export async function isPreviewEnabled(userId, id) {
  const feature = PREVIEW_FEATURES.find(item => item.id === id);
  if (!feature) return false;
  if (feature.status === 'livree') return true;
  if (feature.status !== 'beta') return false;
  return Boolean((await readState())[String(userId)]?.enabled?.[id]);
}

/** Activer, désactiver, « me prévenir » ou marquer comme vues. */
export async function changePreview(userId, { action, id } = {}) {
  const state = await readState();
  const mine = userState(state, String(userId));
  if (action === 'seen') {
    for (const feature of PREVIEW_FEATURES.filter(visible)) mine.seen[feature.id] = true;
    await writeState(state);
    return { ok: true, action };
  }
  const feature = PREVIEW_FEATURES.find(item => item.id === id && visible(item));
  if (!feature) return { error: 'Nouveauté inconnue.', code: 404 };
  if (action === 'enable' || action === 'disable') {
    if (feature.status !== 'beta') return { error: 'Cette nouveauté n’est pas encore disponible au test.', code: 409 };
    mine.enabled[id] = action === 'enable';
    mine.seen[id] = true;
  } else if (action === 'notify') {
    if (feature.status !== 'bientot') return { error: 'Nouveauté déjà disponible.', code: 409 };
    mine.notify[id] = true;
    mine.seen[id] = true;
  } else return { error: 'Action inconnue.', code: 400 };
  await writeState(state);
  return { ok: true, action, id, name: feature.name };
}

/** Avis d'un testeur : note de 1 à 5 et commentaire facultatif. */
export async function addPreviewFeedback(actor, { id, note, comment = '' } = {}) {
  const feature = PREVIEW_FEATURES.find(item => item.id === id && visible(item));
  if (!feature) return { error: 'Nouveauté inconnue.', code: 404 };
  const rating = Number(note);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return { error: 'Choisissez une note de 1 à 5.', code: 400 };
  const text = String(comment || '').trim();
  if (text.length > 1000) return { error: 'Le commentaire doit faire 1 000 caractères au plus.', code: 400 };
  const entry = { id: randomUUID(), at: new Date().toISOString(), feature: id, note: rating, comment: text,
    authorId: String(actor.id), authorName: [actor.prenom, actor.nom].filter(Boolean).join(' ') };
  const store = (await import('./roster-store.mjs'));
  if (store.rosterFromSupabase()) await store.writeAppRecord('preview-feedback', entry.id, entry);
  else {
    await mkdir(path.dirname(FEEDBACK_FILE), { recursive: true });
    await appendFile(FEEDBACK_FILE, JSON.stringify(entry) + '\n', { mode: 0o600 });
  }
  return { ok: true, id, name: feature.name, note: rating };
}
