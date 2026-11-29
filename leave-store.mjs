// leave-store.mjs — Persistance des demandes de congés/absences/télétravail.
// Stockage JSON dans le runtime directory (comme ged-api.mjs). Le référentiel
// collaborateurs (`data`) est fourni par l'appelant : c'est celui de la session
// (référentiel réel, démo ou bac à sable), ce qui garde les identifiants cohérents.
import { readFile, writeFile, mkdir, unlink } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { runtimeDirectory } from './core-data.mjs';
import { rosterFromSupabase } from './data-source.mjs';
// Sur Vercel (référentiel Supabase), les listes vivent dans Supabase : disque en lecture seule (étape 12d).
const inDb = () => rosterFromSupabase();
const db = () => import('./leave-db.mjs');
import { STATUS, leaveTypeRequiresRh, leaveTypeLabel, formatDate, formatPeriod, workingDaysWithin } from './leave-rules.js';

const LEAVE_FILE = path.resolve(runtimeDirectory, 'leave-requests.json');
const EVENTS_FILE = path.resolve(runtimeDirectory, 'leave-events.json');
const NOTIFS_FILE = path.resolve(runtimeDirectory, 'leave-notifications.json');
export const JUSTIF_DIR = path.resolve(runtimeDirectory, 'leave-justificatifs');
// Historique des absences sur 12 mois (gta/historique-absences.json, produit par
// gta/import-historique.py à partir du fichier Excel). Chargé une seule fois, au premier
// démarrage, quand aucune demande n'est encore enregistrée. SYNAPSE_GTA_SEED=0 le désactive.
const SEED_FILE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'gta', 'historique-absences.json');

// ---- Fichiers JSON ----
async function ensureDir(dir = runtimeDirectory) {
  if (!existsSync(dir)) await mkdir(dir, { recursive: true });
}
async function loadJson(file) {
  await ensureDir();
  if (!existsSync(file)) return [];
  return JSON.parse(await readFile(file, 'utf8'));
}
async function saveJson(file, value) {
  await ensureDir();
  await writeFile(file, JSON.stringify(value, null, 2), 'utf8');
}
// Le fichier d'historique peut être au format « colonnes » ({ columns, rows }, null = champ
// absent) produit par gta/import-historique.py, ou en liste d'objets : les deux sont acceptés.
export function seedRows(table) {
  if (Array.isArray(table)) return table;
  if (!table || !Array.isArray(table.columns) || !Array.isArray(table.rows)) return [];
  return table.rows.map(row => Object.fromEntries(table.columns.map((column, i) => [column, row[i]]).filter(([, value]) => value !== null && value !== undefined)));
}
let seedChecked = false;
async function seedHistoryIfEmpty() {
  if (seedChecked || inDb()) return;
  seedChecked = true;
  if (process.env.SYNAPSE_GTA_SEED === '0' || existsSync(LEAVE_FILE) || !existsSync(SEED_FILE)) return;
  const seed = JSON.parse(await readFile(SEED_FILE, 'utf8'));
  await saveJson(LEAVE_FILE, seedRows(seed.requests));
  if (!existsSync(EVENTS_FILE)) await saveJson(EVENTS_FILE, seedRows(seed.events));
}
// Soldes de départ du fichier GTA (onglet Collaborateurs de l'Excel, clé « soldes » du JSON).
// Ils priment sur le référentiel commun, dont les colonnes solde_cp / solde_rtt sont vides :
// le fichier GTA est la source des compteurs, cohérente avec l'historique qu'il contient.
let gtaSoldes = null;
export function loadGtaSoldes() {
  if (gtaSoldes) return gtaSoldes;
  try { gtaSoldes = existsSync(SEED_FILE) ? (JSON.parse(readFileSync(SEED_FILE, 'utf8')).soldes || {}) : {}; }
  catch { gtaSoldes = {}; }
  return gtaSoldes;
}
// Copie du référentiel complétée par les soldes GTA (le référentiel partagé n'est pas modifié).
export function withGtaSoldes(data) {
  const soldes = loadGtaSoldes();
  if (!data?.collaborateurs || !Object.keys(soldes).length) return data;
  return { ...data, collaborateurs: data.collaborateurs.map(p => soldes[p.id] ? { ...p, ...soldes[p.id] } : p) };
}
export const loadRequests = async () => {
  if (inDb()) return (await db()).loadRequestsDb();
  await seedHistoryIfEmpty(); return loadJson(LEAVE_FILE);
};
const saveRequests = async requests => inDb() ? (await db()).saveRequestsDb(requests) : saveJson(LEAVE_FILE, requests);
/** Notifications GTA (toutes, ou celles d'un destinataire). */
export async function loadLeaveNotifications(userId) {
  if (inDb()) return (await db()).loadNotificationsDb(userId);
  const notifs = await loadJson(NOTIFS_FILE);
  return userId ? notifs.filter(n => n.recipient_id === userId) : notifs;
}

