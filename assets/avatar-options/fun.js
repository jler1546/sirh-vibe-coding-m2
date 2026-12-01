// Lot « fun » du studio avatar : fêtes de fin d'année, bureau et clins d'œil à Synapse 360.
// Ajouts uniquement : aucune option existante n'est modifiée, et les avatars par défaut ne les utilisent pas.
// Dessins sur la grille native de 200 × 200 (tête centrée vers 100 × 92, buste en bas).
const INK = '#2B2433';
const SNOW = '#F7F3EC';
const GOLD = '#E9B949';
const P = (d, fill, x = '') => `<path d="${d}" fill="${fill}" ${x}/>`;
const S = (d, stroke, w, x = '') => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${x}/>`;
const C = (cx, cy, r, fill, x = '') => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" ${x}/>`;
const E = (cx, cy, rx, ry, fill, x = '') => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}" ${x}/>`;
const mirror = s => `<g transform="translate(200 0) scale(-1 1)">${s}</g>`;
const both = s => s + mirror(s);
const eyes = (x, y) => C(x - 4.5, y, 1.7, INK) + C(x + 4.5, y, 1.7, INK) + C(x - 4, y - .6, .55, '#FFF') + C(x + 5, y - .6, .55, '#FFF');
const ORBIT_RING = 'M 38.77 21.40 A 15 15 0 1 1 26.60 9.23';
// Le signe de Synapse 360 (orbite et point argile), centré en (x, y), largeur 48 × s.
const orbit = (x, y, s, ring, dot) => `<g transform="translate(${x - 24 * s} ${y - 24 * s}) scale(${s})"><path d="${ORBIT_RING}" fill="none" stroke="${ring}" stroke-width="6" stroke-linecap="round"/>${C(24, 24, 4.5, ring)}${C(34.61, 13.39, 4.5, dot)}</g>`;
const flake = (x, y, r, color) => [0, 60, 120].map(a => {
  const c = Math.cos(a * Math.PI / 180), s = Math.sin(a * Math.PI / 180);
  const px = v => (x + v * c).toFixed(1), py = v => (y + v * s).toFixed(1);
  return S(`M${px(-r)} ${py(-r)}L${px(r)} ${py(r)}`, color, r / 4.5);
}).join('') + C(x, y, r / 4, color);

/* ---------- Chapeaux ---------- */
function santaHat(k) {
  const red = k.accent;
  return P('M60 84C58 52 78 32 104 32C126 32 148 42 162 66C152 62 144 66 140 74L141 84Z', red)
    + S('M104 32C126 32 148 42 162 66', 'rgba(0,0,0,.12)', 3)
    + P('M55 76Q100 64 145 76L146 92Q100 80 54 92Z', SNOW)
    + S('M62 84Q100 74 138 84', '#E4DDD2', 1.4)
    + C(164, 70, 9, SNOW) + C(161, 67, 3, '#FFFFFF');
}
function reindeerAntlers(k) {
  const wood = '#9A6A42';
  const antler = S('M76 54L66 26M68 34L56 30M70 42L80 30M66 26L60 18M66 26L72 18', wood, 4.2);
  const ear = `<g transform="rotate(-28 60 64)">${E(60, 64, 9, 4.5, '#C89A6E')}${E(61, 64, 5, 2.2, '#F2C7B5')}</g>`;
  return S('M62 74Q100 30 138 74', k.accent, 5) + both(antler + ear) + C(100, 44, 3.4, '#E2445C') + C(99, 43, 1, '#FFFFFF');
}
function catEarHeadphones(k) {
  const band = k.accent;
  const ear = P('M68 52L70 30L86 42Z', band) + P('M71 47L72 36L80 42Z', '#F7B6CF');
  return S('M62 94C60 50 80 32 100 32C120 32 140 50 138 94', band, 7)
    + both(ear)
    + `<rect x="49" y="82" width="18" height="28" rx="8" fill="${band}"/><rect x="133" y="82" width="18" height="28" rx="8" fill="${band}"/>`
    + `<rect x="54" y="87" width="8" height="18" rx="4" fill="#7EF0D6" opacity=".85"/><rect x="138" y="87" width="8" height="18" rx="4" fill="#7EF0D6" opacity=".85"/>`
    + `<path d="M54 120l4 -5l3 4l4 -6" fill="none" stroke="#7EF0D6" stroke-width="1.6" stroke-linecap="round" opacity=".9"/>`;
}

