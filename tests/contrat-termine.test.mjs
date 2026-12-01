import assert from 'node:assert/strict';
import { readFile, writeFile, mkdtemp, mkdir, copyFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import { parseCSV, rowsToCSV } from '../import-api.mjs';
import { analyzeWorkforce } from '../adp-rules.js';
import { canEmployeeLogin } from '../supabase-auth.mjs';

// Un CDD dont la date de fin est dépassée mais dont la fiche est encore « PRESENT »
// (le RH n'a pas encore saisi la sortie) ne doit pas bloquer l'import du fichier
// collaborateurs : le compte est simplement inactif. Ce cas apparaît chaque jour
// dans un jeu de démonstration, à mesure que les dates de fin sont dépassées.
test('import : contrat terminé sur une fiche encore présente → compte inactif, import non bloqué', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'synapse-contrat-termine-'));
  try {
    await mkdir(join(directory, 'scripts'));
    await mkdir(join(directory, 'data'));
    for (const file of ['staff-policy.mjs', 'rgpd-policy.js','rgpd-pseudonym.mjs','dossier-fields.js', 'core-data.mjs', 'import-api.mjs', 'roster-build.mjs', 'shared-state.mjs', 'data-source.mjs', 'roster-store.mjs', 'settings-admin.mjs', 'preview-features.mjs', 'scripts/import-core-roster.mjs']) {
      await copyFile(new URL('../' + file, import.meta.url), join(directory, file));
    }
    const [headers, ...rows] = parseCSV(await readFile(new URL('../data/collaborateurs-test.csv', import.meta.url), 'utf8'));
    const col = name => headers.indexOf(name);
    const people = rows.filter(row => row.some(Boolean));
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    const target = people.find(row => row[col('profil_acces')] === 'COLLABORATEUR');
    target[col('type_contrat')] = 'CDD';
    target[col('date_fin_contrat')] = yesterday;
    if (col('statut_collaborateur') >= 0) target[col('statut_collaborateur')] = 'PRESENT';
    if (col('date_sortie') >= 0) target[col('date_sortie')] = '';
    if (col('compte_actif') >= 0) target[col('compte_actif')] = '';
    const source = join(directory, 'data/collaborateurs.csv');
    await writeFile(source, rowsToCSV(people.map(row => Object.fromEntries(headers.map((h, i) => [h, row[i]]))), headers));
    execFileSync(process.execPath, ['scripts/import-core-roster.mjs', source], { cwd: directory, stdio: 'pipe' });
    const roster = JSON.parse(await readFile(join(directory, 'data/.core-roster.json'), 'utf8'));
    const person = roster.collaborateurs.find(p => p.id === target[col('id_collaborateur')]);
    assert.ok(person, 'la personne est importée');
    assert.equal(person.compte_actif, 'Non');
    assert.equal(roster.collaborateurs.length, people.length);
    // Qualité des données : le cas est signalé (sortie à saisir ou contrat à prolonger).
    const analysis = analyzeWorkforce(roster.collaborateurs, {}, roster.services || {});
    assert.ok(analysis.summary.qualityPeople.contractEndedStillPresent.includes(person.id));
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('connexion Supabase : la date de fin contractuelle prime sur un compte encore actif', () => {
  const dossier = {
    statut_collaborateur: 'PRESENT',
    compte_actif: true,
    profil_acces: 'COLLABORATEUR',
    sirh_employment_details: { date_fin_contrat: new Date(Date.now() - 86400000).toISOString().slice(0, 10) }
  };
  assert.equal(canEmployeeLogin(dossier), false);
  dossier.sirh_employment_details.date_fin_contrat = null;
  assert.equal(canEmployeeLogin(dossier), true);
});