// ---- Helpers ----
function getEmployee(data, empId) {
  return data.collaborateurs.find(e => e.id === empId);
}
function getManager(data, empId) {
  const emp = getEmployee(data, empId);
  return emp?.id_manager ? getEmployee(data, emp.id_manager) : null;
}
const fullName = p => p ? `${p.prenom || ''} ${p.nom || ''}`.trim() : '';

// CDC § 4.1 : le manager ne voit et ne valide que les collaborateurs dont il est
// réellement le manager direct (id_manager). Les RH gardent la main sur tout.
export function isManagerOf(data, mgrId, target) {
  return Boolean(target && mgrId && target.id_manager === mgrId);
}

// ---- Journal d'événements ----
export async function logEvent(requestId, actorId, actorName, action, comment) {
  if (inDb()) return (await db()).logEventDb({ request_id: requestId, actor_id: actorId, actor_name: actorName, action, comment: comment || null, created_at: new Date().toISOString() });
  const events = await loadJson(EVENTS_FILE);
  events.push({ id: events.length + 1, request_id: requestId, actor_id: actorId, actor_name: actorName, action, comment: comment || null, created_at: new Date().toISOString() });
  await saveJson(EVENTS_FILE, events);
}

// ---- Notifications ----
export async function createNotification(recipientId, requestId, message) {
  if (inDb()) return (await db()).createNotificationDb({ recipient_id: recipientId, request_id: requestId, message, read_at: null, created_at: new Date().toISOString() });
  const notifs = await loadJson(NOTIFS_FILE);
  notifs.push({ id: notifs.length + 1, recipient_id: recipientId, request_id: requestId, message, read_at: null, created_at: new Date().toISOString() });
  await saveJson(NOTIFS_FILE, notifs);
}

// ---- Enrichissement : nom employé + manager ----
// ---- Absence du manager : la validation peut être reprise par les RH ----
// Le manager est absent s'il a, aujourd'hui, une absence validée ou un arrêt enregistré
// (le télétravail ne compte pas). Le motif n'est pas exposé : seulement les dates.
const localToday = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const ABSENT_STATUSES = [STATUS.VALIDATED, STATUS.RECORDED, STATUS.CANCEL_REQUESTED];
export function managerAbsenceOn(requests, managerId, day = localToday()) {
  if (!managerId) return null;
  const a = requests.find(r => r.employee_id === managerId && r.leave_type !== 'TELETRAVAIL'
    && ABSENT_STATUSES.includes(r.status) && r.start_date <= day && r.end_date >= day);
  return a ? { start_date: a.start_date, end_date: a.end_date } : null;
}

function enrichRequest(req, data, requests = null) {
  const emp = getEmployee(data, req.employee_id);
  const mgr = getManager(data, req.employee_id);
  const absence = requests && mgr && req.status === STATUS.PENDING_MANAGER ? managerAbsenceOn(requests, mgr.id) : null;
  return {
    manager_absence: absence,
    ...req,
    leave_label: leaveTypeLabel(req.leave_type),
    employee_name: emp ? fullName(emp) : req.employee_id,
    employee_service: emp?.code_service || '',
    manager_name: mgr ? fullName(mgr) : null,
    manager_id_resolved: mgr?.id || null,
    has_justificatif: Boolean(req.justificatif_path),
    justificatif_missing: req.leave_type === 'MALADIE' && !req.justificatif_path && ![STATUS.CANCELLED, STATUS.REFUSED].includes(req.status)
  };
}

