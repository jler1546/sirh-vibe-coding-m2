// Dessin des avatars Synapse 360 (studio de Mon espace) : personnage en buste, aplats au trait naïf,
// grille 200 × 200. Toutes les options sont graphiques ; les libellés ne servent qu'aux lecteurs d'écran.
// Les entrées doivent être validées avant le rendu (voir normalizeAvatar dans avatar.js).
import { hairOptions } from './assets/avatar-options/hair.js';
import { faceOptions } from './assets/avatar-options/face.js';
import { accessoryOptions } from './assets/avatar-options/accessories.js';
import { clothingOptions } from './assets/avatar-options/clothing.js';
import { sceneOptions } from './assets/avatar-options/scenes.js';
import { paletteAdditions } from './assets/avatar-options/colors.js';
import { funOptions } from './assets/avatar-options/fun.js';
import { culteOptions } from './assets/avatar-options/culte.js';

let uid = 0;
const rgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
const hex = (r, g, b) => '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => { const A = rgb(a), B = rgb(b); return hex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t); };
const dk = (h, t) => mix(h, '#1E1A26', t);
const lt = (h, t) => mix(h, '#FFFFFF', t);
export const lum = h => { const [r, g, b] = rgb(h); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };
const INK = '#2B2433';
const GOLD = '#E9B949';
const P = (d, fill, x = '') => `<path d="${d}" fill="${fill}" ${x}/>`;
const S = (d, stroke, w, x = '') => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${x}/>`;
const C = (cx, cy, r, fill, x = '') => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" ${x}/>`;
const E = (cx, cy, rx, ry, fill, x = '') => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}" ${x}/>`;
const mirror = s => `<g transform="translate(200 0) scale(-1 1)">${s}</g>`;
const both = s => s + mirror(s);
const star = (x, y, r, fill) => P(`M${x} ${y - r}Q${x + r * .18} ${y - r * .18} ${x + r} ${y}Q${x + r * .18} ${y + r * .18} ${x} ${y + r}Q${x - r * .18} ${y + r * .18} ${x - r} ${y}Q${x - r * .18} ${y - r * .18} ${x} ${y - r}Z`, fill);
const heart = (x, y, s, fill) => P(`M${x} ${y + s * .9}C${x - s * 1.4} ${y} ${x - s * .9} ${y - s * 1.1} ${x} ${y - s * .35}C${x + s * .9} ${y - s * 1.1} ${x + s * 1.4} ${y} ${x} ${y + s * .9}Z`, fill);

/* ---------- Palettes (aucun nom affiché) ---------- */
export const PALETTES = {
  skin: ['#FDE6D8', '#F8D5C0', '#F2C3A2', '#E9B08B', '#DDA078', '#CD8C63', '#BC7A52', '#A86844', '#93573A', '#7E482F', '#6A3B27', '#573020', '#45261B', '#361E16',
    '#9FD7EE', '#A9E3BF', '#C8B5F0', '#F5B3CF', '#B9C3D3', '#8EDDD2', '#F3D67C'],
  hair: ['#17141A', '#2D211E', '#47301F', '#6A4128', '#8D5A34', '#B27C47', '#D6A967', '#ECCD8E', '#F4E6C6', '#A8432B', '#D8773D', '#9C9AA0', '#ECEAEE',
    '#EC5A9E', '#9A5BE3', '#3D7CE0', '#2DB6A3', '#79C66E', '#F38B37', '#F4D447'],
  eyes: ['#3A2417', '#5E3B22', '#7C5B2F', '#6B7B3B', '#3E7E5C', '#3A6DA8', '#71A6DA', '#777D8B', '#7D4FB8', '#D08A2A'],
  lips: ['', '#D9627A', '#C3312F', '#8E2D55', '#F0896C', '#7B3FA2', '#2E2433'],
  cloth: ['#36579A', '#2F7A70', '#B84E30', '#B08A22', '#252D3B', '#7F9BE0', '#D36497', '#7653A2', '#507747', '#E4D1A5', '#E37667', '#61ADD7', '#853F59', '#8FAD49', '#F3F0EA', '#F4C542', '#FF8A5B', '#1FA3A3'],
  frame: ['#2B2433', '#8B5A3A', '#E0B04B', '#BFC5CE', '#E25B7A', '#3E7CE0', '#2FB8A5', '#F3F0EA'],
  bg: ['#E1E9F8', '#F8E2D8', '#E2F0ED', '#FAEDCF', '#F5EEE6', '#EBE1F6', '#F8E0EB', '#DCEACF', '#DAECF4', '#F0D3C7',
    '#36579A', '#E08A6D', '#2F7A70', '#F4C542', '#7653A2', '#252D3B', '#FF8A5B', '#61ADD7'],
};

/* ---------- Visage ---------- */
const FACES = {
  ovale: { d: 'M100 48C122 48 137 66 137 92C137 118 121 136 100 136C79 136 63 118 63 92C63 66 78 48 100 48Z', w: 37 },
  rond: { d: 'M100 50C125 50 141 68 141 95C141 121 123 136 100 136C77 136 59 121 59 95C59 68 75 50 100 50Z', w: 41 },
  carre: { d: 'M100 49C126 49 137 63 137 86V104C137 125 124 136 100 136C76 136 63 125 63 104V86C63 63 74 49 100 49Z', w: 37 },
  coeur: { d: 'M100 49C125 49 140 65 140 89C140 111 121 130 100 137C79 130 60 111 60 89C60 65 75 49 100 49Z', w: 40 },
  long: { d: 'M100 45C121 45 134 64 134 92C134 122 119 139 100 139C81 139 66 122 66 92C66 64 79 45 100 45Z', w: 34 },
};
const CHEEKS = {
  aucun: () => '',
  rose: k => E(79, 111, 7.5, 4.5, '#F07A8A', 'opacity=".32"') + E(121, 111, 7.5, 4.5, '#F07A8A', 'opacity=".32"'),
  taches: k => { const c = dk(k.skin, .32); return [[76, 106], [81, 103], [84, 108], [73, 109], [79, 110]].map(([x, y]) => C(x, y, 1.15, c, 'opacity=".75"') + C(200 - x, y, 1.15, c, 'opacity=".75"')).join(''); },
  rosetaches: k => CHEEKS.rose(k) + CHEEKS.taches(k),
  grain: k => C(121, 116, 1.8, dk(k.skin, .55)),
  etoiles: () => star(78, 110, 4.5, '#F5C542') + star(122, 110, 4.5, '#F5C542'),
  coeurs: () => heart(78, 111, 3.6, '#F06292') + heart(122, 111, 3.6, '#F06292'),
  pansement: () => `<g transform="rotate(-24 121 110)"><rect x="112" y="106" width="18" height="8" rx="3" fill="#F1C89B"/><rect x="118" y="106.5" width="6" height="7" fill="#E5B080"/>${C(119.5, 108.5, .6, '#C9925F') + C(122.5, 111.5, .6, '#C9925F')}</g>`,
  peinture: () => both(S('M70 106L84 104M71 112L85 110', '#3D7CE0', 3)),
};
const EYES = {
  point: k => both(E(84, 94, 3.6, 4.6, INK) + C(85.3, 92.3, 1.3, '#fff')),
  rond: k => both(E(84, 94, 8, 8.2, '#fff') + C(84.6, 94.8, 5.4, k.eyes) + C(84.6, 94.8, 2.7, INK) + C(86.6, 92.6, 1.7, '#fff') + S('M75.6 92C77.4 85.8 90.2 85.4 92.4 91.2', INK, 2.3)),
  amande: k => both(P('M75 95C79 88 89 88 93 94C89 99 79 100 75 95Z', '#fff') + C(84.4, 94.3, 4.3, k.eyes) + C(84.4, 94.3, 2.2, INK) + C(85.9, 92.7, 1.3, '#fff') + S('M74 95.5C78.5 87.4 89.5 87.2 94 93.6', INK, 2.6)),
  endormi: k => both(P('M76 94.5C78 99.5 90 99.5 92 94.5Z', '#fff') + P('M79 94.5A5 5 0 0 0 89 94.5Z', k.eyes) + C(84, 95.3, 1.8, INK) + S('M75.4 94.4H92.6', INK, 2.6)),
  cils: k => EYES.rond(k) + both(S('M76.2 92L72.6 89.4M78.4 88.4L76 85M82 87L81 83.2', INK, 1.8)),
  heureux: () => both(S('M77.6 96C80 90.5 88 90.5 90.4 96', INK, 2.8)),
  clin: k => E(84, 94, 7.4, 7.6, '#fff') + C(84.6, 94.6, 4.9, k.eyes) + C(84.6, 94.6, 2.5, INK) + C(86.4, 92.6, 1.5, '#fff') + S('M76.2 92C78 86.4 89.6 86 91.8 91.4', INK, 2.2) + S('M109.6 95.4C112 91 120 91 122.4 95.4', INK, 2.8),
  etoile: k => both(E(84, 94, 8.4, 8.8, '#fff') + C(84.4, 94.6, 6.4, k.eyes) + C(84.4, 94.6, 3, INK) + star(86.6, 92, 2.8, '#fff') + S('M75.4 91.6C77.4 85 90.6 84.6 92.8 91', INK, 2.2)),
  chat: k => both(P('M74.6 95C79 88 89.4 87.6 93.6 92.8C89 99.4 79 100 74.6 95Z', '#fff') + C(84.4, 94, 4.6, k.eyes) + E(84.4, 94, 1.1, 3.6, INK) + S('M73.8 95.6C78.4 87.2 89.6 86.8 94.6 92.2L96.6 89.6', INK, 2.4)),
  grand: k => both(E(84, 93, 9, 10, '#fff') + C(84.4, 94.4, 7, k.eyes) + P('M77.4 92.6A7 7 0 0 1 91.4 92.6Z', dk(k.eyes, .3)) + C(84.4, 94.4, 3.4, INK) + C(87.2, 91, 2.3, '#fff') + C(81.6, 97.6, 1.1, '#fff') + S('M74.6 90C76.8 82.4 91.4 82 93.6 89.4', INK, 2.4)),
};
const BROWS = {
  naturels: k => both(S('M76 81.5C80 78.6 86 78.4 91 80.4', k.brow, 3.2)),
  epais: k => both(P('M75 82.6C79 77.6 87 76.8 92.4 79.4L92 83C87 81.4 80.6 82 75.8 84.6Z', k.brow)),
  fins: k => both(S('M76.4 81C80.6 78.4 86.6 78.2 91 80.2', k.brow, 1.7)),
  determines: k => both(S('M75.6 78.4L91.4 82.6', k.brow, 3.4)),
  inquiets: k => both(S('M76 82.4C80 82 86.4 80 90.6 76.8', k.brow, 3)),
  arques: k => both(S('M75.4 83C78.4 76.2 87.6 75.4 91.4 80.6', k.brow, 2.8)),
  aucun: () => '',
};
const NOSES = {
  point: k => E(100, 105, 3.4, 2.6, k.shade),
  bouton: k => S('M95.6 104.6C97.4 108.4 102.6 108.4 104.4 104.6', k.shade, 2.4),
  trait: k => S('M101 94.4L97.4 106C99.4 107.6 101.8 107.6 103.4 106.6', k.shade, 2.2),
  rond: k => E(100, 104.6, 5.4, 4.4, k.shade) + E(98.4, 103.2, 1.8, 1.2, lt(k.skin, .35)),
  pointu: k => P('M100.6 95L95 107.2H104Z', k.shade),
  large: k => S('M92.8 105.6C95 102.4 98 104.4 100 106.6C102 104.4 105 102.4 107.2 105.6', k.shade, 2.2),
};
const MOUTHS = {
  sourire: k => S('M90 115.6C94.6 121.4 105.4 121.4 110 115.6', k.lip, 2.8),
  rire: k => P('M88.4 114.2H111.6C111.6 122.8 106 128 100 128C94 128 88.4 122.8 88.4 114.2Z', '#8A2A40') + P('M90 114.2H110V117.2C104 118.4 96 118.4 90 117.2Z', '#fff') + E(100, 124.6, 6, 3.4, '#F07C8E'),
  malin: k => S('M91.6 117.4C97 119.4 104.4 118.4 110 113.4', k.lip, 2.8),
  oh: k => E(100, 117.6, 4.4, 5.4, '#8A2A40'),
  neutre: k => S('M93 117.4H107', k.lip, 2.8),
  langue: k => S('M90 115.6C94.6 120.6 105.4 120.6 110 115.6', k.lip, 2.8) + P('M101 118.6H108.2V122.6C108.2 126.4 101 126.4 101 122.6Z', '#F07C8E') + S('M104.6 119.4V123', '#D9566C', 1),
  chat: k => S('M90.6 115.4C92.6 119.6 98 119.6 100 115.6C102 119.6 107.4 119.6 109.4 115.4', k.lip, 2.5),
  dents: k => P('M88.6 113.6H111.4C110.4 121 105.6 124.4 100 124.4C94.4 124.4 89.6 121 88.6 113.6Z', '#fff') + S('M88.6 113.6H111.4C110.4 121 105.6 124.4 100 124.4C94.4 124.4 89.6 121 88.6 113.6Z', k.lip, 2) + S('M89.6 117.4H110.4', dk('#ffffff', .14), 1),
  bisou: k => P('M97 112.6C101.4 110.6 104.8 113.6 101.6 116.2C105.2 118.4 102.6 122.6 97.4 120.6C100.4 118.2 100 115.2 97 112.6Z', k.lipFill),
};

