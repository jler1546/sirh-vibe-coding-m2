// Historiques RH en fichiers CSV : absences et événements de l'Index égalité professionnelle.
// En démo ADP : fichiers fictifs versionnés (dates relatives à aujourd'hui). Sinon : fichier local facultatif.
import { readFile } from 'node:fs/promises';
import { parseCSV } from './import-api.mjs';
import { civilToday, isCivilDate } from './adp-rules.js';

const FILES = { absences: 'absences.csv', equality: 'egalite-professionnelle.csv' };
const EVENT_TYPES = new Set(['AUGMENTATION', 'PROMOTION', 'RETOUR_MATERNITE']);

/**
 * @param {'absences'|'equality'} kind
 * @param {Set<string>} ids identifiants autorisés
 * @returns {Promise<{source:'demo'|'file'|'none',fictional:boolean,items:object[]}>}
 */
export async function readHrHistory(kind, ids, today = civilToday()) {
  const demo = process.env.SYNAPSE_ADP_DEMO === '1';
  let text = '';
  try { text = await readFile(new URL((demo ? './data/adp-demo/' : './data/') + FILES[kind], import.meta.url), 'utf8'); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  const [headers = [], ...rows] = text ? parseCSV(text.replace(/^﻿/, '')) : [];
  const resolve = (date, days = '') => {
    const offset = Number(days);
    return isCivilDate(date) ? date : days !== '' && Number.isInteger(offset) && offset >= 0
      ? new Date(Date.parse(today + 'T12:00:00Z') - offset * 86400000).toISOString().slice(0, 10) : null;
  };
  const records = rows.map(row => Object.fromEntries(headers.map((h, i) => [h, (row[i] || '').trim()])));
  const items = kind === 'absences'
    ? records.map(r => ({ id: r.id_collaborateur, reason: r.motif, start: resolve(r.date_debut, r.debut_jours_avant_aujourdhui), end: resolve(r.date_fin, r.fin_jours_avant_aujourdhui) }))
      .filter(a => ids.has(a.id) && a.start && a.end && a.start <= a.end)
    : records.map(r => ({ id: r.id_collaborateur, type: r.evenement, date: resolve(r.date_evenement, r.jours_avant_aujourdhui) }))
      .filter(e => ids.has(e.id) && EVENT_TYPES.has(e.type) && e.date);
  if (kind !== 'absences') return { source: text ? (demo ? 'demo' : 'file') : 'none', fictional: demo, items };
  // Arrêts maladie : source = module Temps & activités (historique + arrêts déclarés dans l'application).
  // Le fichier CSV ne garde que les motifs que ce module ne gère pas (accident du travail,
  // maladie professionnelle, absence injustifiée) : aucun arrêt maladie compté deux fois.
  const gta = await readGtaSickLeaves(ids);
  if (!gta) return { source: text ? (demo ? 'demo' : 'file') : 'none', fictional: demo, items };
  const others = items.filter(a => a.reason !== 'MALADIE');
  // Un arrêt maladie du module qui tombe pendant un accident du travail, une maladie professionnelle
  // ou une absence du fichier pour la même personne n'est pas compté deux fois : le motif du fichier prime.
  const sick = gta.filter(g => !others.some(o => o.id === g.id && o.start <= g.end && g.start <= o.end));
  return { source: 'gta', fictional: demo, gtaStops: sick.length, otherStops: others.length, overlapsIgnored: gta.length - sick.length, items: [...sick, ...others] };
}

const SICK_COUNTED = new Set(['Enregistrée', 'Validée', 'Demande d\'annulation']);
async function readGtaSickLeaves(ids) {
  let requests;
  try { requests = await (await import('./leave-store.mjs')).loadRequests(); }
  catch { return null; }
  if (!Array.isArray(requests)) return null;
  return requests
    .filter(r => r.leave_type === 'MALADIE' && SICK_COUNTED.has(r.status) && ids.has(String(r.employee_id)))
    .filter(r => isCivilDate(r.start_date) && isCivilDate(r.end_date) && r.start_date <= r.end_date)
    .map(r => ({ id: String(r.employee_id), reason: 'MALADIE', start: r.start_date, end: r.end_date, startHalf: r.start_half, endHalf: r.end_half, source: 'gta' }));
}
