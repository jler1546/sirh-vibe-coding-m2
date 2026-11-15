// leave-store.mjs — Persistance des demandes de congés/absences/télétravail.
// Stockage JSON dans le runtime directory (comme ged-api.mjs). Le référentiel
// collaborateurs (`data`) est fourni par l'appelant : c'est celui de la session
// (référentiel réel, démo ou bac à sable), ce qui garde les identifiants cohérents.
import { readFile, writeFile, mkdir, unlink } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { runtimeDirectory } from './core-data.mjs';
import { STATUS, leaveTypeRequiresRh, leaveTypeLabel } from './leave-rules.js';

const LEAVE_FILE = path.resolve(runtimeDirectory, 'leave-requests.json');
const EVENTS_FILE = path.resolve(runtimeDirectory, 'leave-events.json');
const NOTIFS_FILE = path.resolve(runtimeDirectory, 'leave-notifications.json');
export const JUSTIF_DIR = path.resolve(runtimeDirectory, 'leave-justificatifs');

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
const loadRequests = () => loadJson(LEAVE_FILE);
const saveRequests = requests => saveJson(LEAVE_FILE, requests);

// ---- Helpers ----
function getEmployee(data, empId) {
  return data.collaborateurs.find(e => e.id === empId);
}
function getManager(data, empId) {
  const emp = getEmployee(data, empId);
  return emp?.id_manager ? getEmployee(data, emp.id_manager) : null;
}
const fullName = p => p ? `${p.prenom || ''} ${p.nom || ''}`.trim() : '';

// Vrai si mgrId est dans la ligne hiérarchique (directe ou indirecte) de target.
export function isManagerOf(data, mgrId, target) {
  let current = target, guard = 0;
  while (current?.id_manager && guard++ < 50) {
    if (current.id_manager === mgrId) return true;
    current = getEmployee(data, current.id_manager);
  }
  return false;
}

// ---- Journal d'événements ----
export async function logEvent(requestId, actorId, actorName, action, comment) {
  const events = await loadJson(EVENTS_FILE);
  events.push({ id: events.length + 1, request_id: requestId, actor_id: actorId, actor_name: actorName, action, comment: comment || null, created_at: new Date().toISOString() });
  await saveJson(EVENTS_FILE, events);
}

// ---- Notifications ----
export async function createNotification(recipientId, requestId, message) {
  const notifs = await loadJson(NOTIFS_FILE);
  notifs.push({ id: notifs.length + 1, recipient_id: recipientId, request_id: requestId, message, read_at: null, created_at: new Date().toISOString() });
  await saveJson(NOTIFS_FILE, notifs);
}