/* ---------- Cheveux ---------- */
const cap = 'M61 94C57 60 76 44 100 44C124 44 143 60 139 94C135 76 124 66 110 62C104 66 96 66 90 62C76 66 65 76 61 94Z';
const strand = (x, y1, y2, w, k, kind) => {
  let s = `<rect x="${x - w / 2}" y="${y1}" width="${w}" height="${y2 - y1}" rx="${w / 2}" fill="${k.hair}"/>`;
  for (let y = y1 + 6; y < y2 - 3; y += kind === 'locks' ? 8 : 6) s += kind === 'locks' ? S(`M${x - w / 2 + 1.4} ${y}H${x + w / 2 - 1.4}`, k.hairShade, 1.3) : S(`M${x - w / 2 + 1} ${y - 2}L${x} ${y + 1.4}L${x + w / 2 - 1} ${y - 2}`, k.hairShade, 1.3);
  return s;
};
const bumps = (cx, cy, R, r, n, fill, a0 = 0) => Array.from({ length: n }, (_, i) => { const a = a0 + i * 2 * Math.PI / n; return C((cx + R * Math.cos(a)).toFixed(1), (cy + R * Math.sin(a)).toFixed(1), r, fill); }).join('');
const HAIRS = {
  chauve: { front: k => S('M84 58C90 54 97 53 103 54', '#fff', 3, 'opacity=".28"') },
  ras: { front: k => P('M63 88C60 59 78 43 100 43C122 43 140 59 137 88C134 74 126 66 116 63C106 66 94 66 84 63C74 66 66 74 63 88Z', k.hair, 'opacity=".88"') },
  court: { front: k => P('M59 96C54 58 74 38 100 38C126 38 146 58 141 96H136C135 84 133 76 129 70C124 73 118 72 113 67C108 72 101 73 95 68C90 73 82 73 77 68C71 72 67 80 64 96Z', k.hair) + S('M80 50C88 44 100 42 112 45', k.hairLight, 3, 'opacity=".55"') },
  houppe: { vol: 1, front: k => P('M59 96C55 70 60 54 72 46C74 30 96 20 118 24C136 27 148 40 142 54C146 66 144 82 141 96H136C135 82 131 72 124 66C112 62 94 62 80 68C72 74 67 84 64 96Z', k.hair) + S('M78 46C90 33 112 30 130 38', k.hairShade, 3) + S('M86 52C98 42 114 40 128 46', k.hairLight, 2.4, 'opacity=".6"') },
  raie: { front: k => P('M59 98C54 58 74 38 102 38C130 38 147 58 141 98H136C135 84 131 72 124 64C106 78 82 80 66 74C64 82 64 90 64 98Z', k.hair) + S('M86 41C92 51 100 57 114 61', k.hairShade, 2.4) },
  boucles: { vol: 1, front: k => P('M60 96C56 62 74 44 100 44C126 44 144 62 140 96H134C132 80 124 70 112 68C104 72 96 72 88 68C76 70 68 80 66 96Z', k.hair) + Array.from({ length: 9 }, (_, i) => { const a = Math.PI * (1.06 + i * 0.11); return C((101.6 + 38 * Math.cos(a)).toFixed(1), (80 + 38 * Math.sin(a)).toFixed(1), 11, k.hairShade); }).join('') + Array.from({ length: 9 }, (_, i) => { const a = Math.PI * (1.06 + i * 0.11); return C((100 + 38 * Math.cos(a)).toFixed(1), (78 + 38 * Math.sin(a)).toFixed(1), 11, k.hair); }).join('') + [78, 90, 102, 114, 124].map(x => C(x, 64, 7, k.hair)).join('') },
  afro: { vol: 1, back: k => C(100, 80, 58, k.hair) + bumps(100, 80, 56, 13, 16, k.hair), front: k => P('M64 84C62 60 78 48 100 50C122 48 138 60 136 84C132 72 120 64 100 64C80 64 68 72 64 84Z', k.hair) },
  macarons: { vol: 1, back: k => C(60, 50, 22, k.hair) + bumps(60, 50, 21, 7, 10, k.hair) + C(140, 50, 22, k.hair) + bumps(140, 50, 21, 7, 10, k.hair), front: k => P('M62 92C59 62 78 46 100 46C122 46 141 62 138 92C133 75 121 66 100 66C79 66 67 75 62 92Z', k.hair) + S('M100 46V62', k.hairShade, 2) + S('M74 60L80 66M126 60L120 66', GOLD, 3) },
  chignon: { vol: 1, back: k => C(100, 33, 17, k.hair) + S('M90 30C94 24 104 24 108 30', k.hairShade, 2.2) + S('M93 37C98 40 104 39 108 36', k.hairShade, 2), front: k => P(cap, k.hair) + S('M76 58C84 50 92 48 98 48M124 58C116 50 108 48 102 48', k.hairShade, 1.8, 'opacity=".7"') },
  queue: { back: k => P('M124 54C150 50 162 80 158 110C155 132 148 150 140 160C134 148 141 132 141 112C141 90 134 74 120 64Z', k.hair) + S('M144 90C148 110 146 130 142 146', k.hairShade, 2), front: k => P(cap, k.hair) + C(126, 58, 4.4, GOLD) },
  couettes: { back: k => both(P('M66 92C46 96 38 126 46 158C56 152 62 130 68 110Z', k.hair) + S('M54 112C50 126 50 140 52 150', k.hairShade, 1.8)), front: k => P(cap, k.hair) + S('M100 44V62', k.hairShade, 2) + C(64, 96, 4, '#EC5A9E') + C(136, 96, 4, '#EC5A9E') },
  long: { back: k => P('M58 94C54 50 76 34 100 34C124 34 146 50 142 94L148 176C124 186 76 186 52 176Z', k.hairShade), front: k => P('M60 100C55 56 78 38 100 38C122 38 145 56 140 100L146 172L133 176L134 110C133 90 128 76 116 66C108 60 104 56 100 50C96 56 92 60 84 66C72 76 67 90 66 110L67 176L54 172Z', k.hair) + S('M64 120V166M137 120V166', k.hairShade, 1.8, 'opacity=".6"') },
  ondule: { back: k => P('M58 94C52 50 76 34 100 34C124 34 148 50 142 94C150 110 140 124 150 140C158 156 146 170 150 182C124 190 76 190 50 182C54 170 42 156 50 140C60 124 50 110 58 94Z', k.hairShade), front: k => P('M60 100C55 56 78 38 100 38C122 38 145 56 140 100C146 116 136 128 144 144C150 158 140 170 142 178H130C134 168 128 158 132 146C136 130 130 120 134 106C132 86 126 74 114 66L100 50L86 66C74 74 68 86 66 106C70 120 64 130 68 146C72 158 66 168 70 178H58C60 170 50 158 56 144C64 128 54 116 60 100Z', k.hair) },
  carre: { back: k => P('M57 94C53 50 76 36 100 36C124 36 147 50 143 94L145 132C128 140 72 140 55 132Z', k.hairShade), front: k => P('M58 128C56 110 56 100 57 94C54 56 76 38 104 38C128 38 146 56 143 94L144 128C140 132 136 132 133 130L134 104C133 86 126 70 114 62C100 74 80 78 68 74C66 84 66 96 66 104L67 130C64 132 61 131 58 128Z', k.hair) },
  frange: { back: k => P('M57 94C53 50 76 36 100 36C124 36 147 50 143 94L145 132C128 140 72 140 55 132Z', k.hairShade), front: k => P('M57 130L56 94C54 56 76 38 100 38C124 38 146 56 144 94L143 130H134V92C134 86 133 80 131 76H69C67 80 66 86 66 92V130Z', k.hair) + S('M80 66V75M92 64V75M104 64V75M116 66V75', k.hairShade, 1.6, 'opacity=".7"') },
  tresses: { back: k => P('M60 92C56 52 76 36 100 36C124 36 144 52 140 92L146 178H54Z', k.hairShade) + [74, 84, 116, 126].map(x => strand(x, 120, 182, 8, k, 'tresses')).join(''), front: k => P(cap, k.hair) + S('M100 44V60', k.hairShade, 2) + [57, 66, 134, 143].map(x => strand(x, 86, 178, 8, k, 'tresses')).join('') + [57, 66, 134, 143].map(x => C(x, 176, 2.6, GOLD)).join('') },
  locks: { back: k => P('M60 92C56 52 76 36 100 36C124 36 144 52 140 92L144 170H56Z', k.hairShade) + [76, 88, 112, 124].map(x => strand(x, 120, 172, 10, k, 'locks')).join(''), front: k => P('M60 94C56 58 76 42 100 42C124 42 144 58 140 94C134 76 122 68 108 66L100 74L92 66C78 68 66 76 60 94Z', k.hair) + [58, 69, 131, 142].map(x => strand(x, 84, 168, 10, k, 'locks')).join('') },
  crete: { vol: 1, front: k => P('M63 88C60 59 78 43 100 43C122 43 140 59 137 88C134 74 126 66 116 63C106 66 94 66 84 63C74 66 66 74 63 88Z', k.hair, 'opacity=".42"') + P('M86 66L82 28L94 40L99 14L107 38L117 20L118 42L128 32L116 66Z', k.hair) + S('M96 52L99 22', k.hairLight, 2, 'opacity=".5"') },
  mulet: { back: k => P('M62 96L57 148C76 156 124 156 143 148L138 96Z', k.hairShade), front: k => HAIRS.court.front(k) },
  pixie: { front: k => P('M60 92C56 58 76 40 104 40C130 40 146 58 141 92H137C136 80 132 72 126 68C120 80 104 88 82 86C76 86 70 84 66 82C64 86 64 90 64 94Z', k.hair) + S('M124 54C114 70 98 78 80 80', k.hairShade, 2) },
  pointes: { vol: 1, front: k => P('M60 96C56 72 58 60 64 52L54 44L72 42L70 28L86 36L92 20L102 34L114 20L118 36L134 28L132 44L148 46L138 56C144 68 143 84 140 96H135C134 82 130 72 124 66L116 74L110 64L100 74L92 64L84 74L78 66C70 72 66 84 65 96Z', k.hair) + S('M92 24L96 40M114 24L112 38', k.hairLight, 2, 'opacity=".5"') },
  rideau: { back: k => P('M58 94C54 50 76 36 100 36C124 36 146 50 142 94L144 150C124 158 76 158 56 150Z', k.hairShade), front: k => P('M60 100C56 58 76 38 100 38C124 38 144 58 140 100L143 150L132 152L133 108C132 92 124 80 112 74C106 70 102 62 100 54C98 62 94 70 88 74C76 80 68 92 67 108L68 152L57 150Z', k.hair) },
  deuxchignons: { vol: 1, back: k => C(70, 42, 15, k.hair) + C(130, 42, 15, k.hair) + S('M62 38C66 32 74 32 78 36M122 36C126 32 134 32 138 38', k.hairShade, 2), front: k => P(cap, k.hair) + S('M100 44V62', k.hairShade, 2) },
  plaquees: { front: k => P('M61 92C57 58 76 42 100 42C124 42 143 58 139 92C134 76 122 66 100 64C78 66 66 76 61 92Z', k.hair) + S('M70 76C70 62 76 52 84 48M82 66C82 56 86 48 92 45M94 64C94 54 96 46 100 44M106 64C106 54 104 46 100 44M118 66C118 56 114 48 108 45M130 76C130 62 124 52 116 48', k.hairShade, 1.8) },
};
const COVERED = 'court';

