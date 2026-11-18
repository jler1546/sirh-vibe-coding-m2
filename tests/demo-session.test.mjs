import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEMO_ROLE_KEY, DEMO_AUTO_KEY, getDemoPreference,
  saveDemoPreference, pauseDemoAutoResume, enterDemo,
} from '../demo-session.js';

function storage() {
  const map = new Map();
  return {
    getItem: key => map.has(key) ? map.get(key) : null,
    setItem: (key, value) => map.set(key, String(value)),
    snapshot: () => Object.fromEntries(map),
  };
}

test('Démo : seul le choix du rôle fictif est enregistré, aucun secret', () => {
  const store = storage();
  assert.deepEqual(getDemoPreference(store), { role: null, autoResume: false });
  saveDemoPreference(store, 'RH_ADMIN', true);
  assert.deepEqual(getDemoPreference(store), { role: 'RH_ADMIN', autoResume: true });
  assert.deepEqual(Object.keys(store.snapshot()).sort(), [DEMO_AUTO_KEY, DEMO_ROLE_KEY].sort());
  assert.equal(store.snapshot()[DEMO_ROLE_KEY], 'RH_ADMIN');
  pauseDemoAutoResume(store);
  assert.deepEqual(getDemoPreference(store), { role: 'RH_ADMIN', autoResume: false });
  assert.throws(() => saveDemoPreference(store, 'SYSTEM_ADMIN'), /invalide/);
});

test('Démo : une seule requête publique sans mot de passe ouvre la session fictive', async () => {
  const store = storage();
  const calls = [];
  const fetcher = async (url, options) => {
    calls.push({ url, options });
    return { ok: true, status: 200 };
  };
  await enterDemo('MANAGER', { fetcher, storage: store, autoResume: true });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, '/api/auth/demo');
  assert.equal(calls[0].options.method, 'POST');
  assert.equal(calls[0].options.credentials, 'same-origin');
  assert.deepEqual(JSON.parse(calls[0].options.body), { role: 'MANAGER' });
  assert.deepEqual(getDemoPreference(store), { role: 'MANAGER', autoResume: true });
});

test('Démo : un échec serveur ne remplace pas le profil mémorisé', async () => {
  const store = storage();
  saveDemoPreference(store, 'RH_ADMIN', true);
  await assert.rejects(
    enterDemo('MANAGER', { fetcher: async () => ({ ok: false, status: 503 }), storage: store }),
    /indisponible/
  );
  assert.deepEqual(getDemoPreference(store), { role: 'RH_ADMIN', autoResume: true });
});

test('Démo : une déconnexion explicite laisse un raccourci de reprise sans auto-reconnexion', async () => {
  const store = storage();
  saveDemoPreference(store, 'COLLABORATEUR', true);
  pauseDemoAutoResume(store);
  assert.deepEqual(getDemoPreference(store), { role: 'COLLABORATEUR', autoResume: false });
  await enterDemo('COLLABORATEUR', { fetcher: async () => ({ ok: true }), storage: store, autoResume: true });
  assert.deepEqual(getDemoPreference(store), { role: 'COLLABORATEUR', autoResume: true });
});
