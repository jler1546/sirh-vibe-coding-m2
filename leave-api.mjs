// leave-api.mjs — Routes /api/leave/* du module GTA (cahier des charges § 4.3 et § 4.4).
// Branche leave-store.mjs (persistance) et leave-rules.js (règles de calcul) sur le serveur.
// Les droits suivent § 4.1 : COLLABORATEUR = ses demandes, MANAGER = son équipe,
// RH_ADMIN = toute l'entreprise.
import { rosterFromSupabase } from './data-source.mjs';
import { scopedEmployees } from './core-auth.mjs';
import { isFormer } from './staff-policy.mjs';
import {
  STATUS, LEAVE_TYPE_MAP, LEAVE_TYPES, validateLeaveRequest, isRttEligible, computeBalance, balanceAt, workingDaysWithin, isWorkingDay, leaveTypeLabel,
  formatDate, teletravailDaysInWeek, hasCPInWeek, TELETRAVAIL_MAX_PER_WEEK, TELETRAVAIL_MAX_WITH_CP
} from './leave-rules.js';
import {
  createRequest, listRequestsForEmployee, listRequestsForEmployees, listAllRequests, getRequest, getEvents,
  managerDecision, rhDecision, requestCancellation, cancelOwnRequest, processCancellation,
  saveJustificatif, readJustificatif, deleteJustificatif, getUnreadNotifications, markNotificationsRead,
  requestsToCSV, isManagerOf, acknowledgeSickLeave, attachJustificatif, withGtaSoldes, rhOverrideDecision, rhCancel
} from './leave-store.mjs';

// Sur Vercel, un envoi est limité à 4,5 Mo (fichier encodé compris) : 3 Mo par justificatif.
const MAX_JUSTIF = (rosterFromSupabase() ? 3 : 5) * 1024 * 1024;
const MIME_BY_EXT = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png' };
const ACTIVE = [STATUS.VALIDATED, STATUS.CANCEL_REQUESTED, STATUS.RECORDED];
const PENDING = [STATUS.PENDING_MANAGER, STATUS.PENDING_RH];

// Les écritures sont sérialisées : deux validations simultanées ne s'écrasent pas.
let queue = Promise.resolve();
function serialized(action) {
  const run = queue.then(action);
  queue = run.catch(() => {});
  return run;
}

const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export function todayIso() { return iso(new Date()); }
function weekDays(today) {
  const d = new Date(today + 'T00:00:00');
  // Le week-end, « cette semaine » désigne la semaine qui commence lundi.
  if (d.getDay() === 6) d.setDate(d.getDate() + 2);
  else if (d.getDay() === 0) d.setDate(d.getDate() + 1);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return Array.from({ length: 5 }, (_, i) => { const x = new Date(d); x.setDate(d.getDate() + i); return iso(x); });
}
function monthBounds(today) {
  const [y, m] = today.split('-').map(Number);
  return [`${today.slice(0, 7)}-01`, iso(new Date(y, m, 0))];
}
const addDays = (d, n) => { const x = new Date(d + 'T00:00:00'); x.setDate(x.getDate() + n); return iso(x); };

// Équipe d'un collaborateur : son manager direct et les collègues qui ont le même manager
// (salariés présents uniquement). Sans manager : ses collaborateurs directs.
// Chaque jour ne porte qu'un état — site, distanciel, absent, férié — jamais le motif.
async function teamCalendar(user, data, days) {
  const me = data.collaborateurs.find(p => p.id === user.id);
  const present = p => !isFormer(p);
  let members;
  if (me.id_manager) {
    const manager = data.collaborateurs.find(p => p.id === me.id_manager);
    members = [manager, ...data.collaborateurs.filter(p => p.id_manager === me.id_manager)].filter(p => p && present(p));
  } else {
    members = [me, ...data.collaborateurs.filter(p => p.id_manager === me.id)].filter(present);
  }
  const ids = members.map(p => p.id);
  const requests = (await listRequestsForEmployees(data, ids)).filter(r => ACTIVE.includes(r.status));
  const rows = members.map(p => {
    const own = requests.filter(r => r.employee_id === p.id);
    const cells = days.map(day => {
      if (!isWorkingDay(day)) return { state: 'ferie' };
      if (!worksOn(p, day)) return { state: 'absent' };          // jour non travaillé : non présent, sans précision
      const hit = own.find(r => r.start_date <= day && r.end_date >= day && r.leave_type !== 'TELETRAVAIL')
        || own.find(r => r.start_date <= day && r.end_date >= day);
      if (!hit) return { state: 'site' };
      const state = hit.leave_type === 'TELETRAVAIL' ? 'distanciel' : 'absent';
      let half = null;
      if (hit.start_date === day && hit.start_half === 'apres-midi') half = 'apres-midi';
      if (hit.end_date === day && hit.end_half === 'matin') half = hit.start_date === day && hit.start_half === 'apres-midi' ? null : 'matin';
      return half ? { state, half } : { state };
    });
    return { id: p.id, prenom: p.prenom, nom: p.nom, poste: p.intitule_poste || '', self: p.id === user.id, manager: p.id === me.id_manager, cells };
  });
  rows.sort((a, b) => (b.self - a.self) || (b.manager - a.manager) || a.nom.localeCompare(b.nom, 'fr'));
  return { days, rows };
}

// Repères des compteurs. Le référentiel stocké ne conserve pas toujours date_reference_soldes,
// debut_periode_cp / fin_periode_cp ni date_entree : valeurs du fichier SYNAPSE par défaut
// (soldes arrêtés au 31/10/2026, période de congés du 1er juin au 31 mai).
function cpReference(p) {
  const ref = p.date_reference_soldes || '2026-10-31';
  const year = Number(ref.slice(0, 4)) - (ref.slice(5) < '06-01' ? 1 : 0);
  return {
    date_reference_soldes: ref,
    debut_periode_cp: p.debut_periode_cp || `${year}-06-01`,
    fin_periode_cp: p.fin_periode_cp || `${year + 1}-05-31`,
    date_entree: p.date_entree || p.date_embauche || null
  };
}

