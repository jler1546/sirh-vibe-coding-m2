// Documents (GED) et photos dans Supabase (étape 12e du plan de finalisation).
//
// Sur Vercel, le disque est en lecture seule :
//   - fiche de chaque document → table sirh_documents (objet complet dans « donnees ») ;
//   - journal d'accès de la GED → table sirh_document_audit ;
//   - fichiers → espace de stockage privé « documents-rh » (<collaborateur>/<fichier>) ;
//   - photos → espace de stockage privé « photos », index dans sirh_app_records (« photos »).
// Les fichiers ne sont jamais publics : ils passent par le serveur, qui contrôle les droits.
import { randomUUID } from 'node:crypto';
import { supabaseUrl, supabaseSecretKey } from './server-env.mjs';

const PAGE = 1000;
export const DOCUMENTS_BUCKET = 'documents-rh';
export const PHOTOS_BUCKET = 'photos';

const base = () => String(supabaseUrl() || '').replace(/\/$/, '');
function headers(extra = {}) {
  const key = supabaseSecretKey();
  const result = { apikey: key, Accept: 'application/json', ...extra };
  if (!key.startsWith('sb_secret_')) result.Authorization = 'Bearer ' + key;
  return result;
}
async function rest(method, table, params = {}, body, extra = {}) {
  const url = new URL(base() + '/rest/v1/' + table);
  for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value);
  const response = await fetch(url, { method, headers: headers({ 'Content-Type': 'application/json', ...extra }), body: body === undefined ? undefined : JSON.stringify(body) });
  if (!response.ok) {
    const detail = (await response.text().catch(() => '')).slice(0, 300);
    throw Object.assign(new Error(`Documents : base indisponible (${table}, HTTP ${response.status}) ${detail}`), { status: 502 });
  }
  return method === 'GET' ? response.json() : null;
}
async function readAll(table, params) {
  const url = new URL(base() + '/rest/v1/' + table);
  for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value);
  const rows = [];
  for (let from = 0; ; from += PAGE) {
    const response = await fetch(url, { headers: headers({ Range: `${from}-${from + PAGE - 1}` }) });
    if (!response.ok) throw new Error(`Documents : lecture impossible (${table}, HTTP ${response.status}).`);
    const page = await response.json();
    rows.push(...page);
    if (page.length < PAGE) return rows;
  }
}

// ---- Fiches des documents (même format que ged-metadata.json : { documents: [...] }) ----
const snapshots = new WeakMap();
let cache = null; // { version, documents }
async function version() {
  const rows = await rest('GET', 'sirh_app_records', { select: 'donnees', store: 'eq.ged', record_id: 'eq.version' });
  return rows[0]?.donnees?.version || 'initiale';
}
export async function loadDocumentsDb() {
  const current = await version();
  if (cache?.version !== current) {
    const rows = await readAll('sirh_documents', { select: 'donnees', order: 'doc_id' });
    cache = { version: current, documents: rows.map(row => row.donnees).filter(Boolean) };
  }
  const meta = { documents: structuredClone(cache.documents) };
  snapshots.set(meta, new Map(meta.documents.map(doc => [doc.docId, JSON.stringify(doc)])));
  return meta;
}
const date = value => /^\d{4}-\d{2}-\d{2}/.test(String(value || '')) ? String(value).slice(0, 10) : null;
const documentRow = doc => ({
  doc_id: doc.docId, collaborateur_id: String(doc.collaborateurId), category: doc.category || null, space: doc.space || null,
  statut: doc.statut || null, visible: Boolean(doc.visible), date_depot: date(doc.dateDepot), date_document: date(doc.dateDocument),
  auteur: doc.auteur ? String(doc.auteur) : null, storage_path: doc.storedFilename ? `${doc.collaborateurId}/${doc.storedFilename}` : null, donnees: doc
});
/** Écrit les fiches créées, modifiées ou retirées depuis la lecture. */
export async function saveDocumentsDb(meta) {
  const before = snapshots.get(meta) || new Map();
  const docs = meta.documents || [];
  const changed = docs.filter(doc => before.get(doc.docId) !== JSON.stringify(doc));
  const kept = new Set(docs.map(doc => doc.docId));
  const removed = [...before.keys()].filter(id => !kept.has(id));
  if (!changed.length && !removed.length) return;
  for (let i = 0; i < changed.length; i += 500) {
    await rest('POST', 'sirh_documents', { on_conflict: 'doc_id' }, changed.slice(i, i + 500).map(documentRow), { Prefer: 'resolution=merge-duplicates,return=minimal' });
  }
  for (const id of removed) await rest('DELETE', 'sirh_documents', { doc_id: 'eq.' + id });
  const next = randomUUID();
  await rest('POST', 'sirh_app_records', { on_conflict: 'store,record_id' },
    [{ store: 'ged', record_id: 'version', donnees: { version: next, at: new Date().toISOString() }, updated_at: new Date().toISOString() }],
    { Prefer: 'resolution=merge-duplicates,return=minimal' });
  cache = { version: next, documents: structuredClone(docs) };
  snapshots.set(meta, new Map(docs.map(doc => [doc.docId, JSON.stringify(doc)])));
}

// ---- Journal d'accès de la GED ----
export async function appendAuditDb(entry) {
  await rest('POST', 'sirh_document_audit', {}, [{
    id: randomUUID(), at: entry.date || new Date().toISOString(), action: entry.action,
    user_id: entry.userId ? String(entry.userId) : null, emp_id: entry.empId ? String(entry.empId) : null, doc_id: entry.docId || null, donnees: entry
  }], { Prefer: 'return=minimal' });
}
/** Les 500 dernières entrées, de la plus ancienne à la plus récente (comme le fichier). */
export async function loadAuditDb() {
  const rows = await rest('GET', 'sirh_document_audit', { select: 'donnees', order: 'at.desc', limit: '500' });
  return rows.map(row => row.donnees).reverse();
}

// ---- Fichiers (espaces de stockage privés) ----
const objectUrl = (bucket, key) => `${base()}/storage/v1/object/${bucket}/${key.split('/').map(encodeURIComponent).join('/')}`;
export async function putObject(bucket, key, buffer, mime) {
  const response = await fetch(objectUrl(bucket, key), { method: 'POST', headers: headers({ 'Content-Type': mime || 'application/octet-stream', 'x-upsert': 'true' }), body: buffer });
  if (!response.ok) {
    const detail = (await response.text().catch(() => '')).slice(0, 200);
    throw Object.assign(new Error(`Fichier non enregistré (HTTP ${response.status}) ${detail}`), { status: 502 });
  }
}
export async function getObject(bucket, key) {
  const response = await fetch(objectUrl(bucket, key), { headers: headers() });
  if (response.status === 400 || response.status === 404) return null;
  if (!response.ok) throw Object.assign(new Error(`Fichier illisible (HTTP ${response.status}).`), { status: 502 });
  return Buffer.from(await response.arrayBuffer());
}
export async function deleteObject(bucket, key) {
  await fetch(objectUrl(bucket, key), { method: 'DELETE', headers: headers() }).catch(() => {});
}
