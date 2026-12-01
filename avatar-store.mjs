// Avatars du studio : partagés entre appareils et visibles des collègues (annuaire, organigramme, en-tête).
// Un enregistrement par personne évite qu'un avatar écrase les choix d'un collègue lors d'une sauvegarde simultanée.
// Un avatar ne contient que des choix de dessin (formes, couleurs) : aucune donnée personnelle.
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { runtimeDirectory } from './core-data.mjs';
import { listAppRecords, loadJsonStore, rosterFromSupabase, saveJsonStore, writeAppRecord } from './roster-store.mjs';

const LEGACY_FILE = path.resolve(runtimeDirectory, 'avatars.json');
const DIRECTORY = path.resolve(runtimeDirectory, 'avatars');
const STORE = 'avatars';
const MAX_FIELDS = 32;
const MAX_JSON = 1500;

async function localAvatars() {
  const files = await readdir(DIRECTORY, { withFileTypes: true }).catch(error => {
    if (error.code === 'ENOENT') return [];
    throw error;
  });
  return Promise.all(files.filter(file => file.isFile() && file.name.endsWith('.json')).map(async file => [
    decodeURIComponent(path.basename(file.name, '.json')),
    await loadJsonStore(path.join(DIRECTORY, file.name), null),
  ]));
}

/** Tous les avatars enregistrés, y compris les retours au modèle par défaut. */
export async function listAvatars() {
  const [legacy, records] = await Promise.all([
    loadJsonStore(LEGACY_FILE, {}),
    rosterFromSupabase()
      ? listAppRecords(STORE).then(rows => rows.map(row => [row.record_id, row.donnees]))
      : localAvatars(),
  ]);
  const previous = legacy && typeof legacy === 'object' && !Array.isArray(legacy) ? legacy : {};
  return { ...previous, ...Object.fromEntries(records) };
}

/** Garde uniquement des choix simples (texte court, nombre, booléen) ; le navigateur normalise ensuite (avatar.js). */
export function cleanAvatar(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const entries = Object.entries(raw).filter(([key]) => key !== 'updatedAt' && key !== 'reset');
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
  const clean = config === null ? { reset: true } : cleanAvatar(config);
  if (!clean) return { code: 400, error: 'Avatar non valide.' };
  const id = String(userId);
  const updatedAt = new Date().toISOString();
  const record = { ...clean, updatedAt };
  // Un retour au défaut reste daté pour remplacer les anciennes copies, y compris sur un autre appareil.
  if (rosterFromSupabase()) await writeAppRecord(STORE, id, record);
  else await saveJsonStore(path.join(DIRECTORY, `${encodeURIComponent(id)}.json`), record);
  return { ok: true, updatedAt };
}
