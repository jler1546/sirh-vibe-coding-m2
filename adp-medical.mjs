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

export async function saveVisit(empId, fields, today = civilToday()) {
  const { date, type, nextDate } = fields;
  if (!visitTypes.includes(type) || !isCivilDate(date) || date > today) {
    return { error: 'Choisissez un type de visite et une date de dernière visite au plus tard aujourd’hui.' };
  }
  if (type !== 'périodique' && nextDate && (!isCivilDate(nextDate) || nextDate <= date)) {
    return { error: 'La prochaine échéance doit être postérieure à la dernière visite.' };
  }
  await updateVisits(entries => [...entries.filter(entry => entry.empId !== empId), {
    empId, date, type, nextDate: type === 'périodique' ? null : nextDate || null,
  }]);
  return { ok: true };
}

export async function listVisits(people, today = civilToday()) {
  const entries = new Map((await readVisits()).map(entry => [entry.empId, entry]));
  return people.map(person => {
    const stored = entries.get(person.id);
    const previousDate = stored?.date || person.date_derniere_visite_medicale;
    const previousType = stored?.type || person.type_visite_medicale;
    const date = isCivilDate(previousDate) && previousDate <= today ? previousDate : null;
    const type = date && visitTypes.includes(previousType) ? previousType : null;
    const nextDate = type === 'périodique' ? addCalendarMonths(date, 60)
      : type && isCivilDate(stored?.nextDate) ? stored.nextDate : null;
    const days = nextDate ? daysBetween(today, nextDate) : null;
    const status = days == null ? 'missing' : days < 0 ? 'overdue' : days <= 90 ? 'upcoming' : 'ok';
    return { empId: person.id, nom: person.nom, prenom: person.prenom, poste: person.intitule_poste, date, type, nextDate, days, status };
  }).sort((a, b) => (a.days ?? Infinity) - (b.days ?? Infinity) || a.nom.localeCompare(b.nom, 'fr') || a.prenom.localeCompare(b.prenom, 'fr'));
}
