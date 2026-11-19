// leave-rules.js — Moteur de calcul partagé (jours ouvrés, fériés, demi-journées, télétravail).
// Fonctionne côté navigateur (import module) et côté serveur (Node ESM) — aucune dépendance.

export const STATUS = Object.freeze({
  PENDING_MANAGER: 'En attente manager',
  PENDING_RH: 'En attente RH',
  VALIDATED: 'Validée',
  REFUSED: 'Refusée',
  CANCELLED: 'Annulée',
  CANCEL_REQUESTED: 'Demande d\'annulation',
  // Arrêt maladie : l'employeur ne valide pas un arrêt de travail, il en prend acte.
  RECORDED: 'Enregistrée'
});

// Un arrêt maladie peut être déclaré a posteriori (retour du salarié), dans cette limite.
export const MALADIE_RETRO_DAYS = 30;

// Types du cahier des charges (§ 4.3) + télétravail et congé exceptionnel.
// justificatif : 'obligatoire' | 'recommande' | null. absence : compte dans l'absentéisme.
// Couleurs : palette « Bleu brume & sable » (design/tokens.json).
export const LEAVE_TYPES = Object.freeze([
  { value: 'CP', label: 'Congés payés (CP)', requiresRh: false, absence: true, justificatif: null, balance: 'cp', color: '#E2ECED' },
  { value: 'RTT', label: 'RTT', requiresRh: false, absence: true, justificatif: null, balance: 'rtt', color: '#EEE2CA' },
  { value: 'TELETRAVAIL', label: 'Télétravail', requiresRh: false, absence: false, justificatif: null, color: '#E8ECDD' },
  { value: 'MALADIE', label: 'Arrêt maladie', requiresRh: false, absence: true, justificatif: 'obligatoire', color: '#F7E6DF' },
  { value: 'CONGE_EXCEP', label: 'Congé exceptionnel', requiresRh: true, absence: true, justificatif: 'recommande', color: '#F3EAD8' },
  { value: 'SANS_SOLDE', label: 'Absence non rémunérée', requiresRh: true, absence: true, justificatif: null, color: '#F1EEE9' },
  { value: 'AUTRE', label: 'Autre', requiresRh: false, absence: true, justificatif: 'recommande', color: '#F1EEE9' }
]);

export const LEAVE_TYPE_MAP = Object.fromEntries(LEAVE_TYPES.map(t => [t.value, t]));

export function leaveTypeLabel(value) {
  return LEAVE_TYPE_MAP[value]?.label || value;
}

export function leaveTypeRequiresRh(value) {
  return LEAVE_TYPE_MAP[value]?.requiresRh || false;
}

// ---- Jours fériés français ----

export function easter(year) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day);
}

export function publicHolidays(year) {
  const easterSunday = easter(year);
  const easterMonday = new Date(easterSunday);
  easterMonday.setDate(easterSunday.getDate() + 1);
  const ascension = new Date(easterSunday);
  ascension.setDate(easterSunday.getDate() + 39);
  const whitMonday = new Date(easterSunday);
  whitMonday.setDate(easterSunday.getDate() + 50);

  const fmt = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return new Set([
    `${year}-01-01`,            // Jour de l'an
    `${year}-05-01`,            // Fête du travail
    `${year}-05-08`,            // Victoire 1945
    `${year}-07-14`,            // Fête nationale
    `${year}-08-15`,            // Assomption
    `${year}-11-01`,            // Toussaint
    `${year}-11-11`,            // Armistice
    `${year}-12-25`,            // Noël
    fmt(easterMonday),          // Lundi de Pâques
    fmt(ascension),             // Ascension
    fmt(whitMonday)             // Lundi de Pentecôte
  ]);
}

export function isWeekend(dateStr) {
  const day = new Date(dateStr + 'T00:00:00').getDay();
  return day === 0 || day === 6;
}

export function isPublicHoliday(dateStr, year) {
  const y = year || Number(dateStr.slice(0, 4));
  return publicHolidays(y).has(dateStr);
}

export function isWorkingDay(dateStr) {
  return !isWeekend(dateStr) && !isPublicHoliday(dateStr);
}

// ---- Calcul des jours ouvrés avec demi-journées ----

