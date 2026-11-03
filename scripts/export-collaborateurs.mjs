// Reconstruit le CSV des 19 colonnes d'import depuis le référentiel partagé.
import { readFile, writeFile } from 'node:fs/promises';
import { COLUMN_NAMES, rowsToCSV } from '../import-api.mjs';
const source = new URL('../data/collaborateurs.json', import.meta.url);
const destination = new URL('../data/collaborateurs.csv', import.meta.url);
const data = JSON.parse(await readFile(source, 'utf8'));
const fields = { id_collaborateur: 'id', niveau_classification: 'classification', profil_acces: 'role' };
const rows = data.collaborateurs.map(employee => Object.fromEntries(
  COLUMN_NAMES.map(column => [column, employee[fields[column] || column]])
));
await writeFile(destination, rowsToCSV(rows, COLUMN_NAMES), 'utf8');
console.log(`CSV actualisé : ${rows.length} collaborateurs, ${COLUMN_NAMES.length} colonnes.`);
