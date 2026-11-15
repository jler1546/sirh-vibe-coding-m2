// Initialisation locale au premier démarrage, sans réimporter les essais existants.
import { access, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dataFile } from '../core-data.mjs';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
async function missing(file) {
  try { await access(file); return false; }
  catch (error) { if (error.code === 'ENOENT') return true; throw error; }
}

export async function initializeCore() {
  let refreshRoster = await missing(dataFile);
  if (!refreshRoster) {
    try {
      const data = JSON.parse(await readFile(dataFile, 'utf8'));
      refreshRoster = !data.collaborateurs?.some(employee => employee.competences_cles);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      refreshRoster = true;
    }
  }
  if (refreshRoster) await import('./import-core-roster.mjs');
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
