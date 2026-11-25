const DAY_MS = 86400000;
const parisDay = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris' });
const displayDate = new Intl.DateTimeFormat(globalThis.SynapseI18n?.locale||'fr-FR', { timeZone: 'UTC' });
export function civilToday(now = new Date()) {
  return parisDay.format(now);
}

// Appelée des dizaines de milliers de fois par le Tableau de bord (mêmes dates répétées) : résultat mémorisé.
const civilDateCache = new Map();
export function isCivilDate(value) {
  if (typeof value !== 'string' || value.length !== 10) return false;
  const known = civilDateCache.get(value);
  if (known !== undefined) return known;
  const date = new Date(value);
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
  if (civilDateCache.size > 20000) civilDateCache.clear();
  civilDateCache.set(value, valid);
  return valid;
}

export function formatCivilDate(value) {
  return isCivilDate(value) ? displayDate.format(new Date(value)) : '—';
}

export function daysBetween(from, to) {
  return (Date.parse(to) - Date.parse(from)) / DAY_MS;
}

export function addCalendarMonths(value, months) {
  if (!isCivilDate(value)) return null;
  const date = new Date(value);
  const originalDay = date.getUTCDate();
  date.setUTCMonth(date.getUTCMonth() + months, 1);
  const last = new Date(date);
  last.setUTCMonth(last.getUTCMonth() + 1, 0);
  date.setUTCDate(Math.min(originalDay, last.getUTCDate()));
  return date.toISOString().slice(0, 10);
}

