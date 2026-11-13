import test from 'node:test';
import assert from 'node:assert/strict';
import { inflateRawSync } from 'node:zlib';
import { buildXlsx } from '../xlsx-writer.js';
import { buildPeopleWorkbook, EXPORT_COLUMNS } from '../people-export.js';

// Lit les entrées (non compressées) d'une archive ZIP générée par xlsx-writer.
async function entries(blob) {
  const bytes = Buffer.from(await blob.arrayBuffer()), files = new Map();
  for (let offset = 0; bytes.readUInt32LE(offset) === 0x04034b50;) {
    const method = bytes.readUInt16LE(offset + 8), size = bytes.readUInt32LE(offset + 18), nameLength = bytes.readUInt16LE(offset + 26), extra = bytes.readUInt16LE(offset + 28);
    const start = offset + 30 + nameLength + extra, data = bytes.subarray(start, start + size);
    files.set(bytes.toString('utf8', offset + 30, offset + 30 + nameLength), (method ? inflateRawSync(data) : data).toString('utf8'));
    offset = start + size;
  }
  return files;
}

test('xlsx : archive valide, en-tête figé, filtre automatique, dates et nombres typés, texte échappé', async () => {
  const files = await entries(buildXlsx([{ name: 'Liste', columns: [{ label: 'Nom' }, { label: 'Entrée', type: 'date' }, { label: 'Salaire', type: 'number' }], rows: [['A & <B>', '2022-02-01', 2725.5], ['C', '', null]] }]));
  for (const part of ['[Content_Types].xml', '_rels/.rels', 'xl/workbook.xml', 'xl/styles.xml', 'xl/worksheets/sheet1.xml']) assert.ok(files.has(part), part);
  const sheet = files.get('xl/worksheets/sheet1.xml');
  assert.match(sheet, /<pane ySplit="1"/); assert.match(sheet, /<autoFilter ref="A1:C3"\/>/);
  assert.match(sheet, /A &amp; &lt;B&gt;/); assert.match(sheet, /<c r="B2" s="2"><v>44593<\/v><\/c>/); assert.match(sheet, /<c r="C2"><v>2725.5<\/v><\/c>/);
  assert.doesNotMatch(sheet, /r="B3"/);
  assert.match(files.get('xl/styles.xml'), /formatCode="dd\/mm\/yyyy"/);
});

test('export : colonnes choisies, tri par nom, manager et feuille des filtres', async () => {
  const people = [
    { id: '2', nom: 'ZOLA', prenom: 'Emile', id_manager: '1', code_service: 'RH', sexe: 'Homme', salaire_brut_mensuel: 3000, date_naissance: '1990-06-01' },
    { id: '1', nom: 'ADAM', prenom: 'Lou', code_service: 'RH', sexe: 'Femme', salaire_brut_mensuel: 4000, date_naissance: '1980-01-01' }];
  const files = await entries(buildPeopleWorkbook(people, ['id', 'nom', 'manager', 'sexe', 'salaire_annuel', 'service', 'age'], { services: { RH: 'Ressources humaines' }, date: '2026-11-13', filters: [['Service', 'RH']] }));
  const sheet = files.get('xl/worksheets/sheet1.xml');
  const order = EXPORT_COLUMNS.filter(c => ['id', 'nom', 'manager', 'sexe', 'salaire_annuel', 'service', 'age'].includes(c.key)).map(c => c.label);
  assert.ok(order.every(label => sheet.includes(label)));
  assert.ok(sheet.indexOf('ADAM') < sheet.indexOf('ZOLA'));
  assert.match(sheet, /Lou ADAM/); assert.match(sheet, /<v>36000<\/v>/); assert.match(sheet, /Ressources humaines/); assert.match(sheet, /<v>46<\/v>/);
  assert.match(files.get('xl/worksheets/sheet2.xml'), /Nombre de personnes/);
  assert.match(files.get('xl/workbook.xml'), /name="Filtres"/);
});