// ---- Création ----
export async function createRequest({ data, employeeId, leaveType, startDate, endDate, startHalf, endHalf, days, comment, justificatif }) {
  const emp = getEmployee(data, employeeId);
  if (!emp) return { error: 'Collaborateur introuvable.', code: 404 };

  const manager = getManager(data, employeeId);
  const id = randomUUID();
  const now = new Date().toISOString();
  const request = {
    id, employee_id: employeeId, leave_type: leaveType,
    start_date: startDate, end_date: endDate,
    start_half: startHalf || 'matin', end_half: endHalf || 'apres-midi',
    days, motif: null, comment: comment || null,
    status: STATUS.PENDING_MANAGER, requires_rh: leaveTypeRequiresRh(leaveType),
    manager_id: manager?.id || null, manager_comment: null, manager_decided_at: null,
    rh_id: null, rh_comment: null, rh_decided_at: null, validated_at: null,
    cancel_comment: null, cancel_requested_at: null, cancelled_at: null,
    justificatif_path: justificatif?.path || null,
    justificatif_name: justificatif?.name || null,
    justificatif_mime: justificatif?.mime || null,
    created_at: now, updated_at: now
  };

  const sick = leaveType === 'MALADIE';
  if (sick) {
    // Un arrêt de travail ne se valide pas : il est enregistré, le manager en prend connaissance.
    request.status = STATUS.RECORDED;
    request.requires_rh = false;
    request.acknowledged_at = null;
    request.acknowledged_by = null;
    request.recredits = [];
  } else if (!manager) {
    // Sans manager (direction générale) : la demande part directement aux RH.
    request.status = STATUS.PENDING_RH; request.requires_rh = true;
  }

  const requests = await loadRequests();
  requests.push(request);
  if (sick) applySickLeaveRecredits(request, requests);
  await saveRequests(requests);
  await logEvent(id, employeeId, fullName(emp), 'creation', comment);
  for (const credit of request.recredits || []) {
    const cp = requests.find(r => r.id === credit.request_id);
    await logEvent(cp.id, employeeId, fullName(emp), 'recredit', `${credit.days} j recrédités : arrêt maladie du ${formatPeriod(startDate, endDate)}`);
    await logEvent(id, employeeId, fullName(emp), 'recredit', `${credit.days} j de ${leaveTypeLabel(cp.leave_type)} recrédités (${formatPeriod(cp.start_date, cp.end_date)})`);
  }

  const label = leaveTypeLabel(leaveType);
  const periodText = formatPeriod(startDate, endDate);
  if (sick) {
    const missing = justificatif ? '' : ' — justificatif à fournir';
    const recipients = manager ? [manager.id] : data.collaborateurs.filter(e => e.role === 'RH_ADMIN').map(e => e.id);
    for (const rid of recipients) await createNotification(rid, id, `Arrêt maladie déclaré par ${fullName(emp)} : ${periodText}${missing}`);
  } else if (manager) {
    await createNotification(manager.id, id, `Nouvelle demande de ${fullName(emp)} : ${label}, ${periodText}`);
  } else {
    for (const rh of data.collaborateurs.filter(e => e.role === 'RH_ADMIN')) {
      await createNotification(rh.id, id, `Demande de ${fullName(emp)} à valider : ${label}`);
    }
  }
  return { request: enrichRequest(request, data) };
}

// ---- Arrêt maladie pendant des congés : les jours de CP/RTT concernés sont recrédités ----
function applySickLeaveRecredits(sick, requests) {
  sick.recredits = [];
  const active = [STATUS.VALIDATED, STATUS.CANCEL_REQUESTED, STATUS.PENDING_MANAGER, STATUS.PENDING_RH];
  for (const r of requests) {
    if (r.id === sick.id || r.employee_id !== sick.employee_id || !['CP', 'RTT'].includes(r.leave_type) || !active.includes(r.status)) continue;
    if (r.start_date > sick.end_date || r.end_date < sick.start_date) continue;
    const overlap = workingDaysWithin(r, sick.start_date, sick.end_date);
    const room = Number(r.days) - Number(r.recredit_days || 0);
    const days = Math.min(overlap, room);
    if (days <= 0) continue;
    r.recredit_days = Number(r.recredit_days || 0) + days;
    r.updated_at = new Date().toISOString();
    sick.recredits.push({ request_id: r.id, days });
  }
}

function undoSickLeaveRecredits(sick, requests) {
  for (const credit of sick.recredits || []) {
    const r = requests.find(x => x.id === credit.request_id);
    if (r) r.recredit_days = Math.max(0, Number(r.recredit_days || 0) - credit.days);
  }
  sick.recredits = [];
}

// ---- Prise de connaissance d'un arrêt maladie (manager direct ou RH) ----
export async function acknowledgeSickLeave({ data, requestId, userId }) {
  const user = getEmployee(data, userId);
  const requests = await loadRequests();
  const req = requests.find(r => r.id === requestId);
  if (!req || req.leave_type !== 'MALADIE') return { error: 'Arrêt maladie introuvable.', code: 404 };
  if (req.employee_id === userId) return { error: 'Vous ne pouvez pas traiter votre propre arrêt.', code: 403 };
  const emp = getEmployee(data, req.employee_id);
  if (user?.role !== 'RH_ADMIN' && !isManagerOf(data, userId, emp)) return { error: 'Vous n\'êtes pas le manager de ce collaborateur.', code: 403 };
  if (req.status !== STATUS.RECORDED || req.acknowledged_at) return { error: 'Cet arrêt a déjà été pris en compte.', code: 409 };
  const now = new Date().toISOString();
  req.acknowledged_at = now;
  req.acknowledged_by = userId;
  req.updated_at = now;
  await saveRequests(requests);
  await logEvent(req.id, userId, fullName(user), 'acknowledge', null);
  await createNotification(req.employee_id, req.id, `Votre arrêt maladie (${formatPeriod(req.start_date, req.end_date)}) a été pris en compte.`);
  return { request: enrichRequest(req, data) };
}

