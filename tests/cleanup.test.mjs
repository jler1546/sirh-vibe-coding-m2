import assert from 'node:assert/strict';
import { readFile, mkdtemp, mkdir, copyFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { test, after } from 'node:test';
import { buildHomeData } from '../home-data.js';
// Importer le jeu partagé dans un environnement jetable : ne jamais lire ou
// remplacer le référentiel local utilisé par le développeur.
const directory = await mkdtemp(join(tmpdir(), 'synapse-roster-test-'));
after(() => rm(directory, { recursive: true, force: true }));
await mkdir(join(directory, 'scripts'));
await mkdir(join(directory, 'data'));
for (const file of ['staff-policy.mjs','rgpd-policy.js','rgpd-pseudonym.mjs','dossier-fields.js', 'core-data.mjs', 'import-api.mjs', 'roster-build.mjs', 'shared-state.mjs', 'data-source.mjs', 'roster-store.mjs', 'settings-admin.mjs', 'preview-features.mjs', 'scripts/import-core-roster.mjs', 'scripts/export-collaborateurs.mjs', 'data/collaborateurs-test.csv']) {
  await copyFile(new URL('../' + file, import.meta.url), join(directory, file));
}
execFileSync(process.execPath, ['scripts/import-core-roster.mjs'], { cwd: directory, env: { ...process.env, SYNAPSE_ROSTER_SOURCE: 'data/collaborateurs-test.csv' } });
execFileSync(process.execPath, ['scripts/export-collaborateurs.mjs'], { cwd: directory });
const { analyzeImport, parseCSV, rowsToCSV } = await import(pathToFileURL(join(directory, 'import-api.mjs')));
const fixture = JSON.parse(await readFile(join(directory, 'data/.core-roster.json'), 'utf8'));
const csv = await readFile(join(directory, '.core-roster-export.csv'), 'utf8');
const adminId = fixture.collaborateurs.find(employee => employee.role === 'RH_ADMIN').id;

test('accueil : référentiel partagé et absence de faux chiffres', () => {
  const result = buildHomeData(fixture, new Date(2026, 10, 3));
  assert.equal(result.loaded, fixture.collaborateurs.length);
  assert.equal(result.loaded, 100);
  assert.equal(result.active, 80);
  assert.equal(result.activeEmployees, 74);
  assert.equal(result.activeProviders, 6);
  assert.equal(result.joiners, 0);
  assert.equal(result.preview[0].name, 'Romain AUBERT');
  assert.equal(result.preview[0].department, 'Comptabilité');
  assert.equal(buildHomeData({ collaborateurs: [] }).loaded, 0);
  assert.throws(() => buildHomeData({}), /invalide/);
});

test('accueil : dates limites, future embauche et dates invalides', () => {
  const employee = (id, start, end) => ({id, date_embauche:start, date_fin_contrat:end});
  const result = buildHomeData({collaborateurs:[
    employee('fin-aujourdhui', '2026-11-01', '2026-11-03'),
    employee('sorti', '2026-10-01', '2026-11-02'),
    employee('futur', '2026-11-04', null),
    employee('invalide', '2026-02-30', null)
  ]}, new Date(2026, 10, 3));
  assert.equal(result.active, 1);
  assert.equal(result.joiners, 1);
  assert.deepEqual(result.preview.map(e=>e.status), ['Actif','Sorti','À venir','À vérifier']);
});

test('CSV : réimport sans changement et dates indépendantes du fuseau', async () => {
  const previous = process.env.TZ;
  try {
    for (const timezone of ['Europe/Paris','America/Los_Angeles','UTC']) {
      process.env.TZ = timezone;
      const result = await analyzeImport({csvContent:csv, filename:'collaborateurs.csv', mode:'create_modify', userId:adminId});
      assert.equal(result.status, 'success', timezone);
      assert.deepEqual(result.summary, {read:100, created:0, modified:0, unchanged:100, rejected:0, warnings:0});
    }
  } finally {
    if (previous === undefined) delete process.env.TZ; else process.env.TZ = previous;
  }
});

test('CSV : rejette un jour impossible et accepte le 29 février bissextile', async () => {
  const [headers, ...values] = parseCSV(csv);
  const row = Object.fromEntries(headers.map((header,i)=>[header, values[0][i]]));
  for (const [date, expectedError] of [['2026-02-30',true],['2024-02-29',false]]) {
    row.date_naissance = date;
    const result = await analyzeImport({csvContent:rowsToCSV([row],headers),filename:'dates.csv',mode:'create_modify',userId:adminId});
    assert.equal(result.rows[0].errors.some(e=>e.column==='date_naissance'), expectedError);
  }
});

test('CSV : rejette les contrats et classifications inconnus', async () => {
  const [headers, first] = parseCSV(csv);
  for (const field of ['type_contrat', 'niveau_classification']) {
    const row = Object.fromEntries(headers.map((header, i) => [header, first[i]]));
    row[field] = 'VALEUR_INCONNUE';
    const result = await analyzeImport({ csvContent: rowsToCSV([row], headers), filename: 'invalid.csv', mode: 'create_modify', userId: adminId });
    assert.ok(result.rows[0].errors.some(error => error.column === field));
  }
});

test('accueil : soldes personnels réels, zéro conservé et suivi absent non inventé', async () => {
  const { buildAbsenceBubbles } = await import('../home-data.js');
  const bubbles=buildAbsenceBubbles({solde_cp:0,solde_rtt:3.5});
  assert.equal(bubbles[0].value,'0 jours');
  assert.equal(bubbles[1].value,'3,5 jours');
  assert.equal(buildAbsenceBubbles({})[0].value,'Non renseigné');
  assert.equal(bubbles[2].value,'Consulter le module');
  assert.equal(bubbles[3].value,'Non disponible');
});

