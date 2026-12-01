import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, copyFile, symlink, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { parseCSV } from '../import-api.mjs';

test('Le lancement distingue le sandbox, la recette ADP et les données Core RH', async () => {
  const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(pkg.scripts.dev, 'node scripts/start-sandbox-demo.mjs');
  assert.equal(pkg.scripts['dev:adp'], 'node scripts/start-adp-demo.mjs');
  assert.equal(pkg.scripts['dev:core'], 'node scripts/start-core.mjs');
});

test('La recette ADP conserve un mot de passe fictif stable même après réinitialisation locale', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'synapse-adp-stable-'));
  const files = [
    'package.json', 'self-profile.mjs','pdf-entretien.mjs', 'staff-policy.mjs','rgpd-policy.js','rgpd-pseudonym.mjs','dossier-fields.js', 'core-data.mjs', 'core-auth.mjs','supabase-auth.mjs','server-env.mjs','recette-env.mjs','device-verification.mjs','identity-onboarding.mjs','otp-mailer.mjs','account-activation.mjs','code-login.mjs','password-reset.mjs','support-requests.mjs', 'core-demo.mjs',
    'import-api.mjs', 'roster-build.mjs', 'shared-state.mjs', 'data-source.mjs', 'roster-store.mjs', 'settings-admin.mjs', 'preview-features.mjs', 'ged-api.mjs','ged-db.mjs', 'pdf-generator.mjs',
    'alert-config.js','alert-common.js','alert-dates.js','alert-services.js','finContratAlertService.js','periodeEssaiAlertService.js','ancienneteAlertService.js','adp-rules.js', 'adp-medical.mjs','adp-medical-export.mjs','import-report.mjs','xlsx-writer.js', 'position-titles.js',
    'scripts/start-core.mjs', 'scripts/start-adp-demo.mjs',
    'scripts/import-core-roster.mjs', 'scripts/prepare-core-accounts.mjs',
    'data/collaborateurs-test.csv',
    'data/adp-demo/collaborateurs.csv', 'data/adp-demo/visites.csv',
    'data/demo-sirh-complet/43_core_identite_visuelle.csv'
  ];
  try {
    for (const file of files) {
      await mkdir(dirname(join(dir, file)), { recursive: true });
      await copyFile(new URL('../' + file, import.meta.url), join(dir, file));
    }
    await symlink(fileURLToPath(new URL('../node_modules', import.meta.url)), join(dir, 'node_modules'), 'dir');
    const run = () => execFileSync(process.execPath, ['scripts/start-adp-demo.mjs', '--initialize-only'], { cwd: dir, stdio: 'pipe', timeout: 90000 });
    const credentialsPath = join(dir, 'data/.adp-demo/.core-credentials.csv');
    const rosterPath = join(dir, 'data/.adp-demo/.core-roster.json');
    // Mot de passe individuel du compte 1002, repris de la colonne mot_de_passe du CSV de démo.
    const source = parseCSV(await readFile(join(dir, 'data/adp-demo/collaborateurs.csv'), 'utf8'));
    const sourcePasswordIndex = source[0].indexOf('mot_de_passe');
    assert.notEqual(sourcePasswordIndex, -1);
    const sourceRh = source.find(row => row[0] === '1002');
    const expectedPassword = sourceRh[sourcePasswordIndex], expectedEmail = sourceRh[source[0].indexOf('email')];

    const check = async () => {
      const rows = parseCSV(await readFile(credentialsPath, 'utf8'));
      const cols = rows[0];
      const id = cols.indexOf('id_collaborateur');
      const email = cols.indexOf('email');
      const pass = cols.indexOf('mot_de_passe');
      assert.equal(rows.length - 1, source.filter(row => row.some(Boolean)).length - 1);
      const rh = rows.slice(1).find(row => row[id] === '1002');
      assert.ok(rh);
      assert.equal(rh[email], expectedEmail);
      assert.equal(rh[pass], expectedPassword);
      assert.equal(JSON.parse(await readFile(rosterPath, 'utf8')).collaborateurs.length, source.filter(row => row.some(Boolean)).length - 1);
    };

    run();
    await check();
    const previous = await readFile(credentialsPath, 'utf8');

    run();
    await check();
    assert.equal(await readFile(credentialsPath, 'utf8'), previous);

    // Bolt peut perdre les fichiers de runtime, versionnés nulle part.
    // Le démarrage suivant reconstruit les comptes avec la même valeur.
    await rm(join(dir, 'data/.adp-demo'), { recursive: true, force: true });
    run();
    await check();
    assert.equal(await readFile(credentialsPath, 'utf8'), previous);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