const oneYearAgo = today => `${Number(today.slice(0, 4)) - 1}${today.slice(4)}`;
const round1 = n => Math.round(n * 10) / 10;
const person = p => ({ id: p.id, prenom: p.prenom, nom: p.nom, role: p.role, code_service: p.code_service, intitule_poste: p.intitule_poste });

// Collaborateurs visibles : toute l'entreprise pour les RH ; pour un manager,
// uniquement ceux dont il est le manager direct (CDC § 4.1 : « dont il est id_manager »).
function teamOf(user, data) {
  const visible = scopedEmployees(user, data);
  return user.role === 'RH_ADMIN' ? visible : visible.filter(p => p.id_manager === user.id);
}

function canSee(user, request, data) {
  if (!request) return false;
  if (user.role === 'RH_ADMIN' || request.employee_id === user.id) return true;
  const emp = data.collaborateurs.find(p => p.id === request.employee_id);
  return user.role === 'MANAGER' && isManagerOf(data, user.id, emp);
}

function decodeJustificatif(input) {
  if (!input) return { file: null };
  const name = String(input.name || '').slice(0, 160).replace(/[\\/]/g, '_');
  const ext = name.split('.').pop().toLowerCase();
  const mime = MIME_BY_EXT[ext];
  if (!mime || (input.mime && input.mime !== mime && !(ext === 'jpg' && input.mime === 'image/jpeg'))) {
    return { error: 'Format de justificatif non accepté : PDF, JPG ou PNG uniquement.' };
  }
  const buffer = Buffer.from(String(input.data || ''), 'base64');
  if (!buffer.length) return { error: 'Le justificatif est vide.' };
  if (buffer.length > MAX_JUSTIF) return { error: `Justificatif trop volumineux : ${MAX_JUSTIF / 1048576} Mo maximum.` };
  // Contrôle de la signature réelle du fichier (pas seulement de l'extension).
  const head = buffer.subarray(0, 8).toString('hex');
  const ok = mime === 'application/pdf' ? buffer.subarray(0, 5).toString() === '%PDF-'
    : mime === 'image/png' ? head.startsWith('89504e47') : head.startsWith('ffd8ff');
  if (!ok) return { error: 'Le contenu du fichier ne correspond pas à son extension.' };
  return { file: { name, mime, buffer } };
}

// Indicateurs d'équipe : vue hebdomadaire, jours d'absence du mois, soldes moyens (§ 4.4).
// Cellules du planning manager / RH (le manager voit le type d'absence de son équipe).
// Jours travaillés du collaborateur (temps partiel : colonne jours_travailles, ex. LUN|MAR|MER|JEU).
const worksOn = (p, day) => String(p?.jours_travailles || 'LUN|MAR|MER|JEU|VEN').split('|')
  .includes(['DIM', 'LUN', 'MAR', 'MER', 'JEU', 'VEN', 'SAM'][new Date(day + 'T00:00:00').getDay()]);

function planningCells(own, days, person = null) {
  return days.map(day => {
    if (!isWorkingDay(day)) return { kind: 'ferie', label: 'Férié' };
    const hits = own.filter(r => [...ACTIVE, ...PENDING].includes(r.status) && r.start_date <= day && r.end_date >= day);
    const hit = hits.find(r => r.leave_type === 'MALADIE') || hits.find(r => r.leave_type !== 'TELETRAVAIL') || hits[0];
    // Jour non travaillé (temps partiel) : « Absent », sans plus de détail, comme côté collaborateur.
    if (!hit && person && !worksOn(person, day)) return { kind: 'NON_TRAVAILLE', label: 'Absent' };
    if (!hit) return null;
    return { kind: hit.leave_type, label: leaveTypeLabel(hit.leave_type), pending: PENDING.includes(hit.status) };
  });
}

// ---- Alerte de chevauchement (information pour la décision, ne bloque rien) ----
// Équipe = collègues qui ont le même manager. Pour chaque jour ouvré de la demande, on compte les
// présents : le demandeur (sauf télétravail), les absences validées ou en attente (hors télétravail)
// et les jours non travaillés (temps partiel) retirent une personne. On retient le jour le plus chargé.
function overlapInfo(req, data, requests) {
  const emp = data.collaborateurs.find(p => p.id === req.employee_id);
  if (!emp?.id_manager) return null;
  const team = data.collaborateurs.filter(p => p.id_manager === emp.id_manager && !isFormer(p));
  const ids = new Set(team.map(p => p.id));
  const absences = requests.filter(r => ids.has(r.employee_id) && r.id !== req.id && r.leave_type !== 'TELETRAVAIL'
    && [...ACTIVE, ...PENDING].includes(r.status) && r.start_date <= req.end_date && r.end_date >= req.start_date);
  const others = absences.filter(r => r.employee_id !== req.employee_id);
  let worst = null;
  for (let day = req.start_date, n = 0; day <= req.end_date && n < 62; day = addDays(day, 1), n++) {
    if (!isWorkingDay(day)) continue;
    const away = team.filter(p => (p.id === req.employee_id && req.leave_type !== 'TELETRAVAIL')
      || !worksOn(p, day) || absences.some(r => r.employee_id === p.id && r.start_date <= day && r.end_date >= day)).length;
    const present = team.length - away;
    if (!worst || present < worst.present) worst = { day, present };
  }
  if (!worst) return null;
  const byId = new Map(team.map(p => [p.id, p]));
  return {
    total: team.length, day: worst.day, present: worst.present,
    others: others.slice(0, 5).map(r => ({ name: `${byId.get(r.employee_id)?.prenom || ''} ${byId.get(r.employee_id)?.nom || ''}`.trim(),
      leave_label: leaveTypeLabel(r.leave_type), start_date: r.start_date, end_date: r.end_date, pending: PENDING.includes(r.status) })),
    othersCount: others.length
  };
}

