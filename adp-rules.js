const DAY_MS = 86400000;
const parisDay = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris' });
const displayDate = new Intl.DateTimeFormat(globalThis.SynapseI18n?.locale||'fr-FR', { timeZone: 'UTC' });

export const MEDICAL_DOCUMENT = 'Justificatifs médicaux';
export const CATEGORIES_EMBAUCHE = ['Identité et droit au travail', 'Diplômes et qualifications', "Autres pièces d'embauche"];
export const CATEGORIES_INTERNES = ['Contrats et avenants', 'Bulletins de paie', 'Attestations et courriers', MEDICAL_DOCUMENT, 'Autres documents internes'];

export function managerDocumentCategory(category) {
  return category !== MEDICAL_DOCUMENT && category !== 'Bulletins de paie';
}

export function civilToday(now = new Date()) {
  return parisDay.format(now);
}

export function isCivilDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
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

export function completedYears(from, today = civilToday()) {
  if (!isCivilDate(from) || from > today) return null;
  const years = Number(today.slice(0, 4)) - Number(from.slice(0, 4));
  return years - Number(addCalendarMonths(from, years * 12) > today);
}

const probationMonths = { Employé: 2, TAM: 3, Cadre: 4 };

export function computeAlerts(people, today = civilToday()) {
  const alerts = [];
  for (const emp of people) {
    if (['CDD', 'Stage', 'Alternance'].includes(emp.type_contrat) && isCivilDate(emp.date_fin_contrat)) {
      const days = daysBetween(today, emp.date_fin_contrat);
      if (days >= -1 && days <= 60) alerts.push({ emp, type: 'Fin de ' + emp.type_contrat, days, date: emp.date_fin_contrat });
    }
    if (emp.type_contrat === 'CDI') {
      const family = (emp.classification || '').trim().split(/\s+/, 1)[0];
      const months = Object.hasOwn(probationMonths, family) ? probationMonths[family] : 0;
      const date = months && addCalendarMonths(emp.date_embauche, months);
      const days = date ? daysBetween(today, date) : NaN;
      if (days >= -1 && days <= 60) alerts.push({ emp, type: "Fin de période d'essai", days, date });
    }
    for (const years of [1, 5, 10, 15, 20]) {
      const date = addCalendarMonths(emp.date_embauche, 12 * years);
      if (!date) continue;
      const days = daysBetween(today, date);
      if (days >= -15 && days <= 60) alerts.push({ emp, type: `Ancienneté ${years} ans`, days, date });
    }
  }
  return alerts.sort((a, b) => a.days - b.days);
}

export function alertUrgency(days) {
  return days < 15 ? 'red' : days < 30 ? 'orange' : 'green';
}

export function alertSummary(alerts) {
  const critical = alerts.filter(alert => alertUrgency(alert.days) === 'red').length;
  return {
    level: critical ? 'red' : alerts.length ? 'orange' : '',
    text: critical ? `${critical} alerte(s) critique(s) à moins de 15 jours` : `${alerts.length} alerte(s) à surveiller`,
  };
}

export function filterVisits(rows, filter, search = '') {
  const normalize = value => value.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('fr');
  const query = normalize(search.trim());
  return rows.filter(row => (filter === 'all' || row.status === filter)
    && normalize(`${row.prenom} ${row.nom} ${row.empId}`).includes(query));
}

const frenchNumber = new Intl.NumberFormat(globalThis.SynapseI18n?.locale||'fr-FR', { maximumFractionDigits: 1 });
export function formatIndicator(value, unit) {
  return value == null ? '—' : `${frenchNumber.format(value)} ${unit}`;
}

export function buildAdpAnalytics(people, services = {}, today = civilToday()) {
  const contracts = new Map();
  const departments = new Map();
  const ages = new Map();
  const tenureByDepartment = new Map();
  const tenureByClassification = new Map();
  let tenureDays = 0;
  let tenureCount = 0;
  let precarious = 0;
  let unknownAge = 0;

  const count = (map, key) => map.set(key, (map.get(key) || 0) + 1);
  function recordTenure(map, key, days) {
    const summary = map.get(key) || { days: 0, count: 0 };
    summary.days += days;
    summary.count++;
    map.set(key, summary);
  }
  for (const person of people) {
    const department = services[person.code_service] || person.code_service || 'Non renseigné';
    count(contracts, person.type_contrat || 'Non renseigné');
    count(departments, department);
    if (['CDD', 'Stage', 'Alternance'].includes(person.type_contrat)) precarious++;
    const age = completedYears(person.date_naissance, today);
    if (age == null) unknownAge++;
    else count(ages, Math.floor(age / 5) * 5);
    if (isCivilDate(person.date_embauche) && person.date_embauche <= today) {
      const days = daysBetween(person.date_embauche, today);
      tenureDays += days;
      tenureCount++;
      recordTenure(tenureByDepartment, department, days);
      recordTenure(tenureByClassification, person.classification || (person.type_contrat === 'Freelance' ? 'Non applicable' : 'Non renseignée'), days);
    }
  }
  const byCount = map => [...map.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'fr'));
  const meanYears = (days, count) => count ? days / count / 365.25 : null;
  const byTenure = map => [...map.entries()].sort((a, b) => a[0].localeCompare(b[0], 'fr'))
    .map(([key, value]) => [key, meanYears(value.days, value.count)]);
  return {
    today,
    total: people.length,
    precarious,
    precariousRate: people.length ? 100 * precarious / people.length : null,
    meanTenure: meanYears(tenureDays, tenureCount),
    contracts: byCount(contracts),
    departments: byCount(departments),
    ageBands: [...ages.entries()].sort((a, b) => a[0] - b[0]).map(([start, value]) => [`${start}–${start + 4} ans`, value]),
    unknownAge,
    tenureByDepartment: byTenure(tenureByDepartment),
    tenureByClassification: byTenure(tenureByClassification),
  };
}
