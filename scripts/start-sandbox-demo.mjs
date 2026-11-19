import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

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
console.log('Bac à sable isolé : ' + process.env.SYNAPSE_SANDBOX_BRANCH + ' @ ' + process.env.SYNAPSE_SANDBOX_REV);
console.log('Données locales fictives (jamais versionnées) : ' + storageDir);
await import('./start-adp-demo.mjs');
