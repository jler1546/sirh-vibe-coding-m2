import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve, join } from 'node:path';
import { readdirSync, statSync, rmSync } from 'node:fs';

// Démarre uniquement avec des données fictives dans un espace isolé.
// Les révisions de code produisent leur propre jeu de données.
// Ce script n'utilise aucune commande Git de commit, merge, reset ou push.
const root = fileURLToPath(new URL('../', import.meta.url));
function gitRead(...args) {
  try {
    return execFileSync('git', args, {
      cwd: root, encoding: 'utf8', timeout: 3000,
      stdio: ['ignore', 'pipe', 'ignore']
    }).trim();
  } catch {
    return '';
  }
}
const revision = gitRead('rev-parse', '--short=12', 'HEAD');
const branch = gitRead('branch', '--show-current');
const id = revision && /^[a-f0-9]{7,12}$/.test(revision)
  ? revision : 'local';

process.env.SYNAPSE_SANDBOX_MODE = '1';
process.env.SYNAPSE_ADP_DEMO = '1';
process.env.SYNAPSE_PORT = '5173';
process.env.SYNAPSE_SANDBOX_ID = id;
process.env.SYNAPSE_SANDBOX_REV = revision || 'local';
process.env.SYNAPSE_SANDBOX_BRANCH = branch && /^[a-zA-Z0-9_.\/-]{1,150}$/.test(branch)
  ? branch : 'sandbox-local';

const storageDir = resolve(root, 'data', '.sandbox-demo', id);

// Ménage : chaque version du code crée sa copie de démo (≈ 3 Mo). On garde la copie
// de la version lancée et la plus récente des autres ; les plus anciennes sont supprimées.
// Seules des copies fictives sont concernées, jamais les données sources.
const KEEP = 2;
const sandboxRoot = resolve(root, 'data', '.sandbox-demo');
try {
  const others = readdirSync(sandboxRoot, { withFileTypes: true })
    .filter(entry => entry.isDirectory() && entry.name !== id && /^[a-z0-9-]{1,40}$/.test(entry.name))
    .map(entry => ({ name: entry.name, time: statSync(join(sandboxRoot, entry.name)).mtimeMs }))
    .sort((a, b) => b.time - a.time);
  const removed = others.slice(KEEP - 1);
  for (const old of removed) rmSync(join(sandboxRoot, old.name), { recursive: true, force: true });
  if (removed.length) console.log(`Ménage : ${removed.length} ancienne(s) copie(s) de démo supprimée(s) (${KEEP} conservées).`);
} catch (error) {
  if (error.code !== 'ENOENT') console.warn('Ménage des copies de démo ignoré : ' + error.message);
}
console.log('Bac à sable isolé : ' + process.env.SYNAPSE_SANDBOX_BRANCH + ' @ ' + process.env.SYNAPSE_SANDBOX_REV);
console.log('Données locales fictives (jamais versionnées) : ' + storageDir);
await import('./start-adp-demo.mjs');
