import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { buildHomeData } from '../home-data.js';
import { analyzeImport, parseCSV, rowsToCSV } from '../import-api.mjs';

const fixture = JSON.parse(await readFile(new URL('../data/collaborateurs.json', import.meta.url), 'utf8'));
const csv = await readFile(new URL('../data/collaborateurs.csv', import.meta.url), 'utf8');

test('accueil : référentiel partagé et absence de faux chiffres', () => {
  const result = buildHomeData(fixture, new Date(2026, 10, 3));
  assert.equal(result.loaded, fixture.collaborateurs.length);
  assert.equal(result.active, 18);
  assert.equal(result.joiners, 0);
  assert.equal(result.preview[0].name, 'Marie Dubois');
  assert.equal(result.preview[0].department, 'Direction');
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
      const result = await analyzeImport({csvContent:csv, filename:'collaborateurs.csv', mode:'create_modify', userId:'E002'});
      assert.equal(result.status, 'success', timezone);
      assert.deepEqual(result.summary, {read:18, created:0, modified:0, unchanged:18, rejected:0, warnings:0});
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
    const result = await analyzeImport({csvContent:rowsToCSV([row],headers),filename:'dates.csv',mode:'create_modify',userId:'E002'});
    assert.equal(result.rows[0].errors.some(e=>e.column==='date_naissance'), expectedError);
  }
});