// ---- Ajout d'un justificatif après le dépôt (arrêt transmis sous 48 h) ----
export async function attachJustificatif({ data, requestId, employeeId, justificatif }) {
  const requests = await loadRequests();
  const req = requests.find(r => r.id === requestId);
  if (!req) return { error: 'Demande introuvable.', code: 404 };
  if (req.employee_id !== employeeId) return { error: 'Vous ne pouvez compléter que vos propres demandes.', code: 403 };
  if ([STATUS.CANCELLED, STATUS.REFUSED].includes(req.status)) return { error: 'Cette demande est close.', code: 409 };
  if (req.justificatif_path) return { error: 'Un justificatif est déjà joint à cette demande.', code: 409 };
  req.justificatif_path = justificatif.path;
  req.justificatif_name = justificatif.name;
  req.justificatif_mime = justificatif.mime;
  req.updated_at = new Date().toISOString();
  await saveRequests(requests);
  const emp = getEmployee(data, employeeId);
  await logEvent(req.id, employeeId, fullName(emp), 'justificatif_add', justificatif.name);
  const mgr = getManager(data, employeeId);
  if (mgr) await createNotification(mgr.id, req.id, `${fullName(emp)} a transmis le justificatif de sa demande (${leaveTypeLabel(req.leave_type)}, ${formatPeriod(req.start_date, req.end_date)}).`);
  return { request: enrichRequest(req, data) };
}

