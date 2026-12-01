// Lecture et enregistrement du référentiel pour les modules qui le modifient (fiche, Administration,
// import CSV). En local (npm run dev, Bolt, tests) : le fichier .core-roster.json, comme avant.
// Sur Vercel : Supabase, en n'écrivant que ce qui a changé (supabase-roster-write.mjs).
import { readFile, writeFile, rename, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { basename, dirname } from 'node:path';
import { randomUUID } from 'node:crypto';
import { dataFile } from './core-data.mjs';
import { rosterFromSupabase } from './data-source.mjs';

const snapshots = new WeakMap(); // référentiel lu → son état d'origine (pour calculer les différences)

export { rosterFromSupabase };

/** Lit le référentiel pour le modifier (toujours à jour : la mémoire de 30 s est ignorée). */
export async function readRosterForWrite() {
  let data;
  if (rosterFromSupabase()) {
    const { invalidateRoster, loadEmployees } = await import('./core-auth.mjs');
    invalidateRoster();
    data = await loadEmployees();
  } else {
    data = JSON.parse(await readFile(dataFile, 'utf8'));
  }
  snapshots.set(data, structuredClone(data));
  return data;
}

/** Enregistre le référentiel modifié (lu avec readRosterForWrite). */
export async function writeRoster(data) {
  if (!rosterFromSupabase()) {
    const temp = `${dataFile}.${randomUUID()}`;
    await writeFile(temp, JSON.stringify(data, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
    await rename(temp, dataFile);
    return;
  }
  // Référentiel non lu par readRosterForWrite (ex. restauration après un import en erreur) : comparé à l'état actuel.
  let before = snapshots.get(data);
  if (!before) { const current = await readRosterForWrite(); before = snapshots.get(current); }
  const { saveRosterToSupabase } = await import('./supabase-roster-write.mjs');
  try {
    await saveRosterToSupabase(before, data);
  } finally {
    // Nouveau numéro de version : les autres copies du serveur relisent le référentiel.
    await writeAppRecord('referentiel', 'version', { version: randomUUID(), at: new Date().toISOString() }).catch(() => {});
    const { invalidateRoster } = await import('./core-auth.mjs');
    invalidateRoster();
  }
  snapshots.set(data, structuredClone(data));
}

// Petits enregistrements de l'application (table sirh_app_records : un « store » par ancien fichier).
async function appRecords(method, params, body) {
  const { supabaseUrl, supabaseSecretKey } = await import('./server-env.mjs');
  const key = supabaseSecretKey();
  const url = new URL(String(supabaseUrl()).replace(/\/$/, '') + '/rest/v1/sirh_app_records');
  for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value);
  const headers = { apikey: key, 'Content-Type': 'application/json', Accept: 'application/json' };
  if (!key.startsWith('sb_secret_')) headers.Authorization = 'Bearer ' + key;
  if (method === 'POST') headers.Prefer = 'resolution=merge-duplicates,return=minimal';
  const response = await fetch(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  if (!response.ok) throw Object.assign(new Error(`Enregistrement impossible dans la base (sirh_app_records, HTTP ${response.status}).`), { status: 502 });
  return method === 'GET' ? response.json() : null;
}
/** Lit un enregistrement (store, identifiant) ; null s'il n'existe pas. */
export async function readAppRecord(store, recordId) {
  const rows = await appRecords('GET', { select: 'donnees', store: 'eq.' + store, record_id: 'eq.' + recordId });
  return rows[0]?.donnees ?? null;
}
/** Lit les enregistrements d'un store, même au-delà d'une page de l'API. */
export async function listAppRecords(store) {
  const records = [];
  const limit = 500;
  for (let offset = 0; ; offset += limit) {
    const page = await appRecords('GET', { select: 'record_id,donnees', store: 'eq.' + store, order: 'record_id.asc', limit, offset });
    records.push(...page);
    if (page.length < limit) return records;
  }
}
/** Crée ou remplace un enregistrement (store, identifiant). */
export async function writeAppRecord(store, recordId, donnees) {
  await appRecords('POST', { on_conflict: 'store,record_id' }, [{ store, record_id: recordId, donnees, updated_at: new Date().toISOString() }]);
}

/** Lit le référentiel (lecture courante, mémoire de 2 s acceptée) ; enregistrable ensuite avec writeRoster. */
export async function readRoster() {
  if (!rosterFromSupabase()) return JSON.parse(await readFile(dataFile, 'utf8'));
  const { loadEmployees } = await import('./core-auth.mjs');
  const data = await loadEmployees();
  snapshots.set(data, structuredClone(data));
  return data;
}

// Petits fichiers JSON de l'application (parcours d'arrivée, de départ, propositions de compétences…) :
// sur Vercel, un enregistrement sirh_app_records (store « fichier », identifiant = nom du fichier).
export async function loadJsonStore(file, fallback) {
  if (rosterFromSupabase()) return (await readAppRecord('fichier', basename(file))) ?? fallback;
  return existsSync(file) ? JSON.parse(await readFile(file, 'utf8')) : fallback;
}
export async function saveJsonStore(file, value) {
  if (rosterFromSupabase()) return writeAppRecord('fichier', basename(file), value);
  await mkdir(dirname(file), { recursive: true });
  const temp = `${file}.${randomUUID()}`;
  await writeFile(temp, JSON.stringify(value, null, 2), { mode: 0o600 });
  await rename(temp, file);
}
