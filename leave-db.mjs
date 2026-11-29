// Temps & activités dans Supabase (étape 12d du plan de finalisation).
//
// Sur Vercel, le disque est en lecture seule : les demandes de congés, leur historique, les notifications
// et les justificatifs vont dans Supabase. leave-store.mjs garde exactement la même logique métier ;
// seul l'endroit où les listes sont lues et écrites change. Serveur uniquement (clé secrète).
//   - demandes      → table sirh_leave_requests (objet complet dans « donnees »)
//   - historique    → table sirh_leave_events
//   - notifications → table sirh_app_records (store « gta-notification »)
//   - justificatifs → espace de stockage « justificatifs-absences »
import { randomUUID } from 'node:crypto';
import { supabaseUrl, supabaseSecretKey } from './server-env.mjs';

const PAGE = 1000;
const BUCKET = 'justificatifs-absences';
const NOTIF_STORE = 'gta-notification';
const snapshots = new WeakMap(); // liste lue → état d'origine de chaque demande (pour n'écrire que ce qui change)

const base = () => String(supabaseUrl() || '').replace(/\/$/, '');
function headers(extra = {}) {
  const key = supabaseSecretKey();
  const result = { apikey: key, 'Content-Type': 'application/json', Accept: 'application/json', ...extra };
  if (!key.startsWith('sb_secret_')) result.Authorization = 'Bearer ' + key;
  return result;
}
async function rest(method, table, params = {}, body, extra = {}) {
  const url = new URL(base() + '/rest/v1/' + table);
  for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value);
  const response = await fetch(url, { method, headers: headers(extra), body: body === undefined ? undefined : JSON.stringify(body) });
  if (!response.ok) {
    const detail = (await response.text().catch(() => '')).slice(0, 300);
    throw new Error(`Base Temps & activités indisponible (${table}, HTTP ${response.status}) ${detail}`);
  }
  return method === 'GET' ? response.json() : null;
}
async function readAll(table, params) {
  // Première page, puis les suivantes en parallèle d'après le total annoncé.
  const first = new URL(base() + '/rest/v1/' + table);
  for (const [name, value] of Object.entries(params)) first.searchParams.set(name, value);
  const response = await fetch(first, { headers: headers({ Range: `0-${PAGE - 1}`, Prefer: 'count=exact' }) });
  if (!response.ok) throw new Error(`Base Temps & activités indisponible (${table}, HTTP ${response.status}).`);
  const rows = await response.json();
  const total = Number(String(response.headers.get('content-range') || '').split('/')[1]) || rows.length;
  const pages = [];
  for (let from = PAGE; from < total; from += PAGE) {
    pages.push(fetch(first, { headers: headers({ Range: `${from}-${from + PAGE - 1}` }) }).then(r => {
      if (!r.ok) throw new Error(`Base Temps & activités indisponible (${table}, HTTP ${r.status}).`);
      return r.json();
    }));
  }
  for (const page of await Promise.all(pages)) rows.push(...page);
  return rows;
}
const upsert = (table, rows) => rest('POST', table, { on_conflict: 'id' }, rows, { Prefer: 'resolution=merge-duplicates,return=minimal' });

