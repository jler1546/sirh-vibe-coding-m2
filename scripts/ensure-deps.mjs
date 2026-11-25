// Lancé automatiquement avant `npm run dev` (script « predev » de package.json).
//
// Vérifie que les bibliothèques déclarées dans package.json sont installées.
// - Toutes présentes (cas normal) : ne fait rien, n'affiche rien.
// - Une ou plusieurs manquantes (Bolt après une synchronisation GitHub, branche
//   récupérée avec une nouvelle bibliothèque) : lance `npm install`.
// - Installation impossible (pas de connexion…) : affiche un message et laisse
//   le démarrage continuer, comme avant ce script. Ne bloque jamais.
import { existsSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

const root = process.cwd();
let missing = [];
try {
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  missing = Object.keys(pkg.dependencies || {})
    .filter(name => !existsSync(join(root, 'node_modules', name, 'package.json')));
} catch {
  process.exit(0);
}

if (missing.length) {
  console.log(`Bibliothèques manquantes (${missing.join(', ')}) : installation automatique…`);
  const result = spawnSync('npm', ['install', '--no-audit', '--no-fund'], {
    cwd: root,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (result.status === 0) {
    console.log('Bibliothèques installées.');
  } else {
    console.warn('Installation automatique impossible (connexion ?). Lancez « npm install » à la main si le démarrage échoue.');
  }
}
process.exit(0);
