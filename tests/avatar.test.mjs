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
const { AVATAR_OPTIONS, AVATAR_LOOKS, AVATAR_VERSION, avatarSvg, defaultAvatar, loadAvatar, normalizeAvatar, rememberSharedAvatars, saveAvatar, saveSharedAvatar } = await import('../avatar.js');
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

test('enregistrement partagé : la réponse serveur confirme les deux choix visuels avant de les mettre en mémoire', async t => {
  const id = 'shared-confirmation';
  const [look] = AVATAR_LOOKS;
  const updatedAt = '2026-11-30T12:15:00.000Z';
  const publish = t.mock.method(globalThis, 'fetch', async (_url, { body }) => {
    assert.deepEqual(JSON.parse(body), { config: look });
    return new Response(null, { status: 503 });
  });
  await assert.rejects(saveSharedAvatar(id, look));
  assert.deepEqual(loadAvatar(id), defaultAvatar(id));
  assert.equal(store.has(`synapse-avatar-${id}`), false);

  publish.mock.mockImplementation(async url => {
    assert.equal(url, '/api/core/avatar');
    return Response.json({ ok: true, updatedAt });
  });
  assert.deepEqual(await saveSharedAvatar(id, look), look);
  const reopened = await import('../avatar.js?reopened');
  assert.deepEqual(reopened.loadAvatar(id), look);
  store.clear();
  reopened.rememberSharedAvatars({ [id]: { ...look, updatedAt } });
  assert.deepEqual(reopened.loadAvatar(id), look);
  assert.equal(look.pet, 'renard');
  assert.equal(look.bgPattern, 'foret');
});

test('retour partagé au défaut : une copie locale ancienne et une réponse périmée ne ressuscitent pas le look', async () => {
  const id = 'shared-reset';
  const look = AVATAR_LOOKS[1];
  const old = { ...look, updatedAt: '2026-11-30T12:00:00.000Z' };
  store.set(`synapse-avatar-${id}`, JSON.stringify(old));
  rememberSharedAvatars({ [id]: old });
  await saveSharedAvatar(id, defaultAvatar(id), async config => {
    assert.equal(config, null);
    return { ok: true, updatedAt: '2026-11-30T12:01:00.000Z' };
  });
  assert.equal(store.has(`synapse-avatar-${id}`), false);
  store.set(`synapse-avatar-${id}`, JSON.stringify(old));
  rememberSharedAvatars({ [id]: old });
  assert.deepEqual(loadAvatar(id), defaultAvatar(id));
});

test('une confirmation serveur suffit si le stockage du navigateur est bloqué', async () => {
  const id = 'shared-no-local';
  const look = AVATAR_LOOKS[2];
  failWrites = true;
  assert.deepEqual(await saveSharedAvatar(id, look, async () => ({ ok: true, updatedAt: '2026-11-30T12:00:00.000Z' })), look);
  assert.deepEqual(loadAvatar(id), look);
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
  assert.equal(AVATAR_LOOKS.length, 34);
  for (const look of AVATAR_LOOKS) assert.deepEqual(normalizeAvatar(look), look);
  assert.ok(AVATAR_OPTIONS.hair.length >= 24 && AVATAR_OPTIONS.palettes.skin.length >= 21);
});

test('lot « fun » : options et looks ajoutés, jamais choisis pour un avatar par défaut', async () => {
  const { funOptions } = await import('../assets/avatar-options/fun.js');
  assert.equal(funOptions.length, 13);
  for (const { id, slot } of funOptions) {
    assert.ok(OPTIONS[slot].includes(id), `${slot} : ${id}`);
    const svg = avatarSvg(normalizeAvatar({ ...defaultAvatar('1034'), v: AVATAR_VERSION, [slot]: id }, '1034'));
    assert.ok(svg.startsWith('<svg') && !svg.includes('undefined') && !svg.includes('NaN'), id);
  }
  const ids = new Set(funOptions.map(o => o.id));
  for (let i = 1000; i < 1300; i++) {
    const a = defaultAvatar(String(i));
    for (const field of ['hat', 'glasses', 'neck', 'top', 'pet', 'bgPattern']) assert.ok(!ids.has(a[field]), `${i} ${field}`);
  }
  const lots = AVATAR_LOOKS.slice(23, 27).map(l => [l.hat, l.pet, l.neck, l.bgPattern]);
  assert.deepEqual(lots[0], ['bonnet-pere-noel', 'bonhomme-de-neige', 'aucun', 'flocons']);
  assert.equal(AVATAR_LOOKS[25].neck, 'badge-synapse');
});

test('lot « culte et bureau » : options ajoutées, looks nommés, looks de saison en tête en décembre seulement', async () => {
  const { culteOptions } = await import('../assets/avatar-options/culte.js');
  const { lookOrder } = await import('../avatar.js');
  assert.equal(culteOptions.length, 16);
  for (const { id, slot } of culteOptions) {
    assert.ok(OPTIONS[slot].includes(id), `${slot} : ${id}`);
    const svg = avatarSvg(normalizeAvatar({ ...defaultAvatar('1034'), v: AVATAR_VERSION, [slot]: id }, '1034'));
    assert.ok(!svg.includes('undefined') && !svg.includes('NaN'), id);
  }
  const ids = new Set(culteOptions.map(o => o.id));
  for (let i = 1000; i < 1300; i++) for (const field of ['hat', 'glasses', 'neck', 'top', 'pet', 'bgPattern']) assert.ok(!ids.has(defaultAvatar(String(i))[field]));
  assert.deepEqual(lookOrder(AVATAR_LOOKS.length, new Date(2026, 11, 1)).slice(0, 3), [23, 26, 0]);
  assert.deepEqual(lookOrder(AVATAR_LOOKS.length, new Date(2026, 5, 1)), AVATAR_LOOKS.map((_, i) => i));
  assert.equal(new Set(lookOrder(AVATAR_LOOKS.length)).size, AVATAR_LOOKS.length);
});
