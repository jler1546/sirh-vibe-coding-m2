// Synchronise data/adp-demo/referentiel-collaborateurs.csv avec un export de la feuille Google
// « Fichier collaborateurs SYNAPSE » (JSON {values: [[...]]} renvoyé par l'API Sheets, valeurs affichées).
// Usage : node scripts/sync-collaborateurs-sheet.mjs export-feuille.json
// Les colonnes et l'ordre des lignes de la feuille sont repris ; les dates jj/mm/aaaa et les
// nombres à virgule affichés par Sheets sont remis au format du CSV (aaaa-mm-jj, point décimal).
import { readFile, writeFile } from 'node:fs/promises';
import { parseCSV } from '../import-api.mjs';
import { defaultRosterSource, syncedRosterSource } from '../core-data.mjs';

const [sheetHeaders, ...sheetRows] = JSON.parse(await readFile(process.argv[2], 'utf8')).values;
const [csvHeaders, ...csvRows] = parseCSV((await readFile(defaultRosterSource, 'utf8')).replace(/^﻿/, '')).filter(row => row.some(Boolean));
const csvById = new Map(csvRows.map(row => [row[csvHeaders.indexOf('id_collaborateur')], row]));
const headers = csvHeaders.filter(header => header !== 'mot_de_passe');
if (headers.some(header => !sheetHeaders.includes(header))) throw new Error('Une colonne du référentiel manque dans la feuille.');

// Remet une valeur affichée par Sheets au format d'origine du CSV (même colonne, même collaborateur).
function restore(value, original) {
  value = String(value ?? '').replace(/[  ]/g, ' ').trim();
  const date = value.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (date) value = `${date[3]}-${date[2]}-${date[1]}`;
  else if (/^-?\d+,\d+$/.test(value)) value = value.replace(',', '.');
  // Même valeur numérique que l'original : garder l'écriture d'origine (ex. 2725.00, 17.0).
  if (original !== undefined && original !== value && /^-?\d+(\.\d+)?$/.test(value) && /^-?\d+(\.\d+)?$/.test(original) && Number(value) === Number(original)) return original;
  return value;
}
const quote = value => /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
const lines = [headers.join(',')];
for (const row of sheetRows) {
  const original = csvById.get(row[sheetHeaders.indexOf('id_collaborateur')]);
  lines.push(headers.map(header => quote(restore(row[sheetHeaders.indexOf(header)], original?.[csvHeaders.indexOf(header)]))).join(','));
}
await writeFile(syncedRosterSource, lines.join('\r\n') + '\r\n');
console.log(`${sheetRows.length} collaborateurs × ${headers.length} colonnes écrits dans data/adp-demo/referentiel-collaborateurs.csv`);
