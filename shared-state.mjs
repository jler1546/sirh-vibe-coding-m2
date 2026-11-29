// États de connexion partagés entre les copies du serveur sur Vercel (étape 12g du plan, avancée).
//
// Sur Vercel, chaque requête peut être traitée par une copie différente du serveur : un état gardé en
// mémoire (session ouverte, code envoyé, appareil de confiance…) serait inconnu de la copie suivante.
// Les Map concernées sont donc enregistrées ici : avant une requête, leurs entrées sont relues dans la
// table sirh_auth_state ; après, les entrées ajoutées, modifiées ou retirées y sont écrites, avant la
// fin de la réponse. Ailleurs (npm run dev, Bolt, tests) : rien ne change, tout reste en mémoire.
//
// Sécurité : la table ne contient que l'empreinte (SHA-256) de chaque jeton, et des données chiffrées
// (AES-256-GCM, clé dérivée de la clé secrète serveur). Seul le serveur la lit (aucun accès public).
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { supabaseUrl, supabaseSecretKey } from './server-env.mjs';

const maps = new Map();        // kind → Map partagée
const persisted = new Map();   // kind → Map(clé → JSON déjà enregistré)
let lastCleanup = 0;

export function sharedStateEnabled() {
  if (process.env.SYNAPSE_SANDBOX_MODE === '1' || process.env.SYNAPSE_DATA_SOURCE === 'file') return false;
  const url = supabaseUrl(), key = supabaseSecretKey();
  return Boolean(url && key && (process.env.VERCEL || process.env.SYNAPSE_DATA_SOURCE === 'supabase'));
}

/** Déclare une Map d'états de connexion (sans effet hors Vercel). */
export function registerSharedMap(kind, map) {
  maps.set(kind, map);
  persisted.set(kind, new Map());
  return map;
}

const base = () => String(supabaseUrl() || '').replace(/\/$/, '') + '/rest/v1/sirh_auth_state';
function headers(json = false) {
  const key = supabaseSecretKey();
  const result = { apikey: key, Accept: 'application/json' };
  if (!key.startsWith('sb_secret_')) result.Authorization = 'Bearer ' + key;
  if (json) result['Content-Type'] = 'application/json';
  return result;
}
const cipherKey = () => createHash('sha256').update('synapse-shared-state:' + supabaseSecretKey()).digest();
const digest = (kind, key) => createHash('sha256').update(kind + ':' + key).digest('hex');
function seal(value) {
  const iv = randomBytes(12), cipher = createCipheriv('aes-256-gcm', cipherKey(), iv);
  const data = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map(part => part.toString('base64')).join('.');
}
function open(sealed) {
  const [iv, tag, data] = String(sealed).split('.').map(part => Buffer.from(part, 'base64'));
  const decipher = createDecipheriv('aes-256-gcm', cipherKey(), iv);
  decipher.setAuthTag(tag);
  return JSON.parse(Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8'));
}
const expiryOf = value => {
  const ms = Number(value?.expires ?? value?.expiresAt ?? value?.expires_at);
  return Number.isFinite(ms) && ms > 0 ? ms : Date.now() + 30 * 86400000;
};

/** Avant la requête : relit les états partagés (non expirés) dans les Map enregistrées. */
export async function loadSharedState() {
  if (!maps.size) return;
  const url = new URL(base());
  url.searchParams.set('select', 'kind,key_hash,donnees');
  url.searchParams.set('kind', `in.(${[...maps.keys()].join(',')})`);
  url.searchParams.set('expires_at', 'gt.' + new Date().toISOString());
  const response = await fetch(url, { headers: headers() });
  if (!response.ok) throw new Error('États de connexion illisibles (HTTP ' + response.status + ').');
  const rows = await response.json();
  const seen = new Map([...maps.keys()].map(kind => [kind, new Set()]));
  for (const row of rows) {
    const map = maps.get(row.kind);
    if (!map) continue;
    let entry;
    try { entry = open(row.donnees?.v); } catch { continue; } // clé secrète changée : entrée ignorée
    seen.get(row.kind).add(entry.key);
    const json = JSON.stringify(entry.value);
    Map.prototype.set.call(map, entry.key, entry.value);
    persisted.get(row.kind).set(entry.key, json);
  }
  // Entrée retirée par une autre copie (déconnexion, code utilisé) : retirée ici aussi.
  for (const [kind, map] of maps) {
    for (const key of [...persisted.get(kind).keys()]) {
      if (!seen.get(kind).has(key)) { Map.prototype.delete.call(map, key); persisted.get(kind).delete(key); }
    }
  }
  if (Date.now() - lastCleanup > 5 * 60_000) {
    lastCleanup = Date.now();
    const old = new URL(base());
    old.searchParams.set('expires_at', 'lt.' + new Date().toISOString());
    fetch(old, { method: 'DELETE', headers: headers() }).catch(() => {});
  }
}

/** Après la requête : écrit ce qui a changé (ajouts, modifications, retraits). */
export async function saveSharedState() {
  const upserts = [], deletions = [];
  for (const [kind, map] of maps) {
    const known = persisted.get(kind);
    for (const [key, value] of map) {
      const json = JSON.stringify(value);
      if (known.get(key) === json) continue;
      if (expiryOf(value) <= Date.now()) continue;
      upserts.push({ kind, key_hash: digest(kind, key), donnees: { v: seal({ key, value }) }, expires_at: new Date(expiryOf(value)).toISOString() });
      known.set(key, json);
    }
    for (const key of [...known.keys()]) if (!map.has(key)) { deletions.push({ kind, hash: digest(kind, key) }); known.delete(key); }
  }
  const calls = [];
  if (upserts.length) {
    const url = new URL(base());
    url.searchParams.set('on_conflict', 'kind,key_hash');
    calls.push(fetch(url, { method: 'POST', headers: { ...headers(true), Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(upserts) }));
  }
  for (const { kind, hash } of deletions) {
    const url = new URL(base());
    url.searchParams.set('kind', 'eq.' + kind);
    url.searchParams.set('key_hash', 'eq.' + hash);
    calls.push(fetch(url, { method: 'DELETE', headers: headers() }));
  }
  const results = await Promise.allSettled(calls);
  for (const result of results) {
    if (result.status === 'rejected' || !result.value.ok) console.error('États de connexion non enregistrés :', result.reason?.message || 'HTTP ' + result.value.status);
  }
}
