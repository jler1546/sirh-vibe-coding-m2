// leave-api.mjs — Routes /api/leave/* du module GTA (cahier des charges § 4.3 et § 4.4).
// Branche leave-store.mjs (persistance) et leave-rules.js (règles de calcul) sur le serveur.
// Les droits suivent § 4.1 : COLLABORATEUR = ses demandes, MANAGER = son équipe,
// RH_ADMIN = toute l'entreprise.
import { scopedEmployees } from './core-auth.mjs';
import {
  STATUS, LEAVE_TYPE_MAP, validateLeaveRequest, computeBalance, workingDaysWithin, isWorkingDay, leaveTypeLabel
} from './leave-rules.js';
import {
  createRequest, listRequestsForEmployee, listRequestsForEmployees, listAllRequests, getRequest, getEvents,
  managerDecision, rhDecision, requestCancellation, cancelOwnRequest, processCancellation,
  saveJustificatif, readJustificatif, deleteJustificatif, getUnreadNotifications, markNotificationsRead,
  requestsToCSV, isManagerOf
} from './leave-store.mjs';

const MAX_JUSTIF = 5 * 1024 * 1024;
const MIME_BY_EXT = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png' };
const ACTIVE = [STATUS.VALIDATED, STATUS.CANCEL_REQUESTED];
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
const oneYearAgo = today => `${Number(today.slice(0, 4)) - 1}${today.slice(4)}`;
const round1 = n => Math.round(n * 10) / 10;
const person = p => ({ id: p.id, prenom: p.prenom, nom: p.nom, role: p.role, code_service: p.code_service, intitule_poste: p.intitule_poste });

// Collaborateurs visibles (hors soi-même pour un manager).
function teamOf(user, data) {
  const visible = scopedEmployees(user, data);
  return user.role === 'RH_ADMIN' ? visible : visible.filter(p => p.id !== user.id);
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
  if (buffer.length > MAX_JUSTIF) return { error: 'Justificatif trop volumineux : 5 Mo maximum.' };
  // Contrôle de la signature réelle du fichier (pas seulement de l'extension).
  const head = buffer.subarray(0, 8).toString('hex');
  const ok = mime === 'application/pdf' ? buffer.subarray(0, 5).toString() === '%PDF-'
    : mime === 'image/png' ? head.startsWith('89504e47') : head.startsWith('ffd8ff');
  if (!ok) return { error: 'Le contenu du fichier ne correspond pas à son extension.' };
  return { file: { name, mime, buffer } };
}