// ---- Demandes ----
// Mémoire : la liste complète (≈ 2 700 demandes) n'est relue que si une copie du serveur l'a modifiée
// (numéro de version dans sirh_app_records, changé à chaque enregistrement).
let cache = null; // { version, requests }
async function currentVersion() {
  const rows = await rest('GET', 'sirh_app_records', { select: 'donnees', store: 'eq.gta', record_id: 'eq.version' });
  return rows[0]?.donnees?.version || 'initiale';
}
export async function loadRequestsDb() {
  const version = await currentVersion();
  if (!cache || cache.version !== version) {
    const rows = await readAll('sirh_leave_requests', { select: 'donnees', order: 'id' });
    cache = { version, requests: rows.map(row => row.donnees).filter(Boolean) };
  }
  // Copie : les appelants modifient la liste avant de l'enregistrer.
  const requests = structuredClone(cache.requests);
  snapshots.set(requests, new Map(requests.map(r => [r.id, JSON.stringify(r)])));
  return requests;
}
const requestRow = r => ({
  id: r.id, employee_id: r.employee_id, manager_id: r.manager_id || null, leave_type: r.leave_type,
  start_date: r.start_date, end_date: r.end_date, status: r.status, days: Number(r.days) || 0,
  created_at: r.created_at || new Date().toISOString(), updated_at: r.updated_at || r.created_at || new Date().toISOString(),
  donnees: r
});
/** Écrit les demandes créées ou modifiées depuis la lecture (les autres ne sont pas réécrites). */
export async function saveRequestsDb(requests) {
  const before = snapshots.get(requests);
  const changed = requests.filter(r => before?.get(r.id) !== JSON.stringify(r));
  const kept = new Set(requests.map(r => r.id));
  const removed = before ? [...before.keys()].filter(id => !kept.has(id)) : [];
  if (!changed.length && !removed.length) return;
  try {
    for (let i = 0; i < changed.length; i += 500) await upsert('sirh_leave_requests', changed.slice(i, i + 500).map(requestRow));
    for (const id of removed) await rest('DELETE', 'sirh_leave_requests', { id: 'eq.' + id });
  } finally {
    // Nouvelle version : les autres copies du serveur relisent la liste.
    const version = randomUUID();
    cache = null;
    await rest('POST', 'sirh_app_records', { on_conflict: 'store,record_id' },
      [{ store: 'gta', record_id: 'version', donnees: { version, at: new Date().toISOString() }, updated_at: new Date().toISOString() }],
      { Prefer: 'resolution=merge-duplicates,return=minimal' });
  }
  cache = { version: (await currentVersion()), requests: structuredClone(requests) };
  snapshots.set(requests, new Map(requests.map(r => [r.id, JSON.stringify(r)])));
}

// ---- Historique ----
export async function logEventDb(event) {
  const row = { ...event, id: randomUUID() };
  await rest('POST', 'sirh_leave_events', {}, [{ id: row.id, request_id: row.request_id, actor_id: row.actor_id || null, action: row.action, created_at: row.created_at, donnees: row }], { Prefer: 'return=minimal' });
}
export async function getEventsDb(requestId) {
  const rows = await rest('GET', 'sirh_leave_events', { select: 'donnees', request_id: 'eq.' + requestId, order: 'created_at' });
  return rows.map(row => row.donnees);
}

// ---- Notifications ----
export async function createNotificationDb(notification) {
  const id = randomUUID();
  await rest('POST', 'sirh_app_records', {}, [{ store: NOTIF_STORE, record_id: id, donnees: { ...notification, id } }], { Prefer: 'return=minimal' });
}
export async function loadNotificationsDb(userId) {
  const params = { select: 'record_id,donnees', store: 'eq.' + NOTIF_STORE };
  if (userId) params['donnees->>recipient_id'] = 'eq.' + userId;
  const rows = await readAll('sirh_app_records', params);
  return rows.map(row => row.donnees);
}
export async function markNotificationsReadDb(userId) {
  const unread = (await loadNotificationsDb(userId)).filter(n => !n.read_at);
  if (!unread.length) return;
  const at = new Date().toISOString();
  await rest('POST', 'sirh_app_records', { on_conflict: 'store,record_id' },
    unread.map(n => ({ store: NOTIF_STORE, record_id: String(n.id), donnees: { ...n, read_at: at }, updated_at: at })),
    { Prefer: 'resolution=merge-duplicates,return=minimal' });
}

// ---- Justificatifs (espace de stockage privé) ----
const objectUrl = file => `${base()}/storage/v1/object/${BUCKET}/${encodeURIComponent(file)}`;
export async function saveJustificatifDb(file, buffer, mime) {
  const response = await fetch(objectUrl(file), { method: 'POST', headers: headers({ 'Content-Type': mime, 'x-upsert': 'false' }), body: buffer });
  if (!response.ok) throw new Error(`Justificatif non enregistré (HTTP ${response.status}).`);
}
export async function readJustificatifDb(file) {
  const response = await fetch(objectUrl(file), { headers: headers() });
  if (response.status === 404 || response.status === 400) return null;
  if (!response.ok) throw new Error(`Justificatif illisible (HTTP ${response.status}).`);
  return Buffer.from(await response.arrayBuffer());
}
export async function deleteJustificatifDb(file) {
  await fetch(objectUrl(file), { method: 'DELETE', headers: headers() }).catch(() => {});
}
