// Génère des absences FICTIVES (maladie, accident du travail, maladie professionnelle,
// absence injustifiée) pour l'onglet Absentéisme de la démo ADP.
// Les dates sont exprimées en jours avant la date du jour pour que la démo reste exploitable.
// Usage : node scripts/generate-absences-demo.mjs
import { readFile, writeFile } from 'node:fs/promises';
import { parseCSV } from '../import-api.mjs';

const REFERENCE = Date.parse('2026-11-11T12:00:00Z');
const source = new URL('../data/adp-demo/collaborateurs.csv', import.meta.url);
const target = new URL('../data/adp-demo/absences.csv', import.meta.url);
const [headers, ...rows] = parseCSV((await readFile(source, 'utf8')).replace(/^﻿/, ''));
const people = rows.filter(row => row.some(Boolean)).map(row => Object.fromEntries(headers.map((h, i) => [h, (row[i] || '').trim()])));

let seed = 4242026;
const random = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const between = (min, max) => Math.floor(min + random() * (max - min + 1));
const length = () => { const r = random(); return r < 0.55 ? between(1, 3) : r < 0.8 ? between(4, 7) : r < 0.95 ? between(8, 30) : between(31, 90); };

const absences = [];
for (const person of people.filter(p => p.type_contrat !== 'Freelance')) {
  const seniority = Math.floor((REFERENCE - Date.parse(person.date_embauche + 'T12:00:00Z')) / 86400000);
  const exit = person.date_sortie ? Math.floor((REFERENCE - Date.parse(person.date_sortie + 'T12:00:00Z')) / 86400000) : 0;
  const window = Math.min(420, seniority);
  if (window < 10) continue;
  const add = (reason, days) => {
    const begin = between(Math.max(exit + days, 1), window);
    absences.push([person.id_collaborateur, reason, begin, Math.max(exit, begin - days + 1)]);
  };
  const stops = random() < 0.45 ? (random() < 0.35 ? 2 : 1) + (random() < 0.1 ? 1 : 0) : 0;
  for (let i = 0; i < stops; i++) add('MALADIE', length());
  if (random() < 0.03) add('ACCIDENT_TRAVAIL', between(3, 45));
  if (random() < 0.01) add('MALADIE_PRO', between(20, 80));
  if (random() < 0.04) add('ABSENCE_INJUSTIFIEE', 1);
}
absences.sort((a, b) => a[0].localeCompare(b[0]) || b[2] - a[2]);
const csv = ['id_collaborateur,motif,debut_jours_avant_aujourdhui,fin_jours_avant_aujourdhui', ...absences.map(a => a.join(','))].join('\n') + '\n';
await writeFile(target, csv);
console.log(`${absences.length} absences fictives écrites dans data/adp-demo/absences.csv`);