/* ---------- Barbe ---------- */
const BEARDS = {
  aucune: () => '',
  ombre: k => P('M66 100C68 124 84 138 100 138C116 138 132 124 134 100C130 114 122 122 116 122C110 127 90 127 84 122C78 122 70 114 66 100Z', k.hair, 'opacity=".28"'),
  moustache: k => P('M86 112.6C91 106.6 97.6 107.6 100 110.6C102.4 107.6 109 106.6 114 112.6C108 115.6 102.6 114.6 100 113C97.4 114.6 92 115.6 86 112.6Z', k.hair),
  guidon: k => P('M84 110C88 104 97 106 100 109.6C103 106 112 104 116 110C120 114 122 110 123 107C124 115 116 118 110 114C106 112 102 112 100 112C98 112 94 112 90 114C84 118 76 115 77 107C78 110 80 114 84 110Z', k.hair),
  bouc: k => P('M94 124C96 122 104 122 106 124L104 134C102 136 98 136 96 134Z', k.hair) + MOUTHS_MOUSTACHE(k),
  courte: k => P('M64 98C64 126 82 142 100 142C118 142 136 126 136 98C132 112 124 120 116 121C110 127 90 127 84 121C76 120 68 112 64 98Z', k.hair) + MOUTHS_MOUSTACHE(k),
  longue: k => P('M63 96C62 130 80 158 100 160C120 158 138 130 137 96C132 112 124 120 116 121C110 127 90 127 84 121C76 120 68 112 63 96Z', k.hair) + S('M92 140C94 148 98 152 100 154M108 140C106 148 102 152 100 154', k.hairShade, 1.6, 'opacity=".7"') + MOUTHS_MOUSTACHE(k),
  collier: k => P('M64 98C64 126 82 142 100 142C118 142 136 126 136 98L132 100C130 122 116 134 100 134C84 134 70 122 68 100Z', k.hair),
};
function MOUTHS_MOUSTACHE(k) { return BEARDS.moustache(k); }

