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
  return { source: text ? (demo ? 'demo' : 'file') : 'none', fictional: demo, items };
}