// Indicateurs d'équipe : vue hebdomadaire, jours d'absence du mois, soldes moyens (§ 4.4).
function teamDashboard(members, requests, today) {
  const days = weekDays(today);
  const [monthStart, monthEnd] = monthBounds(today);
  const byEmployee = new Map(members.map(m => [m.id, []]));
  for (const r of requests) byEmployee.get(r.employee_id)?.push(r);

  const rows = members.map(m => {
    const own = byEmployee.get(m.id) || [];
    const cells = days.map(day => {
      if (!isWorkingDay(day)) return { kind: 'ferie', label: 'Férié' };
      const hit = own.find(r => [...ACTIVE, ...PENDING].includes(r.status) && r.start_date <= day && r.end_date >= day);
      if (!hit) return null;
      return { kind: hit.leave_type, label: leaveTypeLabel(hit.leave_type), pending: PENDING.includes(hit.status) };
    });
    const absenceDays = own
      .filter(r => ACTIVE.includes(r.status) && LEAVE_TYPE_MAP[r.leave_type]?.absence)
      .reduce((sum, r) => sum + workingDaysWithin(r, monthStart, monthEnd), 0);
    const balance = computeBalance(m, own, today);
    return { ...person(m), cells, absenceDays: round1(absenceDays), cp: balance.cp.remaining, rtt: balance.rtt.remaining, absentThisWeek: cells.some(c => c && c.kind !== 'ferie' && c.kind !== 'TELETRAVAIL' && !c.pending) };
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

export async function handleLeaveApi({ req, res, url, pathname, identity, readBody, sendJSON, sendCSV, privateHeaders, attachment }) {
  const user = identity.user;
  const data = identity.data;
  const today = todayIso();
  const body = async () => (req.method === 'POST' ? JSON.parse((await readBody(req)) || '{}') : {});
  const fail = (result) => sendJSON(res, result.code || 400, { error: result.error });

  // ---- Mon espace : soldes, historique 12 mois, notifications ----
  if (pathname === '/api/leave/me' && req.method === 'GET') {
    const me = data.collaborateurs.find(p => p.id === user.id);
    const all = await listRequestsForEmployee(data, user.id);
    const since = oneYearAgo(today);
    const requests = all.filter(r => r.end_date >= since || PENDING.includes(r.status));
    sendJSON(res, 200, {
      user: person(me), today, balance: computeBalance(me, all, today),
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
    const existing = await listRequestsForEmployee(data, user.id);
    const check = validateLeaveRequest({ ...input, existingRequests: existing });
    if (!check.valid) { sendJSON(res, 400, { error: check.errors.join(' ') }); return; }

    const overlap = existing.find(r => [...ACTIVE, ...PENDING].includes(r.status) && r.start_date <= input.endDate && r.end_date >= input.startDate);
    if (overlap) { sendJSON(res, 409, { error: `Cette période chevauche une demande existante (${leaveTypeLabel(overlap.leave_type)} du ${overlap.start_date} au ${overlap.end_date}).` }); return; }

    if (type.balance) {
      const available = computeBalance(me, existing, today)[type.balance].available;
      if (check.days > available) {
        sendJSON(res, 409, { error: `Solde insuffisant : ${check.days} j demandés pour ${round1(Math.max(available, 0))} j disponibles (demandes en attente déduites).` });
        return;
      }
    }
    const decoded = decodeJustificatif(input.justificatif);
    if (decoded.error) { sendJSON(res, 400, { error: decoded.error }); return; }
    if (!decoded.file && type.justificatif === 'obligatoire') { sendJSON(res, 400, { error: `Le justificatif est obligatoire pour : ${type.label}.` }); return; }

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

  // ---- Annulations côté collaborateur ----
  if (pathname === '/api/leave/cancel' && req.method === 'POST') {
    const { id } = await body();
    const result = await serialized(() => cancelOwnRequest({ data, requestId: id, employeeId: user.id }));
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
      if (current.status === STATUS.PENDING_MANAGER) return managerDecision({ data, requestId: id, managerId: user.id, action, comment: text });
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
    const requests = await listRequestsForEmployees(data, members.map(m => m.id));
    const toDecide = requests.filter(r =>
      (r.status === STATUS.PENDING_MANAGER && (user.role === 'RH_ADMIN' || isManagerOf(data, user.id, data.collaborateurs.find(p => p.id === r.employee_id)))) ||
      (r.status === STATUS.PENDING_RH && user.role === 'RH_ADMIN') ||
      r.status === STATUS.CANCEL_REQUESTED);
    sendJSON(res, 200, { today, ...teamDashboard(members, requests, today), pending: toDecide, notifications: await getUnreadNotifications(user.id) });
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
      today, requests, averages: dash.averages, absentThisWeek: dash.absentThisWeek, month: dash.month,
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
    const requests = user.role === 'RH_ADMIN' ? await listAllRequests(data) : await listRequestsForEmployees(data, teamOf(user, data).map(m => m.id));
    sendCSV(res, 200, `export_gta_${user.role === 'RH_ADMIN' ? 'rh' : 'equipe'}_${today}.csv`, requestsToCSV(requests));
    return;
  }

  if (pathname === '/api/leave/notifications/read' && req.method === 'POST') {
    await serialized(() => markNotificationsRead(user.id));
    sendJSON(res, 200, { ok: true });
    return;
  }

  sendJSON(res, 404, { error: 'Route GTA inconnue.' });
}
