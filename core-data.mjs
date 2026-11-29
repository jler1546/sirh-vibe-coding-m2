import { writeFile, unlink } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { existsSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { rosterFromSupabase } from './data-source.mjs';

export const demoRosterSource = fileURLToPath(new URL('./data/adp-demo/collaborateurs.csv', import.meta.url));
export const syncedRosterSource = fileURLToPath(new URL('./data/adp-demo/referentiel-collaborateurs.csv', import.meta.url));
export const defaultRosterSource = existsSync(syncedRosterSource) ? syncedRosterSource : demoRosterSource;

// Un seul chemin d'écriture pour tout le SIRH (fiches, GED, visites, comptes).
// Le mode bac à sable ne doit JAMAIS écrire dans les fichiers d'une branche
// ni dans les répertoires de l'ADP classique.
export const isSandbox = process.env.SYNAPSE_SANDBOX_MODE === '1';
const sandboxId = process.env.SYNAPSE_SANDBOX_ID || 'local';
if (isSandbox && !/^[a-zA-Z0-9_-]{1,40}$/.test(sandboxId)) {
  throw new Error('Identifiant de bac à sable invalide.');
}
const relativeStorage = isSandbox
  ? './data/.sandbox-demo/' + sandboxId + '/'
  : process.env.SYNAPSE_ADP_DEMO === '1' ? './data/.adp-demo/' : './data/';

// Bolt (application exécutée dans le navigateur, « WebContainer ») : la copie de démo
// va HORS du dossier du projet. Sinon Bolt doit resynchroniser et restaurer environ
// 2 500 PDF fictifs (≈ 23 Mo) à chaque rechargement de l'onglet. Contrepartie voulue :
// dans Bolt, la démo repart propre à chaque rechargement (recréée au démarrage).
// SYNAPSE_SANDBOX_OUTSIDE_PROJECT=1 force ce rangement, =0 le désactive.
function outsideProjectBase() {
  const forced = process.env.SYNAPSE_SANDBOX_OUTSIDE_PROJECT;
  if (forced === '0' || (forced !== '1' && !process.versions?.webcontainer)) return null;
  const base = resolve(tmpdir(), 'synapse360-sandbox-demo');
  try { mkdirSync(base, { recursive: true, mode: 0o700 }); return base; }
  catch { return null; } // dossier temporaire indisponible : rangement habituel dans le projet
}
const outsideBase = isSandbox ? outsideProjectBase() : null;
export const projectSandboxRoot = fileURLToPath(new URL('./data/.sandbox-demo/', import.meta.url));
export const sandboxRoot = outsideBase || projectSandboxRoot;
export const sandboxOutsideProject = Boolean(outsideBase);

export const storageDirectory = outsideBase
  ? resolve(outsideBase, sandboxId) + '/'
  : fileURLToPath(new URL(relativeStorage, import.meta.url));
export const dataFile = resolve(storageDirectory, '.core-roster.json');
export const runtimeDirectory = resolve(storageDirectory, '.core-runtime');
export const emptyData = { services: {}, collaborateurs: [] };

// Verrou du référentiel (menu Administration, Marie) : deux écritures ne se croisent jamais.
import { writeFile as writeLockFile, unlink as unlinkLockFile } from 'node:fs/promises';
export async function withRosterLock(action) {
  // Supabase (Vercel) : pas de fichier verrou (disque en lecture seule) ; la base gère les écritures concurrentes.
  if (rosterFromSupabase()) return action();
  const lock = dataFile + '.profile.lock';
  for (let attempt = 0; ; attempt++) {
    try { await writeLockFile(lock, '', { flag: 'wx', mode: 0o600 }); break; }
    catch (error) {
      if (error.code !== 'EEXIST') throw error;
      if (attempt === 79) throw Object.assign(Error('Le référentiel est occupé. Réessayez dans quelques secondes.'), { status: 409 });
      await new Promise(resolve => setTimeout(resolve, 50));
    }
  }
  try { return await action(); }
  finally { await unlinkLockFile(lock); }
}
