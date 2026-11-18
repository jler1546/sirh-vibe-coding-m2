// Historiques RH : absences (module Temps & activités) et événements de l'Index égalité professionnelle
// (fichier CSV ; en démo ADP fichier fictif versionné, dates relatives à aujourd'hui).
import { readFile } from 'node:fs/promises';
import { parseCSV } from './import-api.mjs';
import { civilToday, isCivilDate } from './adp-rules.js';

const FILES = { equality: 'egalite-professionnelle.csv' };
const EVENT_TYPES = new Set(['AUGMENTATION', 'PROMOTION', 'RETOUR_MATERNITE']);

/**
 * @param {'absences'|'equality'} kind
 * @param {Set<string>} ids identifiants autorisés
 * @returns {Promise<{source:'demo'|'file'|'none',fictional:boolean,items:object[]}>}
 */
export async function readHrHistory(kind, ids, today = civilToday()) {
  // Absentéisme : uniquement les arrêts saisis dans le module Temps & activités (aucun fichier fictif).
  if (kind === 'absences') {
    const gta = await readGtaSickLeaves(ids);
    return { source: gta ? 'gta' : 'none', fictional: false, items: gta || [] };
  }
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
  const items = records.map(r => ({ id: r.id_collaborateur, type: r.evenement, date: resolve(r.date_evenement, r.jours_avant_aujourdhui) }))
    .filter(e => ids.has(e.id) && EVENT_TYPES.has(e.type) && e.date);
  return { source: text ? (demo ? 'demo' : 'file') : 'none', fictional: demo, items };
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
