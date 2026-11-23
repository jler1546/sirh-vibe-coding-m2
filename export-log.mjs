// Export des données collaborateurs : description contrôlée de l'export pour le journal des modifications.
// Le fichier est fabriqué dans le navigateur (people-export.js) ; ici on ne garde que des comptes et des noms
// de colonnes, jamais une valeur exportée.
import { EXPORT_COLUMNS } from './people-export.js';

const SOURCES = { administration: 'Administration', 'tableau-de-bord': 'Tableau de bord' };
const POPULATIONS = { courants: 'collaborateurs actuels', anciens: 'anciens collaborateurs', tous: 'actuels et anciens' };
const FORMATS = { xlsx: 'Excel', csv: 'CSV' };
// Colonnes sensibles signalées dans le journal.
const SALARY_GROUP = 'Rémunération';
const PERSONAL_KEYS = new Set(['naissance', 'age', 'sexe', 'email_perso', 'telephone_perso', 'adresse']);

export function describeExport({ source, population, format, people, columns } = {}) {
  if (!SOURCES[source]) return { error: 'Origine de l’export inconnue.' };
  if (!FORMATS[format]) return { error: 'Format inconnu.' };
  const count = Number(people);
  if (!Number.isInteger(count) || count < 0 || count > 100000) return { error: 'Nombre de personnes invalide.' };
  if (!Array.isArray(columns) || !columns.length || columns.length > EXPORT_COLUMNS.length) return { error: 'Choisissez au moins une colonne.' };
  const known = new Map(EXPORT_COLUMNS.map(column => [column.key, column]));
  if (columns.some(key => !known.has(key))) return { error: 'Colonne inconnue.' };
  const unique = [...new Set(columns)];
  const salary = unique.filter(key => known.get(key).group === SALARY_GROUP).map(key => known.get(key).label);
  const personal = unique.filter(key => PERSONAL_KEYS.has(key)).map(key => known.get(key).label);
  const populations = (Array.isArray(population) ? population : [population]).filter(value => POPULATIONS[value]);
  const result = {
    ok: true,
    source: SOURCES[source],
    population: populations.length ? populations.map(value => POPULATIONS[value]).join(', ') : 'selon les filtres',
    format: FORMATS[format],
    people: count,
    columns: unique.length,
    salary,
    personal,
  };
  return { ...result, summary: exportSummary(result) };
}

/** Résumé lisible pour le journal (aucune donnée exportée). */
export function exportSummary(result) {
  if (!result?.ok) return '';
  const parts = [`${result.source}`, `${result.format}`, `${result.people} personne${result.people > 1 ? 's' : ''} (${result.population})`, `${result.columns} colonne${result.columns > 1 ? 's' : ''}`];
  parts.push(result.salary.length ? `dont données salariales : ${result.salary.join(', ')}` : 'sans donnée salariale');
  if (result.personal.length) parts.push(`données personnelles : ${result.personal.join(', ')}`);
  return parts.join(' · ');
}
