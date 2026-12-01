import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { after, test } from 'node:test';

process.env.SYNAPSE_SANDBOX_MODE = '1';
process.env.SYNAPSE_SANDBOX_OUTSIDE_PROJECT = '1';
process.env.SYNAPSE_SANDBOX_ID = randomUUID();
const { runtimeDirectory, storageDirectory } = await import('../core-data.mjs');
const { cleanAvatar, listAvatars, saveAvatarFor } = await import('../avatar-store.mjs');
after(() => rm(storageDirectory, { recursive: true, force: true }));

test('avatar : garde les choix de dessin simples', () => {
  assert.deepEqual(cleanAvatar({ v: 2, skin: '#8D5524', face: 'carre', glasses: false }), { v: 2, skin: '#8D5524', face: 'carre', glasses: false });
});

test('avatar : ignore la date serveur fournie par le navigateur', () => {
  assert.deepEqual(cleanAvatar({ v: 2, skin: '#FFFFFF', updatedAt: '2030-01-01' }), { v: 2, skin: '#FFFFFF' });
});

test('avatar : refuse le contenu actif, les objets imbriqués et les tailles excessives', () => {
  assert.equal(cleanAvatar({ skin: '<script>' }), null);
  assert.equal(cleanAvatar({ skin: { nested: true } }), null);
  assert.equal(cleanAvatar({ 'bad key': 'x' }), null);
  assert.equal(cleanAvatar(Object.fromEntries(Array.from({ length: 40 }, (_, i) => ['k' + i, 'a']))), null);
  assert.equal(cleanAvatar(null), null);
  assert.equal(cleanAvatar([]), null);
});

const initial = { v: 2, hair: 'court', updatedAt: '2026-01-01T00:00:00.000Z' };

test('fichier local : les écritures concurrentes, anciens avatars et retours au défaut sont relus du disque', async () => {
  await mkdir(runtimeDirectory, { recursive: true });
  await writeFile(path.join(runtimeDirectory, 'avatars.json'), JSON.stringify({ 1001: initial, 1002: initial }));
  const first = { v: 2, bg: '#FFFFFF', updatedAt: 'ignored', reset: true };
  const second = { v: 2, bg: '#225FA3' };
  const [saved, other, reset, invalid, anonymous] = await Promise.all([
    saveAvatarFor('1001', first), saveAvatarFor('1003', second), saveAvatarFor('1002', null),
    saveAvatarFor('1004', { bg: ['invalid'] }), saveAvatarFor('', second),
  ]);
  assert.equal(invalid.code, 400);
  assert.equal(anonymous.code, 401);
  const { listAvatars: readAgain } = await import('../avatar-store.mjs?read-from-disk');
  assert.deepEqual(await readAgain(), {
    1001: { v: 2, bg: '#FFFFFF', updatedAt: saved.updatedAt },
    1002: { reset: true, updatedAt: reset.updatedAt },
    1003: { ...second, updatedAt: other.updatedAt },
  });
});

test('API Supabase simulée : stockage indépendant par personne, lecture historique et pagination', async t => {
  const settings = {
    SYNAPSE_SANDBOX_MODE: '0',
    SYNAPSE_DATA_SOURCE: 'supabase',
    SYNAPSE_SUPABASE_URL: 'https://avatar-test.supabase.co',
    SYNAPSE_SUPABASE_SECRET_KEY: 'sb_secret_mock',
    SYNAPSE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_mock',
  };
  for (const [name, value] of Object.entries(settings)) {
    const previous = process.env[name];
    process.env[name] = value;
    t.after(() => {
      if (previous === undefined) delete process.env[name];
      else process.env[name] = previous;
    });
  }

  const oldAvatars = { 1001: initial, 1002: initial, 1004: initial };
  const records = new Map(Array.from({ length: 500 }, (_, index) => [`a${index}`, initial]));
  const pages = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url.host, 'avatar-test.supabase.co');
    assert.equal(url.pathname, '/rest/v1/sirh_app_records');
    const params = url.searchParams;
    if (options.method === 'POST') {
      const [row] = JSON.parse(options.body);
      assert.equal(row.store, 'avatars');
      assert.equal(params.get('on_conflict'), 'store,record_id');
      records.set(row.record_id, row.donnees);
      return new Response(null, { status: 201 });
    }
    if (params.get('store') === 'eq.fichier') {
      assert.equal(params.get('record_id'), 'eq.avatars.json');
      return Response.json([{ donnees: oldAvatars }]);
    }
    assert.equal(params.get('store'), 'eq.avatars');
    const offset = Number(params.get('offset'));
    pages.push(offset);
    return Response.json([...records].sort().slice(offset, offset + Number(params.get('limit')))
      .map(([record_id, donnees]) => ({ record_id, donnees })));
  });

  const [saved, reset] = await Promise.all([saveAvatarFor('1001', { v: 2, hair: 'long' }), saveAvatarFor('1002', null)]);
  const all = await listAvatars();
  assert.deepEqual(all[1001], { v: 2, hair: 'long', updatedAt: saved.updatedAt });
  assert.deepEqual(all[1002], { reset: true, updatedAt: reset.updatedAt });
  assert.deepEqual(all[1004], initial);
  assert.deepEqual(pages, [0, 500]);
  assert.equal(Object.keys(all).length, 503);
});