function teamDashboard(members, requests, today) {
  const days = weekDays(today);
  const [monthStart, monthEnd] = monthBounds(today);
  const byEmployee = new Map(members.map(m => [m.id, []]));
  for (const r of requests) byEmployee.get(r.employee_id)?.push(r);

  const rows = members.map(m => {
    const own = byEmployee.get(m.id) || [];
    const cells = planningCells(own, days, m);
    const absenceDays = own
      .filter(r => ACTIVE.includes(r.status) && LEAVE_TYPE_MAP[r.leave_type]?.absence)
      .reduce((sum, r) => sum + Math.max(0, workingDaysWithin(r, monthStart, monthEnd) - (r.leave_type === 'MALADIE' ? 0 : Number(r.recredit_days || 0))), 0);
    const balance = computeBalance(m, own, today);
    return { ...person(m), cells, absenceDays: round1(absenceDays), cp: balance.cp.remaining, rtt: balance.rtt.remaining, absentThisWeek: cells.some(c => c && !['ferie', 'TELETRAVAIL', 'NON_TRAVAILLE'].includes(c.kind) && !c.pending) };
  });
  const avg = key => rows.length ? round1(rows.reduce((s, r) => s + r[key], 0) / rows.length) : 0;
  return {
    week: { days, rows: rows.map(({ id, prenom, nom, code_service, cells }) => ({ id, prenom, nom, code_service, cells })) },
    members: rows.map(({ cells, ...rest }) => rest),
    averages: { cp: avg('cp'), rtt: avg('rtt') },
    absentThisWeek: rows.filter(r => r.absentThisWeek).length,
    month: today.slice(0, 7)
  };
}

// ---- Rapports Excel (générateur commun xlsx-writer.js) ----
const STATUS_EFFECTIVE = [STATUS.VALIDATED, STATUS.RECORDED, STATUS.CANCEL_REQUESTED];
const imputed = r => Math.max(0, Number(r.days) - Number(r.recredit_days || 0));
const halfLabel = (h, start) => start ? (h === 'apres-midi' ? 'Après-midi' : 'Matin') : (h === 'matin' ? 'Matin' : 'Après-midi');
const FILTER_LABELS = { q: 'Recherche', status: 'Statut', type: 'Type', service: 'Service', period: 'Période', due: 'Échéance', justif: 'Justificatif' };
const FILTER_VALUES = {
  period: { '12m': '12 derniers mois', all: "Tout l'historique" },
  due: { passee: 'Terminées', encours: "En cours aujourd'hui", avenir: 'À venir' },
  justif: { fourni: 'Fourni', manquant: 'À fournir' }
};

// Filtres de l'écran (registre RH ou équipe), communs à l'export CSV et à l'export Excel.
function exportFilters(url) { return Object.fromEntries(Object.keys(FILTER_LABELS).map(k => [k, url.searchParams.get(k) || ''])); }
function applyExportFilters(requests, f, today) {
  const since = oneYearAgo(today);
  return requests.filter(r => (!f.q || r.employee_name.toLowerCase().includes(f.q.toLowerCase())) && (!f.status || r.status === f.status)
    && (!f.type || r.leave_type === f.type) && (!f.service || r.employee_service === f.service) && (f.period !== '12m' || r.end_date >= since || PENDING.includes(r.status))
    && (!f.due || (f.due === 'passee' ? r.end_date < today : f.due === 'encours' ? r.start_date <= today && r.end_date >= today : r.start_date > today))
    && (!f.justif || (f.justif === 'fourni' ? r.has_justificatif : r.justificatif_missing)));
}

async function sendXlsx(res, filename, sheets, privateHeaders, attachment) {
  // Chargé à la demande : le serveur démarre même si le générateur commun n'est pas présent.
  const { buildXlsx } = await import('./xlsx-writer.js');
  const buffer = Buffer.from(await buildXlsx(sheets).arrayBuffer());
  res.writeHead(200, {
    'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'Content-Disposition': attachment('attachment', filename), 'Content-Length': buffer.length, ...privateHeaders
  });
  res.end(buffer);
}
const paramsSheet = rows => ({ name: 'Paramètres', filter: false, columns: [{ label: 'Paramètre' }, { label: 'Valeur' }], rows });

