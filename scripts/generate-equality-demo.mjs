// Génère l'historique FICTIF utilisé par l'Index égalité professionnelle en démo ADP.
// Les dates sont exprimées en jours avant la date du jour pour que la démo
// reste exploitable quelle que soit la date de lancement.
// Usage : node scripts/generate-equality-demo.mjs
import { readFile, writeFile } from 'node:fs/promises';
import { parseCSV } from '../import-api.mjs';
import { defaultRosterSource } from '../core-data.mjs';

const source = defaultRosterSource;
const target = new URL('../data/adp-demo/egalite-professionnelle.csv', import.meta.url);
const [headers, ...rows] = parseCSV((await readFile(source, 'utf8')).replace(/^﻿/, ''));
const people = rows.filter(row => row.some(Boolean)).map(row => Object.fromEntries(headers.map((h, i) => [h, (row[i] || '').trim()])));

// Générateur pseudo-aléatoire déterministe : le fichier est identique à chaque exécution.
let seed = 20261111;
const random = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const offset = (min = 10, max = 350) => Math.floor(min + random() * (max - min));

// Événements toujours postérieurs à l'embauche (dates relatives à aujourd'hui, référence ci-dessous).
const REFERENCE = Date.parse('2026-11-13T12:00:00Z');
const seniority = p => Math.floor((REFERENCE - Date.parse(p.date_embauche + 'T12:00:00Z')) / 86400000);
const eligible = people.filter(p => p.statut_collaborateur === 'PRESENT' && ['CDI', 'CDD'].includes(p.type_contrat) && seniority(p) > 40);
const events = [];
for (const person of eligible) {
  const woman = person.sexe === 'FEMME', max = Math.min(350, seniority(person) - 1);
  if (random() < (woman ? 0.52 : 0.6)) events.push([person.id_collaborateur, 'AUGMENTATION', offset(10, max)]);
  if (random() < (woman ? 0.09 : 0.13)) events.push([person.id_collaborateur, 'PROMOTION', offset(10, max)]);
}
// Retours de congé maternité : chaque salariée est augmentée après son retour.
const age = p => 2026 - Number(p.date_naissance.slice(0, 4));
const mothers = eligible.filter(p => p.sexe === 'FEMME' && age(p) >= 27 && age(p) <= 40 && seniority(p) > 320).slice(0, 6);
for (const person of mothers) {
  const back = offset(60, 300);
  events.push([person.id_collaborateur, 'RETOUR_MATERNITE', back]);
  if (!events.some(([id, type, days]) => id === person.id_collaborateur && type === 'AUGMENTATION' && days < back)) {
    events.push([person.id_collaborateur, 'AUGMENTATION', Math.max(1, back - offset(5, 40))]);
  }
}
events.sort((a, b) => a[0].localeCompare(b[0]) || b[2] - a[2]);
const csv = ['id_collaborateur,evenement,jours_avant_aujourdhui', ...events.map(e => e.join(','))].join('\n') + '\n';
await writeFile(target, csv);
console.log(`${events.length} événements fictifs écrits dans data/adp-demo/egalite-professionnelle.csv`);