/* ---------- Lunettes ---------- */
function newYearGlasses(k) {
  const f = k.accent;
  return both(C(84, 94, 10.5, 'none', `stroke="${f}" stroke-width="2.8"`) + C(84, 94, 10.5, f, 'fill-opacity=".14"') + S('M73.5 92L63 90', f, 2.4))
    + S('M95 93Q100 89.6 105 93', f, 2.4)
    + `<text x="100" y="80" text-anchor="middle" font-family="Arial, sans-serif" font-weight="700" font-size="12" fill="${f}" stroke="${INK}" stroke-width=".5">2027</text>`
    + [[70, 74, 2.6], [130, 72, 3], [138, 82, 1.8], [62, 80, 1.8]].map(([x, y, r]) => P(`M${x} ${y - r}L${x + r * .3} ${y - r * .3}L${x + r} ${y}L${x + r * .3} ${y + r * .3}L${x} ${y + r}L${x - r * .3} ${y + r * .3}L${x - r} ${y}L${x - r * .3} ${y - r * .3}Z`, GOLD)).join('');
}

/* ---------- Cou ---------- */
function synapseBadge() {
  return S('M84 146L95 176M116 146L105 176', '#36579A', 3.2)
    + S('M84 146L95 176M116 146L105 176', '#E08A6D', .9, 'stroke-dasharray="2 4"')
    + `<rect x="96" y="172" width="8" height="5" rx="1.5" fill="#BFC5CE"/>`
    + `<rect x="86" y="176" width="28" height="22" rx="4" fill="#FFFEFB" stroke="#CDBFB3" stroke-width="1"/>`
    + orbit(94, 185, .22, '#36579A', '#E08A6D')
    + S('M100 183H110M100 188H107', '#8A8F9C', 1.4)
    + `<rect x="86" y="193" width="28" height="5" rx="0" fill="#36579A"/>`;
}
function lightGarland() {
  const colors = ['#F4D447', '#E2445C', '#3D7CE0', '#79C66E', '#F38B37', '#9A5BE3'];
  let bulbs = '';
  for (let i = 0; i < 7; i++) {
    const t = (i + .5) / 7, x = 70 + 60 * t, y = 150 + 44 * t * (1 - t);
    const c = colors[i % colors.length];
    bulbs += C(x.toFixed(1), (y + 3).toFixed(1), 5.5, c, 'opacity=".28"')
      + `<rect x="${(x - 1.6).toFixed(1)}" y="${(y - 1.5).toFixed(1)}" width="3.2" height="2.4" rx=".6" fill="#3D4A3F"/>`
      + E(x.toFixed(1), (y + 3).toFixed(1), 2.6, 3.4, c);
  }
  return S('M70 150Q100 172 130 150', '#2F5A3A', 1.6) + bulbs;
}

/* ---------- Haut ---------- */
function christmasJumper(k) {
  const light = '#F3F0EA', red = '#C3312F';
  const zigzag = (y, from, to) => { let d = `M${from} ${y}`; for (let x = from; x < to; x += 8) d += `L${x + 4} ${y - 6}L${x + 8} ${y}`; return S(d, light, 2.4); };
  let dots = '';
  for (let x = 44; x < 160; x += 12) dots += C(x, 180, 1.8, (x / 12) % 2 < 1 ? light : GOLD);
  return zigzag(170, 36, 164) + zigzag(198, 28, 172)
    + dots
    + flake(66, 188, 4, light) + flake(134, 188, 4, light)
    + P('M100 181L107 192H93Z', '#2F7A70', `stroke="${light}" stroke-width="1"`) + P('M100 177L101.2 179.6L104 180L101.8 181.8L102.4 184.6L100 183.2L97.6 184.6L98.2 181.8L96 180L98.8 179.6Z', GOLD)
    + C(97, 188, 1.1, red) + C(103, 189, 1.1, GOLD);
}

