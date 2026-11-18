// Turnover et absentéisme. Module pur, partagé par le navigateur et les tests.
import { isAnalyticsProvider, isCivilDate } from './adp-rules.js';

const DAY = 86400000;
const toTime = date => Date.parse(date + 'T12:00:00Z');
const toDate = time => new Date(time).toISOString().slice(0, 10);
const pct = (part, total) => total ? part / total * 100 : null;
const exitOf = person => isCivilDate(person.date_sortie) ? person.date_sortie : isCivilDate(person.date_fin_contrat) ? person.date_fin_contrat : null;
const presentOn = (person, date) => isCivilDate(person.date_embauche) && person.date_embauche <= date && !(exitOf(person) && exitOf(person) < date);

function easter(year) {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = (h + l - 7 * m + 114) % 31 + 1;
  return Date.UTC(year, month - 1, day, 12);
}
const holidayCache = new Map();
/** Jours fériés nationaux en France métropolitaine. */
export function frenchHolidays(year) {
  if (!holidayCache.has(year)) {
    const e = easter(year), fixed = ['01-01', '05-01', '05-08', '07-14', '08-15', '11-01', '11-11', '12-25'].map(d => `${year}-${d}`);
    holidayCache.set(year, new Set([...fixed, toDate(e + DAY), toDate(e + 39 * DAY), toDate(e + 50 * DAY)]));
  }
  return holidayCache.get(year);
}
// Cumul des jours ouvrés jour par jour (1990-2045), calculé une fois : un comptage devient une simple soustraction.
const CUMUL_START = Date.UTC(1990, 0, 1, 12), CUMUL_DAYS = 20454;
let workingCumul = null;
function cumulative() {
  if (workingCumul) return workingCumul;
  workingCumul = new Int32Array(CUMUL_DAYS + 1);
  for (let i = 0; i < CUMUL_DAYS; i++) {
    const t = CUMUL_START + i * DAY, day = new Date(t).getUTCDay(), date = toDate(t);
    workingCumul[i + 1] = workingCumul[i] + (day && day !== 6 && !frenchHolidays(Number(date.slice(0, 4))).has(date) ? 1 : 0);
  }
  return workingCumul;
}
/** Jours ouvrés (lundi-vendredi hors fériés) entre deux dates incluses. */
export function workingDays(start, end) {
  const from = Math.round((toTime(start) - CUMUL_START) / DAY), to = Math.round((toTime(end) - CUMUL_START) / DAY);
  if (from >= 0 && to < CUMUL_DAYS) return to < from ? 0 : cumulative()[to + 1] - cumulative()[from];
  let count = 0;
  for (let t = toTime(start); t <= toTime(end); t += DAY) {
    const day = new Date(t).getUTCDay(), date = toDate(t);
    if (day && day !== 6 && !frenchHolidays(Number(date.slice(0, 4))).has(date)) count++;
  }
  return count;
}
const overlap = (aStart, aEnd, bStart, bEnd) => { const start = aStart > bStart ? aStart : bStart, end = aEnd < bEnd ? aEnd : bEnd; return start <= end ? [start, end] : null; };

/**
 * Population des onglets Turnover et Absentéisme, appréciée sur la période :
 * « courants » = présents au moins un jour de la période (sorties de la période comprises),
 * « anciens » = sortis au plus tard en fin de période, « tous » = toutes les fiches.
 */
export function selectPeriodPopulation(people, populations, start, end) {
  const values = Array.isArray(populations) ? populations : [populations];
  if (!values.length || values.includes('tous')) return people;
  return people.filter(p => {
    const exit = exitOf(p), present = isCivilDate(p.date_embauche) && p.date_embauche <= end && !(exit && exit < start);
    return values.includes('courants') && present || values.includes('anciens') && Boolean(exit && exit <= end);
  });
}

function groupBy(items, key) {
  const map = new Map();
  for (const item of items) { const k = key(item); if (!map.has(k)) map.set(k, []); map.get(k).push(item); }
  return map;
}