// ---- Enrichissement : nom employé + manager ----
function enrichRequest(req, data) {
  const emp = getEmployee(data, req.employee_id);
  const mgr = getManager(data, req.employee_id);
  return {
    ...req,
    leave_label: leaveTypeLabel(req.leave_type),
    employee_name: emp ? fullName(emp) : req.employee_id,
    employee_service: emp?.code_service || '',
    manager_name: mgr ? fullName(mgr) : null,
    manager_id_resolved: mgr?.id || null,
    has_justificatif: Boolean(req.justificatif_path)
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

  // Sans manager (direction générale) : la demande part directement aux RH.
  if (!manager) { request.status = STATUS.PENDING_RH; request.requires_rh = true; }

  const requests = await loadRequests();
  requests.push(request);
  await saveRequests(requests);
  await logEvent(id, employeeId, fullName(emp), 'creation', comment);

  const label = leaveTypeLabel(leaveType);
  if (manager) {
    await createNotification(manager.id, id, `Nouvelle demande de ${fullName(emp)} : ${label} du ${startDate} au ${endDate}`);
  } else {
    for (const rh of data.collaborateurs.filter(e => e.role === 'RH_ADMIN')) {
      await createNotification(rh.id, id, `Demande de ${fullName(emp)} à valider : ${label}`);
    }
  }
  return { request: enrichRequest(request, data) };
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
  return requests.filter(r => ids.has(r.employee_id)).map(r => enrichRequest(r, data))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function listAllRequests(data) {
  const requests = await loadRequests();
  return requests.map(r => enrichRequest(r, data)).sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function getRequest(data, requestId) {
  const requests = await loadRequests();
  const req = requests.find(r => r.id === requestId);
  return req ? enrichRequest(req, data) : null;
}

export async function getEvents(requestId) {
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
export async function requestCancellation({ data, requestId, employeeId, comment }) {
  const requests = await loadRequests();
  const req = requests.find(r => r.id === requestId);
  if (!req) return { error: 'Demande introuvable.', code: 404 };
  if (req.employee_id !== employeeId) return { error: 'Vous ne pouvez annuler que vos propres demandes.', code: 403 };
  if (req.status !== STATUS.VALIDATED) return { error: 'Seules les demandes validées peuvent faire l\'objet d\'une demande d\'annulation.', code: 409 };

  const emp = getEmployee(data, employeeId);
  const now = new Date().toISOString();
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
  if (![STATUS.PENDING_MANAGER, STATUS.PENDING_RH].includes(req.status)) {
    return { error: 'Seules les demandes en cours peuvent être annulées directement.', code: 409 };
  }
  const emp = getEmployee(data, employeeId);
  const now = new Date().toISOString();
  req.status = STATUS.CANCELLED;
  req.cancelled_at = now;
  req.updated_at = now;
  await saveRequests(requests);
  await logEvent(req.id, employeeId, fullName(emp), 'cancel', null);
  return { request: enrichRequest(req, data) };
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
    req.status = STATUS.CANCELLED;
    req.cancelled_at = now;
    await logEvent(req.id, userId, fullName(user), 'cancel_approved', comment);
    await createNotification(req.employee_id, req.id, 'Votre demande d\'annulation a été acceptée : le solde est recrédité.');
  } else if (action === 'refuse') {
    req.status = STATUS.VALIDATED;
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
  await ensureDir(JUSTIF_DIR);
  const ext = { 'application/pdf': '.pdf', 'image/jpeg': '.jpg', 'image/png': '.png' }[mime];
  const file = randomUUID() + ext;
  await writeFile(path.join(JUSTIF_DIR, file), buffer);
  return { path: file, name, mime };
}
export async function readJustificatif(request) {
  if (!request?.justificatif_path) return null;
  const safe = path.basename(request.justificatif_path);
  return readFile(path.join(JUSTIF_DIR, safe));
}
export async function deleteJustificatif(file) {
  try { await unlink(path.join(JUSTIF_DIR, path.basename(file))); } catch {}
}

// ---- Notifications ----
export async function getUnreadNotifications(userId) {
  const notifs = await loadJson(NOTIFS_FILE);
  return notifs.filter(n => n.recipient_id === userId && !n.read_at)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}
export async function markNotificationsRead(userId) {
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
  const headers = ['ID', 'Collaborateur', 'Service', 'Type', 'Date début', 'Date fin', 'Demi-jour début', 'Demi-jour fin', 'Jours', 'Statut', 'Justificatif', 'Manager', 'Commentaire manager', 'Commentaire RH', 'Validée le', 'Créée le'];
  const rows = requests.map(r => [
    r.id, r.employee_name || r.employee_id, r.employee_service || '', leaveTypeLabel(r.leave_type),
    r.start_date, r.end_date, r.start_half, r.end_half, String(r.days).replace('.', ','), r.status,
    r.justificatif_name || '', r.manager_name || '', r.manager_comment || '', r.rh_comment || '',
    r.validated_at ? r.validated_at.slice(0, 10) : '', r.created_at ? r.created_at.slice(0, 10) : ''
  ]);
  const escape = val => {
    const s = String(val ?? '');
    return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  // Point-virgule et BOM : ouverture directe dans Excel en français.
  return '﻿' + [headers, ...rows].map(row => row.map(escape).join(';')).join('\n') + '\n';
}