/* ---------- Compagnons ---------- */
function coffeeMug() {
  return S('M150 152q-5 -6 0 -12q4 -6 0 -12M162 152q-5 -6 0 -12', '#CFC7BF', 2.2, 'opacity=".85"')
    + S('M172 170Q186 171 184 183Q182 193 172 191', '#F3F0EA', 5.5)
    + S('M172 170Q186 171 184 183Q182 193 172 191', '#D9D2C7', 1.2)
    + `<rect x="138" y="160" width="36" height="40" rx="7" fill="#F3F0EA"/>`
    + `<rect x="138" y="188" width="36" height="5" fill="#36579A"/>`
    + E(156, 161, 17, 3.6, '#6A3B27') + E(152, 160.4, 5, 1, '#8D5A34')
    + eyes(156, 174) + S('M151.5 179.5Q156 183 160.5 179.5', INK, 1.4)
    + E(146, 179, 3, 2, '#F07A8A', 'opacity=".45"') + E(166, 179, 3, 2, '#F07A8A', 'opacity=".45"');
}
function penguin() {
  const black = '#2B2433';
  return E(149, 199, 6, 2.6, '#F2A541') + E(163, 199, 6, 2.6, '#F2A541')
    + P('M138 178Q128 186 134 196Q140 190 141 182Z', black) + P('M174 178Q184 186 178 196Q172 190 171 182Z', black)
    + E(156, 186, 19, 20, black) + E(156, 190, 12.5, 15, SNOW)
    + C(156, 160, 14, black) + E(156, 162, 10, 8.5, SNOW)
    + eyes(156, 160) + P('M152 164.5L160 164.5L156 169.5Z', '#F2A541')
    + S('M143 172Q156 179 169 172', '#E2445C', 4.2) + P('M163 174L169 187L162.5 185.5Z', '#E2445C') + S('M164 180L167 179', SNOW, 1.2);
}
function snowman() {
  const edge = 'stroke="#BCCBDC" stroke-width="1.2"';
  return C(156, 187, 18, '#FFFFFF', edge) + C(156, 159, 12.5, '#FFFFFF', edge)
    + S('M139 180L128 172M128 172L124 174M128 172L127 168M173 180L184 172M184 172L188 174M184 172L185 168', '#8D5A34', 1.8)
    + eyes(156, 156) + P('M156 160L167 162.2L156 163.4Z', '#F38B37')
    + S('M151 165.5Q156 167.5 161 165.5', INK, 1, 'stroke-dasharray=".1 2.2"')
    + `<rect x="145" y="144" width="22" height="4" rx="1.5" fill="${INK}"/><rect x="149" y="132" width="14" height="13" rx="2" fill="${INK}"/><rect x="149" y="140" width="14" height="2.6" fill="#C3312F"/>`
    + S('M145 170Q156 175 167 170', '#36579A', 4) + P('M161 172L166 183L160.5 182Z', '#36579A')
    + C(156, 182, 1.6, INK) + C(156, 190, 1.6, INK) + C(156, 198, 1.6, INK);
}

/* ---------- Fonds ---------- */
function snowflakes(k) {
  return [[24, 28, 9], [176, 34, 11], [36, 150, 7], [172, 140, 8], [150, 12, 5], [16, 92, 6], [184, 92, 5], [54, 60, 4], [150, 68, 4], [28, 192, 6], [180, 190, 6]]
    .map(([x, y, r]) => flake(x, y, r, k.bgTone)).join('');
}
function synapseOrbits(k) {
  return [[26, 30, .55], [176, 36, .7], [22, 150, .45], [178, 150, .5], [100, 12, .3], [56, 196, .35], [150, 196, .35]]
    .map(([x, y, s]) => orbit(x, y, s, k.bgTone, '#E08A6D')).join('');
}
function stickyNotes(k) {
  const notes = [[26, 34, -10, '#F9E27D'], [174, 30, 8, '#F7B6CF'], [20, 128, 6, '#A8DCEB'], [180, 120, -8, '#B9E3A6'], [36, 182, 12, '#F7B6CF'], [168, 184, -6, '#F9E27D']];
  return notes.map(([x, y, a, c]) => `<g transform="rotate(${a} ${x} ${y})"><rect x="${x - 14}" y="${y - 14}" width="28" height="28" rx="1.5" fill="${c}"/>`
    + `<path d="M${x + 6} ${y + 14}L${x + 14} ${y + 6}V${y + 14}Z" fill="rgba(0,0,0,.1)"/>`
    + S(`M${x - 9} ${y - 5}H${x + 8}M${x - 9} ${y + 1}H${x + 5}M${x - 9} ${y + 7}H${x + 1}`, 'rgba(43,36,51,.35)', 1.3)
    + `<rect x="${x - 5}" y="${y - 17}" width="10" height="5" rx="1" fill="rgba(255,255,255,.55)"/></g>`).join('');
}

export const funOptions = [
  { id: 'bonnet-pere-noel', slot: 'hat', covers: 1, draw: santaHat },
  { id: 'bois-de-renne', slot: 'hat', draw: reindeerAntlers },
  { id: 'casque-oreilles-chat', slot: 'hat', draw: catEarHeadphones },
  { id: 'lunettes-2027', slot: 'glasses', draw: newYearGlasses },
  { id: 'badge-synapse', slot: 'neck', draw: synapseBadge },
  { id: 'guirlande-lumineuse', slot: 'neck', draw: lightGarland },
  { id: 'pull-de-noel', slot: 'top', base: 'tshirt', draw: christmasJumper },
  { id: 'mug-cafe', slot: 'pet', draw: coffeeMug },
  { id: 'pingouin', slot: 'pet', draw: penguin },
  { id: 'bonhomme-de-neige', slot: 'pet', draw: snowman },
  { id: 'flocons', slot: 'bgPattern', draw: snowflakes },
  { id: 'orbites-synapse', slot: 'bgPattern', draw: synapseOrbits },
  { id: 'post-its', slot: 'bgPattern', draw: stickyNotes },
];