// 1. Registre : demandes filtrées + récapitulatif par collaborateur + paramètres de l'extraction.
function registerWorkbook(requests, { user, f, today, data }) {
  const people = new Map(data.collaborateurs.map(p => [p.id, p]));
  const demandes = {
    name: 'Demandes',
    columns: [{ label: 'Référence' }, { label: 'Collaborateur' }, { label: 'Service' }, { label: 'Type' }, { label: 'Date de début', type: 'date' },
      { label: 'Demi-journée début' }, { label: 'Date de fin', type: 'date' }, { label: 'Demi-journée fin' }, { label: 'Jours imputés', type: 'number' },
      { label: 'Statut' }, { label: 'Manager' }, { label: 'Commentaire du collaborateur' }, { label: 'Avis / motif manager' }, { label: 'Commentaire / motif RH' },
      { label: 'Justificatif' }, { label: 'Créée le', type: 'date' }, { label: 'Validée le', type: 'date' }],
    rows: requests.map(r => [r.id, r.employee_name, r.employee_service || '', leaveTypeLabel(r.leave_type), r.start_date, halfLabel(r.start_half, true),
      r.end_date, halfLabel(r.end_half, false), imputed(r), r.status, r.manager_name || '', r.comment || '', r.manager_comment || '', r.rh_comment || '',
      r.has_justificatif ? 'Fourni' : r.justificatif_missing ? 'À fournir' : '', r.created_at?.slice(0, 10) || '', r.validated_at?.slice(0, 10) || ''])
  };
  // Récapitulatif : jours effectifs (validés, enregistrés) par type, et jours encore en attente.
  const types = LEAVE_TYPES.map(t => t.value);
  const byEmp = new Map();
  for (const r of requests) {
    const row = byEmp.get(r.employee_id) || { name: r.employee_name, service: r.employee_service || '', byType: Object.fromEntries(types.map(t => [t, 0])), pending: 0, count: 0 };
    row.count++;
    if (STATUS_EFFECTIVE.includes(r.status)) row.byType[r.leave_type] = (row.byType[r.leave_type] || 0) + imputed(r);
    else if (PENDING.includes(r.status)) row.pending += imputed(r);
    byEmp.set(r.employee_id, row);
  }
  const absenceTypes = types.filter(t => LEAVE_TYPE_MAP[t]?.absence);
  const recap = {
    name: 'Récapitulatif',
    columns: [{ label: 'Collaborateur' }, { label: 'Service' }, ...types.map(t => ({ label: `${leaveTypeLabel(t)} (j)`, type: 'number' })),
      { label: 'Total absences hors télétravail (j)', type: 'number' }, { label: 'En attente de validation (j)', type: 'number' }, { label: 'Nombre de demandes', type: 'number' }],
    rows: [...byEmp.values()].sort((a, b) => a.name.localeCompare(b.name, 'fr')).map(x => [x.name, x.service, ...types.map(t => round1(x.byType[t] || 0)),
      round1(absenceTypes.reduce((s, t) => s + (x.byType[t] || 0), 0)), round1(x.pending), x.count])
  };
  const filters = Object.entries(f).filter(([, v]) => v).map(([k, v]) => [FILTER_LABELS[k], FILTER_VALUES[k]?.[v] || (k === 'type' ? leaveTypeLabel(v) : v)]);
  const me = people.get(user.id);
  return [demandes, recap, paramsSheet([
    ['Rapport', 'Registre des absences et historique des demandes'], ['Extrait le', formatDate(today)],
    ['Extrait par', me ? `${me.prenom} ${me.nom}` : user.id], ['Périmètre', user.role === 'RH_ADMIN' ? 'Toute l\'entreprise (profil RH)' : 'Équipe directe'],
    ...(filters.length ? filters : [['Filtres', 'Aucun']]), ['Nombre de demandes', String(requests.length)],
    ['Jours imputés', 'Jours ouvrés décomptés, après recrédit des congés recouverts par un arrêt maladie.'],
    ['Récapitulatif', 'Jours validés ou enregistrés par type ; les demandes en attente sont comptées à part.']
  ])];
}

