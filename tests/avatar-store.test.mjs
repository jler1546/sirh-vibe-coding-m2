import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanAvatar } from '../avatar-store.mjs';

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
