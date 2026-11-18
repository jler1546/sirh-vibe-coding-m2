import { scopedEmployees } from './core-auth.mjs';
import { isCivilDate } from './alert-dates.js';
import { isFormer } from './staff-policy.mjs';
import { parseCSV, rowsToCSV } from './import-api.mjs';
import { LEAVE_TYPE_MAP, STATUS, computeBalance, validateLeaveRequest } from './leave-rules.js';
import { addRequests, buildRequest, loadRequests } from './leave-store.mjs';

const FIELDS = {
  reference_gta: 'id',
  id_collaborateur: 'employee_id',
  type_demande: 'leave_type',
  date_debut: 'start_date',
  date_fin: 'end_date',
  demi_journee_debut: 'start_half',
  demi_journee_fin: 'end_half'
};
const HEADERS = Object.keys(FIELDS);
const HALVES = ['matin', 'apres-midi'];
const OPEN = [STATUS.VALIDATED, STATUS.CANCEL_REQUESTED, STATUS.RECORDED, STATUS.PENDING_MANAGER, STATUS.PENDING_RH];

function csvRecord(request) {
  return Object.fromEntries(HEADERS.map(column => [column, request[FIELDS[column]] ?? '']));
}

export function leaveTemplate() {
  return HEADERS.join(',') + '\r\n';
}

export async function exportLeaveCsv(user, data) {
  const ids = new Set(scopedEmployees(user, data, 'tous').map(person => person.id));
  const requests = await loadRequests();
  const rows = requests.filter(row => ids.has(row.employee_id)).map(csvRecord);
  return rows.length ? rowsToCSV(rows, HEADERS) : leaveTemplate();
}

export async function importLeaveCsv({ csv, user, data, today, execute }) {
  const lines = csv.split(/\r\n|\n|\r/);
  let headers;
  try {
    headers = parseCSV(lines[0])[0]?.map(header => header.trim()) || [];
  } catch {
    headers = [];
  }
  const invalidHeader = headers.find(header => !HEADERS.includes(header));
  const missingHeader = HEADERS.find(header => !headers.includes(header));
  if (invalidHeader || missingHeader || headers.length !== HEADERS.length) {
    return {
      status: 'rejected', rows: [], fileError: 'Utilisez les en-têtes de la matrice GTA.',
      fileErrors: [{ line: 1, column: invalidHeader || missingHeader || 'En-têtes', problem: 'En-tête inconnu, absent ou dupliqué.' }]
    };
  }

  const rows = lines.slice(1).flatMap((line, index) => {
    if (!line.trim()) return [];
    let cells = [];
    try {
      cells = parseCSV(lines[0] + '\n' + line)[1] || [];
    } catch {
      // Invalid quoting is reported with the physical line number below.
    }
    const record = Object.fromEntries(headers.map((header, col) => [header, cells[col]?.trim() || '']));
    return [{ line: index + 2, cells, record }];
  });
  if (!rows.length) return { status: 'rejected', rows: [], fileError: 'Le fichier ne contient aucune donnée à importer.' };

  const people = new Map(scopedEmployees(user, data, 'tous').map(person => [person.id, person]));
  const requests = await loadRequests();
  const byId = new Map(requests.map(request => [request.id, request]));
  const byEmployee = new Map();
  for (const request of requests) {
    if (!byEmployee.has(request.employee_id)) byEmployee.set(request.employee_id, []);
    byEmployee.get(request.employee_id).push(request);
  }
  const occurrences = new Map();
  for (const { record } of rows) {
    occurrences.set(record.reference_gta, (occurrences.get(record.reference_gta) || 0) + 1);
  }

  const creations = [];
  const results = rows.map(({ line, cells, record }) => {
    const { reference_gta: id, id_collaborateur: employeeId, type_demande: leaveType,
      date_debut: startDate, date_fin: endDate, demi_journee_debut: startHalf, demi_journee_fin: endHalf } = record;
    const errors = [];
    const warnings = [];
    const addError = (column, problem) => errors.push({ column, problem });
    const result = { line, id, errors, warnings, action: 'none' };
    const person = people.get(employeeId);
    const existing = byId.get(id);

    if (cells.length !== HEADERS.length) addError('Fichier', 'Nombre de cellules ou guillemets incorrects.');
    if (!id) addError('reference_gta', 'Référence obligatoire.');
    if (occurrences.get(id) > 1) addError('reference_gta', 'Référence dupliquée.');
    if (!person) addError('id_collaborateur', 'Collaborateur inconnu ou hors périmètre.');
    if (errors.length) return result;

    if (existing) {
      const original = csvRecord(existing);
      for (const column of HEADERS) {
        if (original[column] !== record[column]) addError(column, 'Cette référence identifie déjà une demande différente. Utilisez le circuit GTA pour la corriger.');
      }
      return result;
    }

    if (!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/.test(id)) addError('reference_gta', 'Saisissez une référence alphanumérique stable (tiret, point et soulignement autorisés).');
    if (isFormer(person)) addError('id_collaborateur', 'Le collaborateur est sorti.');
    if (!Object.hasOwn(LEAVE_TYPE_MAP, leaveType)) addError('type_demande', 'Type de demande inconnu.');
    if (!isCivilDate(startDate)) addError('date_debut', 'Saisissez une date au format AAAA-MM-JJ.');
    if (!isCivilDate(endDate) || endDate < startDate) addError('date_fin', 'Saisissez une date valide au format AAAA-MM-JJ, égale ou postérieure au début.');
    if (!HALVES.includes(startHalf)) addError('demi_journee_debut', 'Valeurs admises : matin ou apres-midi.');
    if (!HALVES.includes(endHalf)) addError('demi_journee_fin', 'Valeurs admises : matin ou apres-midi.');
    if (errors.length) return result;

    const own = byEmployee.get(employeeId) || [];
    const input = { id, data, employeeId, leaveType, startDate, endDate, startHalf, endHalf };
    const validation = validateLeaveRequest({ ...input, existingRequests: own, today });
    validation.errors.forEach(problem => addError('date_debut', problem));
    validation.warnings.forEach(problem => warnings.push({ column: 'type_demande', problem }));
    const overlap = own.some(request => OPEN.includes(request.status) && request.start_date <= endDate && request.end_date >= startDate
      && (leaveType !== 'MALADIE' || request.leave_type === 'MALADIE'));
    if (overlap) addError('date_debut', 'La période chevauche une demande existante.');
    const balance = LEAVE_TYPE_MAP[leaveType].balance;
    if (balance && validation.days > computeBalance(person, own, today)[balance].available) {
      addError('date_fin', 'Solde disponible insuffisant.');
    }

    if (!errors.length) {
      const request = buildRequest({ ...input, days: validation.days });
      own.push(request);
      byEmployee.set(employeeId, own);
      creations.push(request);
      result.action = 'create';
    }
    return result;
  });

  const summary = {
    read: results.length,
    rejected: results.filter(row => row.errors.length).length,
    warnings: results.filter(row => row.warnings.length).length,
    created: creations.length,
    modified: 0,
    unchanged: results.filter(row => !row.errors.length && row.action === 'none').length
  };
  if (summary.rejected) return { status: 'rejected', summary, rows: results };
  if (execute && creations.length) await addRequests(creations, requests, data, user);
  return { status: execute ? 'success' : 'ready', summary, rows: results };
}
