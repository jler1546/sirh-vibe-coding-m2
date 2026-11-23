import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));

function storageFor(env) {
  return execFileSync(process.execPath, [
    '--input-type=module', '-e',
    "import { storageDirectory } from './core-data.mjs';console.log(storageDirectory)",
  ], {
    cwd: root, encoding: 'utf8',
    env: { ...process.env, SYNAPSE_SANDBOX_MODE: '0', SYNAPSE_ADP_DEMO: '0', SYNAPSE_SANDBOX_ID: '', ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}

test('Bac à sable : le stockage est distinct des données principales et ADP', () => {
  const core = storageFor({});
  const adp = storageFor({ SYNAPSE_ADP_DEMO: '1' });
  const sandbox = storageFor({ SYNAPSE_SANDBOX_MODE: '1', SYNAPSE_ADP_DEMO: '1', SYNAPSE_SANDBOX_ID: 'abcdef123456' });
  assert.notEqual(core, adp);
  assert.notEqual(sandbox, core);
  assert.notEqual(sandbox, adp);
  assert.ok(sandbox.endsWith('/data/.sandbox-demo/abcdef123456/'));
  assert.ok(adp.endsWith('/data/.adp-demo/'));
});

test('Bac à sable : impossible de sortir du répertoire dédié par un identifiant mal formé', () => {
  assert.throws(() => storageFor({ SYNAPSE_SANDBOX_MODE: '1', SYNAPSE_SANDBOX_ID: '../data' }));
  assert.throws(() => storageFor({ SYNAPSE_SANDBOX_MODE: '1', SYNAPSE_SANDBOX_ID: '/tmp' }));
});

test('Bac à sable : démarrage sans modification Git et révision isolée', async () => {
  const script = await readFile(new URL('../scripts/start-sandbox-demo.mjs', import.meta.url), 'utf8');
  const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
  const ignore = await readFile(new URL('../.gitignore', import.meta.url), 'utf8');
  assert.equal(pkg.scripts.dev, 'node scripts/start-sandbox-demo.mjs');
  assert.equal(pkg.scripts.sandbox, 'node scripts/start-sandbox-demo.mjs');
  assert.match(ignore, /\/data\/\.sandbox-demo\//);
  assert.match(script, /SYNAPSE_SANDBOX_MODE = '1'/);
  assert.match(script, /rev-parse.*HEAD/);
  assert.doesNotMatch(script, /git\s+(?:reset|push|merge|checkout|commit|rebase)\b/);
});

test('Réinitialisation : commande non destructive sans confirmation et limitée au dossier de la révision', async () => {
  const resetScript = await readFile(new URL('../scripts/reset-sandbox-demo.mjs', import.meta.url), 'utf8');
  const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(pkg.scripts['sandbox:reset'], 'node scripts/reset-sandbox-demo.mjs');
  assert.match(resetScript, /process\.argv\.includes\('--confirm'\)/);
  assert.match(resetScript, /resolve\(root, 'data', '\.sandbox-demo'\)/);
  assert.match(resetScript, /dirname\(target\) !== base/);
  const output = execFileSync(process.execPath, ['scripts/reset-sandbox-demo.mjs'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  assert.match(output, /aucune suppression|npm run sandbox:reset -- --confirm/i);
});

test('Bac à sable dans Bolt : copie de démo hors du dossier du projet, jamais pour les données principales', async () => {
  const { mkdtemp, rm } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const temp = await mkdtemp(join(tmpdir(), 'synapse-tmp-'));
  try {
    const outside = storageFor({ SYNAPSE_SANDBOX_MODE: '1', SYNAPSE_ADP_DEMO: '1', SYNAPSE_SANDBOX_ID: 'abcdef123456', SYNAPSE_SANDBOX_OUTSIDE_PROJECT: '1', TMPDIR: temp });
    assert.equal(outside, join(temp, 'synapse360-sandbox-demo', 'abcdef123456') + '/');
    assert.ok(!outside.startsWith(root));
    const inside = storageFor({ SYNAPSE_SANDBOX_MODE: '1', SYNAPSE_ADP_DEMO: '1', SYNAPSE_SANDBOX_ID: 'abcdef123456', SYNAPSE_SANDBOX_OUTSIDE_PROJECT: '0', TMPDIR: temp });
    assert.ok(inside.endsWith('/data/.sandbox-demo/abcdef123456/'));
    // Hors bac à sable, l'option n'a aucun effet : les vraies données restent dans le projet.
    const core = storageFor({ SYNAPSE_SANDBOX_OUTSIDE_PROJECT: '1', TMPDIR: temp });
    assert.ok(core.startsWith(root) && core.endsWith('/data/'));
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});
