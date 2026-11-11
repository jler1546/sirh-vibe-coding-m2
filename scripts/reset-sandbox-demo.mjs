import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve, dirname } from 'node:path';
import { rm } from 'node:fs/promises';

// Remise à zéro EXPLICITE de la révision sandbox courante uniquement.
// Ne jamais utiliser un chemin fourni librement par l'utilisateur.
const root = fileURLToPath(new URL('../', import.meta.url));
let revision = '';
try {
  revision = execFileSync('git', ['rev-parse', '--short=12', 'HEAD'], {
    cwd: root, encoding: 'utf8', timeout: 3000,
    stdio: ['ignore', 'pipe', 'ignore']
  }).trim();
} catch {
  revision = 'local';
}
const id = /^[a-f0-9]{7,12}$/.test(revision) ? revision : 'local';
const base = resolve(root, 'data', '.sandbox-demo');
const target = resolve(base, id);
if (dirname(target) !== base) throw new Error('Chemin de sandbox non autorisé.');
if (!process.argv.includes('--confirm')) {
  console.log('Données fictives à réinitialiser : ' + target);
  console.log('Arrêtez le serveur, puis lancez npm run sandbox:reset -- --confirm.');
  process.exit(0);
}
await rm(target, { recursive: true, force: true });
console.log('Réinitialisation du bac à sable ' + id + ' terminée. Le prochain npm run dev recréera 250 dossiers fictifs.');
