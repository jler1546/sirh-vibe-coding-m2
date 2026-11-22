import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { existsSync } from 'node:fs';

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

export const storageDirectory = fileURLToPath(new URL(relativeStorage, import.meta.url));
export const dataFile = resolve(storageDirectory, '.core-roster.json');
export const runtimeDirectory = resolve(storageDirectory, '.core-runtime');
export const emptyData = { services: {}, collaborateurs: [] };

// Verrou du référentiel (menu Administration, Marie) : deux écritures ne se croisent jamais.
import { writeFile as writeLockFile, unlink as unlinkLockFile } from 'node:fs/promises';
export async function withRosterLock(action) {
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
