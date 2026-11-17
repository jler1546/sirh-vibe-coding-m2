import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtemp, mkdir, copyFile, symlink, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

test('démarrage : crée 100 comptes puis préserve les données et identifiants', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'synapse-startup-'));
  try {
    await mkdir(join(directory, 'scripts'));
    await mkdir(join(directory, 'data'));
    for (const file of ['staff-policy.mjs','dossier-fields.js', 'core-data.mjs', 'core-auth.mjs', 'core-demo.mjs', 'import-api.mjs', 'scripts/start-core.mjs', 'scripts/import-core-roster.mjs', 'scripts/prepare-core-accounts.mjs', 'data/collaborateurs-test.csv']) {
      await copyFile(new URL('../' + file, import.meta.url), join(directory, file));
    }
    await symlink(fileURLToPath(new URL('../node_modules', import.meta.url)), join(directory, 'node_modules'), 'dir');
    const run = () => execFileSync(process.execPath, ['scripts/start-core.mjs', '--initialize-only'], { cwd: directory });
    run();
    const accountsPath = join(directory, '.core-accounts.json');
    const rosterPath = join(directory, 'data/.core-roster.json');
    const accounts = await readFile(accountsPath, 'utf8');
    assert.equal(JSON.parse(accounts).length, 100);
    const roster = JSON.parse(await readFile(rosterPath, 'utf8'));
    assert.equal(roster.collaborateurs.length, 100);
    roster.collaborateurs[0].prenom = 'Essai conservé';
    const changed = JSON.stringify(roster);
    await writeFile(rosterPath, changed);
    run();
    assert.equal(await readFile(rosterPath, 'utf8'), changed);
    assert.equal(await readFile(accountsPath, 'utf8'), accounts);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

