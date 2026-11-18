// Initialisation locale au premier démarrage, sans réimporter les essais existants.
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dataFile, runtimeDirectory } from '../core-data.mjs';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
if (!process.env.SYNAPSE_PORT) process.env.SYNAPSE_PORT = '5173';
// Source unique des collaborateurs (e-mails, mots de passe, dossiers) : copie du Google Sheet SYNAPSE.
// Les tests automatisés peuvent pointer vers leur propre jeu isolé avec SYNAPSE_ROSTER_SOURCE.
if (!process.env.SYNAPSE_ROSTER_SOURCE) {
  process.env.SYNAPSE_ROSTER_SOURCE = fileURLToPath(new URL('../data/adp-demo/collaborateurs.csv', import.meta.url));
  if (!process.env.SYNAPSE_VISUAL_SOURCE) process.env.SYNAPSE_VISUAL_SOURCE = fileURLToPath(new URL('../data/demo-sirh-complet/43_core_identite_visuelle.csv', import.meta.url));
}
async function missing(file) {
  try { await access(file); return false; }
  catch (error) { if (error.code === 'ENOENT') return true; throw error; }
}

export async function initializeCore() {
  const refreshRoster = process.argv.includes('--refresh-roster');
  const sourceFile = process.env.SYNAPSE_ROSTER_SOURCE;
  const sourceMarker = resolve(runtimeDirectory, '.core-roster-source-sha256');
  let sourceHash = null;
  if (sourceFile) {
    const sourceContent = await readFile(resolve(sourceFile));
    // Le format d'import entre dans l'empreinte : un nouveau champ importé (ex. téléphone pro) relance l'import une fois.
    sourceHash = createHash('sha256').update('format-6-dossier-complet\n').update(sourceContent).digest('hex');
  }
  let previousHash = null;
  try { previousHash = (await readFile(sourceMarker, 'utf8')).trim(); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  const sourceChanged = sourceHash !== null && sourceHash !== previousHash;
  const rosterMissing = await missing(dataFile);
  // Référentiel importé par une version qui ne gardait pas le téléphone professionnel :
  // le réimporter, sans dépendre de l'empreinte (peu fiable dans certains environnements comme Bolt).
  let rosterOutdated = false;
  if (sourceFile && !rosterMissing) {
    try { rosterOutdated = !JSON.parse(await readFile(dataFile, 'utf8')).collaborateurs?.some(person => Object.hasOwn(person, 'telephone_professionnel') && Object.hasOwn(person, 'niveau_grille_interne') && Object.hasOwn(person, 'code_direction')); }
    catch { rosterOutdated = true; }
  }
  if (refreshRoster || rosterMissing || sourceChanged || rosterOutdated) {
    await import('./import-core-roster.mjs');
    if (sourceHash !== null) {
      await mkdir(runtimeDirectory, { recursive: true, mode: 0o700 });
      await writeFile(sourceMarker, sourceHash + '\n', { mode: 0o600 });
    }
  }
  const accountsFile = process.env.SYNAPSE_ACCOUNTS_FILE
    ? resolve(process.env.SYNAPSE_ACCOUNTS_FILE)
    : fileURLToPath(new URL('../.core-accounts.json', import.meta.url));
  if (await missing(accountsFile)) await import('./prepare-core-accounts.mjs');
}

const initializeOnly = process.argv.includes('--initialize-only');
// Les scripts importés ne doivent pas interpréter les options du lanceur.
process.argv = process.argv.slice(0, 2);
await initializeCore();
if (!initializeOnly) await import('../server.mjs');

