// Priorité des tâches : mêmes règles et mêmes libellés dans la cloche et dans la tuile « Mes tâches » de l'Accueil.
// Trois niveaux, calculés à partir de l'échéance de la tâche (date avant laquelle elle doit être faite) :
//   - « En retard » : l'échéance est dépassée ;
//   - « Urgent »    : il reste moins de 5 jours ;
//   - « À faire »   : il reste au moins 5 jours (en règle générale, une tâche laisse 2 semaines).
// Une tâche sans échéance propre reçoit un délai standard de 2 semaines à partir de sa date de départ
// (dépôt, demande, relance…) ; sans aucune date, elle reste « À faire ».
export const TASK_DELAY_DAYS = 14;
export const URGENT_DAYS = 5;
export const PRIORITIES = ['late', 'urgent', 'todo'];
export const PRIORITY_LABELS = { late: 'En retard', urgent: 'Urgent', todo: 'À faire' };
export const PRIORITY_LABELS_EN = { late: 'Late', urgent: 'Urgent', todo: 'To do' };

const day = value => Date.parse(`${String(value).slice(0, 10)}T00:00:00Z`);
const valid = value => Boolean(value) && Number.isFinite(day(value));
const toIso = ms => new Date(ms).toISOString().slice(0, 10);

/** Jours restants avant l'échéance (négatif si dépassée). */
export const daysLeft = (due, today) => Math.round((day(due) - day(today)) / 86400000);

/** Ajoute n jours à une date (AAAA-MM-JJ). */
export const addDaysIso = (value, n) => valid(value) ? toIso(day(value) + n * 86400000) : '';

/** Échéance standard : 2 semaines après la date de départ de la tâche. */
export const standardDue = start => addDaysIso(start, TASK_DELAY_DAYS);

/** Priorité d'après l'échéance : « late », « urgent » ou « todo ». */
export function taskPriority(due, today) {
  if (!valid(due) || !valid(today)) return 'todo';
  const left = daysLeft(due, today);
  return left < 0 ? 'late' : left < URGENT_DAYS ? 'urgent' : 'todo';
}

/** Plus petite échéance d'une liste (dates vides ignorées). */
export const earliest = dates => dates.filter(valid).map(value => String(value).slice(0, 10)).sort()[0] || '';

/** Rang de tri : en retard, puis urgent, puis à faire ; à priorité égale, l'échéance la plus proche d'abord. */
export const priorityRank = priority => Math.max(0, PRIORITIES.indexOf(priority || 'todo'));
export const compareTasks = (a, b) => priorityRank(a.priority) - priorityRank(b.priority)
  || String(a.dueDate || '9999').localeCompare(String(b.dueDate || '9999'));

/** Libellé de l'échéance : « En retard depuis le 12/11 », « Avant le 03/12 (dans 2 jours) », « Avant le 15/12 ». */
export function dueLabel(due, today, english = false) {
  if (!valid(due) || !valid(today)) return '';
  const [y, m, d] = String(due).slice(0, 10).split('-');
  // L'année n'est affichée que si elle diffère de l'année en cours.
  const year = y === String(today).slice(0, 4) ? '' : `/${y}`;
  const date = english ? `${m}/${d}${year}` : `${d}/${m}${year}`;
  const left = daysLeft(due, today);
  if (left < 0) return english ? `Overdue since ${date}` : `En retard depuis le ${date}`;
  if (left === 0) return english ? 'Due today' : 'À faire aujourd’hui';
  if (left < URGENT_DAYS) return english ? `Due ${date} (in ${left} day${left > 1 ? 's' : ''})` : `Avant le ${date} (dans ${left} jour${left > 1 ? 's' : ''})`;
  return english ? `Due ${date}` : `Avant le ${date}`;
}

/** Ajoute à une tâche son échéance et sa priorité (une priorité imposée reste prioritaire). */
export function withPriority(task, today) {
  const dueDate = valid(task.dueDate) ? String(task.dueDate).slice(0, 10) : '';
  return { ...task, dueDate, priority: task.priority || taskPriority(dueDate, today) };
}