export async function handleLeaveApi({ req, res, url, pathname, identity, readBody, sendJSON, sendCSV, privateHeaders, attachment }) {
  const user = identity.user;
  const data = withGtaSoldes(identity.data); // soldes CP / RTT lus dans le fichier GTA
  const today = todayIso();
  const body = async () => (req.method === 'POST' ? JSON.parse((await readBody(req)) || '{}') : {});
  const fail = (result) => sendJSON(res, result.code || 400, { error: result.error });

  // ---- Calendrier de mon équipe : présence sur site / distanciel / absence, sans motif ----
  // (paramètre de /api/leave/me pour rester accessible dans tous les modes de connexion)
  if (pathname === '/api/leave/me' && req.method === 'GET' && url.searchParams.has('calendar')) {
    const from = url.searchParams.get('from'), to = url.searchParams.get('to');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from || '') || !/^\d{4}-\d{2}-\d{2}$/.test(to || '') || to < from) {
      sendJSON(res, 400, { error: 'Période invalide.' }); return;
    }
    const days = [];
    for (let d = from; d <= to && days.length < 31; d = addDays(d, 1)) {
      const dow = new Date(d + 'T00:00:00').getDay();
      if (dow !== 0 && dow !== 6) days.push(d);
    }
    sendJSON(res, 200, await teamCalendar(user, data, days));
    return;
  }

  // ---- Mon espace : soldes, historique 12 mois, notifications ----
  if (pathname === '/api/leave/me' && req.method === 'GET') {
    const me = data.collaborateurs.find(p => p.id === user.id);
    const all = await listRequestsForEmployee(data, user.id);
    const since = oneYearAgo(today);
    const requests = all.filter(r => r.end_date >= since || PENDING.includes(r.status));
    sendJSON(res, 200, {
      user: { ...person(me), ...cpReference(me), type_contrat: me.type_contrat, eligible_rtt: isRttEligible(me), solde_cp: me.solde_cp, solde_rtt: me.solde_rtt, taux_temps_travail: Number(String(me.taux_temps_travail ?? 1).replace(',', '.')) || 1 }, today, balance: computeBalance(me, all, today),
      requests, notifications: await getUnreadNotifications(user.id),
      manager: me.id_manager ? person(data.collaborateurs.find(p => p.id === me.id_manager) || {}) : null
    });
    return;
  }

  // ---- Dépôt d'une demande ----
  if (pathname === '/api/leave/requests' && req.method === 'POST') {
    const input = await body();
    const type = LEAVE_TYPE_MAP[input.leaveType];
    if (!type) { sendJSON(res, 400, { error: 'Type de demande inconnu.' }); return; }
    const me = data.collaborateurs.find(p => p.id === user.id);
    if (input.leaveType === 'RTT' && !isRttEligible(me)) {
      sendJSON(res, 400, { error: 'Vous n\'êtes pas éligible aux RTT : vous ne pouvez pas poser de RTT.' }); return;
    }
    const existing = await listRequestsForEmployee(data, user.id);
    const check = validateLeaveRequest({ ...input, existingRequests: existing, today });
    if (!check.valid) { sendJSON(res, 400, { error: check.errors.join(' ') }); return; }

    // Un arrêt maladie peut survenir pendant des congés (les jours sont alors recrédités) ;
    // il ne peut pas chevaucher un autre arrêt. Les autres demandes ne se chevauchent pas.
    const overlap = existing.find(r => [...ACTIVE, ...PENDING].includes(r.status) && r.start_date <= input.endDate && r.end_date >= input.startDate
      && (input.leaveType !== 'MALADIE' || r.leave_type === 'MALADIE'));
    if (overlap) { sendJSON(res, 409, { error: `Cette période chevauche une demande existante (${leaveTypeLabel(overlap.leave_type)} du ${formatDate(overlap.start_date)} au ${formatDate(overlap.end_date)}).` }); return; }

    if (type.balance) {
      const available = computeBalance(me, existing, today)[type.balance].available;
      if (check.days > available) {
        sendJSON(res, 409, { error: `Solde insuffisant : ${check.days} j demandés pour ${round1(Math.max(available, 0))} j disponibles (demandes en attente déduites).` });
        return;
      }
    }
    const decoded = decodeJustificatif(input.justificatif);
    if (decoded.error) { sendJSON(res, 400, { error: decoded.error }); return; }

    const result = await serialized(async () => {
      const saved = decoded.file ? await saveJustificatif(decoded.file) : null;
      const created = await createRequest({
        data, employeeId: user.id, leaveType: input.leaveType, startDate: input.startDate, endDate: input.endDate,
        startHalf: input.startHalf, endHalf: input.endHalf, days: check.days, comment: String(input.comment || '').slice(0, 1000), justificatif: saved
      });
      if (created.error && saved) await deleteJustificatif(saved.path);
      return created;
    });
    if (result.error) { fail(result); return; }
    sendJSON(res, 201, { request: result.request, warnings: check.warnings });
    return;
  }

  // ---- Ajout d'un justificatif après le dépôt ----
  if (pathname === '/api/leave/justificatif-add' && req.method === 'POST') {
    const { id, justificatif } = await body();
    const decoded = decodeJustificatif(justificatif);
    if (decoded.error || !decoded.file) { sendJSON(res, 400, { error: decoded.error || 'Choisissez un fichier.' }); return; }
    const result = await serialized(async () => {
      const saved = await saveJustificatif(decoded.file);
      const done = await attachJustificatif({ data, requestId: id, employeeId: user.id, justificatif: saved });
      if (done.error) await deleteJustificatif(saved.path);
      return done;
    });
    if (result.error) fail(result); else sendJSON(res, 200, result);
    return;
  }

  // ---- Annulations côté collaborateur ----
  if (pathname === '/api/leave/cancel' && req.method === 'POST') {
    const { id } = await body();
    const result = await serialized(() => cancelOwnRequest({ data, requestId: id, employeeId: user.id }));
    if (result.error) fail(result); else sendJSON(res, 200, result);
    return;
  }
  if (pathname === '/api/leave/rh-cancel' && req.method === 'POST') {
    if (user.role !== 'RH_ADMIN') { sendJSON(res, 403, { error: 'Réservé aux RH.' }); return; }
    const { id, comment } = await body();
    const result = await serialized(() => rhCancel({ data, requestId: id, rhId: user.id, comment: String(comment || '').trim().slice(0, 1000) }));
    if (result.error) fail(result); else sendJSON(res, 200, result);
    return;
  }
  if (pathname === '/api/leave/cancel-request' && req.method === 'POST') {
    const { id, comment } = await body();
    if (!String(comment || '').trim()) { sendJSON(res, 400, { error: 'Le motif de la demande d\'annulation est obligatoire.' }); return; }
    const result = await serialized(() => requestCancellation({ data, requestId: id, employeeId: user.id, comment: String(comment).trim().slice(0, 1000) }));
    if (result.error) fail(result); else sendJSON(res, 200, result);
    return;
  }

  // ---- Décision manager / RH (validation, refus, traitement d'une annulation) ----
  if (pathname === '/api/leave/decision' && req.method === 'POST') {
    if (!['MANAGER', 'RH_ADMIN'].includes(user.role)) { sendJSON(res, 403, { error: 'Décision réservée aux managers et aux RH.' }); return; }
    const { id, action, comment } = await body();
    const text = String(comment || '').trim().slice(0, 1000);
    if (action === 'refuse' && !text) { sendJSON(res, 400, { error: 'Un motif est obligatoire pour refuser.' }); return; }
    const result = await serialized(async () => {
      const current = await getRequest(data, id);
      if (!current || !canSee(user, current, data)) return { error: 'Demande introuvable.', code: 404 };
      if (current.status === STATUS.RECORDED) {
        if (action !== 'acknowledge') return { error: 'Un arrêt maladie ne se valide pas et ne se refuse pas : il se prend en compte.', code: 409 };
        return acknowledgeSickLeave({ data, requestId: id, userId: user.id });
      }
      if (current.status === STATUS.PENDING_MANAGER) {
        // Un RH qui n'est pas le manager direct ne remplace le manager que s'il est absent aujourd'hui.
        const emp = data.collaborateurs.find(p => p.id === current.employee_id);
        if (user.role === 'RH_ADMIN' && current.manager_id_resolved && !isManagerOf(data, user.id, emp)) {
          return rhOverrideDecision({ data, requestId: id, rhId: user.id, action, comment: text });
        }
        return managerDecision({ data, requestId: id, managerId: user.id, action, comment: text });
      }
      if (current.status === STATUS.PENDING_RH) {
        if (user.role !== 'RH_ADMIN') return { error: 'Cette demande attend la validation des RH.', code: 403 };
        return rhDecision({ data, requestId: id, rhId: user.id, action, comment: text });
      }
      if (current.status === STATUS.CANCEL_REQUESTED) return processCancellation({ data, requestId: id, userId: user.id, action, comment: text });
      return { error: 'Cette demande a déjà été traitée.', code: 409 };
    });
    if (result.error) fail(result); else sendJSON(res, 200, result);
    return;
  }

  // ---- Tableau de bord manager (§ 4.4) ----
  if (pathname === '/api/leave/team' && req.method === 'GET') {
    if (!['MANAGER', 'RH_ADMIN'].includes(user.role)) { sendJSON(res, 403, { error: 'Réservé aux managers et aux RH.' }); return; }
    const members = teamOf(user, data);
    // Collaborateurs directs (filtre « Mon équipe » des RH qui managent aussi une équipe)
    const direct = new Set(members.filter(m => m.id_manager === user.id).map(m => m.id));

    // Planning sur une période choisie (semaine ou mois) : ?planning=1&from=…&to=…
    if (url.searchParams.has('planning')) {
      const from = url.searchParams.get('from'), to = url.searchParams.get('to');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(from || '') || !/^\d{4}-\d{2}-\d{2}$/.test(to || '') || to < from) { sendJSON(res, 400, { error: 'Période invalide.' }); return; }
      const days = [];
      for (let d = from; d <= to && days.length < 31; d = addDays(d, 1)) { const w = new Date(d + 'T00:00:00').getDay(); if (w !== 0 && w !== 6) days.push(d); }
      const requests = await listRequestsForEmployees(data, members.map(m => m.id));
      const byEmp = new Map(members.map(m => [m.id, []]));
      for (const r of requests) byEmp.get(r.employee_id)?.push(r);
      const rows = members.map(m => ({ id: m.id, prenom: m.prenom, nom: m.nom, code_service: m.code_service || '', direct: direct.has(m.id), cells: planningCells(byEmp.get(m.id) || [], days, m) }))
        .sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
      sendJSON(res, 200, { days, rows });
      return;
    }

    // Historique individuel sur 12 mois (CDC § 4.3) : ?employee=<id>
    const historyId = url.searchParams.get('employee');
    if (historyId) {
      const target = members.find(m => m.id === historyId);
      if (!target) { sendJSON(res, 404, { error: 'Collaborateur introuvable dans votre périmètre.' }); return; }
      const all = await listRequestsForEmployee(data, historyId);
      const since = oneYearAgo(today);
      sendJSON(res, 200, { employee: person(target), today, balance: computeBalance(target, all, today), requests: all.filter(r => r.end_date >= since || PENDING.includes(r.status)) });
      return;
    }

    const requests = await listRequestsForEmployees(data, members.map(m => m.id));
    const byEmployee = new Map();
    for (const r of requests) { if (!byEmployee.has(r.employee_id)) byEmployee.set(r.employee_id, []); byEmployee.get(r.employee_id).push(r); }
    // Un RH ne traite la validation manager que pour ses collaborateurs directs, ou si le manager est absent.
    const toDecide = requests.filter(r =>
      (r.status === STATUS.PENDING_MANAGER && (user.role !== 'RH_ADMIN' || direct.has(r.employee_id) || r.manager_absence || !r.manager_id_resolved)) ||
      (r.status === STATUS.PENDING_RH && user.role === 'RH_ADMIN') ||
      (r.status === STATUS.RECORDED && !r.acknowledged_at) ||
      r.status === STATUS.CANCEL_REQUESTED).map(r => PENDING.includes(r.status) ? { ...r, overlap: overlapInfo(r, data, requests) } : r).map(r => {
        if (r.leave_type !== 'TELETRAVAIL') return r;
        // Information manager : la règle des 2 jours de télétravail par semaine est-elle dépassée ?
        const own = byEmployee.get(r.employee_id) || [];
        const withCP = hasCPInWeek(own, r.start_date);
        const max = withCP ? TELETRAVAIL_MAX_WITH_CP : TELETRAVAIL_MAX_PER_WEEK;
        const total = teletravailDaysInWeek(own, r.start_date);
        return total > max ? { ...r, tt_warning: `Dépasse ${max} j de télétravail cette semaine (${total} j demandés${withCP ? ', congés payés la même semaine' : ''})` } : r;
      });
    const dash = teamDashboard(members, requests, today);
    dash.members = dash.members.map(m => ({ ...m, direct: direct.has(m.id) }));
    sendJSON(res, 200, { today, ...dash, directCount: direct.size, pending: toDecide.map(r => ({ ...r, direct: direct.has(r.employee_id) })), notifications: await getUnreadNotifications(user.id) });
    return;
  }

  // ---- Supervision RH : registre complet + indicateurs ----
  if (pathname === '/api/leave/all' && req.method === 'GET') {
    if (user.role !== 'RH_ADMIN') { sendJSON(res, 403, { error: 'Réservé aux RH.' }); return; }
    const members = teamOf(user, data);
    const requests = await listAllRequests(data);
    const dash = teamDashboard(members, requests, today);
    const [monthStart, monthEnd] = monthBounds(today);
    const workingDaysMonth = Array.from({ length: Number(monthEnd.slice(8)) }, (_, i) => `${today.slice(0, 8)}${String(i + 1).padStart(2, '0')}`).filter(isWorkingDay).length;
    const absenceDays = dash.members.reduce((s, m) => s + m.absenceDays, 0);
    sendJSON(res, 200, {
      me: user.id, today, requests: requests.map(r => PENDING.includes(r.status) ? { ...r, overlap: overlapInfo(r, data, requests) } : r), averages: dash.averages, absentThisWeek: dash.absentThisWeek, month: dash.month,
      kpis: {
        pendingManager: requests.filter(r => r.status === STATUS.PENDING_MANAGER).length,
        pendingRh: requests.filter(r => r.status === STATUS.PENDING_RH).length,
        absenceDaysMonth: round1(absenceDays),
        absenteeismRate: members.length && workingDaysMonth ? round1(absenceDays / (members.length * workingDaysMonth) * 100) : 0,
        headcount: members.length
      },
      notifications: await getUnreadNotifications(user.id)
    });
    return;
  }

  // ---- Détail, journal d'audit, justificatif ----
  if (pathname === '/api/leave/events' && req.method === 'GET') {
    const request = await getRequest(data, url.searchParams.get('id'));
    if (!canSee(user, request, data)) { sendJSON(res, 404, { error: 'Demande introuvable.' }); return; }
    sendJSON(res, 200, { request, events: await getEvents(request.id) });
    return;
  }
  if (pathname === '/api/leave/justificatif' && req.method === 'GET') {
    const request = await getRequest(data, url.searchParams.get('id'));
    if (!canSee(user, request, data) || !request.justificatif_path) { sendJSON(res, 404, { error: 'Justificatif introuvable.' }); return; }
    const content = await readJustificatif(request).catch(() => null);
    if (!content) { sendJSON(res, 404, { error: 'Justificatif introuvable.' }); return; }
    res.writeHead(200, { 'Content-Type': request.justificatif_mime, 'Content-Disposition': attachment('inline', request.justificatif_name), ...privateHeaders });
    res.end(content);
    return;
  }

  // ---- Export CSV (équipe pour un manager, tout pour les RH) ----
  if (pathname === '/api/leave/export.csv' && req.method === 'GET') {
    if (!['MANAGER', 'RH_ADMIN'].includes(user.role)) { sendJSON(res, 403, { error: 'Export réservé aux managers et aux RH.' }); return; }
    let requests = user.role === 'RH_ADMIN' ? await listAllRequests(data) : await listRequestsForEmployees(data, teamOf(user, data).map(m => m.id));
    // Les filtres affichés à l'écran sont repris dans l'export.
    requests = applyExportFilters(requests, exportFilters(url), today);
    sendCSV(res, 200, `export_gta_${user.role === 'RH_ADMIN' ? 'rh' : 'equipe'}_${today}.csv`, requestsToCSV(requests));
    return;
  }

  // Rapport Excel du registre (mêmes droits et mêmes filtres que l'export CSV)
  if (pathname === '/api/leave/export.xlsx' && req.method === 'GET') {
    if (!['MANAGER', 'RH_ADMIN'].includes(user.role)) { sendJSON(res, 403, { error: 'Export réservé aux managers et aux RH.' }); return; }
    const f = exportFilters(url);
    const all = user.role === 'RH_ADMIN' ? await listAllRequests(data) : await listRequestsForEmployees(data, teamOf(user, data).map(m => m.id));
    const requests = applyExportFilters(all, f, today);
    await sendXlsx(res, `rapport_absences_${user.role === 'RH_ADMIN' ? 'rh' : 'equipe'}_${today}.xlsx`, registerWorkbook(requests, { user, f, today, data }), privateHeaders, attachment);
    return;
  }

  // Rapport Excel des compteurs de tous les collaborateurs à une date (RH)
  if (pathname === '/api/leave/balances.xlsx' && req.method === 'GET') {
    if (user.role !== 'RH_ADMIN') { sendJSON(res, 403, { error: 'Rapport réservé aux RH.' }); return; }
    const date = url.searchParams.get('date') || today;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { sendJSON(res, 400, { error: 'Date invalide.' }); return; }
    const people = data.collaborateurs.filter(p => !isFormer(p, date)).sort((a, b) => a.nom.localeCompare(b.nom, 'fr') || a.prenom.localeCompare(b.prenom, 'fr'));
    const requests = await listAllRequests(data);
    const byEmp = new Map(people.map(p => [p.id, []]));
    for (const r of requests) byEmp.get(r.employee_id)?.push(r);
    const rows = people.map(p => {
      const b = balanceAt({ ...p, ...cpReference(p) }, byEmp.get(p.id) || [], date);
      const rttOk = isRttEligible(p);
      return [p.id, p.nom, p.prenom, p.code_service || '', p.type_contrat || '', rttOk ? 'Oui' : 'Non', b.reference,
        b.cp.reference, b.cp.acquired, b.cp.taken, b.cp.balance, b.cp.upcoming,
        rttOk ? b.rtt.reference : '', rttOk ? b.rtt.taken : '', rttOk ? b.rtt.balance : '', rttOk ? b.rtt.upcoming : '', b.teletravail.days];
    });
    const me = data.collaborateurs.find(p => p.id === user.id);
    await sendXlsx(res, `compteurs_gta_${date}.xlsx`, [{
      name: 'Compteurs',
      columns: [{ label: 'Matricule' }, { label: 'Nom' }, { label: 'Prénom' }, { label: 'Service' }, { label: 'Contrat' }, { label: 'Éligible RTT' },
        { label: 'Date de référence', type: 'date' }, { label: 'CP à la référence', type: 'number' }, { label: 'CP acquis depuis', type: 'number' },
        { label: 'CP pris depuis', type: 'number' }, { label: 'Solde CP à la date', type: 'number' }, { label: 'CP posés à venir', type: 'number' },
        { label: 'RTT à la référence', type: 'number' }, { label: 'RTT pris depuis', type: 'number' }, { label: 'Solde RTT à la date', type: 'number' },
        { label: 'RTT posés à venir', type: 'number' }, { label: 'Télétravail du mois (j)', type: 'number' }],
      rows
    }, paramsSheet([
      ['Rapport', 'Compteurs de congés à une date'], ['Date des compteurs', formatDate(date)], ['Extrait le', formatDate(today)],
      ['Extrait par', me ? `${me.prenom} ${me.nom}` : user.id], ['Collaborateurs', `${rows.length} (présents à cette date)`],
      ['Acquisition CP', '2,08 j par mois travaillé (25 j par an), hors stagiaires.'],
      ['Pris / à venir', 'Pris : congés validés entre la référence et la date. À venir : demandes validées ou en attente après la date.'],
      ['RTT', 'Vide pour les collaborateurs non éligibles aux RTT.']
    ])], privateHeaders, attachment);
    return;
  }

  // Rapport Excel du planning d'équipe (manager / RH) : même périmètre et mêmes informations qu'à l'écran
  if (pathname === '/api/leave/team.xlsx' && req.method === 'GET') {
    if (!['MANAGER', 'RH_ADMIN'].includes(user.role)) { sendJSON(res, 403, { error: 'Réservé aux managers et aux RH.' }); return; }
    const from = url.searchParams.get('from'), to = url.searchParams.get('to');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from || '') || !/^\d{4}-\d{2}-\d{2}$/.test(to || '') || to < from) { sendJSON(res, 400, { error: 'Période invalide.' }); return; }
    const isRH = user.role === 'RH_ADMIN';
    const q = (url.searchParams.get('q') || '').toLowerCase(), service = url.searchParams.get('service') || '';
    const onlyAbsent = url.searchParams.get('only') === '1', mine = url.searchParams.get('scope') === 'mine';
    let members = teamOf(user, data);
    if (isRH && mine) members = members.filter(m => m.id_manager === user.id);
    if (isRH) members = members.filter(m => (!q || `${m.prenom} ${m.nom}`.toLowerCase().includes(q)) && (!service || m.code_service === service));
    const days = [];
    for (let d = from; d <= to && days.length < 31; d = addDays(d, 1)) { const w = new Date(d + 'T00:00:00').getDay(); if (w !== 0 && w !== 6) days.push(d); }
    const requests = await listRequestsForEmployees(data, members.map(m => m.id));
    const byEmp = new Map(members.map(m => [m.id, []]));
    for (const r of requests) byEmp.get(r.employee_id)?.push(r);
    const CODE = { CP: 'CP', RTT: 'RTT', TELETRAVAIL: 'TT', MALADIE: 'Mal.', CONGE_EXCEP: 'Exc.', SANS_SOLDE: 'NR', AUTRE: 'Aut.', NON_TRAVAILLE: 'A', ferie: 'F' };
    let rows = members.map(m => ({ m, cells: planningCells(byEmp.get(m.id) || [], days, m) })).sort((a, b) => a.m.nom.localeCompare(b.m.nom, 'fr'));
    if (isRH && onlyAbsent) rows = rows.filter(x => x.cells.some(c => c && c.kind !== 'ferie'));
    const WD = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
    const planning = {
      name: 'Planning',
      columns: [{ label: 'Collaborateur' }, { label: 'Service' }, ...days.map(d => ({ label: `${WD[new Date(d + 'T00:00:00').getDay()]} ${d.slice(8)}/${d.slice(5, 7)}` }))],
      rows: rows.map(({ m, cells }) => [`${m.prenom} ${m.nom}`, m.code_service || '', ...cells.map(c => !c ? 'Présent' : `${CODE[c.kind] || c.label}${c.pending ? ' (en attente)' : ''}`)])
    };
    const ids = new Set(rows.map(x => x.m.id));
    const absences = requests.filter(r => ids.has(r.employee_id) && r.start_date <= to && r.end_date >= from && [...STATUS_EFFECTIVE, ...PENDING].includes(r.status))
      .sort((a, b) => a.start_date.localeCompare(b.start_date) || a.employee_name.localeCompare(b.employee_name, 'fr'));
    const absSheet = {
      name: 'Absences de la période',
      columns: [{ label: 'Collaborateur' }, { label: 'Service' }, { label: 'Type' }, { label: 'Date de début', type: 'date' }, { label: 'Date de fin', type: 'date' },
        { label: 'Jours imputés', type: 'number' }, { label: 'Statut' }],
      rows: absences.map(r => [r.employee_name, r.employee_service || '', leaveTypeLabel(r.leave_type), r.start_date, r.end_date, imputed(r), r.status])
    };
    const soldes = {
      name: 'Soldes',
      columns: [{ label: 'Collaborateur' }, { label: 'Service' }, { label: 'Solde CP (j)', type: 'number' }, { label: 'Solde RTT (j)', type: 'number' }],
      rows: rows.map(({ m }) => { const b = computeBalance(m, byEmp.get(m.id) || [], today); return [`${m.prenom} ${m.nom}`, m.code_service || '', b.cp.remaining, isRttEligible(m) ? b.rtt.remaining : 'Non éligible']; })
    };
    const me = data.collaborateurs.find(p => p.id === user.id);
    await sendXlsx(res, `planning_equipe_${from}_${to}.xlsx`, [planning, absSheet, soldes, paramsSheet([
      ['Rapport', "Planning de l'équipe"], ['Période', `${formatDate(from)} au ${formatDate(to)}`], ['Extrait le', formatDate(today)],
      ['Extrait par', me ? `${me.prenom} ${me.nom}` : user.id],
      ['Périmètre', isRH ? (mine ? 'Mon équipe (collaborateurs directs)' : 'Toute l\'entreprise (profil RH)') : 'Équipe directe'],
      ...(isRH && q ? [['Recherche', q]] : []), ...(isRH && service ? [['Service', service]] : []), ...(isRH && onlyAbsent ? [['Filtre', 'Seulement les absents et le télétravail']] : []),
      ['Codes', 'CP congés payés · RTT · TT télétravail · Mal. arrêt maladie · Exc. congé exceptionnel · NR absence non rémunérée · Aut. autre · A jour non travaillé (temps partiel) · F férié'],
      ['(en attente)', 'Demande pas encore validée']
    ])], privateHeaders, attachment);
    return;
  }

  if (pathname === '/api/leave/notifications/read' && req.method === 'POST') {
    await serialized(() => markNotificationsRead(user.id));
    sendJSON(res, 200, { ok: true });
    return;
  }

  sendJSON(res, 404, { error: 'Route GTA inconnue.' });
}

// File d'attente des écritures pour l'import GTA par fichier (route /api/import/... de server.mjs) :
// un import n'en chevauche pas un autre. Les routes de ce module ne l'utilisent pas.
let importQueue = Promise.resolve();
export function serializeLeaveWrite(action) {
  const run = importQueue.then(action);
  importQueue = run.catch(() => {});
  return run;
}
