// leave-store.mjs — Persistance des demandes de congés/absences/télétravail.
// Stockage JSON dans le runtime directory (comme ged-api.mjs).
import { readFile, writeFile, access, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { runtimeDirectory, dataFile } from './core-data.mjs';
import { STATUS, leaveTypeRequiresRh } from './leave-rules.js';

const LEAVE_FILE = path.resolve(runtimeDirectory, 'leave-requests.json');
const EVENTS_FILE = path.resolve(runtimeDirectory, 'leave-events.json');
const NOTIFS_FILE = path.resolve(runtimeDirectory, 'leave-notifications.json');

// ---- Chargement données collaborateurs ----
async function loadData() {
  return JSON.parse(await readFile(dataFile, 'utf8'));
}

// ---- Chargement/sauvegarde demandes ----
async function ensureDir() {
  if (!existsSync(runtimeDirectory)) await mkdir(runtimeDirectory, { recursive: true });
}

async function loadRequests() {
  await ensureDir();
  if (!existsSync(LEAVE_FILE)) return [];
  return JSON.parse(await readFile(LEAVE_FILE, 'utf8'));
}

async function saveRequests(requests) {
  await ensureDir();
  await writeFile(LEAVE_FILE, JSON.stringify(requests, null, 2), 'utf8');
}

async function loadEvents() {
  await ensureDir();
  if (!existsSync(EVENTS_FILE)) return [];
  return JSON.parse(await readFile(EVENTS_FILE, 'utf8'));
}

async function saveEvents(events) {
  await ensureDir();
  await writeFile(EVENTS_FILE, JSON.stringify(events, null, 2), 'utf8');
}

async function loadNotifs() {
  await ensureDir();
  if (!existsSync(NOTIFS_FILE)) return [];
  return JSON.parse(await readFile(NOTIFS_FILE, 'utf8'));
}

async function saveNotifs(notifs) {
  await ensureDir();
  await writeFile(NOTIFS_FILE, JSON.stringify(notifs, null, 2), 'utf8');
}

// ---- Helpers ----
function getEmployee(data, empId) {
  return data.collaborateurs.find(e => e.id === empId);
}

function getManager(data, empId) {
  const emp = getEmployee(data, empId);
  if (!emp?.id_manager) return null;
  return getEmployee(data, emp.id_manager);
}

// ---- Journal d'événements ----
export async function logEvent(requestId, actorId, actorName, action, comment) {
  const events = await loadEvents();
  events.push({
    id: events.length + 1,
    request_id: requestId,
    actor_id: actorId,
    actor_name: actorName,
    action,
    comment: comment || null,
    created_at: new Date().toISOString()
  });
  await saveEvents(events);
}

// ---- Notifications ----
export async function createNotification(recipientId, requestId, message) {
  const notifs = await loadNotifs();
  notifs.push({
    id: notifs.length + 1,
    recipient_id: recipientId,
    request_id: requestId,
    message,
    read_at: null,
    created_at: new Date().toISOString()
  });
  await saveNotifs(notifs);
}

// ---- Enrichissement : nom employé + manager ----
function enrichRequest(req, data) {
  const emp = getEmployee(data, req.employee_id);
  const mgr = getManager(data, req.employee_id);
  return {
    ...req,
    employee_name: emp ? `${emp.prenom} ${emp.nom}`.trim() : req.employee_id,
    employee_service: emp?.code_service || '',
    manager_name: mgr ? `${mgr.prenom} ${mgr.nom}`.trim() : null,
    manager_id_resolved: mgr?.id || null
  };
}

// ---- CRUD : création ----
export async function createRequest({ employeeId, leaveType, startDate, endDate, startHalf, endHalf, days, comment, justificatif }) {
  const data = await loadData();
  const emp = getEmployee(data, employeeId);
  if (!emp) return { error: 'Collaborateur introuvable.', code: 404 };

  const manager = getManager(data, employeeId);
  const requiresRh = leaveTypeRequiresRh(leaveType);
  const id = randomUUID();
  const now = new Date().toISOString();

  const request = {
    id,
    employee_id: employeeId,
    leave_type: leaveType,
    start_date: startDate,
    end_date: endDate,
    start_half: startHalf || 'matin',
    end_half: endHalf || 'apres-midi',
    days,
    motif: null,
    comment: comment || null,
    status: STATUS.PENDING_MANAGER,
    requires_rh: requiresRh,
    manager_id: manager?.id || null,
    manager_comment: null,
    manager_decided_at: null,
    rh_id: null,
    rh_comment: null,
    rh_decided_at: null,
    validated_at: null,
    cancel_comment: null,
    cancel_requested_at: null,
    cancelled_at: null,
    justificatif_path: justificatif?.path || null,
    justificatif_name: justificatif?.name || null,
    justificatif_mime: justificatif?.mime || null,
    created_at: now,
    updated_at: now
  };

  const requests = await loadRequests();
  requests.push(request);
  await saveRequests(requests);

  await logEvent(id, employeeId, `${emp.prenom} ${emp.nom}`.trim(), 'creation', comment);

  // Notifier le manager
  if (manager) {
    await createNotification(
      manager.id,
      id,
      `Nouvelle demande de ${emp.prenom} ${emp.nom} : ${leaveType} du ${startDate} au ${endDate}`
    );
  }

  return { request: enrichRequest(request, data) };
}

// ---- Lister les demandes ----
export async function listRequestsForEmployee(employeeId) {
  const data = await loadData();
  const requests = await loadRequests();
  return requests
    .filter(r => r.employee_id === employeeId)
    .map(r => enrichRequest(r, data))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function listRequestsForManager(managerId) {
  const data = await loadData();
  const requests = await loadRequests();
  // Récupérer l'équipe transitive du manager
  const teamSet = new Set();
  const buildTeam = (mgrId) => {
    for (const emp of data.collaborateurs) {
      if (emp.id_manager === mgrId && !teamSet.has(emp.id)) {
        teamSet.add(emp.id);
        buildTeam(emp.id);
      }
    }
  };
  buildTeam(managerId);

  return requests
    .filter(r => teamSet.has(r.employee_id))
    .map(r => enrichRequest(r, data))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function listAllRequests() {
  const data = await loadData();
  const requests = await loadRequests();
  return requests
    .map(r => enrichRequest(r, data))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

// ---- Récupérer une demande ----
export async function getRequest(requestId) {
  const data = await loadData();
  const requests = await loadRequests();
  const req = requests.find(r => r.id === requestId);
  if (!req) return null;
  return enrichRequest(req, data);
}

// ---- Événements d'une demande ----
export async function getEvents(requestId) {
  const events = await loadEvents();
  return events
    .filter(e => e.request_id === requestId)
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
}

// ---- Validation manager ----
export async function managerDecision({ requestId, managerId, action, comment }) {
  const data = await loadData();
  const manager = getEmployee(data, managerId);
  if (!manager) return { error: 'Manager introuvable.', code: 404 };

  const requests = await loadRequests();
  const req = requests.find(r => r.id === requestId);
  if (!req) return { error: 'Demande introuvable.', code: 404 };

  // Vérifier que le manager est bien le manager de l'employé
  const emp = getEmployee(data, req.employee_id);
  if (!emp) return { error: 'Collaborateur introuvable.', code: 404 };

  const isManagerOf = (mgrId, targetId) => {
    let current = emp;
    while (current?.id_manager) {
      if (current.id_manager === mgrId) return true;
      current = getEmployee(data, current.id_manager);
    }
    return false;
  };
  if (manager.role !== 'RH_ADMIN' && !isManagerOf(managerId, req.employee_id)) {
    return { error: 'Vous n\'êtes pas le manager de ce collaborateur.', code: 403 };
  }

  if (req.status !== STATUS.PENDING_MANAGER) {
    return { error: 'Cette demande n\'est plus en attente de validation manager.', code: 409 };
  }

  const now = new Date().toISOString();
  const managerName = `${manager.prenom} ${manager.nom}`.trim();

  if (action === 'approve') {
    if (req.requires_rh) {
      req.status = STATUS.PENDING_RH;
      req.manager_comment = comment || null;
      req.manager_decided_at = now;
      // Notifier RH
      const rhAdmins = data.collaborateurs.filter(e => e.role === 'RH_ADMIN');
      for (const rh of rhAdmins) {
        await createNotification(rh.id, req.id, `Demande de ${emp.prenom} ${emp.nom} à valider : ${req.leave_type}`);
      }
    } else {
      req.status = STATUS.VALIDATED;
      req.manager_comment = comment || null;
      req.manager_decided_at = now;
      req.validated_at = now;
      // Notifier le collaborateur
      await createNotification(req.employee_id, req.id, `Votre demande de ${req.leave_type} a été validée.`);
    }
    await logEvent(req.id, managerId, managerName, 'manager_approve', comment);
  } else if (action === 'refuse') {
    req.status = STATUS.REFUSED;
    req.manager_comment = comment || null;
    req.manager_decided_at = now;
    await logEvent(req.id, managerId, managerName, 'manager_refuse', comment);
    await createNotification(req.employee_id, req.id, `Votre demande de ${req.leave_type} a été refusée par votre manager.`);
  } else {
    return { error: 'Action invalide.', code: 400 };
  }

  req.updated_at = now;
  await saveRequests(requests);
  return { request: enrichRequest(req, data) };
}

// ---- Validation RH ----
export async function rhDecision({ requestId, rhId, action, comment }) {
  const data = await loadData();
  const rh = getEmployee(data, rhId);
  if (!rh || rh.role !== 'RH_ADMIN') return { error: 'Réservé à RH_ADMIN.', code: 403 };

  const requests = await loadRequests();
  const req = requests.find(r => r.id === requestId);
  if (!req) return { error: 'Demande introuvable.', code: 404 };

  if (req.status !== STATUS.PENDING_RH) {
    return { error: 'Cette demande n\'est pas en attente de validation RH.', code: 409 };
  }

  const now = new Date().toISOString();
  const rhName = `${rh.prenom} ${rh.nom}`.trim();
  const emp = getEmployee(data, req.employee_id);

  if (action === 'approve') {
    req.status = STATUS.VALIDATED;
    req.rh_comment = comment || null;
    req.rh_id = rhId;
    req.rh_decided_at = now;
    req.validated_at = now;
    await logEvent(req.id, rhId, rhName, 'rh_approve', comment);
    await createNotification(req.employee_id, req.id, `Votre demande de ${req.leave_type} a été validée par les RH.`);
  } else if (action === 'refuse') {
    req.status = STATUS.REFUSED;
    req.rh_comment = comment || null;
    req.rh_id = rhId;
    req.rh_decided_at = now;
    await logEvent(req.id, rhId, rhName, 'rh_refuse', comment);
    await createNotification(req.employee_id, req.id, `Votre demande de ${req.leave_type} a été refusée par les RH.`);
  } else {
    return { error: 'Action invalide.', code: 400 };
  }

  req.updated_at = now;
  await saveRequests(requests);
  return { request: enrichRequest(req, data) };
}

// ---- Demande d'annulation par le collaborateur ----
export async function requestCancellation({ requestId, employeeId, comment }) {
  const data = await loadData();
  const requests = await loadRequests();
  const req = requests.find(r => r.id === requestId);
  if (!req) return { error: 'Demande introuvable.', code: 404 };

  if (req.employee_id !== employeeId) return { error: 'Vous ne pouvez annuler que vos propres demandes.', code: 403 };
  if (req.status !== STATUS.VALIDATED) return { error: 'Seules les demandes validées peuvent être annulées.', code: 409 };

  const emp = getEmployee(data, employeeId);
  const now = new Date().toISOString();
  req.status = STATUS.CANCEL_REQUESTED;
  req.cancel_comment = comment || null;
  req.cancel_requested_at = now;
  req.updated_at = now;

  await saveRequests(requests);
  await logEvent(req.id, employeeId, `${emp.prenom} ${emp.nom}`.trim(), 'cancel_request', comment);

  // Notifier le manager
  if (req.manager_id) {
    await createNotification(req.manager_id, req.id, `Demande d'annulation de ${emp.prenom} ${emp.nom} : ${req.leave_type}`);
  }

  return { request: enrichRequest(req, data) };
}

// ---- Annulation directe (demande encore en attente) ----
export async function cancelOwnRequest({ requestId, employeeId }) {
  const data = await loadData();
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
  await logEvent(req.id, employeeId, `${emp.prenom} ${emp.nom}`.trim(), 'cancel', null);

  return { request: enrichRequest(req, data) };
}

// ---- Traiter une demande d'annulation (manager ou RH) ----
export async function processCancellation({ requestId, userId, action, comment }) {
  const data = await loadData();
  const user = getEmployee(data, userId);
  if (!user) return { error: 'Utilisateur introuvable.', code: 403 };

  const requests = await loadRequests();
  const req = requests.find(r => r.id === requestId);
  if (!req) return { error: 'Demande introuvable.', code: 404 };

  if (req.status !== STATUS.CANCEL_REQUESTED) {
    return { error: 'Cette demande n\'est pas en attente d\'annulation.', code: 409 };
  }

  // Seul le manager ou RH peut traiter
  const emp = getEmployee(data, req.employee_id);
  const isManagerOf = (mgrId, target) => {
    let current = target;
    while (current?.id_manager) {
      if (current.id_manager === mgrId) return true;
      current = getEmployee(data, current.id_manager);
    }
    return false;
  };
  if (user.role !== 'RH_ADMIN' && !isManagerOf(userId, emp)) {
    return { error: 'Vous n\'êtes pas autorisé à traiter cette annulation.', code: 403 };
  }

  const now = new Date().toISOString();
  const userName = `${user.prenom} ${user.nom}`.trim();

  if (action === 'approve') {
    req.status = STATUS.CANCELLED;
    req.cancelled_at = now;
    await logEvent(req.id, userId, userName, 'cancel_approved', comment);
    await createNotification(req.employee_id, req.id, 'Votre demande d\'annulation a été acceptée.');
  } else if (action === 'refuse') {
    req.status = STATUS.VALIDATED;
    await logEvent(req.id, userId, userName, 'cancel_refused', comment);
    await createNotification(req.employee_id, req.id, 'Votre demande d\'annulation a été refusée.');
  } else {
    return { error: 'Action invalide.', code: 400 };
  }

  req.updated_at = now;
  await saveRequests(requests);
  return { request: enrichRequest(req, data) };
}

// ---- Notifications non lues ----
export async function getUnreadNotifications(userId) {
  const notifs = await loadNotifs();
  return notifs.filter(n => n.recipient_id === userId && !n.read_at);
}

export async function markNotificationsRead(userId) {
  const notifs = await loadNotifs();
  let changed = false;
  for (const n of notifs) {
    if (n.recipient_id === userId && !n.read_at) {
      n.read_at = new Date().toISOString();
      changed = true;
    }
  }
  if (changed) await saveNotifs(notifs);
  return { ok: true };
}

// ---- Export CSV ----
export function requestsToCSV(requests) {
  const headers = ['ID', 'Collaborateur', 'Service', 'Type', 'Date début', 'Date fin', 'Demi-jour début', 'Demi-jour fin', 'Jours', 'Statut', 'Manager', 'Commentaire manager', 'RH', 'Commentaire RH', 'Validée le', 'Créée le'];
  const rows = requests.map(r => [
    r.id,
    r.employee_name || r.employee_id,
    r.employee_service || '',
    r.leave_type,
    r.start_date,
    r.end_date,
    r.start_half,
    r.end_half,
    String(r.days),
    r.status,
    r.manager_name || '',
    r.manager_comment || '',
    r.rh_id || '',
    r.rh_comment || '',
    r.validated_at ? r.validated_at.slice(0, 10) : '',
    r.created_at ? r.created_at.slice(0, 10) : ''
  ]);
  const escape = val => {
    const s = String(val ?? '');
    if (s.includes(',') || s.includes('"') || s.includes('\n')) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  return [headers, ...rows].map(row => row.map(escape).join(',')).join('\n') + '\n';
}
