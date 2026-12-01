import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtemp, mkdir, copyFile, symlink, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

test('démarrage : crée un compte par personne du fichier collaborateurs puis préserve les données et identifiants', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'synapse-startup-'));
  try {
    await mkdir(join(directory, 'scripts'));
    await mkdir(join(directory, 'data/adp-demo'), { recursive: true });
    await mkdir(join(directory, 'data/demo-sirh-complet'), { recursive: true });
    for (const file of ['staff-policy.mjs','rgpd-policy.js','rgpd-pseudonym.mjs','dossier-fields.js', 'core-data.mjs', 'core-auth.mjs','supabase-auth.mjs','server-env.mjs','recette-env.mjs','device-verification.mjs','identity-onboarding.mjs','otp-mailer.mjs','account-activation.mjs','code-login.mjs','support-requests.mjs', 'core-demo.mjs', 'import-api.mjs', 'roster-build.mjs', 'shared-state.mjs', 'data-source.mjs', 'roster-store.mjs', 'settings-admin.mjs', 'preview-features.mjs', 'scripts/start-core.mjs', 'scripts/import-core-roster.mjs', 'scripts/prepare-core-accounts.mjs', 'data/adp-demo/collaborateurs.csv', 'data/demo-sirh-complet/43_core_identite_visuelle.csv']) {
      await copyFile(new URL('../' + file, import.meta.url), join(directory, file));
    }
    await symlink(fileURLToPath(new URL('../node_modules', import.meta.url)), join(directory, 'node_modules'), 'dir');
    const source = await readFile(join(directory, 'data/adp-demo/collaborateurs.csv'), 'utf8');
    const expected = source.split(/\r?\n/).filter(line => line.trim()).length - 1;
    const env = { ...process.env };
    delete env.SYNAPSE_ROSTER_SOURCE; delete env.SYNAPSE_VISUAL_SOURCE; delete env.SYNAPSE_ACCOUNTS_FILE;
    const run = () => execFileSync(process.execPath, ['scripts/start-core.mjs', '--initialize-only'], { cwd: directory, env });
    run();
    const accountsPath = join(directory, '.core-accounts.json');
    const rosterPath = join(directory, 'data/.core-roster.json');
    const accounts = await readFile(accountsPath, 'utf8');
    assert.equal(JSON.parse(accounts).length, expected);
    const roster = JSON.parse(await readFile(rosterPath, 'utf8'));
    assert.equal(roster.collaborateurs.length, expected);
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

