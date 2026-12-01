import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, copyFile, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

// Moteur d'import copié dans un dossier temporaire : son référentiel (data/.core-roster.json) est isolé.
const FILES = ['import-api.mjs', 'roster-store.mjs', 'data-source.mjs', 'dossier-fields.js', 'staff-policy.mjs', 'rgpd-policy.js','rgpd-pseudonym.mjs','core-data.mjs', 'import-report.mjs', 'xlsx-writer.js', 'settings-admin.mjs', 'preview-features.mjs'];
const fixture = new URL('./fixtures/matrice-import-partiel.csv', import.meta.url);
async function sandbox() {
  const dir = await mkdtemp(join(tmpdir(), 'synapse-import-partiel-'));
  for (const file of FILES) await copyFile(new URL('../' + file, import.meta.url), join(dir, file));
  await mkdir(join(dir, 'data'), { recursive: true });
  const roster = { services: { COMPTA: 'Finance', DIR: 'Direction générale' }, collaborateurs: [
    { id: '1035', nom: 'ROUSSEAU', prenom: 'Sophie', role: 'MANAGER', code_service: 'COMPTA', type_contrat: 'CDI', date_embauche: '2020-01-01', statut_collaborateur: 'Courant', compte_actif: 'Oui' },
    { id: '1002', nom: 'BERNARD', prenom: 'Adam', role: 'RH_ADMIN', code_service: 'DIR', type_contrat: 'CDI', date_embauche: '2015-01-01', statut_collaborateur: 'Courant', compte_actif: 'Oui' },
  ] };
  await writeFile(join(dir, 'data/.core-roster.json'), JSON.stringify(roster));
  const api = await import(pathToFileURL(join(dir, 'import-api.mjs')) + '?t=' + Date.now());
  const report = await import(pathToFileURL(join(dir, 'import-report.mjs')));
  const { buildXlsx } = await import(pathToFileURL(join(dir, 'xlsx-writer.js')));
  return { dir, api, report, buildXlsx, roster: () => readFile(join(dir, 'data/.core-roster.json'), 'utf8').then(JSON.parse) };
}