/* ---------- Hauts ---------- */
const T_CREW = 'M24 200C26 170 46 154 80 149Q100 161 120 149C154 154 174 170 176 200Z';
const arms = k => S('M52 172C55 182 56 192 55 200M148 172C145 182 144 192 145 200', k.clothShade, 1.8, 'opacity=".55"');
const TOPS = {
  tshirt: { main: T_CREW, over: k => S('M80 149Q100 161 120 149', k.clothShade, 3.4) + arms(k) },
  colv: { main: 'M24 200C26 170 46 154 80 149L100 174L120 149C154 154 174 170 176 200Z', over: k => S('M80 149L100 174L120 149', k.clothShade, 3) + arms(k) },
  debardeur: { skin: true, main: 'M60 200L64 162C66 152 72 149 78 149Q100 170 122 149C128 149 134 152 136 162L140 200Z', over: k => S('M78 149Q100 170 122 149', k.clothShade, 2.6) },
  sweat: { under: k => P('M64 154C62 130 80 124 100 124C120 124 138 130 136 154Q100 170 64 154Z', k.clothShade), main: 'M24 200C26 170 46 154 76 150Q100 166 124 150C154 154 174 170 176 200Z', over: k => S('M76 150Q100 166 124 150', dk(k.cloth, .25), 3) + S('M93 162L91 182M107 162L109 182', '#F3F0EA', 2) + C(91, 183, 2, '#F3F0EA') + C(109, 183, 2, '#F3F0EA') + P('M76 188H124L122 200H78Z', k.clothShade, 'opacity=".5"') + arms(k) },
  colroule: { main: T_CREW, over: k => P('M85 120H115L118 152Q100 160 82 152Z', k.cloth) + S('M86 128H114M85 136H115M84 144H116', k.clothShade, 1.6) + arms(k) },
  chemise: { main: 'M24 200C26 170 46 154 82 148L100 170L118 148C154 154 174 170 176 200Z', over: k => P('M84 144L100 166L86 174L74 154Z', lt(k.cloth, .25)) + P('M116 144L100 166L114 174L126 154Z', lt(k.cloth, .25)) + S('M100 170V200', k.clothShade, 1.6) + C(100, 180, 1.8, k.clothShade) + C(100, 192, 1.8, k.clothShade) + arms(k) },
  blazer: { main: 'M24 200C26 170 46 154 82 148L96 200ZM176 200C174 170 154 154 118 148L104 200Z', pre: k => P(T_CREW, '#F3F0EA') + S('M80 149Q100 161 120 149', '#D9D4CA', 3), over: k => P('M82 148L70 160L86 170L80 176L96 200Z', dk(k.cloth, .18)) + P('M118 148L130 160L114 170L120 176L104 200Z', dk(k.cloth, .18)) + C(97, 190, 2, dk(k.cloth, .4)) + arms(k) },
  salopette: { main: 'M72 176C72 170 128 170 128 176L130 200H70Z', pre: k => P(T_CREW, '#F3F0EA') + S('M80 149Q100 161 120 149', '#D9D4CA', 3), over: k => S('M66 154L76 176M134 154L124 176', k.cloth, 7) + C(77, 178, 3, GOLD) + C(123, 178, 3, GOLD) + P('M88 180H112V192H88Z', k.clothShade, 'opacity=".55"') },
  teddy: { main: T_CREW, over: k => P('M24 200C26 176 34 164 46 158L58 200Z', '#F3F0EA') + P('M176 200C174 176 166 164 154 158L142 200Z', '#F3F0EA') + S('M80 149Q100 162 120 149', '#F3F0EA', 5) + S('M80 149Q100 162 120 149', k.clothShade, 1.4, 'stroke-dasharray="2 3"') + S('M100 158V200', k.clothShade, 1.6) + [168, 180, 192].map(y => C(100, y, 1.8, '#F3F0EA')).join('') },
  doudoune: { main: 'M22 200C24 168 46 150 78 144Q100 154 122 144C154 150 176 168 178 200Z', over: k => P('M80 124H120L124 150Q100 160 76 150Z', k.cloth) + S('M80 132H120', k.clothShade, 1.4) + [164, 180, 196].map(y => S(`M30 ${y}Q100 ${y + 8} 170 ${y}`, k.clothShade, 1.6)).join('') + S('M100 150V200', k.clothShade, 1.6) },
  kimono: { main: T_CREW, over: k => P('M80 149L120 200H106L74 158Z', lt(k.cloth, .55)) + P('M120 149L80 200H94L126 158Z', lt(k.cloth, .55)) + P('M60 186H140V196H60Z', dk(k.cloth, .25)) + arms(k) },
  claudine: { main: T_CREW, over: k => P('M80 149C78 160 86 168 98 164C100 158 98 154 96 152Z', '#FFFDF8') + P('M120 149C122 160 114 168 102 164C100 158 102 154 104 152Z', '#FFFDF8') + S('M80 149C78 160 86 168 98 164M120 149C122 160 114 168 102 164', '#D9D4CA', 1.2) + arms(k) },
  espace: { main: T_CREW, over: k => P('M76 146C76 140 124 140 124 146L126 156Q100 168 74 156Z', '#BFC5CE') + S('M76 152Q100 164 124 152', '#9AA2AE', 2) + `<rect x="114" y="172" width="20" height="13" rx="3" fill="${dk(k.cloth, .2)}"/>` + C(119, 178.5, 2.2, '#F25C54') + C(127, 178.5, 2.2, GOLD) + arms(k) },
  heros: { under: k => P('M40 200C44 168 60 150 100 144C140 150 156 168 160 200Z', '#D93A3A'), main: T_CREW, over: k => star(100, 180, 12, GOLD) + S('M80 149Q100 161 120 149', k.clothShade, 3) + arms(k) },
};
const PATTERNS = {
  uni: () => '',
  rayures: k => [160, 170, 180, 190, 200].map(y => S(`M20 ${y}H180`, k.patternColor, 4)).join(''),
  pois: k => { let s = ''; for (let y = 156; y < 204; y += 11) for (let x = 24 + ((y / 11) % 2) * 6; x < 180; x += 12) s += C(x, y, 2.2, k.patternColor); return s; },
  etoiles: k => [[50, 172], [74, 190], [128, 186], [150, 168], [104, 196], [40, 196], [160, 194]].map(([x, y]) => star(x, y, 4.6, k.patternColor)).join(''),
  damier: k => { let s = ''; for (let y = 140; y < 204; y += 10) for (let x = 20; x < 184; x += 10) if (((x - 20) / 10 + (y - 140) / 10) % 2) s += `<rect x="${x}" y="${y}" width="10" height="10" fill="${k.patternColor}"/>`; return s; },
  fleurs: k => [[46, 178], [72, 194], [130, 192], [154, 172], [102, 190]].map(([x, y]) => [0, 72, 144, 216, 288].map(a => C((x + 4 * Math.cos(a * Math.PI / 180)).toFixed(1), (y + 4 * Math.sin(a * Math.PI / 180)).toFixed(1), 2.8, k.patternColor)).join('') + C(x, y, 2.2, GOLD)).join(''),
  eclairs: k => [[52, 168], [140, 176], [96, 192]].map(([x, y]) => P(`M${x} ${y - 9}L${x - 6} ${y + 1}H${x - 1}L${x - 4} ${y + 10}L${x + 6} ${y - 2}H${x + 1}Z`, k.patternColor)).join(''),
  zigzag: k => [164, 182].map(y => S(`M20 ${y}l8 -6l8 6l8 -6l8 6l8 -6l8 6l8 -6l8 6l8 -6l8 6l8 -6l8 6l8 -6l8 6l8 -6l8 6l8 -6l8 6l8 -6l8 6`, k.patternColor, 3)).join(''),
};

