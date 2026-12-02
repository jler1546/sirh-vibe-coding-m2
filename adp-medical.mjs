import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { runtimeDirectory } from './core-data.mjs';
import { addCalendarMonths, civilToday, daysBetween, isCivilDate } from './adp-rules.js';

const medicalFile = resolve(runtimeDirectory, 'adp-visites.json');
const visitTypes = ['embauche', 'périodique', 'reprise'];
let pendingWrite = Promise.resolve();

export async function readVisits() {
  const store = (await import('./roster-store.mjs'));
  if (store.rosterFromSupabase()) return store.loadJsonStore(medicalFile, []);
  try { return JSON.parse(await readFile(medicalFile, 'utf8')); }
  catch (error) { if (error.code === 'ENOENT') return []; throw error; }
}

export function updateVisits(update) {
  const operation = pendingWrite.then(async () => {
    const entries = await update(await readVisits());
    const store = (await import('./roster-store.mjs'));
    if (store.rosterFromSupabase()) return store.saveJsonStore(medicalFile, entries);
    const temporary = `${medicalFile}.${randomUUID()}.tmp`;
    await mkdir(dirname(medicalFile), { recursive: true, mode: 0o700 });
    try {
      await writeFile(temporary, JSON.stringify(entries, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
      await rename(temporary, medicalFile);
    } finally {
      await unlink(temporary).catch(error => { if (error.code !== 'ENOENT') throw error; });
    }
  });
  pendingWrite = operation.catch(() => {});
  return operation;
}

// Historique : chaque saisie ajoute une visite (plus d'écrasement). Les anciennes entrées, sans id,
// restent lues telles quelles. Aucune donnée médicale : type, dates et commentaire organisationnel.
export const VISIT_TYPE_LABELS = Object.freeze({
  embauche: 'Visite d’information et de prévention (embauche)',
  'périodique': 'Visite périodique',
  reprise: 'Visite de reprise',
  'pre-reprise': 'Visite de pré-reprise',
  'mi-carriere': 'Visite de mi-carrière',
  demande: 'Visite à la demande',
  aptitude: 'Examen d’aptitude (suivi renforcé)',
  intermediaire: 'Visite intermédiaire (suivi renforcé)',
});
const historyTypes = Object.keys(VISIT_TYPE_LABELS);
const entryOrder = (a, b) => String(b.date).localeCompare(String(a.date)) || String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
const deadlineOf = entry => entry.type === 'périodique' ? addCalendarMonths(entry.date, 60) : isCivilDate(entry.nextDate) ? entry.nextDate : null;

export async function saveVisit(empId, fields, today = civilToday(), author = null) {
  const { date, type, nextDate } = fields;
  if (!historyTypes.includes(type) || !isCivilDate(date) || date > today) {
    return { error: 'Choisissez un type de visite et une date de dernière visite au plus tard aujourd’hui.' };
  }
  if (type !== 'périodique' && nextDate && (!isCivilDate(nextDate) || nextDate <= date)) {
    return { error: 'La prochaine échéance doit être postérieure à la dernière visite.' };
  }
  const commentaire = String(fields.commentaire || '').trim();
  if (commentaire.length > 300) return { error: 'Le commentaire est limité à 300 caractères.' };
  const visit = { id: randomUUID(), empId, date, type, nextDate: type === 'périodique' ? null : nextDate || null,
    ...(commentaire ? { commentaire } : {}), createdAt: new Date().toISOString(), ...(author ? { createdBy: author } : {}) };
  await updateVisits(entries => [...entries, visit]);
  return { ok: true, visit };
}

/** Retire une visite saisie par erreur (les visites reprises du référentiel ne se suppriment pas ici). */
export async function deleteVisit(id, empIds) {
  let found = null;
  await updateVisits(entries => entries.filter(entry => {
    if (entry.id !== id || !empIds.has(entry.empId)) return true;
    found = entry;
    return false;
  }));
  return found ? { ok: true, empId: found.empId } : { error: 'Visite introuvable.', code: 404 };
}

/** Historique d'un salarié, de la plus récente à la plus ancienne, avec l'échéance que chaque visite a fixée. */
export async function visitHistory(person, today = civilToday()) {
  const own = (await readVisits()).filter(entry => entry.empId === person.id && isCivilDate(entry.date)).sort(entryOrder);
  const rows = own.map(entry => ({ id: entry.id || null, date: entry.date, type: entry.type, label: VISIT_TYPE_LABELS[entry.type] || entry.type,
    nextDate: deadlineOf(entry), commentaire: entry.commentaire || '', createdAt: entry.createdAt || null, createdBy: entry.createdBy || null, source: 'saisie' }));
  const legacyDate = person.date_derniere_visite_medicale;
  if (!own.length && isCivilDate(legacyDate) && legacyDate <= today && historyTypes.includes(person.type_visite_medicale)) {
    rows.push({ id: null, date: legacyDate, type: person.type_visite_medicale, label: VISIT_TYPE_LABELS[person.type_visite_medicale],
      nextDate: person.type_visite_medicale === 'périodique' ? addCalendarMonths(legacyDate, 60) : null, commentaire: '', createdAt: null, createdBy: null, source: 'référentiel' });
  }
  return rows;
}

export async function listVisits(people, today = civilToday()) {
  // Dernière visite de chaque salarié ; l'échéance vient de la visite la plus récente qui en fixe une
  // (une visite à la demande ou de pré-reprise ne fait pas disparaître l'échéance périodique).
  const byPerson = new Map();
  for (const entry of (await readVisits()).filter(entry => isCivilDate(entry.date) && entry.date <= today).sort(entryOrder)) {
    if (!byPerson.has(entry.empId)) byPerson.set(entry.empId, []);
    byPerson.get(entry.empId).push(entry);
  }
  return people.map(person => {
    const history = byPerson.get(person.id) || [];
    const stored = history[0];
    const previousDate = stored?.date || person.date_derniere_visite_medicale;
    const previousType = stored?.type || person.type_visite_medicale;
    const date = isCivilDate(previousDate) && previousDate <= today ? previousDate : null;
    const type = date && historyTypes.includes(previousType) ? previousType : null;
    const withDeadline = history.find(entry => deadlineOf(entry));
    const nextDate = withDeadline ? deadlineOf(withDeadline)
      : type === 'périodique' ? addCalendarMonths(date, 60) : null;
    const days = nextDate ? daysBetween(today, nextDate) : null;
    const status = days == null ? 'missing' : days < 0 ? 'overdue' : days <= 90 ? 'upcoming' : 'ok';
    return { empId: person.id, nom: person.nom, prenom: person.prenom, poste: person.intitule_poste, date, type, nextDate, days, status, count: history.length };
  }).sort((a, b) => (a.days ?? Infinity) - (b.days ?? Infinity) || a.nom.localeCompare(b.nom, 'fr') || a.prenom.localeCompare(b.prenom, 'fr'));
}
