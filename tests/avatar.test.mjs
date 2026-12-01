import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

// Stockage du navigateur simulé (le studio garde le choix sous synapse-avatar-<id>).
const store = new Map();
let failWrites = false;
globalThis.localStorage = {
  getItem: key => (store.has(key) ? store.get(key) : null),
  setItem: (key, value) => { if (failWrites) throw new Error('QuotaExceededError'); store.set(key, String(value)); },
  removeItem: key => { store.delete(key); },
};
const { AVATAR_OPTIONS, AVATAR_LOOKS, AVATAR_VERSION, avatarSvg, defaultAvatar, loadAvatar, normalizeAvatar, saveAvatar } = await import('../avatar.js');
const { render, OPTIONS, PALETTES } = await import('../avatar-art.js');

beforeEach(() => { store.clear(); failWrites = false; });

test('avatar par défaut : stable pour un matricule, différent d’un matricule à l’autre, sobre', () => {
  assert.deepEqual(defaultAvatar('1034'), defaultAvatar('1034'));
  const ids = ['1001', '1002', '1003', '1004', '1005', '1034', '1035'];
  assert.ok(new Set(ids.map(id => JSON.stringify(defaultAvatar(id)))).size >= 6);
  for (const id of ids) {
    const a = defaultAvatar(id);
    assert.equal(a.v, AVATAR_VERSION);
    assert.ok(PALETTES.skin.slice(0, 14).includes(a.skin), 'carnation naturelle');
    assert.equal(a.hat, 'aucun');
    assert.equal(a.pet, 'aucun');
  }
});

test('le catalogue étendu conserve les choix par défaut issus du catalogue d’origine', () => {
  const expected = {
    '1001': ['carre', '#7C5B2F', '#61ADD7', '#507747', '#B08A22'],
    '1034': ['ondule', '#777D8B', '#F4C542', '#252D3B', '#FF8A5B'],
    'portrait-maquette-49': ['ras', '#3A2417', '#252D3B', '#F3F0EA', '#FF8A5B'],
  };
  for (const [id, choices] of Object.entries(expected)) {
    const { hair, eyeColor, topColor, hatColor, neckColor } = defaultAvatar(id);
    assert.deepEqual([hair, eyeColor, topColor, hatColor, neckColor], choices, id);
  }
});

test('ancien format converti à la lecture, sans réécriture du stockage', () => {
  const legacy = { fond: '#E1E9F8', teint: '#8E5737', cheveux: 'mi-long', couleurCheveux: '#B84E30', lunettes: 'carrees', barbe: 'moustache', tenue: '#2F7A70', col: 'chemise', accessoire: 'casque' };
  store.set('synapse-avatar-1034', JSON.stringify(legacy));
  const a = loadAvatar('1034');
  assert.equal(a.v, AVATAR_VERSION);
  assert.equal(a.bg, '#E1E9F8');
  assert.equal(a.skin, '#8E5737');
  assert.equal(a.hair, 'carre');
  assert.equal(a.hairColor, '#B84E30');
  assert.equal(a.glasses, 'carrees');
  assert.equal(a.beard, 'moustache');
  assert.equal(a.top, 'chemise');
  assert.equal(a.topColor, '#2F7A70');
  assert.equal(a.hat, 'casque');
  assert.deepEqual(JSON.parse(store.get('synapse-avatar-1034')), legacy);
});

test('valeurs inconnues ou dangereuses remplacées par le défaut du profil', () => {
  const a = normalizeAvatar({ v: AVATAR_VERSION, skin: 'red" onload="alert(1)', hair: '<script>', pet: 'dragon', lips: 'javascript:', bg: '#FAEDCF' }, '1034');
  const d = defaultAvatar('1034');
  assert.equal(a.skin, d.skin);
  assert.equal(a.hair, d.hair);
  assert.equal(a.pet, d.pet);
  assert.equal(a.lips, d.lips);
  assert.equal(a.bg, '#FAEDCF');
  const svg = avatarSvg({ v: AVATAR_VERSION, skin: '"/><script>alert(1)</script>' }, { title: 'Avatar de <b>Laura</b>' });
  assert.ok(!svg.includes('<script'));
  assert.ok(!svg.includes('<b>'));
  assert.equal(normalizeAvatar(null, '1034').skin, d.skin);
});

test('enregistrement : relu à l’identique, défaut non stocké, échec signalé', () => {
  const look = { ...AVATAR_LOOKS[2] };
  assert.equal(saveAvatar('1034', look), true);
  assert.deepEqual(loadAvatar('1034'), normalizeAvatar(look, '1034'));
  assert.equal(saveAvatar('1034', defaultAvatar('1034')), true);
  assert.equal(store.has('synapse-avatar-1034'), false);
  failWrites = true;
  assert.equal(saveAvatar('1034', look), false);
});

test('rendu : nom accessible si un titre est donné, décoratif sinon', () => {
  const labelled = avatarSvg(defaultAvatar('1034'), { size: 88, title: 'Mon avatar' });
  assert.match(labelled, /role="img" aria-label="Mon avatar"/);
  assert.match(labelled, /width="88"/);
  assert.match(avatarSvg(defaultAvatar('1034'), { size: 36 }), /aria-hidden="true"/);
});

test('catalogue : chaque option et chaque look se dessinent', () => {
  for (const [field, values] of Object.entries(OPTIONS)) {
    for (const value of values) {
      const svg = render(normalizeAvatar({ ...defaultAvatar('1'), [field]: value }), { size: 40 });
      assert.match(svg, /^<svg [^>]*viewBox="0 0 200 200"/, `${field} ${value}`);
      assert.ok(!svg.includes('undefined') && !svg.includes('NaN'), `${field} ${value}`);
    }
  }
  assert.equal(AVATAR_LOOKS.length, 20);
  for (const look of AVATAR_LOOKS) assert.deepEqual(normalizeAvatar(look), look);
  assert.ok(AVATAR_OPTIONS.hair.length >= 24 && AVATAR_OPTIONS.palettes.skin.length >= 21);
});