/* ---------- Accessoires ---------- */
const GLASSES = {
  aucune: () => '',
  rondes: k => both(C(84, 94, 11, 'none', `stroke="${k.frame}" stroke-width="2.6"`) + S('M73 92L63 90', k.frame, 2.4)) + S('M95 93Q100 89.6 105 93', k.frame, 2.4),
  carrees: k => both(`<rect x="72" y="85" width="24" height="18" rx="5" fill="none" stroke="${k.frame}" stroke-width="2.8"/>` + S('M72 91L63 89', k.frame, 2.4)) + S('M96 92Q100 89.6 104 92', k.frame, 2.4),
  chat: k => both(P('M71 88C80 85 90 85 96 89C96 98 92 104 84 104C76 104 72 98 71 88L66 83Z', 'none', `stroke="${k.frame}" stroke-width="2.6" stroke-linejoin="round"`)) + S('M96 92Q100 89.6 104 92', k.frame, 2.4),
  aviateur: k => both(P('M72 88H96C96 98 92 105 84 105C76 105 72 98 72 88Z', k.frame, 'fill-opacity=".28"') + S('M72 88H96C96 98 92 105 84 105C76 105 72 98 72 88Z', k.frame, 2.2)) + S('M96 88H104', k.frame, 2.2),
  soleil: k => both(`<rect x="71" y="86" width="26" height="17" rx="7" fill="${INK}"/>` + S('M75 90L80 90', '#fff', 1.8, 'opacity=".55"') + S('M71 91L63 89', INK, 2.4)) + S('M97 92Q100 89.6 103 92', INK, 2.4),
  coeurs: k => both(heart(84, 95, 9.6, '#F2668B') + P('M78 90C80 88 82 89 82 91', 'none', 'stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".7"')) + S('M94 92Q100 89 106 92', '#F2668B', 2.2),
  etoiles: k => both(star(84, 94, 12.5, k.frame) + C(84, 94, 3.6, lt(k.frame, .5))) + S('M95 93Q100 90 105 93', k.frame, 2),
  visiere: k => P('M66 86C80 81 120 81 134 86C136 94 132 102 124 103C110 99 90 99 76 103C68 102 64 94 66 86Z', '#5A43A3') + S('M74 90C84 87 94 87 100 88', '#9EE8FF', 2.2, 'opacity=".8"') + S('M108 92L124 91', '#F49AD0', 2, 'opacity=".8"'),
  demilune: k => both(P('M73 95H95C95 102 91 106 84 106C77 106 73 102 73 95Z', 'none', `stroke="${k.frame}" stroke-width="2.4" stroke-linejoin="round"`)) + S('M95 96Q100 93.6 105 96', k.frame, 2),
};
const HATS = {
  aucun: {},
  bonnet: { covers: 1, over: k => P('M58 84C56 46 76 28 100 28C124 28 144 46 142 84Z', k.hat) + P('M55 74Q100 63 145 74L146 88Q100 78 54 88Z', dk(k.hat, .18)) + S('M64 76V86M76 72V82M88 70V80M100 69V79M112 70V80M124 72V82M136 76V86', dk(k.hat, .32), 1.4) + C(100, 24, 10, lt(k.hat, .45)) },
  casquette: { covers: 1, over: k => P('M60 76C60 42 78 32 100 32C122 32 140 42 140 76Z', k.hat) + S('M100 33V74M80 38C76 50 74 62 74 74M120 38C124 50 126 62 126 74', dk(k.hat, .2), 1.4) + C(100, 33, 3.4, dk(k.hat, .25)) + P('M57 72C80 63 120 63 143 72C150 76 147 86 139 86C120 81 80 81 61 86C53 86 50 76 57 72Z', dk(k.hat, .22)) },
  bob: { covers: 1, over: k => P('M64 72C64 44 80 33 100 33C120 33 136 44 136 72Z', k.hat) + P('M38 84C54 66 146 66 162 84C164 92 152 94 141 90C115 82 85 82 59 90C48 94 36 92 38 84Z', dk(k.hat, .15)) + S('M66 68Q100 62 134 68', dk(k.hat, .3), 1.6) },
  beret: { covers: 1, over: k => P('M52 72C46 48 76 30 112 34C140 37 154 52 146 66C138 76 96 80 52 72Z', k.hat) + S('M104 33L108 25', dk(k.hat, .3), 3.2) + S('M58 70Q100 76 144 64', dk(k.hat, .25), 1.6) },
  casque: { over: k => S('M62 94C60 48 80 30 100 30C120 30 140 48 138 94', k.hat, 7) + `<rect x="50" y="82" width="17" height="28" rx="7" fill="${k.hat}"/><rect x="133" y="82" width="17" height="28" rx="7" fill="${k.hat}"/>` + `<rect x="55" y="86" width="9" height="20" rx="4" fill="${dk(k.hat, .3)}"/><rect x="136" y="86" width="9" height="20" rx="4" fill="${dk(k.hat, .3)}"/>` },
  fleurs: { over: k => S('M62 66C72 48 128 48 138 66', '#5E9B4F', 2.4) + [[64, 64, '#F28DB2'], [78, 52, '#F4D447'], [94, 46, '#FFFFFF'], [110, 46, '#F28DB2'], [124, 52, '#9DB7F5'], [137, 64, '#F4D447']].map(([x, y, c]) => [0, 72, 144, 216, 288].map(a => C((x + 4.4 * Math.cos(a * Math.PI / 180)).toFixed(1), (y + 4.4 * Math.sin(a * Math.PI / 180)).toFixed(1), 3.6, c)).join('') + C(x, y, 2.6, '#F38B37')).join('') + P('M86 50C82 44 86 40 90 44Z', '#79C66E') + P('M116 50C120 44 116 40 112 44Z', '#79C66E') },
  couronne: { over: k => P('M70 56L72 26L86 40L100 18L114 40L128 26L130 56Z', GOLD) + P('M70 50H130V58H70Z', dk(GOLD, .15)) + C(100, 30, 3.4, '#E2445C') + C(84, 48, 2.6, '#3D7CE0') + C(116, 48, 2.6, '#2DB6A3') + C(72, 24, 2.6, GOLD) + C(128, 24, 2.6, GOLD) + C(100, 16, 2.8, GOLD) },
  cowboy: { covers: 1, over: k => P('M66 72C62 36 80 22 94 28C98 24 102 24 106 28C120 22 138 36 134 72Z', k.hat) + S('M100 28V44', dk(k.hat, .25), 2) + P('M66 60H134V70H66Z', dk(k.hat, .38)) + P('M24 58C30 74 62 80 100 78C138 80 170 74 176 58C180 80 150 92 100 90C50 92 20 80 24 58Z', dk(k.hat, .12)) },
  hijab: { hides: 1, mid: k => P('M100 38C130 38 150 60 150 96C150 128 142 146 130 158C150 166 166 180 170 200H30C34 180 50 166 70 158C58 146 50 128 50 96C50 60 70 38 100 38Z', k.hat) + S('M70 158C84 168 116 168 130 158', dk(k.hat, .2), 1.8), over: k => P('M63 84C65 62 82 51 100 51C118 51 135 62 137 84C131 70 118 62 100 62C82 62 69 70 63 84Z', lt(k.hat, .12)) + S('M64 84C66 62 82 52 100 52C118 52 134 62 136 84', dk(k.hat, .18), 1.4) },
  turban: { covers: 1, over: k => P('M58 86C50 52 74 30 100 30C126 30 150 52 142 86C130 72 116 66 100 68C84 66 70 72 58 86Z', k.hat) + S('M64 70C76 50 112 40 136 60M66 56C84 40 116 38 132 48', dk(k.hat, .22), 1.8) + C(100, 58, 4, GOLD) },
  bandana: { over: k => P('M60 72C80 58 120 58 140 72L141 82C120 70 80 70 59 82Z', k.hat) + P('M139 74L156 68L150 80Z', k.hat) + P('M139 76L152 88L144 90Z', dk(k.hat, .15)) + [72, 86, 100, 114, 128].map(x => C(x, 70, 1.5, '#fff', 'opacity=".85"')).join('') },
  fete: { over: k => `<g transform="rotate(14 108 48)">${P('M88 54L106 4L124 54Z', k.hat)}${S('M94 38L118 38M99 24L113 24', '#fff', 3, 'opacity=".7"')}${C(106, 4, 6, GOLD)}${S('M88 54Q106 60 124 54', dk(k.hat, .25), 2)}</g>` },
  sorcier: { covers: 1, over: k => P('M66 68L98 2C102 -2 108 6 104 14L134 68Z', k.hat) + P('M44 72Q100 54 156 72Q100 86 44 72Z', dk(k.hat, .2)) + P('M70 62H130L132 68H68Z', GOLD) + star(96, 40, 5, GOLD) + star(112, 22, 3.4, GOLD) },
  oreilles: { over: k => P('M66 60L68 30L88 50Z', k.hat) + P('M134 60L132 30L112 50Z', k.hat) + P('M71 54L72 38L82 49Z', '#F49AB6') + P('M129 54L128 38L118 49Z', '#F49AB6') + S('M62 72C70 50 130 50 138 72', k.hat, 4.4) },
  aureole: { over: k => `<ellipse cx="100" cy="26" rx="27" ry="7" fill="none" stroke="${GOLD}" stroke-width="4.4"/>` + `<ellipse cx="100" cy="26" rx="27" ry="7" fill="none" stroke="#FFF3C4" stroke-width="1.4"/>` },
  noeud: { over: k => P('M100 46C88 30 70 34 74 46C70 58 88 62 100 46Z', k.hat) + P('M100 46C112 30 130 34 126 46C130 58 112 62 100 46Z', k.hat) + C(100, 46, 5.4, dk(k.hat, .22)) },
  pousse: { over: k => S('M100 46C100 38 101 32 104 26', '#4E8C3A', 2.6) + P('M104 28C96 16 84 20 86 30C94 34 100 32 104 28Z', '#79C66E') + P('M104 26C110 14 124 16 122 26C116 32 108 30 104 26Z', '#8FD47F') },
};
const EARRINGS = {
  aucun: () => '',
  puces: () => C(63, 105, 2.4, GOLD) + C(137, 105, 2.4, GOLD),
  creoles: () => C(63, 111, 6, 'none', `stroke="${GOLD}" stroke-width="2"`) + C(137, 111, 6, 'none', `stroke="${GOLD}" stroke-width="2"`),
  perles: () => C(63, 107, 3.2, '#FFFDF6') + C(137, 107, 3.2, '#FFFDF6') + C(62, 106, 1, '#fff'),
  etoiles: () => both(S('M63 104V110', GOLD, 1.4) + star(63, 114, 4.4, GOLD)),
  gouttes: () => both(S('M63 104V108', GOLD, 1.4) + P('M63 108C60 113 60 118 63 120C66 118 66 113 63 108Z', '#2DB6A3')),
  multiples: () => both(C(63, 105, 2, GOLD) + C(61.6, 99, 1.6, GOLD) + C(61, 93.6, 1.4, '#BFC5CE')),
};
const NECKS = {
  aucun: () => '',
  chaine: () => S('M84 147Q100 168 116 147', GOLD, 1.6),
  pendentif: () => S('M84 147Q100 166 116 147', GOLD, 1.4) + heart(100, 163, 4.6, '#E2445C'),
  perles: () => Array.from({ length: 9 }, (_, i) => { const t = i / 8, x = 84 + 32 * t, y = 147 + 15 * 4 * t * (1 - t); return C(x.toFixed(1), y.toFixed(1), 2.2, '#FFFDF6'); }).join(''),
  ras: () => S('M87 133Q100 138 113 133', INK, 3.4) + C(100, 137, 2, GOLD),
  echarpe: k => P('M74 146C78 136 122 136 126 146C128 156 116 162 100 162C84 162 72 156 74 146Z', k.neck) + P('M108 156L116 190L104 192L98 160Z', dk(k.neck, .12)) + S('M110 166L114 166M111 174L115 174M112 182L116 182', lt(k.neck, .4), 1.4),
  noeudpap: k => P('M100 154L86 146V162Z', k.neck) + P('M100 154L114 146V162Z', k.neck) + C(100, 154, 3.4, dk(k.neck, .25)),
  cravate: k => P('M96 152H104L106 158L102 188L100 192L98 188L94 158Z', k.neck) + P('M96 152H104L102 158H98Z', dk(k.neck, .25)),
  foulard: k => P('M78 150Q100 160 122 150L100 176Z', k.neck) + C(92, 158, 1.4, '#fff') + C(104, 160, 1.4, '#fff') + C(100, 168, 1.4, '#fff'),
};