export function countWorkingDays(startDate, endDate, startHalf = 'matin', endHalf = 'apres-midi') {
  if (!startDate || !endDate) return 0;
  if (endDate < startDate) return 0;

  // Cas : même jour
  if (startDate === endDate) {
    if (!isWorkingDay(startDate)) return 0;
    if (startHalf === 'apres-midi' && endHalf === 'matin') return 0;
    if (startHalf === endHalf) return 0.5;
    return 1;
  }

  let total = 0;
  const cursor = new Date(startDate + 'T00:00:00');
  const end = new Date(endDate + 'T00:00:00');

  while (cursor <= end) {
    const dateStr = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(cursor.getDate()).padStart(2, '0')}`;
    if (isWorkingDay(dateStr)) {
      if (dateStr === startDate && startHalf === 'apres-midi') {
        total += 0.5;
      } else if (dateStr === endDate && endHalf === 'matin') {
        total += 0.5;
      } else {
        total += 1;
      }
    }
    cursor.setDate(cursor.getDate() + 1);
  }
  return total;
}

// ---- Règles télétravail ----

export function weekKey(dateStr) {
  const d = new Date(dateStr + 'T00:00:00');
  const thursday = new Date(d);
  thursday.setDate(d.getDate() + (4 - d.getDay() + 7) % 7);
  return `${thursday.getFullYear()}-W${String(getISOWeek(thursday)).padStart(2, '0')}`;
}

function getISOWeek(date) {
  const target = new Date(date);
  target.setHours(0, 0, 0, 0);
  target.setDate(target.getDate() + 3 - (target.getDay() + 6) % 7);
  const firstThursday = new Date(target.getFullYear(), 0, 4);
  return 1 + Math.round(((target - firstThursday) / 86400000 - 3 + (firstThursday.getDay() + 6) % 7) / 7);
}

export function teletravailDaysInWeek(existingRequests, weekStartDate) {
  const wk = weekKey(weekStartDate);
  return existingRequests
    .filter(r => r.leave_type === 'TELETRAVAIL' && [STATUS.VALIDATED, STATUS.PENDING_MANAGER].includes(r.status) && weekKey(r.start_date) === wk)
    .reduce((sum, r) => sum + Number(r.days), 0);
}

export function hasCPInWeek(existingRequests, weekStartDate) {
  const wk = weekKey(weekStartDate);
  return existingRequests.some(r => r.leave_type === 'CP' && [STATUS.VALIDATED, STATUS.PENDING_MANAGER].includes(r.status) && weekKey(r.start_date) === wk);
}

export const TELETRAVAIL_MAX_PER_WEEK = 2;
export const TELETRAVAIL_MAX_WITH_CP = 1;

export function validateTeletravail(days, hasCP) {
  const max = hasCP ? TELETRAVAIL_MAX_WITH_CP : TELETRAVAIL_MAX_PER_WEEK;
  if (days > max) {
    return { valid: false, message: `Le télétravail est limité à ${max} jour(s) par semaine${hasCP ? ' en présence de congés payés la même semaine' : ''}.` };
  }
  return { valid: true };
}

// ---- Validation complète d'une demande ----

function shiftDate(dateStr, days) {
  const d = new Date(dateStr + 'T00:00:00');
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Date la plus ancienne autorisée pour le début d'une demande.
export function earliestStartDate(leaveType, today) {
  return leaveType === 'MALADIE' ? shiftDate(today, -MALADIE_RETRO_DAYS) : today;
}

export function validateLeaveRequest({ leaveType, startDate, endDate, startHalf, endHalf, comment, existingRequests, today }) {
  const errors = [];
  const warnings = [];

  if (!leaveType) errors.push('Le type de demande est requis.');
  if (!startDate) errors.push('La date de début est requise.');
  if (!endDate) errors.push('La date de fin est requise.');
  if (startDate && endDate && endDate < startDate) errors.push('La date de fin doit être après la date de début.');
  if (today && startDate && leaveType) {
    const earliest = earliestStartDate(leaveType, today);
    if (startDate < earliest) {
      errors.push(leaveType === 'MALADIE'
        ? `Un arrêt maladie peut être déclaré au plus ${MALADIE_RETRO_DAYS} jours après son début (au plus tôt le ${formatDate(earliest)}).`
        : 'La date de début ne peut pas être antérieure à aujourd\'hui. Pour une régularisation, contactez les RH.');
    }
  }

  if (errors.length) return { valid: false, errors, warnings, days: 0 };

  const days = countWorkingDays(startDate, endDate, startHalf, endHalf);
  if (days === 0) {
    errors.push('La période sélectionnée ne contient aucun jour ouvré.');
    return { valid: false, errors, warnings, days };
  }

  if (leaveType === 'TELETRAVAIL') {
    const ttDaysInWeek = existingRequests ? teletravailDaysInWeek(existingRequests, startDate) : 0;
    const hasCP = existingRequests ? hasCPInWeek(existingRequests, startDate) : false;
    const total = ttDaysInWeek + days;
    const check = validateTeletravail(total, hasCP);
    if (!check.valid) warnings.push(check.message);
  }

  if (leaveType === 'CONGE_EXCEP' && !comment?.trim()) {
    warnings.push('Un motif est recommandé pour les congés exceptionnels.');
  }

  return { valid: errors.length === 0, errors, warnings, days };
}

// ---- Formatage ----

export function formatDays(n) {
  const val = Number(n);
  if (Number.isInteger(val)) return `${val} j`;
  return `${val.toFixed(1)} j`;
}

export function formatDate(dateStr) {
  if (!dateStr) return '';
  const [y, m, d] = dateStr.split('-');
  return `${d}/${m}/${y}`;
}

export function formatPeriod(start, end) {
  if (start === end) return formatDate(start);
  return `${formatDate(start)} au ${formatDate(end)}`;
}

export function statusBadgeClass(status) {
  const map = {
    [STATUS.PENDING_MANAGER]: 'pending',
    [STATUS.PENDING_RH]: 'pending',
    [STATUS.VALIDATED]: 'validated',
    [STATUS.REFUSED]: 'refused',
    [STATUS.CANCELLED]: 'cancelled',
    [STATUS.CANCEL_REQUESTED]: 'cancel-requested',
    [STATUS.RECORDED]: 'validated'
  };
  return map[status] || 'pending';
}

export function statusLabel(status) {
  return status;
}

// ---- Soldes par défaut ----

// Éligibilité aux RTT : colonne eligible_rtt du référentiel (OUI / NON). Sans valeur : éligible.
export const isRttEligible = employee => String(employee?.eligible_rtt ?? '').trim().toUpperCase() !== 'NON';

export const DEFAULT_CP = 25;
export const DEFAULT_RTT = 12;
export const DEFAULT_CP_N1 = 0;

function numberOr(value, fallback) {
  const n = Number(String(value ?? '').replace(',', '.'));
  return value === null || value === undefined || value === '' || Number.isNaN(n) ? fallback : n;
}

// Le solde du CSV (solde_cp / solde_rtt) est le solde de départ ; chaque demande
// validée dans l'application le diminue. Les demandes en attente sont « réservées »
// pour l'alerte de solde insuffisant, mais ne sont déduites qu'à la validation.
export function computeBalance(employee, requests, today = new Date().toISOString().slice(0, 10)) {
  // Jours effectivement imputés : durée moins les jours recrédités (arrêt maladie
  // survenu pendant les congés).
  // Les congés de l'historique déjà comptés dans le solde de référence du référentiel
  // (balance_already_deducted) ne sont pas déduits une seconde fois.
  const sum = (type, statuses) => requests
    .filter(r => r.leave_type === type && statuses.includes(r.status) && !r.balance_already_deducted)
    .reduce((total, r) => total + effectiveDays(r), 0);
  const consumed = [STATUS.VALIDATED, STATUS.CANCEL_REQUESTED];
  const pending = [STATUS.PENDING_MANAGER, STATUS.PENDING_RH];
  const month = today.slice(0, 7);
  const ttUsed = requests
    .filter(r => r.leave_type === 'TELETRAVAIL' && [...consumed, ...pending].includes(r.status) && r.start_date.slice(0, 7) === month)
    .reduce((total, r) => total + Number(r.days), 0);

  const build = (type, initial) => {
    const used = sum(type, consumed), reserved = sum(type, pending);
    return { initial, used, pending: reserved, remaining: initial - used, available: initial - used - reserved };
  };
  return {
    cp: build('CP', numberOr(employee.solde_cp, DEFAULT_CP)),
    rtt: build('RTT', numberOr(employee.solde_rtt, DEFAULT_RTT)),
    teletravail: { usedThisMonth: ttUsed }
  };
}

export function effectiveDays(request) {
  return Math.max(0, Number(request.days) - Number(request.recredit_days || 0));
}

// Jours ouvrés d'une demande compris dans [from, to] (bornes incluses).
export function workingDaysWithin(request, from, to) {
  const start = request.start_date > from ? request.start_date : from;
  const end = request.end_date < to ? request.end_date : to;
  if (end < start) return 0;
  const startHalf = start === request.start_date ? request.start_half : 'matin';
  const endHalf = end === request.end_date ? request.end_half : 'apres-midi';
  return countWorkingDays(start, end, startHalf, endHalf);
}

// ---- Compteurs à une date donnée (estimation) ----
// Point de départ : soldes du référentiel arrêtés à date_reference_soldes (31/10/2026).
// CP : acquisition légale de 25 jours ouvrés par an, soit 25/12 j par mois complet
// (temps partiel : mêmes droits qu'un temps plein ; stage : pas d'acquisition).
// RTT : pas d'acquisition mensuelle, seuls les RTT pris font varier le compteur.
// Seules les absences validées (ou dont l'annulation est demandée) sont comptées.
export const CP_ACQUISITION_PAR_MOIS = 25 / 12;

function monthEndsBetween(after, until) {
  // Nombre de fins de mois M telles que after < M <= until.
  let count = 0;
  const d = new Date(after + 'T00:00:00');
  d.setDate(1);
  for (let i = 0; i < 40; i++) {
    const end = new Date(d.getFullYear(), d.getMonth() + 1, 0);
    const iso = `${end.getFullYear()}-${String(end.getMonth() + 1).padStart(2, '0')}-${String(end.getDate()).padStart(2, '0')}`;
    if (iso > until) break;
    if (iso > after) count++;
    d.setMonth(d.getMonth() + 1);
  }
  return count;
}

function nextDay(dateStr, n = 1) {
  const d = new Date(dateStr + 'T00:00:00');
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function balanceAt(employee, requests, date) {
  const ref = employee.date_reference_soldes || '2026-10-31';
  const consumed = [STATUS.VALIDATED, STATUS.CANCEL_REQUESTED];
  const effectiveWithin = (r, from, to) => {
    if (to < from) return 0;
    const within = workingDaysWithin(r, from, to);
    const ratio = Number(r.days) ? Math.max(0, Number(r.days) - Number(r.recredit_days || 0)) / Number(r.days) : 0;
    return within * ratio;
  };
  const taken = (type, from, to, deductedFilter) => requests
    .filter(r => r.leave_type === type && consumed.includes(r.status) && deductedFilter(r))
    .reduce((s, r) => s + effectiveWithin(r, from, to), 0);
  const acquires = employee.type_contrat !== 'Stage';
  const entry = employee.date_entree && employee.date_entree > ref ? employee.date_entree : ref;
  const initialCp = numberOr(employee.solde_cp, DEFAULT_CP);
  const initialRtt = numberOr(employee.solde_rtt, DEFAULT_RTT);
  let cp, rtt, acquired, cpTaken, rttTaken;
  if (date >= ref) {
    // Après la référence : seuls les congés non encore comptés dans le solde de référence.
    const notDeducted = r => !r.balance_already_deducted;
    acquired = acquires ? monthEndsBetween(entry, date) * CP_ACQUISITION_PAR_MOIS : 0;
    cpTaken = taken('CP', nextDay(ref), date, notDeducted);
    rttTaken = taken('RTT', nextDay(ref), date, notDeducted);
    cp = initialCp + acquired - cpTaken;
    rtt = initialRtt - rttTaken;
  } else {
    // Avant la référence : on « rend » les congés pris entre la date et la référence
    // et on retire les acquisitions de cette période.
    const any = () => true;
    acquired = acquires ? -monthEndsBetween(date, ref) * CP_ACQUISITION_PAR_MOIS : 0;
    cpTaken = -taken('CP', nextDay(date), ref, any);
    rttTaken = -taken('RTT', nextDay(date), ref, any);
    cp = initialCp + acquired - cpTaken;
    rtt = initialRtt - rttTaken;
  }
  const upcoming = type => requests
    .filter(r => r.leave_type === type && [...consumed, STATUS.PENDING_MANAGER, STATUS.PENDING_RH].includes(r.status) && r.end_date > date)
    .reduce((s, r) => s + effectiveWithin(r, nextDay(date) > r.start_date ? nextDay(date) : r.start_date, r.end_date), 0);
  const month = date.slice(0, 7);
  const teletravail = requests
    .filter(r => r.leave_type === 'TELETRAVAIL' && [...consumed, STATUS.PENDING_MANAGER, STATUS.PENDING_RH].includes(r.status))
    .reduce((s, r) => s + workingDaysWithin(r, `${month}-01`, `${month}-31`), 0);
  const round = n => Math.round(n * 100) / 100;
  return {
    date, reference: ref,
    cp: { reference: initialCp, acquired: round(acquired), taken: round(cpTaken), balance: round(cp), upcoming: round(upcoming('CP')) },
    rtt: { reference: initialRtt, taken: round(rttTaken), balance: round(rtt), upcoming: round(upcoming('RTT')) },
    teletravail: { month, days: teletravail }
  };
}