export const EXIT_REASONS = ['Démission', 'Licenciement', 'Rupture conventionnelle', 'Fin de contrat', 'Fin de période d’essai', 'Départ à la retraite', 'Mutation', 'Décès', 'Non renseigné'];
/** Motif de départ : motif saisi, sinon fin de contrat pour un CDD, un stage ou une alternance. */
export function exitReason(person) {
  return person.motif_sortie || (['CDD', 'Stage', 'Alternance'].includes(person.type_contrat) && isCivilDate(person.date_fin_contrat) ? 'Fin de contrat' : 'Non renseigné');
}

/**
 * Turnover sur la période [start, end] :
 * ((entrées + sorties) / 2) / effectif moyen de la période × 100, effectif moyen = (début + fin) / 2.
 * Prestataires exclus. `annualized` ramène le taux à 12 mois quand la période n'en fait pas 12.
 */
// Regroupement : table code service → libellé, ou fonction (ex. regroupement par direction).
const groupOf = services => typeof services === 'function' ? services : (p => services[p.code_service] || p.code_service || 'Non renseigné');
export function computeTurnover(people, start, end, services = {}, { reasons = [] } = {}) {
  const counted = person => !reasons.length || reasons.includes(exitReason(person));
  const staff = people.filter(p => !isAnalyticsProvider(p));
  const inPeriod = date => isCivilDate(date) && date >= start && date <= end;
  const measure = group => {
    const initial = group.filter(p => presentOn(p, start)).length, final = group.filter(p => presentOn(p, end)).length;
    const entrants = group.filter(p => inPeriod(p.date_embauche) && p.date_embauche > start).length;
    const leavers = group.filter(p => inPeriod(exitOf(p)) && exitOf(p) < end && counted(p));
    const average = (initial + final) / 2;
    return {
      initial, final, average, entrants, leavers: leavers.length,
      turnover: pct((entrants + leavers.length) / 2, average), exitRate: pct(leavers.length, average), entryRate: pct(entrants, average),
      resignations: leavers.filter(p => /d[ée]mission/i.test(p.motif_sortie || '')).length,
      earlyLeavers: leavers.filter(p => isCivilDate(p.date_embauche) && (toTime(exitOf(p)) - toTime(p.date_embauche)) / DAY < 365).length
    };
  };
  const global = measure(staff);
  const leavers = staff.filter(p => inPeriod(exitOf(p)) && exitOf(p) < end && counted(p));
  const byReason = [...groupBy(leavers, exitReason)].map(([label, list]) => ({ label, count: list.length })).sort((a, b) => b.count - a.count);
  const byService = [...groupBy(staff, groupOf(services))]
    .map(([label, group]) => ({ label, ...measure(group) })).filter(r => r.initial || r.entrants || r.leavers).sort((a, b) => a.label.localeCompare(b.label, 'fr'));
  const byContract = [...groupBy(staff, p => p.type_contrat || 'Non renseigné')]
    .map(([label, group]) => ({ label, ...measure(group) })).filter(r => r.initial || r.entrants || r.leavers).sort((a, b) => a.label.localeCompare(b.label, 'fr'));
  const days = Math.round((toTime(end) - toTime(start)) / DAY) + 1;
  return { start, end, days, ...global, annualized: global.turnover == null ? null : global.turnover * 365 / days, reasons: byReason, byService, byContract, leaverIds: leavers.map(p => p.id) };
}

export const WORKING_DAYS_PER_MONTH = 21.67;
export const ABSENCE_REASONS = {
  MALADIE: 'Maladie', ACCIDENT_TRAVAIL: 'Accident du travail ou de trajet', MALADIE_PRO: 'Maladie professionnelle', ABSENCE_INJUSTIFIEE: 'Absence injustifiée'
};

/**
 * Absentéisme sur la période [start, end] :
 * jours ouvrés d'absence / jours ouvrés théoriques (quotité incluse) × 100.
 * Congés payés, RTT, maternité et formation ne sont pas des absences.
 */