/* ---------- Compagnons (épaule droite) ---------- */
const face2 = (x, y) => C(x - 5, y, 1.8, INK) + C(x + 5, y, 1.8, INK) + C(x - 4.4, y - .7, .6, '#fff') + C(x + 5.6, y - .7, .6, '#fff');
const PETS = {
  aucun: () => '',
  chat: () => P('M141 160L144 142L152 152Z', '#E8A15B') + P('M171 160L168 142L160 152Z', '#E8A15B') + E(156, 192, 24, 18, '#E8A15B') + C(156, 166, 16, '#E8A15B') + S('M150 152L152 158M162 152L160 158', '#C9793A', 2) + face2(156, 166) + P('M154 171H158L156 173Z', '#E2445C') + S('M138 170L146 171M138 175L146 173M174 170L166 171M174 175L166 173', INK, .9),
  chien: () => E(156, 194, 24, 18, '#C58B5A') + C(156, 167, 16, '#C58B5A') + P('M141 156C132 160 134 176 142 176C144 168 146 162 141 156Z', '#8A5A3A') + P('M171 156C180 160 178 176 170 176C168 168 166 162 171 156Z', '#8A5A3A') + E(156, 174, 8, 6, '#F1D7B8') + face2(156, 165) + E(156, 171, 3, 2.2, INK) + P('M154 176C155 180 157 180 158 176Z', '#E86A7E'),
  oiseau: () => S('M140 152L138 158M146 152L146 158', '#E0A030', 1.6) + E(143, 142, 13, 11, '#5FB6E8') + C(150, 133, 9, '#5FB6E8') + P('M136 142C130 136 128 146 134 150Z', '#3D8FC4') + P('M158 133L165 135L158 137Z', '#F2A541') + C(152, 131, 1.8, INK) + E(147, 145, 5, 4, '#BDE6FA'),
  grenouille: () => E(156, 194, 25, 17, '#79C66E') + E(156, 172, 20, 13, '#79C66E') + C(146, 160, 7, '#79C66E') + C(166, 160, 7, '#79C66E') + C(146, 160, 4, '#fff') + C(166, 160, 4, '#fff') + C(146, 160, 2.2, INK) + C(166, 160, 2.2, INK) + S('M148 176C152 180 160 180 164 176', INK, 1.6) + E(144, 174, 3, 2, '#F08AA0', 'opacity=".6"') + E(168, 174, 3, 2, '#F08AA0', 'opacity=".6"'),
  lapin: () => E(146, 140, 5, 16, '#F2EEF4') + E(166, 140, 5, 16, '#F2EEF4') + E(146, 142, 2.4, 11, '#F7B6CF') + E(166, 142, 2.4, 11, '#F7B6CF') + E(156, 194, 23, 18, '#F2EEF4') + C(156, 168, 15, '#F2EEF4') + face2(156, 167) + P('M154 172H158L156 174Z', '#F07C9A') + E(146, 174, 3, 2, '#F7B6CF', 'opacity=".7"') + E(166, 174, 3, 2, '#F7B6CF', 'opacity=".7"'),
  axolotl: () => S('M140 160L130 154M139 166L128 166M140 172L130 178M172 160L182 154M173 166L184 166M172 172L182 178', '#E96A9A', 3.4) + E(156, 194, 24, 16, '#F7B6CF') + E(156, 168, 18, 14, '#F7B6CF') + face2(156, 167) + S('M150 174C153 177 159 177 162 174', INK, 1.4),
  hamster: () => E(156, 192, 24, 18, '#E9C08E') + C(156, 170, 16, '#E9C08E') + C(144, 158, 5, '#E9C08E') + C(168, 158, 5, '#E9C08E') + C(144, 158, 2.6, '#F2A7B7') + C(168, 158, 2.6, '#F2A7B7') + E(156, 176, 9, 6, '#FFF4E4') + face2(156, 168) + C(156, 173, 1.6, '#E2445C') + E(144, 175, 4, 3, '#F2A7B7', 'opacity=".6"') + E(168, 175, 4, 3, '#F2A7B7', 'opacity=".6"'),
  robot: () => S('M156 152V144', '#8D97A8', 2) + C(156, 142, 3, '#F25C54') + `<rect x="138" y="152" width="36" height="28" rx="8" fill="#BFC5CE"/><rect x="143" y="158" width="26" height="14" rx="5" fill="#2B2433"/>` + C(150, 165, 2.6, '#7EF0D6') + C(162, 165, 2.6, '#7EF0D6') + `<rect x="136" y="182" width="40" height="24" rx="8" fill="#A9B1BE"/>` + C(156, 192, 3, GOLD),
  canard: () => E(156, 194, 22, 16, '#F6D447') + C(156, 170, 14, '#F6D447') + P('M156 174C162 172 170 174 170 177C170 180 162 181 156 178Z', '#F2A541') + C(151, 167, 2, INK) + C(161, 167, 2, INK) + P('M154 156C156 150 160 152 158 157Z', '#F6D447'),
  renard: () => {
    const rust = '#CD5D35';
    const cream = '#FFF1D8';
    return E(151, 182, 16, 16, rust)
      + P('M145 184C135 190 120 186 121 175C129 178 135 167 144 171C152 174 151 181 145 184Z', '#E17D45')
      + P('M127 176C129 180 135 181 139 180C134 187 121 184 121 175C123 176 125 177 127 176Z', cream)
      + P('M138 157L135 137Q144 140 151 148Q158 139 166 137L163 157Z', rust)
      + P('M139 142L150 150L141 153ZM163 142L152 150L162 153Z', '#F2A183')
      + P('M151 147C160 147 166 152 169 161Q161 174 151 175Q141 174 133 161C136 152 142 147 151 147Z', '#E17D45')
      + P('M133 161Q143 154 151 166Q159 154 169 161Q161 174 151 175Q141 174 133 161Z', cream)
      + face2(151, 158) + E(151, 166, 2.7, 1.8, INK);
  },
  chouette: () => E(151, 171, 17, 21, '#865C61')
    + E(151, 176, 12, 14, '#DFB9A4')
    + E(138, 173, 5, 11, '#6F4A57', 'transform="rotate(12 138 173)"')
    + E(164, 173, 5, 11, '#6F4A57', 'transform="rotate(-12 164 173)"')
    + P('M134 156L135 135L146 141H156L167 135L168 156Q165 168 151 170Q137 168 134 156Z', '#865C61')
    + C(144, 154, 8, '#FFF1D8') + C(158, 154, 8, '#FFF1D8')
    + C(144, 154, 3.2, INK) + C(158, 154, 3.2, INK)
    + C(145, 153, 1, '#fff') + C(159, 153, 1, '#fff')
    + P('M147.5 159H154.5L151 165Z', GOLD)
    + S('M144 177L146 179L148 177M152 177L154 179L156 177M148 183L150 185L152 183', '#A57470', 1.3)
    + S('M144 190V194M148 190V194M154 190V194M158 190V194', '#E2A272', 1.6),
  luciole: () => C(153, 158, 22, '#F8DC78', 'opacity=".18"')
    + C(153, 158, 16, '#F8DC78', 'opacity=".25"')
    + star(170, 135, 5, '#FFF1A4') + star(131, 167, 4, '#FFF1A4')
    + E(142, 149, 6, 12, '#AFECDF', 'transform="rotate(-36 142 149)"')
    + E(164, 149, 6, 12, '#AFECDF', 'transform="rotate(36 164 149)"')
    + E(153, 158, 8, 12, '#FFD559') + E(153, 160, 4.5, 6, '#FFF1A4')
    + S('M150 140Q147 135 143 135M156 140Q159 135 163 135', INK, 1.4)
    + C(153, 145, 7, '#3C3A53')
    + C(150.7, 145, 1.1, '#fff') + C(155.3, 145, 1.1, '#fff'),
};

