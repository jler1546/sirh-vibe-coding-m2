// Avatars du studio : partagés entre appareils et visibles des collègues (annuaire, organigramme, en-tête).
// Fichier JSON en local, enregistrement « fichier » sur Vercel (roster-store.mjs), comme les propositions de compétences.
// Un avatar ne contient que des choix de dessin (formes, couleurs) : aucune donnée personnelle.
import path from 'node:path';
import { runtimeDirectory } from './core-data.mjs';

const FILE = path.resolve(runtimeDirectory, 'avatars.json');
const store = () => import('./roster-store.mjs');
const MAX_FIELDS = 32;
const MAX_JSON = 1500;

/** Tous les avatars enregistrés : { [matricule]: { ...choix, updatedAt } }. */
export async function listAvatars() {
  const all = await (await store()).loadJsonStore(FILE, {});
  return all && typeof all === 'object' && !Array.isArray(all) ? all : {};
}

/** Garde uniquement des choix simples (texte court, nombre, booléen) ; le navigateur normalise ensuite (avatar.js). */
export function cleanAvatar(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const entries = Object.entries(raw).filter(([key]) => key !== 'updatedAt');
  if (!entries.length || entries.length > MAX_FIELDS) return null;
  const clean = {};
  for (const [key, value] of entries) {
    if (!/^[a-zA-Z][a-zA-Z0-9]{0,23}$/.test(key)) return null;
    if (typeof value === 'string' && /^[#\w\- ]{0,24}$/.test(value)) clean[key] = value;
    else if (typeof value === 'number' && Number.isFinite(value)) clean[key] = value;
    else if (typeof value === 'boolean') clean[key] = value;
    else return null;
  }
  return JSON.stringify(clean).length <= MAX_JSON ? clean : null;
}

/** Enregistre (ou retire, config = null) l'avatar de la personne connectée. */
export async function saveAvatarFor(userId, config) {
  if (!userId) return { code: 401, error: 'Connexion requise.' };
  const { loadJsonStore, saveJsonStore } = await store();
  const all = await loadJsonStore(FILE, {});
  const next = all && typeof all === 'object' && !Array.isArray(all) ? all : {};
  if (config === null) delete next[userId];
  else {
    const clean = cleanAvatar(config);
    if (!clean) return { code: 400, error: 'Avatar non valide.' };
    next[userId] = { ...clean, updatedAt: new Date().toISOString() };
  }
  await saveJsonStore(FILE, next);
  return { ok: true, updatedAt: next[userId]?.updatedAt || null };
}
