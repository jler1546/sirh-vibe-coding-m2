// Relances Entretiens & performance : manager → collaborateur (signature), RH → manager (retards).
// Mode connecté : la relance est enregistrée ; démonstration en lecture seule : elle est simulée, rien n'est écrit.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { Readable } from 'node:stream';
import path from 'node:path';

const dir = await mkdtemp(path.join(tmpdir(), 'ep-relances-'));
process.env.SYNAPSE_ENTRETIENS_STORE = path.join(dir, 'store.json');
const store = await import('../entretiens-store.mjs');
const { handleEp } = await import('../ep-api.mjs');
test.after(() => rm(dir, { recursive: true, force: true }));

const rosterFor = ids => ({ services: {}, collaborateurs: [...new Set(ids)].map(id => ({ id, prenom: `P${id}`, nom: 'TEST', role: 'MANAGER', id_manager: '1002', code_service: 'RH', type_contrat: 'CDI', date_embauche: '2015-01-01' })) });
async function pending() {
  const data = await store.loadStore();
  const open = new Set(data.campagnes.filter(c => c.statut === 'En cours').map(c => c.id));
  const e = data.entretiens.find(x => open.has(x.campagne_id) && x.statut === 'Soumis' && !x.approuve_par_collaborateur);
  const late = data.entretiens.find(x => store.isLate(data, x));
  return { data, e, late };
}
// Appel HTTP simulé de l'API Entretiens.
async function call(identity, pathname, body) {
  const req = Readable.from([JSON.stringify(body)]); req.method = 'POST';
  let out;
  await handleEp({ req, res: {}, pathname, url: new URL(`http://x${pathname}`), identity, headers: {},
    sendJSON: (_res, status, payload) => { out = { status, payload }; },
    readBody: async r => { let s = ''; for await (const c of r) s += c; return s; } });
  return out;
}

test('mode connecté · manager : relance enregistrée (notification au collaborateur), une seule par jour, réservée à l’évaluateur', async () => {
  const { e } = await pending();
  assert.ok(e, 'jeu de données : un entretien soumis non signé');
  const roster = rosterFor([e.collaborateur_id, e.evaluateur_id]);
  const manager = { id: e.evaluateur_id, role: 'MANAGER' };
  const before = (await store.loadStore()).notifications.length;
  const res = await call({ user: manager, data: roster }, '/api/ep/manager/relance', { id: e.id });
  assert.equal(res.status, 200);
  assert.ok(res.payload.relance.derniere, 'date de la relance renvoyée');
  const data = await store.loadStore();
  assert.equal(data.notifications.length, before + 1);
  const n = data.notifications.at(-1);
  assert.deepEqual([n.type, n.destinataire_id, n.entretien_id], ['relance_signature', e.collaborateur_id, e.id]);
  assert.equal((await call({ user: manager, data: roster }, '/api/ep/manager/relance', { id: e.id })).status, 409, 'déjà relancé aujourd’hui');
  assert.equal((await call({ user: { id: e.collaborateur_id, role: 'COLLABORATEUR' }, data: roster }, '/api/ep/manager/relance', { id: e.id })).status, 403);
});

test('mode connecté · RH : relance d’un manager en retard enregistrée ; refusée hors RH ou sans retard', async () => {
  const { late } = await pending();
  assert.ok(late, 'jeu de données : un entretien en retard');
  const roster = rosterFor([late.evaluateur_id, '1002']);
  const rh = { id: '1002', role: 'RH_ADMIN' };
  const res = await call({ user: rh, data: roster }, '/api/ep/rh/relance', { manager_id: late.evaluateur_id });
  assert.equal(res.status, 200);
  assert.equal((await store.loadStore()).notifications.at(-1).type, 'relance_rh');
  assert.equal((await call({ user: { id: late.evaluateur_id, role: 'MANAGER' }, data: roster }, '/api/ep/rh/relance', { manager_id: late.evaluateur_id })).status, 403);
  assert.equal((await call({ user: rh, data: roster }, '/api/ep/rh/relance', { manager_id: 'inconnu' })).status, 409);
});

test('démonstration (lecture seule) : relance simulée, rien n’est enregistré ; les autres écritures restent refusées', async () => {
  const { data, late } = await pending();
  const e = data.entretiens.find(x => x.statut === 'Soumis' && !x.approuve_par_collaborateur && data.campagnes.find(c => c.id === x.campagne_id)?.statut === 'En cours'
    && !data.notifications.some(n => n.type === 'relance_signature' && n.entretien_id === x.id));
  const roster = rosterFor([e.collaborateur_id, e.evaluateur_id, late.evaluateur_id, '1002']);
  const before = (await store.loadStore()).notifications.length;
  const m = await call({ demo: true, user: { id: e.evaluateur_id, role: 'MANAGER' }, data: roster }, '/api/ep/manager/relance', { id: e.id });
  assert.equal(m.status, 200); assert.equal(m.payload.simulated, true);
  const r = await call({ demo: true, user: { id: '1002', role: 'RH_ADMIN' }, data: roster }, '/api/ep/rh/relance', { manager_id: late.evaluateur_id });
  assert.equal(r.status, 200); assert.equal(r.payload.simulated, true);
  assert.equal((await store.loadStore()).notifications.length, before, 'aucune notification écrite en démo');
  assert.equal((await call({ demo: true, user: { id: e.evaluateur_id, role: 'MANAGER' }, data: roster }, '/api/ep/manager/finalize', { id: e.id })).status, 403);
});

test('Supabase : les relances passent la contrainte de type (stockées en « relance_campagne » marqué) et retrouvent leur type', async () => {
  const { notificationToDb, notificationFromDb } = await import('../entretiens-db.mjs');
  const allowed = ['entretien_soumis', 'finalisation_attendue', 'entretien_signe', 'relance_campagne', 'entretien_rouvert', 'objectif_ajoute'];
  for (const type of ['relance_signature', 'relance_rh']) {
    const row = { id: 'n1', type, destinataire_id: '1143', entretien_id: null, campagne_id: null, message: 'Hawa BA attend votre signature.', created_at: '2026-12-01T09:00:00Z', lu_at: null };
    const stored = notificationToDb(row);
    assert.ok(allowed.includes(stored.type), `${type} accepté par la contrainte actuelle`);
    assert.deepEqual(notificationFromDb(stored), row, 'relu à l’identique');
  }
  const campagne = { type: 'relance_campagne', message: 'Campagne annuelle : 3 entretien(s) à préparer.' };
  assert.deepEqual(notificationFromDb(campagne), campagne, 'les vraies relances de campagne ne changent pas');
  assert.deepEqual(notificationToDb({ type: 'entretien_signe', message: 'x' }), { type: 'entretien_signe', message: 'x' });
});