/* ---------- Fonds ---------- */
const BGPAT = {
  uni: () => '',
  pois: k => { let s = ''; for (let y = 10; y < 200; y += 20) for (let x = 10 + (y / 20 % 2) * 10; x < 200; x += 20) s += C(x, y, 2.6, k.bgTone); return s; },
  rayures: k => S('M-20 40L40 -20M-20 90L90 -20M-20 140L140 -20M-20 190L190 -20M10 210L210 10M60 210L210 60M110 210L210 110M160 210L210 160', k.bgTone, 11),
  etoiles: k => [[22, 30, 8], [170, 40, 10], [40, 150, 6], [178, 140, 7], [150, 18, 5], [18, 92, 5], [182, 92, 4]].map(([x, y, r]) => star(x, y, r, k.bgTone)).join(''),
  confettis: () => [[24, 28, '#F4D447', 20], [170, 24, '#EC5A9E', -30], [180, 120, '#3D7CE0', 40], [18, 132, '#2DB6A3', -10], [40, 70, '#F38B37', 60], [160, 70, '#79C66E', 15], [30, 180, '#9A5BE3', -40], [176, 176, '#F4D447', 25], [100, 14, '#2DB6A3', 70]].map(([x, y, c, a]) => `<rect x="${x - 5}" y="${y - 2}" width="10" height="4" rx="1.5" fill="${c}" transform="rotate(${a} ${x} ${y})"/>`).join(''),
  damier: k => { let s = ''; for (let y = 0; y < 200; y += 25) for (let x = 0; x < 200; x += 25) if ((x + y) / 25 % 2) s += `<rect x="${x}" y="${y}" width="25" height="25" fill="${k.bgTone}"/>`; return s; },
  rayons: k => Array.from({ length: 12 }, (_, i) => { const a = i * Math.PI / 6, b = a + Math.PI / 12; return P(`M100 96L${(100 + 160 * Math.cos(a)).toFixed(1)} ${(96 + 160 * Math.sin(a)).toFixed(1)}L${(100 + 160 * Math.cos(b)).toFixed(1)} ${(96 + 160 * Math.sin(b)).toFixed(1)}Z`, k.bgTone); }).join(''),
  vagues: k => [30, 70, 110, 150, 190].map(y => S(`M-10 ${y}q15 -10 30 0t30 0t30 0t30 0t30 0t30 0t30 0t30 0`, k.bgTone, 5)).join(''),
  coeurs: k => [[26, 34, 7], [172, 30, 6], [20, 140, 6], [180, 130, 8], [160, 86, 4], [40, 88, 4]].map(([x, y, s]) => heart(x, y, s, k.bgTone)).join(''),
  anneau: k => C(100, 92, 70, 'none', `stroke="${k.bgTone}" stroke-width="12"`) + C(100, 92, 86, 'none', `stroke="${k.bgTone}" stroke-width="3"`),
  nuages: k => [[36, 40], [160, 30], [170, 120], [26, 128]].map(([x, y]) => C(x, y, 10, k.bgTone) + C(x + 11, y - 4, 12, k.bgTone) + C(x + 22, y, 9, k.bgTone) + `<rect x="${x}" y="${y}" width="22" height="9" fill="${k.bgTone}"/>`).join(''),
  aurore: k => {
    const teal = mix(k.bg, '#72D8BD', .58);
    const pink = mix(k.bg, '#EFD2F6', .48);
    return P('M-20 66C36 74 52 15 109 22C160 29 164 62 220 43V60C165 78 151 42 108 38C51 32 41 90 -20 81Z', teal)
      + P('M-20 83C42 88 60 41 105 44C155 48 164 86 220 63V73C167 98 151 60 103 55C56 50 42 103 -20 96Z', pink)
      + P('M-20 137C30 124 48 144 103 142C151 140 181 103 220 109V119C180 114 154 152 102 153C50 154 31 136 -20 148Z', teal, 'opacity=".48"');
  },
  constellations: k => {
    const starColor = lum(k.bg) > .6 ? dk(k.bg, .38) : lt(k.bg, .72);
    const lineColor = mix(k.bg, starColor, .58);
    return S('M29 79L48 60L34 44M29 79L42 106M165 47L178 66L157 85L174 108', lineColor, 1.3)
      + star(48, 60, 4.8, starColor) + star(157, 85, 5.2, starColor)
      + [[29, 79], [34, 44], [42, 106], [165, 47], [178, 66], [174, 108], [91, 23], [113, 15], [27, 119], [163, 123]]
        .map(([x, y], i) => C(x, y, i < 6 ? 2 : 1.4, starColor)).join('');
  },
  foret: k => {
    const tree = (x, y, height, color) => P(`M0 0L16 25H8L21 48H5V56H-5V48H-21L-8 25H-16Z`, color, `transform="translate(${x} ${y}) scale(${height / 56})"`);
    const mist = mix(k.bg, '#84A88D', .4);
    const moss = mix(k.bg, '#406E57', .54);
    return P('M-20 130Q39 106 86 128T220 121V220H-20Z', mist)
      + tree(33, 75, 68, mist) + tree(55, 98, 50, moss)
      + tree(157, 86, 61, mist) + tree(177, 69, 78, moss)
      + tree(23, 100, 55, moss);
  },
};

export const DEFAULT = { skin: '#BC7A52', face: 'ovale', cheeks: 'rose', eyes: 'rond', eyeColor: '#5E3B22', brows: 'naturels', nose: 'point', mouth: 'sourire', lips: '',
  hair: 'chignon', hairColor: '#2D211E', beard: 'aucune', top: 'tshirt', topColor: '#2F7A70', pattern: 'uni', glasses: 'aucune', frame: '#2B2433',
  hat: 'aucun', hatColor: '#B84E30', earrings: 'aucun', neck: 'aucun', neckColor: '#E37667', pet: 'aucun', bg: '#FAEDCF', bgPattern: 'uni' };

export function render(input, { size = 200, view = '0 0 200 200', round = false, label = '' } = {}) {
  const c = { ...DEFAULT, ...input };
  const id = 'av' + (++uid);
  const k = {
    skin: c.skin, shade: dk(c.skin, .2), hair: c.hairColor, hairShade: dk(c.hairColor, .22), hairLight: lt(c.hairColor, .3),
    brow: lum(c.hairColor) > .62 ? dk(c.hairColor, .45) : dk(c.hairColor, .12), eyes: c.eyeColor,
    lip: c.lips || dk(mix(c.skin, '#B5475A', .45), .35), lipFill: c.lips || mix(c.skin, '#C2475C', .6),
    cloth: c.topColor, clothShade: dk(c.topColor, .2), patternColor: lum(c.topColor) > .75 ? dk(c.topColor, .3) : lt(c.topColor, .4),
    frame: c.frame, hat: c.hatColor, neck: c.neckColor, bg: c.bg, bgTone: lum(c.bg) > .7 ? dk(c.bg, .08) : lt(c.bg, .16),
  };
  const hat = HATS[c.hat] || HATS.aucun;
  let hair = HAIRS[c.hair] || HAIRS.court;
  if (hat.covers && hair.vol) hair = HAIRS[COVERED];
  const face = FACES[c.face] || FACES.ovale;
  const top = TOPS[c.top] || TOPS.tshirt;
  const ex = 100 - face.w + 1;
  let s = `<rect x="-20" y="-20" width="240" height="240" fill="${c.bg}"/>` + (BGPAT[c.bgPattern] || BGPAT.uni)(k);
  if (!hat.hides && hair.back) s += hair.back(k);
  if (top.under) s += top.under(k);
  if (top.skin) s += P('M24 200C26 170 46 154 80 149H120C154 154 174 170 176 200Z', k.skin);
  s += P('M87 116V152C92 158 108 158 113 152V116Z', k.skin) + P('M87 120V130C94 140 106 140 113 130V120Z', k.shade, 'opacity=".75"');
  if (top.pre) s += top.pre(k);
  s += `<clipPath id="${id}t"><path d="${top.main}"/></clipPath>` + P(top.main, k.cloth) + `<g clip-path="url(#${id}t)">${(PATTERNS[c.pattern] || PATTERNS.uni)(k)}</g>`;
  if (top.over) s += top.over(k);
  s += (NECKS[c.neck] || NECKS.aucun)(k);
  if (hat.mid) s += hat.mid(k);
  if (!hat.hides) s += E(ex, 97, 7, 9.6, k.skin) + E(200 - ex, 97, 7, 9.6, k.skin) + S(`M${ex - 1.6} 92.6q4 4 0 9M${201.6 - ex} 92.6q-4 4 0 9`, k.shade, 1.8);
  s += P(face.d, k.skin);
  s += (CHEEKS[c.cheeks] || CHEEKS.aucun)(k);
  s += (NOSES[c.nose] || NOSES.point)(k);
  s += (MOUTHS[c.mouth] || MOUTHS.sourire)(k);
  s += (BEARDS[c.beard] || BEARDS.aucune)(k);
  s += (EYES[c.eyes] || EYES.rond)(k);
  if (!hat.hides) s += hair.front(k);
  s += (BROWS[c.brows] || BROWS.naturels)(k);
  s += (GLASSES[c.glasses] || GLASSES.aucune)(k);
  if (!hat.hides) s += (EARRINGS[c.earrings] || EARRINGS.aucun)(k);
  if (hat.over) s += hat.over(k);
  if (c.pet && c.pet !== 'aucun') s += `<g transform="translate(-6 -10)">${(PETS[c.pet] || PETS.aucun)(k)}</g>`;
  const clip = round ? `<clipPath id="${id}r"><circle cx="100" cy="100" r="100"/></clipPath>` : '';
  const a11y = label ? `role="img" aria-label="${String(label).replace(/[&<>"']/g, ch => `&#${ch.charCodeAt(0)};`)}"` : 'aria-hidden="true" focusable="false"';
  return `<svg class="avatar-svg" viewBox="${view}" width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg" ${a11y}>${clip}<g${round ? ` clip-path="url(#${id}r)"` : ''}>${s}</g></svg>`;
}