test('Jeu d’essai : matrice dossier 5 créées / 5 rejetées, référentiel 6 créées / 4 rejetées', async () => {
  const { dir, api } = await sandbox();
  try {
    const csvContent = await readFile(fixture, 'utf8');
    const dossier = await api.analyzeImport({ csvContent, filename: 'matrice.csv', mode: 'create', userId: '1002', dossierOnly: true });
    assert.equal(dossier.status, 'partial');
    assert.deepEqual([dossier.summary.created, dossier.summary.rejected], [5, 5]);
    const referentiel = await api.analyzeImport({ csvContent, filename: 'matrice.csv', mode: 'create', userId: '1002' });
    assert.deepEqual([referentiel.summary.created, referentiel.summary.rejected], [6, 4]);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test('Import partiel : seules les lignes valides sont écrites, même si une ligne en erreur est envoyée', async () => {
  const { dir, api, report, buildXlsx, roster } = await sandbox();
  try {
    const csvContent = await readFile(fixture, 'utf8');
    const analysis = await api.analyzeImport({ csvContent, filename: 'matrice.csv', mode: 'create', userId: '1002', dossierOnly: true });
    // On envoie volontairement toutes les lignes, y compris les 5 en erreur.
    const result = await api.executeImport({ csvContent, filename: 'matrice.csv', mode: 'create', userId: '1002', dossierOnly: true,
      acceptedRowLines: analysis.rows.map(r => r.line), acceptedWarnings: [] });
    assert.equal(result.status, 'partial');
    assert.equal(result.summary.created, 5);
    const ids = (await roster()).collaborateurs.map(p => p.id);
    for (const id of ['1252', '1253', '1254', '1255', '1256']) assert.ok(ids.includes(id), id);
    for (const id of ['1257', '1258', '1259', '1260']) assert.ok(!ids.includes(id), id);
    assert.equal((await roster()).collaborateurs.find(p => p.id === '1254').date_naissance, '1990-06-21', 'date jj/mm/aaaa convertie');

    // Historique : lignes importées et rejetées, avec nom et prénom.
    const [record] = await api.getHistory();
    assert.equal(record.id, result.importId);
    assert.equal(record.type, 'dossier');
    assert.deepEqual(record.importedLines.map(l => [l.line, l.id, l.prenom, l.action]),
      [[2, '1252', 'Clara', 'create'], [3, '1253', 'Karim', 'create'], [4, '1254', 'Inès', 'create'], [5, '1255', 'Hugo', 'create'], [6, '1256', 'Nadia', 'create']]);
    assert.deepEqual(record.rejectedLines.map(l => l.line), [7, 8, 9, 10, 11]);
    assert.equal(record.rejectedLines.find(l => l.line === 9).nom, 'VASSEUR');

    // Rapport définitif : JSON, CSV et Excel cohérents, sans donnée exclue.
    const model = report.reportFromHistory(record, { authorName: 'Adam BERNARD' });
    assert.equal(model.kind, 'definitif');
    assert.deepEqual([model.imported.length, model.rejected.length, model.warnings.length], [5, 5, 0]);
    assert.match(model.notes[0], /Identifiant en double \(1257\).*toutes les lignes/);
    const sexe = model.rejected.find(r => r.line === 9).errors.filter(e => e.column === 'sexe');
    assert.ok(sexe.every(e => !/^sexe :/.test(e.problem)), 'colonne non répétée dans le message');
    const csv = report.reportCsv(model);
    for (const part of ['RAPPORT D\'IMPORT — SYNAPSE 360', 'BILAN', 'LIGNES IMPORTÉES', 'Ligne 2 — 1252 Clara LEMAIRE : Création', 'ANOMALIES', 'Ligne 10 — code_service : Service inconnu. Reçu : « FINANCE ». Services acceptés : COMPTA, DIR. Utilisez']) assert.ok(csv.includes(part), part);
    const sheets = report.reportSheets(model);
    assert.deepEqual(sheets.map(s => s.name), ['Bilan', 'Importées', 'Rejetées', 'Vigilances']);
    assert.equal(sheets[2].rows.length, model.rejected.reduce((n, r) => n + r.errors.length, 0));
    const xlsx = Buffer.from(await buildXlsx(sheets).arrayBuffer()).toString('utf8');
    for (const name of ['Bilan', 'Importées', 'Rejetées', 'Vigilances']) assert.ok(xlsx.includes(`<sheet name="${name}"`), name);
    const fixtureText = await readFile(fixture, 'utf8');
    const secrets = [...fixtureText.matchAll(/[a-z.]+@personnel\.example|0600\d{6}|12 rue des Lilas/g)].map(m => m[0]);
    assert.ok(secrets.length > 0);
    for (const output of [JSON.stringify(model), csv, xlsx]) {
      for (const secret of secrets) assert.ok(!output.includes(secret), secret);
      for (const salary of ['3900', '2350', '5200']) assert.ok(!output.includes(salary), salary);
    }
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test('Rapport prévisionnel et ancien historique sans détail des lignes importées', async () => {
  const { dir, api, report } = await sandbox();
  try {
    const csvContent = await readFile(fixture, 'utf8');
    const analysis = await api.analyzeImport({ csvContent, filename: 'matrice.csv', mode: 'create', userId: '1002' });
    const preview = report.reportFromAnalysis(analysis, { filename: 'matrice.csv', mode: 'create', type: 'referentiel' });
    assert.equal(preview.kind, 'previsionnel');
    assert.deepEqual([preview.imported.length, preview.rejected.length], [6, 4]);
    assert.match(preview.notes[0], /seule la seconde ligne est rejetée/);
    assert.ok(report.reportCsv(preview).includes('LIGNES À IMPORTER'));
    const old = report.reportFromHistory({ id: 'IMP-1', date: '2026-11-01T10:00:00Z', filename: 'ancien.csv', mode: 'create_modify', status: 'success', summary: { read: 1, created: 1 }, rejectedLines: [], warningLines: [] });
    assert.equal(old.imported.length, 0);
    assert.match(old.notes.at(-1), /antérieur/);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test('Aperçu (étape 2) : le bilan est accessible dès qu’une ligne est importable', async () => {
  const source = await readFile(new URL('../core-rh.js', import.meta.url), 'utf8');
  assert.ok(!source.includes('const hasValid = errorRows.length === 0'), 'ancienne condition bloquante retirée');
  assert.match(source, /const importable = importableRowsOf\(a\);\s*const hasValid = importable\.length > 0;/);
  const body = source.match(/function importableRowsOf\(analysis\)\{([\s\S]*?)\n\}/)[1];
  const importableRowsOf = new Function('analysis', body);
  const rows = [
    { state: 'valid', action: 'create' }, { state: 'error', action: 'create' },
    { state: 'warning', action: 'modify' }, { state: 'valid', action: 'none' }, { state: 'warning', action: 'exists' },
  ];
  assert.equal(importableRowsOf({ rows }).length, 2);
  assert.equal(importableRowsOf({ rows: [{ state: 'error', action: 'create' }] }).length, 0);
});
