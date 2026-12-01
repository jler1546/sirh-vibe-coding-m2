// Avatars personnalisables (Mon espace) : personnage en buste au dessin naïf (avatar-art.js),
// composé dans le studio avec uniquement des choix graphiques. Chaque profil a un avatar par défaut,
// différent et stable (calculé depuis son matricule) ; la personne peut le modifier dans le studio.
// Les choix partagés sont confirmés par le serveur. Le navigateur conserve un cache v2
// sous synapse-avatar-<id> et sert de mémoire en mode local.
import { render, OPTIONS, PALETTES, DEFAULT, STARTER_OPTIONS, lum, naturalLip } from './avatar-art.js';
import { tr, escapeHtml } from './ui-kit.js';

export const AVATAR_VERSION = 2;
export const AVATAR_OPTIONS = { ...OPTIONS, palettes: PALETTES };

const KEY = id => `synapse-avatar-${id}`;
const HEX = /^#[0-9a-f]{6}$/i;
const CHOICES = ['face', 'cheeks', 'eyes', 'brows', 'nose', 'mouth', 'hair', 'beard', 'top', 'pattern', 'glasses', 'hat', 'earrings', 'neck', 'pet', 'bgPattern'];
const COLORS = ['skin', 'eyeColor', 'hairColor', 'topColor', 'frame', 'hatColor', 'neckColor', 'bg'];
const NONE = new Set(['aucun', 'aucune', 'uni']);
const hash = text => [...String(text)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
function seeded(seed) {
  let t = seed >>> 0;
  return () => { t += 0x6D2B79F5; let r = Math.imul(t ^ t >>> 15, 1 | t); r ^= r + Math.imul(r ^ r >>> 7, 61 | r); return ((r ^ r >>> 14) >>> 0) / 4294967296; };
}

// Avatar par défaut : sobre (carnations et couleurs de cheveux naturelles, pas de chapeau ni de compagnon).
export function defaultAvatar(id) {
  const rnd = seeded(hash(id));
  const pick = list => list[Math.floor(rnd() * list.length)];
  const chance = p => rnd() < p;
  return {
    v: AVATAR_VERSION, ...DEFAULT,
    skin: pick(PALETTES.skin.slice(0, 14)), face: pick(OPTIONS.face), cheeks: pick(['aucun', 'rose', 'rose', 'taches', 'rosetaches', 'grain']),
    eyes: pick(['rond', 'rond', 'point', 'amande', 'grand', 'cils']), eyeColor: pick(STARTER_OPTIONS.eyes), brows: pick(['naturels', 'naturels', 'epais', 'fins', 'arques']),
    nose: pick(OPTIONS.nose), mouth: pick(['sourire', 'sourire', 'sourire', 'malin', 'dents', 'chat']), lips: '',
    hair: pick(STARTER_OPTIONS.hair.filter(h => h !== 'crete' && h !== 'pointes')), hairColor: pick(PALETTES.hair.slice(0, 13)),
    beard: chance(0.2) ? pick(['ombre', 'moustache', 'bouc', 'courte', 'collier']) : 'aucune',
    top: pick(['tshirt', 'colv', 'sweat', 'colroule', 'chemise', 'blazer', 'teddy', 'claudine']), topColor: pick(STARTER_OPTIONS.cloth), pattern: chance(0.15) ? pick(['rayures', 'pois']) : 'uni',
    glasses: chance(0.3) ? pick(['rondes', 'carrees', 'chat', 'demilune']) : 'aucune', frame: pick(PALETTES.frame.slice(0, 5)),
    hat: 'aucun', hatColor: pick(STARTER_OPTIONS.cloth), earrings: chance(0.3) ? pick(['puces', 'creoles', 'perles']) : 'aucun', neck: 'aucun', neckColor: pick(STARTER_OPTIONS.cloth),
    pet: 'aucun', bg: pick(PALETTES.bg.slice(0, 10)), bgPattern: 'uni',
  };
}

// Ancien studio (fond, teint, cheveux, couleurCheveux, lunettes, barbe, tenue, col, accessoire).
const LEGACY_HAIR = { court: 'court', 'mi-long': 'carre', long: 'long', chignon: 'chignon', boucles: 'boucles', rase: 'ras' };
function migrateLegacy(old) {
  return {
    bg: old.fond, skin: old.teint, hair: LEGACY_HAIR[old.cheveux], hairColor: old.couleurCheveux,
    glasses: { rondes: 'rondes', carrees: 'carrees' }[old.lunettes] || 'aucune',
    beard: { courte: 'courte', moustache: 'moustache' }[old.barbe] || 'aucune',
    topColor: old.tenue, top: { veste: 'colv', pull: 'tshirt', chemise: 'chemise' }[old.col],
    earrings: old.accessoire === 'boucles' ? 'puces' : 'aucun',
    hat: old.accessoire === 'casque' ? 'casque' : 'aucun', hatColor: old.accessoire === 'casque' ? '#252D3B' : undefined,
  };
}

// Objet complet et sûr avant tout rendu : options connues, couleurs hexadécimales, sinon valeur par défaut du profil.
export function normalizeAvatar(raw, id = '') {
  const out = defaultAvatar(id);
  if (!raw || typeof raw !== 'object') return out;
  const source = raw.v === AVATAR_VERSION ? raw : migrateLegacy(raw);
  for (const field of CHOICES) if (OPTIONS[field].includes(source[field])) out[field] = source[field];
  for (const field of COLORS) if (HEX.test(source[field] ?? '')) out[field] = source[field].toUpperCase();
  if (source.lips === '' || HEX.test(source.lips ?? '')) out.lips = source.lips ? source.lips.toUpperCase() : '';
  return out;
}

// Avatars partagés (serveur) : reçus avec le contexte de chaque page (renderNavigation) ; le plus récent
// l'emporte entre ce navigateur et le serveur. Sans serveur (démo en ligne), l'avatar reste sur cet appareil.
const shared = new Map();
const TIME_KEY = id => `${KEY(id)}-at`;
export function rememberSharedAvatars(map) {
  if (!map || typeof map !== 'object') return;
  for (const [id, config] of Object.entries(map)) {
    if (config && typeof config === 'object' && String(config.updatedAt || '') >= String(shared.get(id)?.updatedAt || '')) shared.set(id, config);
  }
}
const localAvatar = id => {
  try {
    const config = JSON.parse(localStorage.getItem(KEY(id)) || 'null');
    const at = config?.updatedAt || localStorage.getItem(TIME_KEY(id)) || '';
    return config || at ? { config, at } : null;
  } catch { return null; }
};
export function loadAvatar(id) {
  const local = localAvatar(id);
  const remote = shared.get(String(id));
  const pick = remote && (!local || !local.at || String(remote.updatedAt || '') >= local.at) ? remote : local?.config;
  return pick && !pick.reset ? normalizeAvatar(pick, id) : defaultAvatar(id);
}
async function publishAvatar(config) {
  const res = await fetch('/api/core/avatar', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ config }),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error('Avatar save failed');
  return res.json();
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function cacheAvatar(id, config, updatedAt) {
  if (config) localStorage.setItem(KEY(id), JSON.stringify({ ...config, updatedAt }));
  else {
    localStorage.setItem(TIME_KEY(id), updatedAt);
    localStorage.removeItem(KEY(id));
  }
}
// Écriture sur cet appareil, notamment en mode démo.
export function saveAvatar(id, config) {
  try {
    const value = normalizeAvatar(config, id);
    cacheAvatar(id, same(value, defaultAvatar(id)) ? null : value, new Date().toISOString());
    return true;
  } catch { return false; }
}
export function resetAvatar(id) { saveAvatar(id, defaultAvatar(id)); }

export async function saveSharedAvatar(id, config, publish = publishAvatar) {
  const value = normalizeAvatar(config, id);
  const choice = same(value, defaultAvatar(id)) ? null : value;
  const result = await publish(choice);
  if (!result?.ok || !Number.isFinite(Date.parse(result.updatedAt))) throw new Error('Avatar save was not confirmed');
  const { updatedAt } = result;
  rememberSharedAvatars({ [id]: choice ? { ...choice, updatedAt } : { reset: true, updatedAt } });
  try { cacheAvatar(id, choice, updatedAt); } catch { /* Le serveur a déjà confirmé. */ }
  return value;
}

export function avatarSvg(config, { size = 80, title = '' } = {}) {
  return render(normalizeAvatar(config), { size, round: true, label: title });
}

/* ---------- Studio ---------- */
const ICONS = {
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  check: '<path d="M5 12.5 9.5 17 19 7.5"/>',
  alert: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.3v.1"/>',
  none: '<circle cx="12" cy="12" r="8.5"/><path d="M6 18 18 6"/>',
  dice: '<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><circle cx="8.5" cy="8.5" r="1.3" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle cx="15.5" cy="8.5" r="1.3" fill="currentColor"/><circle cx="8.5" cy="15.5" r="1.3" fill="currentColor"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  redo: '<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
  compare: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M12 5v14M6 14l2-3 2 3m4 0 2-3 2 3"/>',
  reset: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4.5v4h-4"/>',
  looks: '<path d="M12 3.5 13.8 9l5.7 1.5-5.7 1.5L12 17.5 10.2 12l-5.7-1.5L10.2 9z"/><path d="M18.5 16.5v4m-2-2h4"/>',
  face: '<circle cx="12" cy="12" r="9"/><path d="M9 10v.1M15 10v.1M8.5 14.5a4.5 4.5 0 0 0 7 0"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3"/>',
  mouth: '<path d="M3.5 11.5c2.5-2.5 5.5-2.8 8.5-.8 3-2 6-1.7 8.5.8-2.3 4.4-5.6 6-8.5 6s-6.2-1.6-8.5-6Z"/><path d="M3.5 11.5h17"/>',
  hair: '<circle cx="7" cy="17.5" r="3"/><circle cx="17" cy="17.5" r="3"/><path d="M9.2 15.5 19 4M14.8 15.5 5 4"/>',
  beard: '<path d="M2.5 11.5c2 2.6 5 2.6 7.2-.4.9-1.2 3.7-1.2 4.6 0 2.2 3 5.2 3 7.2.4-.6 4.3-4.6 5.6-7.6 3.2-1.1-.9-2.7-.9-3.8 0-3 2.4-7 1.1-7.6-3.2Z"/>',
  shirt: '<path d="M8.5 3.5 4 6 2.5 10.5l3.5 1.5v8.5h12V12l3.5-1.5L20 6l-4.5-2.5a3.5 3.5 0 0 1-7 0Z"/>',
  glasses: '<circle cx="6.5" cy="13.5" r="3.8"/><circle cx="17.5" cy="13.5" r="3.8"/><path d="M10.3 13.2c1.2-1 2.2-1 3.4 0M2.7 13 2 9.5M21.3 13l.7-3.5"/>',
  hat: '<path d="M5 16.5a7 7 0 0 1 14 0Z"/><path d="M3.5 16.5h17v3h-17z"/><circle cx="12" cy="6" r="1.7"/>',
  gem: '<path d="M6.5 4h11l3.5 5-9 11L3 9z"/><path d="M3 9h18M9.5 4 8 9l4 11 4-11-1.5-5"/>',
  paw: '<circle cx="7" cy="9" r="2"/><circle cx="12" cy="6.5" r="2"/><circle cx="17" cy="9" r="2"/><path d="M12 11.5c-3.5 0-6 3.5-6 6 0 1.7 1.3 2.5 2.8 2.5 1.2 0 2-.6 3.2-.6s2 .6 3.2.6c1.5 0 2.8-.8 2.8-2.5 0-2.5-2.5-6-6-6Z"/>',
  image: '<rect x="3" y="4.5" width="18" height="15" rx="3"/><circle cx="9" cy="10" r="1.8"/><path d="m3.5 17 5.5-4.5 4 3.5 3-2.5 4.5 3.5"/>',
};
const ico = name => `<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICONS[name]}</svg>`;

// Cadrage des vignettes : zoom sur la partie concernée (grille 200 × 200).
const CROP = { head: '42 30 116 116', cheeks: '58 68 84 84', eyes: '62 66 76 76', mouth: '72 88 56 56', hair: '14 4 172 172', beard: '50 64 100 100', top: '30 64 140 140', hat: '14 -6 172 172', ears: '44 64 112 112', neck: '50 104 100 100', pet: '104 112 88 88', full: '0 0 200 200' };
const CATS = () => [
  { id: 'looks', icon: 'looks', label: tr('Looks', 'Looks') },
  { id: 'visage', icon: 'face', label: tr('Visage', 'Face'), sections: [{ palette: 'skin', field: 'skin' }, { grid: 'face', crop: 'head' }, { grid: 'cheeks', crop: 'cheeks' }] },
  { id: 'yeux', icon: 'eye', label: tr('Yeux', 'Eyes'), sections: [{ grid: 'eyes', crop: 'eyes', clean: { glasses: 'aucune' } }, { palette: 'eyes', field: 'eyeColor' }, { grid: 'brows', crop: 'eyes', clean: { glasses: 'aucune' } }] },
  { id: 'bouche', icon: 'mouth', label: tr('Bouche et nez', 'Mouth and nose'), sections: [{ grid: 'mouth', crop: 'mouth' }, { palette: 'lips', field: 'lips' }, { grid: 'nose', crop: 'mouth' }] },
  { id: 'cheveux', icon: 'hair', label: tr('Cheveux', 'Hair'), sections: [{ palette: 'hair', field: 'hairColor' }, { grid: 'hair', crop: 'hair', clean: { hat: 'aucun', pet: 'aucun' } }] },
  { id: 'barbe', icon: 'beard', label: tr('Barbe', 'Beard'), sections: [{ grid: 'beard', crop: 'beard' }, { palette: 'hair', field: 'hairColor' }] },
  { id: 'haut', icon: 'shirt', label: tr('Haut', 'Top'), sections: [{ palette: 'cloth', field: 'topColor' }, { grid: 'top', crop: 'top', clean: { pet: 'aucun', neck: 'aucun' } }, { grid: 'pattern', crop: 'top', clean: { pet: 'aucun' } }] },
  { id: 'lunettes', icon: 'glasses', label: tr('Lunettes', 'Glasses'), sections: [{ grid: 'glasses', crop: 'eyes' }, { palette: 'frame', field: 'frame' }] },
  { id: 'chapeaux', icon: 'hat', label: tr('Chapeaux', 'Hats'), sections: [{ grid: 'hat', crop: 'hat' }, { palette: 'cloth', field: 'hatColor' }] },
  { id: 'bijoux', icon: 'gem', label: tr('Bijoux et cou', 'Jewellery and neck'), sections: [{ grid: 'earrings', crop: 'ears', clean: { hat: 'aucun' } }, { grid: 'neck', crop: 'neck', clean: { pet: 'aucun' } }, { palette: 'cloth', field: 'neckColor' }] },
  { id: 'compagnon', icon: 'paw', label: tr('Compagnon', 'Companion'), sections: [{ grid: 'pet', crop: 'pet' }] },
  { id: 'fond', icon: 'image', label: tr('Fond', 'Background'), sections: [{ palette: 'bg', field: 'bg' }, { grid: 'bgPattern', crop: 'full' }] },
];

// Looks prêts à retoucher : uniquement visuels, sans nom affiché.
const LOOK_BASE = { v: AVATAR_VERSION, ...DEFAULT, hair: 'court', cheeks: 'rose', glasses: 'aucune', hat: 'aucun', earrings: 'aucun', neck: 'aucun', pet: 'aucun', pattern: 'uni', beard: 'aucune', lips: '', eyes: 'rond', mouth: 'sourire', bgPattern: 'uni' };
const LOOK_NAMES = [['Sous les sapins', 'Among the pines'], ['Nuit des étoiles', 'Starry night'], ['Lueur boréale', 'Northern glow']];
// Noms des looks ajoutés (rang dans AVATAR_LOOKS) et mois où ils passent en tête (0 = janvier).
const EXTRA_LOOK_NAMES = {
  23: ['Fêtes', 'Holidays'], 24: ['Café du lundi', 'Monday coffee'], 25: ['Badge Synapse', 'Synapse badge'], 26: ['Réveillon', 'New Year’s Eve'],
  27: ['Jeune sorcier', 'Young wizard'], 28: ['Chevalier des étoiles', 'Star knight'], 29: ['Agent', 'Agent'], 30: ['Aventurier', 'Adventurer'],
  31: ['Visiteur', 'Visitor'], 32: ['Parc préhistorique', 'Prehistoric park'], 33: ['Bureau zen', 'Zen desk'],
};
const LOOK_SEASONS = { 23: [10, 11, 0], 26: [11, 0] };
// Looks de saison en tête, les autres dans leur ordre habituel.
export function lookOrder(count, date = new Date()) {
  const month = date.getMonth();
  const all = Array.from({ length: count }, (_, i) => i);
  const seasonal = all.filter(i => LOOK_SEASONS[i]?.includes(month));
  return [...seasonal, ...all.filter(i => !seasonal.includes(i))];
}
const OPTION_NAMES = {
  pet: { renard: ['Renard', 'Fox'], chouette: ['Chouette', 'Owl'], luciole: ['Luciole', 'Firefly'] },
  bgPattern: { foret: ['Forêt', 'Forest'], constellations: ['Constellations', 'Constellations'], aurore: ['Aurore', 'Aurora'] },
};
export const AVATAR_LOOKS = [
  { skin: '#DDA078', hair: 'boucles', hairColor: '#713D29', top: 'salopette', topColor: '#507747', cheeks: 'taches', pet: 'renard', bg: '#DCEACF', bgPattern: 'foret' },
  { skin: '#573020', hair: 'locks', hairColor: '#2D211E', glasses: 'rondes', frame: '#E0B04B', top: 'colroule', topColor: '#36579A', pet: 'chouette', bg: '#252D3B', bgPattern: 'constellations' },
  { skin: '#C8B5F0', hair: 'pixie', hairColor: '#F4E6C6', eyes: 'etoile', top: 'espace', topColor: '#2F7A70', earrings: 'etoiles', pet: 'luciole', bg: '#7653A2', bgPattern: 'aurore' },
  { skin: '#F2C3A2', hair: 'ondule', hairColor: '#D8773D', eyes: 'grand', eyeColor: '#3E7E5C', cheeks: 'rosetaches', top: 'salopette', topColor: '#36579A', pet: 'chat', bg: '#DAECF4', bgPattern: 'nuages' },
  { skin: '#573020', hair: 'afro', hairColor: '#17141A', eyes: 'amande', mouth: 'rire', top: 'teddy', topColor: '#B84E30', earrings: 'creoles', bg: '#F4C542', bgPattern: 'rayons' },
  { skin: '#9FD7EE', hair: 'pointes', hairColor: '#EC5A9E', eyes: 'etoile', eyeColor: '#7D4FB8', glasses: 'visiere', top: 'espace', topColor: '#7653A2', pet: 'robot', bg: '#252D3B', bgPattern: 'etoiles' },
  { skin: '#E9B08B', hair: 'court', hairColor: '#47301F', beard: 'courte', brows: 'epais', hat: 'bonnet', hatColor: '#E37667', top: 'doudoune', topColor: '#2F7A70', bg: '#E1E9F8', bgPattern: 'pois' },
  { skin: '#93573A', hat: 'hijab', hatColor: '#853F59', eyes: 'cils', lips: '#C3312F', top: 'kimono', topColor: '#E4D1A5', bg: '#F8E0EB', bgPattern: 'coeurs' },
  { skin: '#FDE6D8', hair: 'frange', hairColor: '#17141A', eyes: 'point', mouth: 'chat', top: 'claudine', topColor: '#D36497', earrings: 'perles', bg: '#F8E2D8', bgPattern: 'damier' },
  { skin: '#6A3B27', hair: 'locks', hairColor: '#2D211E', beard: 'bouc', glasses: 'soleil', top: 'chemise', topColor: '#F4C542', pattern: 'fleurs', neck: 'chaine', bg: '#61ADD7', bgPattern: 'vagues' },
  { skin: '#DDA078', hair: 'crete', hairColor: '#2DB6A3', eyes: 'amande', brows: 'determines', mouth: 'malin', top: 'teddy', topColor: '#252D3B', earrings: 'multiples', neck: 'ras', bg: '#FF8A5B', bgPattern: 'confettis' },
  { skin: '#C8B5F0', hair: 'macarons', hairColor: '#9A5BE3', eyes: 'grand', eyeColor: '#D08A2A', cheeks: 'etoiles', mouth: 'langue', top: 'sweat', topColor: '#F4C542', pet: 'axolotl', bg: '#EBE1F6', bgPattern: 'etoiles' },
  { skin: '#BC7A52', hair: 'tresses', hairColor: '#17141A', top: 'blazer', topColor: '#36579A', glasses: 'chat', frame: '#E25B7A', earrings: 'creoles', lips: '#8E2D55', bg: '#F5EEE6', bgPattern: 'anneau' },
  { skin: '#F8D5C0', hair: 'chauve', hairColor: '#ECEAEE', beard: 'longue', brows: 'epais', glasses: 'demilune', frame: '#E0B04B', top: 'colroule', topColor: '#853F59', hat: 'sorcier', hatColor: '#7653A2', bg: '#252D3B', bgPattern: 'etoiles' },
  { skin: '#A86844', hair: 'queue', hairColor: '#8D5A34', hat: 'casquette', hatColor: '#E37667', top: 'tshirt', topColor: '#F3F0EA', pattern: 'rayures', pet: 'chien', bg: '#DCEACF', bgPattern: 'pois' },
  { skin: '#E9B08B', hair: 'rideau', hairColor: '#ECCD8E', eyes: 'endormi', hat: 'fleurs', top: 'debardeur', topColor: '#E37667', neck: 'pendentif', bg: '#FAEDCF', bgPattern: 'rayons' },
  { skin: '#45261B', hair: 'deuxchignons', hairColor: '#17141A', eyes: 'clin', mouth: 'dents', top: 'heros', topColor: '#36579A', earrings: 'etoiles', bg: '#E08A6D', bgPattern: 'rayons' },
  { skin: '#A9E3BF', hair: 'houppe', hairColor: '#2D211E', eyes: 'chat', mouth: 'malin', top: 'blazer', topColor: '#252D3B', neck: 'noeudpap', neckColor: '#C3312F', hat: 'couronne', bg: '#7653A2', bgPattern: 'damier' },
  { skin: '#CD8C63', hair: 'plaquees', hairColor: '#17141A', beard: 'moustache', glasses: 'aviateur', frame: '#E0B04B', top: 'teddy', topColor: '#507747', hat: 'casque', hatColor: '#252D3B', bg: '#F0D3C7', bgPattern: 'vagues' },
  { skin: '#F2C3A2', hair: 'pixie', hairColor: '#F4E6C6', eyes: 'grand', eyeColor: '#71A6DA', hat: 'oreilles', hatColor: '#252D3B', top: 'sweat', topColor: '#D36497', pet: 'lapin', bg: '#F8E0EB', bgPattern: 'coeurs' },
  { skin: '#7E482F', hair: 'mulet', hairColor: '#A8432B', beard: 'guidon', glasses: 'etoiles', frame: '#E0B04B', top: 'chemise', topColor: '#FF8A5B', pattern: 'fleurs', bg: '#2F7A70', bgPattern: 'confettis' },
  { skin: '#F3D67C', hair: 'carre', hairColor: '#3D7CE0', eyes: 'grand', eyeColor: '#3A6DA8', mouth: 'oh', top: 'colv', topColor: '#1FA3A3', pattern: 'eclairs', earrings: 'gouttes', bg: '#DAECF4', bgPattern: 'rayures' },
  { skin: '#BC7A52', hair: 'boucles', hairColor: '#47301F', hat: 'pousse', top: 'salopette', topColor: '#8FAD49', pet: 'grenouille', bg: '#E2F0ED', bgPattern: 'nuages' },
  // Lot « fun » : fêtes de fin d'année, café du lundi, badge Synapse 360, réveillon.
  { skin: '#F2C3A2', hair: 'ondule', hairColor: '#8D5A34', mouth: 'rire', cheeks: 'rose', hat: 'bonnet-pere-noel', hatColor: '#C3312F', top: 'pull-de-noel', topColor: '#2F7A70', pet: 'bonhomme-de-neige', bg: '#DAECF4', bgPattern: 'flocons' },
  { skin: '#93573A', hair: 'afro', hairColor: '#17141A', eyes: 'endormi', hat: 'casque-oreilles-chat', hatColor: '#7653A2', top: 'sweat', topColor: '#E4D1A5', pet: 'mug-cafe', bg: '#FAEDCF', bgPattern: 'post-its' },
  { skin: '#E9B08B', hair: 'carre', hairColor: '#2D211E', glasses: 'rondes', frame: '#2B2433', top: 'blazer', topColor: '#252D3B', neck: 'badge-synapse', bg: '#E1E9F8', bgPattern: 'orbites-synapse' },
  { skin: '#6A3B27', hair: 'tresses', hairColor: '#17141A', glasses: 'lunettes-2027', frame: '#E0B04B', hat: 'bois-de-renne', hatColor: '#853F59', top: 'colv', topColor: '#853F59', neck: 'guirlande-lumineuse', pet: 'pingouin', bg: '#252D3B', bgPattern: 'confettis' },
  // Lot « culte et bureau » : clins d'œil au cinéma (archétypes), compagnons de bureau, pins d'ancienneté.
  { skin: '#F8D5C0', hair: 'court', hairColor: '#17141A', glasses: 'lunettes-sorcier', frame: '#2B2433', top: 'colv', topColor: '#252D3B', neck: 'echarpe-rouge-or', pet: 'chouette', bg: '#252D3B', bgPattern: 'etoiles' },
  { skin: '#CD8C63', hair: 'queue', hairColor: '#47301F', top: 'bure-de-chevalier', topColor: '#8D5A34', pet: 'sabre-lumineux', bg: '#252D3B', bgPattern: 'hyperespace' },
  { skin: '#A86844', hair: 'plaquees', hairColor: '#17141A', glasses: 'soleil', frame: '#2B2433', mouth: 'neutre', top: 'blazer', topColor: '#252D3B', neck: 'cravate', neckColor: '#17141A', bg: '#0F2418', bgPattern: 'pluie-de-code' },
  { skin: '#E9B08B', hair: 'court', hairColor: '#6A4128', beard: 'ombre', hat: 'chapeau-aventurier', hatColor: '#8D5A34', top: 'chemise', topColor: '#E4D1A5', bg: '#FAEDCF', bgPattern: 'pellicule-cinema' },
  { skin: '#F2C3A2', hair: 'boucles', hairColor: '#A8432B', top: 'sweat', topColor: '#B84E30', pet: 'petit-extraterrestre', bg: '#252D3B', bgPattern: 'etoiles' },
  { skin: '#BC7A52', hair: 'queue', hairColor: '#2D211E', hat: 'bob', hatColor: '#E4D1A5', top: 'chemise', topColor: '#B08A22', pet: 'petit-dinosaure', bg: '#DCEACF', bgPattern: 'foret' },
  { skin: '#DDA078', hair: 'chignon', hairColor: '#47301F', glasses: 'rondes', frame: '#8B5A3A', top: 'colroule', topColor: '#2F7A70', neck: 'pin-5-ans', pet: 'plante-qui-pousse', bg: '#E2F0ED', bgPattern: 'post-its' },
].map(look => normalizeAvatar({ ...LOOK_BASE, ...look }));

// Composition au hasard, toujours valide.
function randomAvatar(rnd = Math.random) {
  const pick = list => list[Math.floor(rnd() * list.length)];
  const maybe = (list, p) => rnd() < p ? pick(list.filter(v => !NONE.has(v))) : list.find(v => NONE.has(v));
  return normalizeAvatar({
    v: AVATAR_VERSION,
    skin: rnd() < 0.85 ? pick(PALETTES.skin.slice(0, 14)) : pick(PALETTES.skin.slice(14)), face: pick(OPTIONS.face), cheeks: pick(OPTIONS.cheeks),
    eyes: pick(OPTIONS.eyes), eyeColor: pick(PALETTES.eyes), brows: pick(OPTIONS.brows.filter(v => v !== 'aucun')), nose: pick(OPTIONS.nose), mouth: pick(OPTIONS.mouth),
    lips: rnd() < 0.3 ? pick(PALETTES.lips.slice(1)) : '', hair: pick(OPTIONS.hair), hairColor: rnd() < 0.75 ? pick(PALETTES.hair.slice(0, 13)) : pick(PALETTES.hair.slice(13)),
    beard: maybe(OPTIONS.beard, 0.25), top: pick(OPTIONS.top), topColor: pick(PALETTES.cloth), pattern: maybe(OPTIONS.pattern, 0.35),
    glasses: maybe(OPTIONS.glasses, 0.35), frame: pick(PALETTES.frame), hat: maybe(OPTIONS.hat, 0.3), hatColor: pick(PALETTES.cloth),
    earrings: maybe(OPTIONS.earrings, 0.35), neck: maybe(OPTIONS.neck, 0.25), neckColor: pick(PALETTES.cloth), pet: maybe(OPTIONS.pet, 0.3),
    bg: pick(PALETTES.bg), bgPattern: maybe(OPTIONS.bgPattern, 0.6),
  });
}

// Studio : fenêtre de personnalisation. onSave reçoit la nouvelle configuration une fois enregistrée.
export function openAvatarStudio({ id, name = '', onSave, escape = escapeHtml, localOnly = false, publish = publishAvatar }) {
  document.getElementById('avatar-studio')?.remove();
  const opener = document.activeElement;
  let saved = loadAvatar(id);
  let draft = { ...saved };
  const history = [];
  const future = [];
  let cat = 'looks';
  let confirm = false;
  let comparing = false;
  let saving = false;
  let error = false;
  const dirty = () => !same(draft, saved);
  const change = next => {
    history.push(draft);
    if (history.length > 60) history.shift();
    future.length = 0;
    draft = next;
    error = false;
  };

  const dialog = document.createElement('dialog');
  dialog.id = 'avatar-studio';
  dialog.className = 'modal avatar-studio';
  dialog.setAttribute('aria-labelledby', 'avatar-studio-title');
  const box = document.createElement('div');
  box.className = 'modal-box';
  dialog.append(box);
  document.body.append(dialog);

  const tiles = (section, catLabel) => `<div class="avs-tiles" role="radiogroup" aria-label="${escape(catLabel)}">${OPTIONS[section.grid].map((value, i) => {
    const selected = draft[section.grid] === value;
    const showNone = NONE.has(value) && section.grid !== 'pattern' && section.grid !== 'bgPattern';
    const art = render({ ...draft, ...(section.clean || {}), [section.grid]: value }, { size: 88, view: CROP[section.crop] });
    const label = OPTION_NAMES[section.grid]?.[value];
    return `<button type="button" class="avs-tile" role="radio" aria-checked="${selected}" tabindex="${selected ? 0 : -1}" aria-label="${escape(label ? tr(...label) : `${catLabel} ${i + 1}`)}" data-field="${section.grid}" data-value="${escape(value)}" data-fk="${escape(section.grid + ':' + value)}">${art}${showNone ? `<span class="avs-none">${ico('none')}</span>` : ''}<span class="avs-check">${ico('check')}</span></button>`;
  }).join('')}</div>`;
  const swatches = section => `<div class="avs-swatches" role="radiogroup" aria-label="${escape(tr('Couleurs', 'Colours'))}">${PALETTES[section.palette].map((hex, i) => {
    const selected = draft[section.field] === hex;
    const shown = hex || naturalLip(draft.skin);
    return `<button type="button" class="avs-swatch${hex ? '' : ' is-natural'}" role="radio" aria-checked="${selected}" tabindex="${selected ? 0 : -1}" aria-label="${escape(hex ? `${tr('Couleur', 'Colour')} ${i + 1}` : tr('Naturelle', 'Natural'))}" data-field="${section.field}" data-value="${escape(hex)}" data-fk="${escape(section.field + ':' + hex)}" data-tone="${lum(shown) > 0.62 ? 'light' : 'dark'}" style="--swatch:${shown}">${ico('check')}</button>`;
  }).join('')}</div>`;
  const panel = cats => {
    const current = cats.find(c => c.id === cat);
    if (current.id === 'looks') {
      const selectedIndex = AVATAR_LOOKS.findIndex(look => same(look, draft));
      const looks = lookOrder(AVATAR_LOOKS.length).map(i => {
        const look = AVATAR_LOOKS[i];
        const named = LOOK_NAMES[i] || EXTRA_LOOK_NAMES[i];
        const season = LOOK_SEASONS[i]?.includes(new Date().getMonth()) ? ` · ${tr('de saison', 'seasonal')}` : '';
        const label = (named ? tr(...named) : `${tr('Look', 'Look')} ${i - LOOK_NAMES.length + 1}`) + season;
        return `<button type="button" class="avs-tile" role="radio" aria-checked="${i === selectedIndex}" tabindex="${i === (selectedIndex >= 0 ? selectedIndex : lookOrder(AVATAR_LOOKS.length)[0]) ? 0 : -1}" aria-label="${escape(label)}" data-look="${i}" data-fk="look:${i}">${render(look, { size: 104, round: true })}<span class="avs-check">${ico('check')}</span></button>`;
      });
      return `<h3 class="avs-title">${escape(current.label)}</h3><div class="avs-tiles is-looks" role="radiogroup" aria-label="${escape(current.label)}">${looks.join('')}</div>`;
    }
    return `<h3 class="avs-title">${escape(current.label)}</h3>` + current.sections.map(section => `<div class="avs-section">${section.grid ? tiles(section, current.label) : swatches(section)}</div>`).join('');
  };

  const refresh = ({ resetScroll = false } = {}) => {
    const scroll = box.querySelector('.avs-panel')?.scrollTop || 0;
    const focusKey = dialog.contains(document.activeElement) ? document.activeElement.dataset?.fk : null;
    const cats = CATS();
    box.innerHTML = `
      <header class="modal-header"><h2 id="avatar-studio-title" tabindex="-1">${tr('Mon avatar', 'My avatar')}</h2><button type="button" class="modal-close" data-action="close" data-fk="close" aria-label="${tr('Fermer', 'Close')}" ${saving ? 'disabled' : ''}>${ico('close')}</button></header>
      <div class="avs-body" ${saving ? 'inert' : ''}>
        <div class="avs-stage">
          <div class="avs-portraits${comparing ? ' is-comparing' : ''}">
            ${comparing ? `<figure class="avs-portrait avs-saved"><span class="avs-art">${render(saved, { size: 300, round: true })}</span><figcaption>${tr('Enregistré', 'Saved')}</figcaption></figure>` : ''}
            <figure class="avs-portrait"><span class="avs-art" ${comparing ? '' : `role="img" aria-label="${tr('Aperçu de votre avatar', 'Preview of your avatar')}"`}>${render(draft, { size: 300, round: true })}</span>${comparing ? `<figcaption>${tr('En cours', 'Draft')}</figcaption>` : '<span class="avs-floor" aria-hidden="true"></span>'}</figure>
          </div>
          <div class="avs-tools">
            <button type="button" class="avs-tool" data-action="undo" data-fk="undo" aria-label="${tr('Annuler le dernier choix', 'Undo last choice')}" title="${tr('Annuler le dernier choix', 'Undo last choice')}" ${history.length ? '' : 'disabled'}>${ico('undo')}</button>
            <button type="button" class="avs-tool" data-action="redo" data-fk="redo" aria-label="${tr('Rétablir le dernier choix', 'Redo last choice')}" title="${tr('Rétablir le dernier choix', 'Redo last choice')}" ${future.length ? '' : 'disabled'}>${ico('redo')}</button>
            <button type="button" class="avs-tool is-main" data-action="random" data-fk="random" aria-label="${tr('Au hasard', 'Random')}" title="${tr('Au hasard', 'Random')}">${ico('dice')}</button>
            <button type="button" class="avs-tool" data-action="reset" data-fk="reset" aria-label="${tr('Avatar par défaut', 'Default avatar')}" title="${tr('Avatar par défaut', 'Default avatar')}">${ico('reset')}</button>
            <button type="button" class="avs-tool" data-action="compare" data-fk="compare" aria-pressed="${comparing}" aria-label="${tr('Comparer avec l’avatar enregistré', 'Compare with saved avatar')}" title="${tr('Comparer avec l’avatar enregistré', 'Compare with saved avatar')}">${ico('compare')}</button>
          </div>
          ${name ? `<div class="avs-account" aria-label="${tr('Dans le bandeau', 'In the header')}"><strong>${escape(name)}</strong><span class="avs-mini">${render(draft, { size: 36, round: true })}</span></div>` : ''}
        </div>
        <div class="avs-rail" role="tablist" aria-orientation="vertical" aria-label="${tr('Rubriques du studio', 'Studio sections')}">${cats.map(c => `<button type="button" role="tab" id="avs-tab-${c.id}" aria-selected="${c.id === cat}" aria-controls="avs-panel" tabindex="${c.id === cat ? 0 : -1}" aria-label="${escape(c.label)}" title="${escape(c.label)}" data-cat="${c.id}" data-fk="cat:${c.id}">${ico(c.icon)}</button>`).join('')}</div>
        <div class="avs-panel" id="avs-panel" role="tabpanel" aria-labelledby="avs-tab-${cat}" tabindex="-1">${panel(cats)}</div>
      </div>
      ${error ? `<div class="form-banner is-error avs-error" role="alert">${ico('alert')}<div><strong>${tr('Impossible d’enregistrer votre avatar. Réessayez.', 'Your avatar could not be saved. Please try again.')}</strong></div></div>` : ''}
      <footer class="modal-footer"><span class="avs-save-status" role="status" tabindex="-1">${saving ? tr('Enregistrement…', 'Saving…') : localOnly ? tr('Sur cet appareil', 'On this device') : ''}</span><span class="modal-footer-actions"><button type="button" class="button-tertiary" data-action="close" data-fk="cancel" ${saving ? 'disabled' : ''}>${tr('Annuler', 'Cancel')}</button><button type="button" class="button-primary" data-action="save" data-fk="save" ${dirty() && !saving ? '' : 'disabled'}>${tr('Enregistrer', 'Save')}</button></span></footer>
      ${confirm ? `<div class="avs-confirm-scrim"></div><div class="avs-confirm" role="alertdialog" aria-modal="true" aria-labelledby="avs-confirm-title" aria-describedby="avs-confirm-text"><span class="avs-confirm-icon">${ico('alert')}</span><h3 id="avs-confirm-title" tabindex="-1">${tr('Quitter sans enregistrer ?', 'Leave without saving?')}</h3><p id="avs-confirm-text">${tr('Vos modifications seront perdues. Votre dernier avatar enregistré reste inchangé.', 'Your changes will be lost. Your last saved avatar stays as it is.')}</p><div class="avs-confirm-actions"><button type="button" class="button-secondary" data-action="discard" data-fk="discard">${tr('Abandonner les modifications', 'Discard changes')}</button><button type="button" class="button-primary" data-action="keep" data-fk="keep">${tr('Continuer à modifier', 'Keep editing')}</button></div></div>` : ''}`;
    const scroller = box.querySelector('.avs-panel');
    scroller.scrollTop = resetScroll ? 0 : scroll;
    if (focusKey) [...box.querySelectorAll('[data-fk]')].find(el => el.dataset.fk === focusKey)?.focus({ preventScroll: true });
  };

  const close = () => { dialog.close(); dialog.remove(); if (opener && document.contains(opener)) opener.focus?.(); };
  const requestClose = () => {
    if (saving) return;
    if (dirty()) { confirm = true; refresh(); box.querySelector('[data-action="keep"]')?.focus(); }
    else close();
  };
  const save = async () => {
    if (!dirty() || saving) return;
    saving = true;
    error = false;
    refresh();
    box.querySelector('.avs-save-status')?.focus();
    try {
      if (localOnly) {
        if (!saveAvatar(id, draft)) throw new Error('Local avatar save failed');
        saved = draft;
      } else {
        saved = await saveSharedAvatar(id, draft, publish);
      }
    } catch {
      saving = false;
      error = true;
      refresh();
      box.querySelector('[data-action="save"]')?.focus();
      return;
    }
    // Fermer d'abord : la confirmation affichée par onSave ne doit pas partir avec la fenêtre supprimée.
    close();
    onSave?.(saved);
  };

  dialog.addEventListener('click', event => {
    const el = event.target.closest('button');
    if (!el || el.disabled || saving || !dialog.contains(el)) return;
    if (el.dataset.cat) { if (cat !== el.dataset.cat) { cat = el.dataset.cat; refresh({ resetScroll: true }); } return; }
    if (el.dataset.look !== undefined) { const look = AVATAR_LOOKS[Number(el.dataset.look)]; if (look && !same(look, draft)) { change({ ...look }); refresh(); } return; }
    if (el.dataset.field) {
      const next = normalizeAvatar({ ...draft, [el.dataset.field]: el.dataset.value }, id);
      if (!same(next, draft)) { change(next); refresh(); }
      return;
    }
    const action = el.dataset.action;
    if (action === 'random') { change(randomAvatar()); refresh(); }
    else if (action === 'undo' || action === 'redo') {
      const from = action === 'undo' ? history : future;
      const to = action === 'undo' ? future : history;
      if (from.length) {
        to.push(draft);
        draft = from.pop();
        error = false;
        refresh();
        if (!from.length) box.querySelector(`[data-action="${action === 'undo' ? 'redo' : 'undo'}"]`)?.focus();
      }
    }
    else if (action === 'compare') { comparing = !comparing; refresh(); }
    else if (action === 'reset') { const next = defaultAvatar(id); if (!same(next, draft)) { change(next); refresh(); } }
    else if (action === 'close') requestClose();
    else if (action === 'keep') { confirm = false; refresh(); box.querySelector('#avatar-studio-title')?.focus(); }
    else if (action === 'discard') close();
    else if (action === 'save') void save();
  });
  // Échap : confirmation si des changements sont en cours ; le clic sur le voile ne ferme pas.
  dialog.addEventListener('cancel', event => { event.preventDefault(); if (confirm) { confirm = false; refresh(); } else requestClose(); });
  dialog.addEventListener('keydown', event => {
    const host = event.target.closest?.('[role="tablist"], [role="radiogroup"]');
    if (!host || !['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    const items = [...host.querySelectorAll(':scope > [role="tab"], :scope > [role="radio"]')];
    const index = items.indexOf(event.target);
    if (index < 0) return;
    event.preventDefault();
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : (index + (['ArrowRight', 'ArrowDown'].includes(event.key) ? 1 : -1) + items.length) % items.length;
    items[next].focus();
    items[next].click();
  });

  refresh();
  dialog.showModal();
  box.querySelector('#avs-tab-looks')?.focus();
}