// Jours ouvrés d'une absence sur une plage, demi-journées comprises : un arrêt qui commence
// l'après-midi ou se termine le matin compte une demi-journée de moins (module Temps & activités).
export function absenceWorkingDays(absence, range) {
  if (!range) return 0;
  let days = workingDays(...range);
  if (absence.startHalf === 'apres-midi' && range[0] === absence.start && workingDays(absence.start, absence.start)) days -= 0.5;
  if (absence.endHalf === 'matin' && range[1] === absence.end && workingDays(absence.end, absence.end)) days -= 0.5;
  return Math.max(days, 0);
}

export function computeAbsenteeism(people, absences, start, end, services = {}) {
  const staff = people.filter(p => !isAnalyticsProvider(p));
  const byId = new Map(staff.map(p => [p.id, p]));
  const theoretical = person => {
    const exit = exitOf(person), range = isCivilDate(person.date_embauche) && overlap(person.date_embauche, exit && exit < end ? exit : end, start, end);
    if (!range) return 0;
    const worktime = Number(person.taux_temps_travail);
    return workingDays(...range) * (worktime > 0 && worktime <= 1 ? worktime : 1);
  };
  const stops = [];
  for (const absence of absences) {
    const person = byId.get(absence.id);
    if (!person || !ABSENCE_REASONS[absence.reason] || !isCivilDate(absence.start) || !isCivilDate(absence.end) || absence.end < absence.start) continue;
    const range = overlap(absence.start, absence.end, start, end);
    if (!range) continue;
    const worktime = Number(person.taux_temps_travail);
    const ratio = worktime > 0 && worktime <= 1 ? worktime : 1, days = absenceWorkingDays(absence, range) * ratio, salary = Number(person.salaire_brut_mensuel);
    // Coût estimé : jours d'absence × salaire brut journalier en équivalent temps plein (21,67 jours ouvrés par mois), hors charges.
    stops.push({ ...absence, person, days, length: absenceWorkingDays(absence, [absence.start, absence.end]), cost: salary > 0 ? days * salary / ratio / WORKING_DAYS_PER_MONTH : 0 });
  }
  const measure = (group, groupStops) => {
    const expected = group.reduce((s, p) => s + theoretical(p), 0), absent = groupStops.reduce((s, a) => s + a.days, 0);
    return { expected, absent, rate: pct(absent, expected), stops: groupStops.length, people: new Set(groupStops.map(a => a.id)).size };
  };
  const global = measure(staff, stops);
  const reasons = Object.entries(ABSENCE_REASONS).map(([code, label]) => {
    const list = stops.filter(a => a.reason === code), days = list.reduce((s, a) => s + a.days, 0);
    return { code, label, stops: list.length, days, rate: pct(days, global.expected) };
  }).filter(r => r.stops);
  const durations = [['1 à 3 jours', 1, 3], ['4 à 7 jours', 4, 7], ['8 à 30 jours', 8, 30], ['Plus de 30 jours', 31, Infinity]]
    .map(([label, min, max]) => { const list = stops.filter(a => a.length >= min && a.length <= max); return { label, stops: list.length, days: list.reduce((s, a) => s + a.days, 0) }; });
  const serviceOf = groupOf(services);
  // Mois de la période et mesures mensuelles (mêmes règles que les totaux).
  const monthRanges = [];
  for (let month = start.slice(0, 7); month <= end.slice(0, 7);) {
    const [y, m] = month.split('-').map(Number), last = toDate(Date.UTC(y, m, 0, 12));
    monthRanges.push({ month, range: overlap(`${month}-01`, last, start, end) });
    month = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
  }
  const ratioOf = p => { const w = Number(p.taux_temps_travail); return w > 0 && w <= 1 ? w : 1; };
  const expectedIn = (group, range) => group.reduce((s, p) => { const exit = exitOf(p), r = isCivilDate(p.date_embauche) && overlap(p.date_embauche, exit && exit < end ? exit : end, ...range); return s + (r ? workingDays(...r) * ratioOf(p) : 0); }, 0);
  const absentIn = (list, range) => list.reduce((s, a) => { const r = overlap(a.start, a.end, ...range); return s + (r ? absenceWorkingDays(a, r) * ratioOf(a.person) : 0); }, 0);
  const series = (group, list) => monthRanges.map(({ month, range }) => { const expected = expectedIn(group, range), absent = absentIn(list, range); return { month, expected, absent, rate: pct(absent, expected) }; });
  const byService = [...groupBy(staff, serviceOf)].map(([label, group]) => {
    const ids = new Set(group.map(p => p.id)), serviceStops = stops.filter(a => ids.has(a.id)), total = measure(group, serviceStops), months = series(group, serviceStops);
    // Détail dépliable : par motif (taux rapporté aux jours théoriques du service) et par collaborateur absent.
    const reasonRows = Object.entries(ABSENCE_REASONS).map(([code, reasonLabel]) => {
      const list = serviceStops.filter(a => a.reason === code);
      const absent = list.reduce((s, a) => s + a.days, 0);
      if (!absent) return null;
      return { label: reasonLabel, absent, rate: pct(absent, total.expected), months: monthRanges.map(({ range }, i) => { const days = absentIn(list, range); return { absent: days, rate: pct(days, months[i].expected) }; }) };
    }).filter(Boolean);
    const peopleRows = group.map(person => {
      const list = serviceStops.filter(a => a.id === person.id);
      const expected = theoretical(person), absent = list.reduce((s, a) => s + a.days, 0);
      if (!absent) return null;
      // Facteur de Bradford : (nombre d’arrêts)² × jours d’absence ; il fait ressortir les arrêts courts et répétés.
      return { id: person.id, label: [person.prenom, person.nom].filter(Boolean).join(' ') || person.id, absent, stops: list.length, bradford: Math.round(list.length * list.length * absent), rate: pct(absent, expected), months: monthRanges.map(({ range }) => { const days = absentIn(list, range), possible = expectedIn([person], range); return { absent: days, rate: pct(days, possible) }; }) };
    }).filter(Boolean).sort((a, b) => b.absent - a.absent || a.label.localeCompare(b.label, 'fr'));
    return { label, ...total, cost: serviceStops.reduce((sum, a) => sum + a.cost, 0), months, reasons: reasonRows, people: peopleRows };
  }).filter(r => r.expected).sort((a, b) => a.label.localeCompare(b.label, 'fr'));
  // Carte de chaleur : nombre moyen d’absents par jour ouvré, selon le jour de la semaine et le mois.
  // Absents par jour : chaque arrêt est parcouru une fois (et non chaque jour × chaque arrêt).
  const absentOn = new Map();
  for (const a of stops) {
    const range = overlap(a.start, a.end, start, end);
    if (range) for (let t = toTime(range[0]); t <= toTime(range[1]); t += DAY) { const day = toDate(t); absentOn.set(day, (absentOn.get(day) || 0) + 1); }
  }
  const weekdays = monthRanges.map(({ month, range }) => {
    const absentByDay = [0, 0, 0, 0, 0], openDays = [0, 0, 0, 0, 0];
    if (range) for (let t = toTime(range[0]); t <= toTime(range[1]); t += DAY) {
      const day = toDate(t), weekday = new Date(t).getUTCDay();
      if (weekday === 0 || weekday === 6 || !workingDays(day, day)) continue;
      openDays[weekday - 1]++;
      absentByDay[weekday - 1] += absentOn.get(day) || 0;
    }
    return { month, average: absentByDay.map((count, i) => openDays[i] ? count / openDays[i] : null) };
  });
  const totals = series(staff, stops);
  const months = totals.map((row, i) => ({ ...row, services: byService.map(service => ({ label: service.label, ...service.months[i] })) }));
  return {
    start, end, ...global, workforce: staff.filter(p => theoretical(p) > 0).length,
    daysPerEmployee: staff.some(p => theoretical(p) > 0) ? global.absent / staff.filter(p => theoretical(p) > 0).length : null,
    cost: stops.reduce((sum, a) => sum + a.cost, 0),
    averageLength: stops.length ? stops.reduce((s, a) => s + a.length, 0) / stops.length : null,
    frequency: pct(global.people, staff.filter(p => theoretical(p) > 0).length),
    reasons, durations, byService, months, weekdays
  };
}