const earlyDrawings = {
  renard: () => {
    const rust = '#CD5D35';
    const cream = '#FFF1D8';
    return E(151, 182, 16, 16, rust)
      + P('M145 184C135 190 120 186 121 175C129 178 135 167 144 171C152 174 151 181 145 184Z', '#E17D45')
      + P('M127 176C129 180 135 181 139 180C134 187 121 184 121 175C123 176 125 177 127 176Z', cream)
      + P('M138 157L135 137Q144 140 151 148Q158 139 166 137L163 157Z', rust)
      + P('M139 142L150 150L141 153ZM163 142L152 150L162 153Z', '#F2A183')
      + P('M151 147C160 147 166 152 169 161Q161 174 151 175Q141 174 133 161C136 152 142 147 151 147Z', '#E17D45')
      + P('M133 161Q143 154 151 166Q159 154 169 161Q161 174 151 175Q141 174 133 161Z', cream)
      + face2(151, 158) + E(151, 166, 2.7, 1.8, INK);
  },
  chouette: () => E(151, 171, 17, 21, '#865C61')
    + E(151, 176, 12, 14, '#DFB9A4')
    + E(138, 173, 5, 11, '#6F4A57', 'transform="rotate(12 138 173)"')
    + E(164, 173, 5, 11, '#6F4A57', 'transform="rotate(-12 164 173)"')
    + P('M134 156L135 135L146 141H156L167 135L168 156Q165 168 151 170Q137 168 134 156Z', '#865C61')
    + C(144, 154, 8, '#FFF1D8') + C(158, 154, 8, '#FFF1D8')
    + C(144, 154, 3.2, INK) + C(158, 154, 3.2, INK)
    + C(145, 153, 1, '#fff') + C(159, 153, 1, '#fff')
    + P('M147.5 159H154.5L151 165Z', GOLD)
    + S('M144 177L146 179L148 177M152 177L154 179L156 177M148 183L150 185L152 183', '#A57470', 1.3)
    + S('M144 190V194M148 190V194M154 190V194M158 190V194', '#E2A272', 1.6),
  luciole: () => C(153, 158, 22, '#F8DC78', 'opacity=".18"')
    + C(153, 158, 16, '#F8DC78', 'opacity=".25"')
    + star(170, 135, 5, '#FFF1A4') + star(131, 167, 4, '#FFF1A4')
    + E(142, 149, 6, 12, '#AFECDF', 'transform="rotate(-36 142 149)"')
    + E(164, 149, 6, 12, '#AFECDF', 'transform="rotate(36 164 149)"')
    + E(153, 158, 8, 12, '#FFD559') + E(153, 160, 4.5, 6, '#FFF1A4')
    + S('M150 140Q147 135 143 135M156 140Q159 135 163 135', INK, 1.4)
    + C(153, 145, 7, '#3C3A53')
    + C(150.7, 145, 1.1, '#fff') + C(155.3, 145, 1.1, '#fff'),
  aurore: k => {
    const teal = mix(k.bg, '#72D8BD', .58);
    const pink = mix(k.bg, '#EFD2F6', .48);
    return P('M-20 66C36 74 52 15 109 22C160 29 164 62 220 43V60C165 78 151 42 108 38C51 32 41 90 -20 81Z', teal)
      + P('M-20 83C42 88 60 41 105 44C155 48 164 86 220 63V73C167 98 151 60 103 55C56 50 42 103 -20 96Z', pink)
      + P('M-20 137C30 124 48 144 103 142C151 140 181 103 220 109V119C180 114 154 152 102 153C50 154 31 136 -20 148Z', teal, 'opacity=".48"');
  },
  constellations: k => {
    const starColor = lum(k.bg) > .6 ? dk(k.bg, .38) : lt(k.bg, .72);
    const lineColor = mix(k.bg, starColor, .58);
    return S('M29 79L48 60L34 44M29 79L42 106M165 47L178 66L157 85L174 108', lineColor, 1.3)
      + star(48, 60, 4.8, starColor) + star(157, 85, 5.2, starColor)
      + [[29, 79], [34, 44], [42, 106], [165, 47], [178, 66], [174, 108], [91, 23], [113, 15], [27, 119], [163, 123]]
        .map(([x, y], i) => C(x, y, i < 6 ? 2 : 1.4, starColor)).join('');
  },
  foret: k => {
    const tree = (x, y, height, color) => P(`M0 0L16 25H8L21 48H5V56H-5V48H-21L-8 25H-16Z`, color, `transform="translate(${x} ${y}) scale(${height / 56})"`);
    const mist = mix(k.bg, '#84A88D', .4);
    const moss = mix(k.bg, '#406E57', .54);
    return P('M-20 130Q39 106 86 128T220 121V220H-20Z', mist)
      + tree(33, 75, 68, mist) + tree(55, 98, 50, moss)
      + tree(157, 86, 61, mist) + tree(177, 69, 78, moss)
      + tree(23, 100, 55, moss);
  },
};

// Les profils existants gardent leur avatar généré à partir du catalogue d’origine.
export const STARTER_OPTIONS = { hair: Object.keys(HAIRS), eyes: [...PALETTES.eyes], cloth: [...PALETTES.cloth] };

const archivedScenes = [
  { id: 'renard', slot: 'pet', draw: earlyDrawings.renard },
  { id: 'chouette', slot: 'pet', draw: earlyDrawings.chouette },
  { id: 'luciole', slot: 'pet', draw: earlyDrawings.luciole },
  { id: 'aurore', slot: 'bgPattern', draw: earlyDrawings.aurore },
  { id: 'constellations', slot: 'bgPattern', draw: earlyDrawings.constellations },
  { id: 'foret', slot: 'bgPattern', draw: earlyDrawings.foret },
];
const catalogs = {
  hair: HAIRS, glasses: GLASSES, hat: HATS, earrings: EARRINGS, neck: NECKS,
  top: TOPS, pattern: PATTERNS, cheeks: CHEEKS, eyes: EYES, mouth: MOUTHS,
  brows: BROWS, beard: BEARDS, pet: PETS, bgPattern: BGPAT,
};
const accessoryColors = { glasses: 'frame', hat: 'hat', earrings: 'frame', neck: 'neck' };

for (const option of [...hairOptions, ...accessoryOptions, ...clothingOptions, ...faceOptions, ...sceneOptions(archivedScenes), ...funOptions, ...culteOptions]) {
  const { id, slot, draw } = option;
  const catalog = catalogs[slot];
  const context = k => ({
    ...k, hairColor: k.hair, topColor: k.cloth, accent: option.accent ?? k[accessoryColors[slot]],
  });

  if (slot === 'hair') {
    catalog[id] = {
      vol: option.vol,
      front: k => draw(context(k)),
      ...(option.back ? { back: k => option.back(context(k)) } : {}),
    };
  } else if (slot === 'hat') {
    catalog[id] = { covers: option.covers, hides: option.hides, over: k => draw(context(k)) };
  } else if (slot === 'top') {
    const baseTop = TOPS[option.base || 'tshirt'];
    catalog[id] = { ...baseTop, over: k => (baseTop.over?.(k) ?? '') + draw(context(k)) };
  } else {
    catalog[id] = k => draw(context(k));
  }
}

for (const [palette, additions] of Object.entries(paletteAdditions)) {
  PALETTES[palette].push(...additions);
}

export const OPTIONS = {
  face: Object.keys(FACES), cheeks: Object.keys(CHEEKS), eyes: Object.keys(EYES), brows: Object.keys(BROWS), nose: Object.keys(NOSES),
  mouth: Object.keys(MOUTHS), hair: Object.keys(HAIRS), beard: Object.keys(BEARDS), top: Object.keys(TOPS), pattern: Object.keys(PATTERNS),
  glasses: Object.keys(GLASSES), hat: Object.keys(HATS), earrings: Object.keys(EARRINGS), neck: Object.keys(NECKS), pet: Object.keys(PETS), bgPattern: Object.keys(BGPAT),
};
export const naturalLip = skin => dk(mix(skin, '#B5475A', .45), .35);