// ---- Lecture ----
export async function listRequestsForEmployee(data, employeeId) {
  const requests = await loadRequests();
  return requests.filter(r => r.employee_id === employeeId).map(r => enrichRequest(r, data))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function listRequestsForEmployees(data, employeeIds) {
  const ids = new Set(employeeIds);
  const requests = await loadRequests();
  return requests.filter(r => ids.has(r.employee_id)).map(r => enrichRequest(r, data, requests))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function listAllRequests(data) {
  const requests = await loadRequests();
  const known = new Set(data.collaborateurs.map(e => e.id));
  return requests.filter(r => known.has(r.employee_id)).map(r => enrichRequest(r, data, requests)).sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function getRequest(data, requestId) {
  const requests = await loadRequests();
  const req = requests.find(r => r.id === requestId);
  return req ? enrichRequest(req, data, requests) : null;
}

export async function getEvents(requestId) {
  if (inDb()) return (await db()).getEventsDb(requestId);
  await seedHistoryIfEmpty();
  const events = await loadJson(EVENTS_FILE);
  return events.filter(e => e.request_id === requestId).sort((a, b) => a.created_at.localeCompare(b.created_at));
}

// ---- Validation manager ----
export async function managerDecision({ data, requestId, managerId, action, comment }) {
  const manager = getEmployee(data, managerId);
  if (!manager) return { error: 'Manager introuvable.', code: 404 };
  const requests = await loadRequests();
  const req = requests.find(r => r.id === requestId);
  if (!req) return { error: 'Demande introuvable.', code: 404 };
  const emp = getEmployee(data, req.employee_id);
  if (!emp) return { error: 'Collaborateur introuvable.', code: 404 };
  if (req.employee_id === managerId) return { error: 'Vous ne pouvez pas valider votre propre demande.', code: 403 };
  if (manager.role !== 'RH_ADMIN' && !isManagerOf(data, managerId, emp)) {
    return { error: 'Vous n\'êtes pas le manager de ce collaborateur.', code: 403 };
  }
  if (req.status !== STATUS.PENDING_MANAGER) return { error: 'Cette demande n\'est plus en attente de validation manager.', code: 409 };

  const now = new Date().toISOString();
  const label = leaveTypeLabel(req.leave_type);
  req.manager_comment = comment || null;
  req.manager_decided_at = now;

  if (action === 'approve') {
    if (req.requires_rh) {
      req.status = STATUS.PENDING_RH;
      for (const rh of data.collaborateurs.filter(e => e.role === 'RH_ADMIN')) {
        await createNotification(rh.id, req.id, `Demande de ${fullName(emp)} à valider : ${label}`);
      }
    } else {
      req.status = STATUS.VALIDATED;
      req.validated_at = now;
      await createNotification(req.employee_id, req.id, `Votre demande (${label}) a été validée.`);
    }
    await logEvent(req.id, managerId, fullName(manager), 'manager_approve', comment);
  } else if (action === 'refuse') {
    req.status = STATUS.REFUSED;
    await logEvent(req.id, managerId, fullName(manager), 'manager_refuse', comment);
    await createNotification(req.employee_id, req.id, `Votre demande (${label}) a été refusée par votre manager.`);
  } else {
    return { error: 'Action invalide.', code: 400 };
  }
  req.updated_at = now;
  await saveRequests(requests);
  return { request: enrichRequest(req, data) };
}

// ---- Validation RH à la place d'un manager absent : une seule validation, celle des RH ----
export async function rhOverrideDecision({ data, requestId, rhId, action, comment }) {
  const rh = getEmployee(data, rhId);
  if (!rh || rh.role !== 'RH_ADMIN') return { error: 'Réservé aux RH.', code: 403 };
  const requests = await loadRequests();
  const req = requests.find(r => r.id === requestId);
  if (!req) return { error: 'Demande introuvable.', code: 404 };
  if (req.employee_id === rhId) return { error: 'Vous ne pouvez pas valider votre propre demande.', code: 403 };
  if (req.status !== STATUS.PENDING_MANAGER) return { error: 'Cette demande n\'est plus en attente de validation manager.', code: 409 };
  const emp = getEmployee(data, req.employee_id);
  const manager = getManager(data, req.employee_id);
  const absence = managerAbsenceOn(requests, manager?.id);
  if (!manager || !absence) return { error: 'Le manager n\'est pas absent aujourd\'hui : la demande attend sa validation.', code: 403 };

  const now = new Date().toISOString();
  const label = leaveTypeLabel(req.leave_type);
  const reason = `Manager absent (${fullName(manager)}, du ${formatDate(absence.start_date)} au ${formatDate(absence.end_date)}) : validation manager remplacée par les RH.`;
  req.manager_skipped = true;
  req.manager_skipped_reason = reason;
  req.rh_comment = comment || null;
  req.rh_id = rhId;
  req.rh_decided_at = now;
  if (action === 'approve') {
    req.status = STATUS.VALIDATED;
    req.validated_at = now;
    await logEvent(req.id, rhId, fullName(rh), 'rh_override_approve', [reason, comment].filter(Boolean).join(' — '));
    await createNotification(req.employee_id, req.id, `Votre demande (${label}) a été validée par les RH en l'absence de votre manager.`);
    await createNotification(manager.id, req.id, `En votre absence, les RH ont validé la demande de ${fullName(emp)} : ${label} (${formatPeriod(req.start_date, req.end_date)}).`);
  } else if (action === 'refuse') {
    req.status = STATUS.REFUSED;
    await logEvent(req.id, rhId, fullName(rh), 'rh_override_refuse', [reason, comment].filter(Boolean).join(' — '));
    await createNotification(req.employee_id, req.id, `Votre demande (${label}) a été refusée par les RH en l'absence de votre manager.`);
    await createNotification(manager.id, req.id, `En votre absence, les RH ont refusé la demande de ${fullName(emp)} : ${label} (${formatPeriod(req.start_date, req.end_date)}).`);
  } else {
    return { error: 'Action invalide.', code: 400 };
  }
  req.updated_at = now;
  await saveRequests(requests);
  return { request: enrichRequest(req, data, requests) };
}

// ---- Validation RH ----
export async function rhDecision({ data, requestId, rhId, action, comment }) {
  const rh = getEmployee(data, rhId);
  if (!rh || rh.role !== 'RH_ADMIN') return { error: 'Réservé à RH_ADMIN.', code: 403 };
  const requests = await loadRequests();
  const req = requests.find(r => r.id === requestId);
  if (!req) return { error: 'Demande introuvable.', code: 404 };
  if (req.employee_id === rhId) return { error: 'Vous ne pouvez pas valider votre propre demande.', code: 403 };
  if (req.status !== STATUS.PENDING_RH) return { error: 'Cette demande n\'est pas en attente de validation RH.', code: 409 };

  const now = new Date().toISOString();
  const label = leaveTypeLabel(req.leave_type);
  req.rh_comment = comment || null;
  req.rh_id = rhId;
  req.rh_decided_at = now;
  if (action === 'approve') {
    req.status = STATUS.VALIDATED;
    req.validated_at = now;
    await logEvent(req.id, rhId, fullName(rh), 'rh_approve', comment);
    await createNotification(req.employee_id, req.id, `Votre demande (${label}) a été validée par les RH.`);
  } else if (action === 'refuse') {
    req.status = STATUS.REFUSED;
    await logEvent(req.id, rhId, fullName(rh), 'rh_refuse', comment);
    await createNotification(req.employee_id, req.id, `Votre demande (${label}) a été refusée par les RH.`);
  } else {
    return { error: 'Action invalide.', code: 400 };
  }
  req.updated_at = now;
  await saveRequests(requests);
  return { request: enrichRequest(req, data) };
}

// ---- Demande d'annulation d'une absence validée ----
// Une demande déjà commencée (date de début passée) ne peut plus être annulée par le collaborateur :
// seuls les RH peuvent l'annuler (rhCancel), pour les corrections a posteriori.
export const hasStarted = (req, today = localToday()) => req.start_date < today;
const STARTED_ERROR = { error: 'Cette demande a déjà commencé : elle ne peut plus être annulée. Contactez les RH si une correction est nécessaire.', code: 409 };

export async function requestCancellation({ data, requestId, employeeId, comment }) {
  const requests = await loadRequests();
  const req = requests.find(r => r.id === requestId);
  if (!req) return { error: 'Demande introuvable.', code: 404 };
  if (req.employee_id !== employeeId) return { error: 'Vous ne pouvez annuler que vos propres demandes.', code: 403 };
  if (hasStarted(req)) return STARTED_ERROR;
  const sickAcknowledged = req.status === STATUS.RECORDED && req.acknowledged_at;
  if (req.status !== STATUS.VALIDATED && !sickAcknowledged) return { error: 'Seules les demandes validées peuvent faire l\'objet d\'une demande d\'annulation.', code: 409 };

  const emp = getEmployee(data, employeeId);
  const now = new Date().toISOString();
  req.cancel_previous_status = req.status;
  req.status = STATUS.CANCEL_REQUESTED;
  req.cancel_comment = comment || null;
  req.cancel_requested_at = now;
  req.updated_at = now;
  await saveRequests(requests);
  await logEvent(req.id, employeeId, fullName(emp), 'cancel_request', comment);

  const recipients = req.manager_id ? [req.manager_id] : data.collaborateurs.filter(e => e.role === 'RH_ADMIN').map(e => e.id);
  for (const id of recipients) await createNotification(id, req.id, `Demande d'annulation de ${fullName(emp)} : ${leaveTypeLabel(req.leave_type)}`);
  return { request: enrichRequest(req, data) };
}

// ---- Annulation directe (demande encore en attente) ----
export async function cancelOwnRequest({ data, requestId, employeeId }) {
  const requests = await loadRequests();
  const req = requests.find(r => r.id === requestId);
  if (!req) return { error: 'Demande introuvable.', code: 404 };
  if (req.employee_id !== employeeId) return { error: 'Accès refusé.', code: 403 };
  if (hasStarted(req)) return STARTED_ERROR;
  const sickNotYetSeen = req.status === STATUS.RECORDED && !req.acknowledged_at;
  if (![STATUS.PENDING_MANAGER, STATUS.PENDING_RH].includes(req.status) && !sickNotYetSeen) {
    return { error: 'Seules les demandes en cours peuvent être annulées directement.', code: 409 };
  }
  const emp = getEmployee(data, employeeId);
  const now = new Date().toISOString();
  if (req.leave_type === 'MALADIE') undoSickLeaveRecredits(req, requests);
  req.status = STATUS.CANCELLED;
  req.cancelled_at = now;
  req.updated_at = now;
  await saveRequests(requests);
  await logEvent(req.id, employeeId, fullName(emp), 'cancel', null);
  return { request: enrichRequest(req, data) };
}

// ---- Annulation par les RH (y compris d'une demande passée), motif obligatoire ----
export async function rhCancel({ data, requestId, rhId, comment }) {
  const rh = getEmployee(data, rhId);
  if (!rh || rh.role !== 'RH_ADMIN') return { error: 'Réservé aux RH.', code: 403 };
  if (!comment) return { error: 'Le motif de l\'annulation est obligatoire.', code: 400 };
  const requests = await loadRequests();
  const req = requests.find(r => r.id === requestId);
  if (!req) return { error: 'Demande introuvable.', code: 404 };
  if (req.employee_id === rhId) return { error: 'Vous ne pouvez pas annuler vous-même votre propre demande.', code: 403 };
  if ([STATUS.CANCELLED, STATUS.REFUSED].includes(req.status)) return { error: 'Cette demande est déjà refusée ou annulée.', code: 409 };
  const emp = getEmployee(data, req.employee_id);
  const now = new Date().toISOString();
  if (req.leave_type === 'MALADIE') undoSickLeaveRecredits(req, requests);
  req.cancel_previous_status = req.status;
  req.status = STATUS.CANCELLED;
  req.cancelled_at = now;
  req.updated_at = now;
  await saveRequests(requests);
  await logEvent(req.id, rhId, fullName(rh), 'rh_cancel', comment);
  const label = `${leaveTypeLabel(req.leave_type)} (${formatPeriod(req.start_date, req.end_date)})`;
  await createNotification(req.employee_id, req.id, `Les RH ont annulé votre demande : ${label}. Motif : ${comment}`);
  if (req.manager_id && req.manager_id !== rhId) await createNotification(req.manager_id, req.id, `Les RH ont annulé la demande de ${fullName(emp)} : ${label}.`);
  return { request: enrichRequest(req, data, requests) };
}

// ---- Traiter une demande d'annulation (manager ou RH) ----
export async function processCancellation({ data, requestId, userId, action, comment }) {
  const user = getEmployee(data, userId);
  if (!user) return { error: 'Utilisateur introuvable.', code: 403 };
  const requests = await loadRequests();
  const req = requests.find(r => r.id === requestId);
  if (!req) return { error: 'Demande introuvable.', code: 404 };
  if (req.status !== STATUS.CANCEL_REQUESTED) return { error: 'Cette demande n\'est pas en attente d\'annulation.', code: 409 };
  const emp = getEmployee(data, req.employee_id);
  if (req.employee_id === userId) return { error: 'Vous ne pouvez pas traiter votre propre demande.', code: 403 };
  if (user.role !== 'RH_ADMIN' && !isManagerOf(data, userId, emp)) {
    return { error: 'Vous n\'êtes pas autorisé à traiter cette annulation.', code: 403 };
  }
  const now = new Date().toISOString();
  if (action === 'approve') {
    if (req.leave_type === 'MALADIE') undoSickLeaveRecredits(req, requests);
    req.status = STATUS.CANCELLED;
    req.cancelled_at = now;
    await logEvent(req.id, userId, fullName(user), 'cancel_approved', comment);
    await createNotification(req.employee_id, req.id, ['CP', 'RTT'].includes(req.leave_type)
      ? 'Votre demande d\'annulation a été acceptée : le solde est recrédité.' : 'Votre demande d\'annulation a été acceptée.');
  } else if (action === 'refuse') {
    req.status = req.cancel_previous_status || STATUS.VALIDATED;
    await logEvent(req.id, userId, fullName(user), 'cancel_refused', comment);
    await createNotification(req.employee_id, req.id, 'Votre demande d\'annulation a été refusée.');
  } else {
    return { error: 'Action invalide.', code: 400 };
  }
  req.updated_at = now;
  await saveRequests(requests);
  return { request: enrichRequest(req, data) };
}

// ---- Justificatifs ----
export async function saveJustificatif({ name, mime, buffer }) {
  const ext = { 'application/pdf': '.pdf', 'image/jpeg': '.jpg', 'image/png': '.png' }[mime];
  const file = randomUUID() + ext;
  if (inDb()) { await (await db()).saveJustificatifDb(file, buffer, mime); return { path: file, name, mime }; }
  await ensureDir(JUSTIF_DIR);
  await writeFile(path.join(JUSTIF_DIR, file), buffer);
  return { path: file, name, mime };
}
export async function readJustificatif(request) {
  if (!request?.justificatif_path) return null;
  const safe = path.basename(request.justificatif_path);
  if (inDb()) return (await db()).readJustificatifDb(safe);
  return readFile(path.join(JUSTIF_DIR, safe));
}
export async function deleteJustificatif(file) {
  if (inDb()) return (await db()).deleteJustificatifDb(path.basename(file));
  try { await unlink(path.join(JUSTIF_DIR, path.basename(file))); } catch {}
}

// ---- Notifications ----
export async function getUnreadNotifications(userId) {
  const notifs = await loadLeaveNotifications(userId);
  return notifs.filter(n => n.recipient_id === userId && !n.read_at)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}
export async function markNotificationsRead(userId) {
  if (inDb()) { await (await db()).markNotificationsReadDb(userId); return { ok: true }; }
  const notifs = await loadJson(NOTIFS_FILE);
  let changed = false;
  for (const n of notifs) {
    if (n.recipient_id === userId && !n.read_at) { n.read_at = new Date().toISOString(); changed = true; }
  }
  if (changed) await saveJson(NOTIFS_FILE, notifs);
  return { ok: true };
}

// ---- Export CSV ----
export function requestsToCSV(requests) {
  const headers = ['ID', 'Collaborateur', 'Service', 'Type', 'Date début', 'Date fin', 'Demi-jour début', 'Demi-jour fin', 'Jours imputés', 'Statut', 'Justificatif', 'Manager', 'Commentaire manager', 'Commentaire RH', 'Validée le', 'Créée le'];
  const rows = requests.map(r => [
    r.id, r.employee_name || r.employee_id, r.employee_service || '', leaveTypeLabel(r.leave_type),
    formatDate(r.start_date), formatDate(r.end_date), r.start_half === 'apres-midi' ? 'Après-midi' : 'Matin', r.end_half === 'matin' ? 'Matin' : 'Après-midi',
    String(Number(r.days) - Number(r.recredit_days || 0)).replace('.', ','), r.status,
    r.justificatif_name || (r.justificatif_missing ? 'À fournir' : ''), r.manager_name || '', r.manager_comment || '', r.rh_comment || '',
    r.validated_at ? formatDate(r.validated_at.slice(0, 10)) : '', r.created_at ? formatDate(r.created_at.slice(0, 10)) : ''
  ]);
  const escape = val => {
    const s = String(val ?? '');
    return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  // Point-virgule et BOM : ouverture directe dans Excel en français.
  return '﻿' + [headers, ...rows].map(row => row.map(escape).join(';')).join('\n') + '\n';
}

// ---- Import GTA par fichier (matrice GTA du Paramétrage, leave-import.mjs) ----
// Mêmes règles que createRequest ci-dessus : statut initial, arrêt maladie enregistré,
// recrédit des congés recouverts, historique et notifications. createRequest n'est pas modifié.
export function buildRequest({ data, employeeId, leaveType, startDate, endDate, startHalf, endHalf, days, comment, justificatif, id = randomUUID() }) {
  const manager = getManager(data, employeeId);
  const now = new Date().toISOString();
  const request = {
    id, employee_id: employeeId, leave_type: leaveType,
    start_date: startDate, end_date: endDate,
    start_half: startHalf || 'matin', end_half: endHalf || 'apres-midi',
    days, motif: null, comment: comment || null,
    status: STATUS.PENDING_MANAGER, requires_rh: leaveTypeRequiresRh(leaveType),
    manager_id: manager?.id || null, manager_comment: null, manager_decided_at: null,
    rh_id: null, rh_comment: null, rh_decided_at: null, validated_at: null,
    cancel_comment: null, cancel_requested_at: null, cancelled_at: null,
    justificatif_path: justificatif?.path || null,
    justificatif_name: justificatif?.name || null,
    justificatif_mime: justificatif?.mime || null,
    created_at: now, updated_at: now
  };
  if (leaveType === 'MALADIE') {
    request.status = STATUS.RECORDED;
    request.requires_rh = false;
    request.acknowledged_at = null;
    request.acknowledged_by = null;
    request.recredits = [];
  } else if (!manager) {
    request.status = STATUS.PENDING_RH; request.requires_rh = true;
  }
  return request;
}

export async function addRequests(entries, requests, data, actor) {
  for (const request of entries) {
    requests.push(request);
    if (request.leave_type === 'MALADIE') applySickLeaveRecredits(request, requests);
  }
  await saveRequests(requests);
  for (const request of entries) {
    const { id, leave_type: leaveType, start_date: startDate, end_date: endDate, comment, employee_id: employeeId, manager_id: managerId } = request;
    const emp = getEmployee(data, employeeId);
    const author = actor || emp;
    await logEvent(id, author.id, fullName(author), 'creation', comment);
    for (const credit of request.recredits || []) {
      const cp = requests.find(r => r.id === credit.request_id);
      await logEvent(cp.id, employeeId, fullName(emp), 'recredit', `${credit.days} j recrédités : arrêt maladie du ${formatPeriod(startDate, endDate)}`);
      await logEvent(id, employeeId, fullName(emp), 'recredit', `${credit.days} j de ${leaveTypeLabel(cp.leave_type)} recrédités (${formatPeriod(cp.start_date, cp.end_date)})`);
    }
    const label = leaveTypeLabel(leaveType);
    const periodText = formatPeriod(startDate, endDate);
    if (leaveType === 'MALADIE') {
      const missing = request.justificatif_path ? '' : ' — justificatif à fournir';
      const recipients = managerId ? [managerId] : data.collaborateurs.filter(e => e.role === 'RH_ADMIN').map(e => e.id);
      for (const rid of recipients) await createNotification(rid, id, `Arrêt maladie déclaré par ${fullName(emp)} : ${periodText}${missing}`);
    } else if (managerId) {
      await createNotification(managerId, id, `Nouvelle demande de ${fullName(emp)} : ${label}, ${periodText}`);
    } else {
      for (const rh of data.collaborateurs.filter(e => e.role === 'RH_ADMIN')) {
        await createNotification(rh.id, id, `Demande de ${fullName(emp)} à valider : ${label}`);
      }
    }
  }
}
