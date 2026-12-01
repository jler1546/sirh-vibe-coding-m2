// Lot « culte et bureau » du studio avatar : clins d'œil au cinéma (archétypes, sans nom ni logo),
// compagnons de bureau et pins d'ancienneté. Ajouts uniquement : aucune option existante n'est modifiée,
// et les avatars par défaut ne les utilisent pas. Grille native de 200 × 200.
const INK = '#2B2433';
const GOLD = '#E9B949';
const P = (d, fill, x = '') => `<path d="${d}" fill="${fill}" ${x}/>`;
const S = (d, stroke, w, x = '') => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${x}/>`;
const C = (cx, cy, r, fill, x = '') => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" ${x}/>`;
const E = (cx, cy, rx, ry, fill, x = '') => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}" ${x}/>`;
const R = (x, y, w, h, rx, fill, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" ${extra}/>`;
const mirror = s => `<g transform="translate(200 0) scale(-1 1)">${s}</g>`;
const both = s => s + mirror(s);
const rgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
const dk = (h, t) => '#' + rgb(h).map(v => Math.round(v * (1 - t) + 0x1E * t).toString(16).padStart(2, '0')).join('');
const eyes = (x, y, gap = 4.5) => C(x - gap, y, 1.7, INK) + C(x + gap, y, 1.7, INK) + C(x - gap + .5, y - .6, .55, '#FFF') + C(x + gap + .5, y - .6, .55, '#FFF');
const smile = (x, y) => S(`M${x - 4} ${y}Q${x} ${y + 3} ${x + 4} ${y}`, INK, 1.3);
const label = (x, y, text, size, fill) => `<text x="${x}" y="${y}" text-anchor="middle" font-family="Arial, sans-serif" font-weight="700" font-size="${size}" fill="${fill}">${text}</text>`;

/* ---------- Clins d'œil au cinéma ---------- */
// Jeune sorcier : fines lunettes rondes et cicatrice en éclair sur le front.
function wizardGlasses(k) {
  return both(C(84, 94, 10, 'none', `stroke="${k.accent}" stroke-width="1.8"`) + S('M74 92L63 90', k.accent, 1.6))
    + S('M94 93Q100 90 106 93', k.accent, 1.6)
    + S('M93 55L98 61L93.5 62.5L99 70', '#B84E30', 1.8);
}
function houseScarf() {
  const red = '#8E2430', gold = '#E0B04B';
  const stripes = [0, 1, 2, 3].map(i => R(108, 160 + i * 8, 11, 3, 0, gold)).join('');
  return S('M74 146Q100 162 126 146', red, 10) + S('M80 150Q100 160 120 150', gold, 2.2, 'stroke-dasharray="5 5"')
    + `<g transform="rotate(-8 113 172)">${R(107, 152, 13, 38, 2, red)}${stripes}${S('M108 191V196M111 191V197M114 191V196M117 191V197', red, 1.4)}</g>`;
}
// Aventurier : chapeau de feutre à bord large.
function adventurerHat(k) {
  const felt = k.accent, shade = dk(felt, .25);
  return P('M66 72C66 46 80 36 100 36C120 36 134 46 134 72Z', felt)
    + S('M86 44Q100 53 114 44', shade, 2.2)
    + R(65, 62, 70, 9, 2, dk(felt, .55))
    + P('M38 78C54 64 146 64 162 78C166 86 152 88 141 84C115 75 85 75 59 84C48 88 34 86 38 78Z', shade);
}
// Chevalier des étoiles : bure à capuche, ceinture.
function knightRobe(k) {
  const cloth = k.cloth;
  return P('M64 154C68 136 84 130 100 132C116 130 132 136 136 154Q100 142 64 154Z', dk(cloth, .28))
    + P('M84 148L100 178L116 148Z', '#E8DCC0')
    + P('M70 152L100 200H58L46 168Z', dk(cloth, .12)) + P('M130 152L100 200H142L154 168Z', dk(cloth, .12))
    + R(54, 186, 92, 6, 1, '#5A3A22') + R(96, 184, 8, 10, 1.5, GOLD);
}
function lightSaber() {
  return `<g transform="rotate(32 160 182)">${R(154, 108, 12, 70, 6, '#5BE37A', 'opacity=".28"')}${R(157, 112, 6, 64, 3, '#D9FFE3')}`
    + `${R(155.5, 174, 9, 26, 2, '#8D97A8')}${R(155.5, 178, 9, 3, 0, INK)}${R(155.5, 186, 9, 2, 0, INK)}${C(160, 193, 1.6, '#E2445C')}</g>`;
}
function littleAlien() {
  const green = '#8BD17C';
  return S('M148 156L142 140M164 156L170 140', green, 2.4) + C(142, 139, 3.4, '#F4D447') + C(170, 139, 3.4, '#F4D447')
    + E(156, 193, 17, 13, green) + E(156, 168, 17, 14, green)
    + `<g transform="rotate(-18 149 167)">${E(149, 167, 5.5, 3.6, INK)}</g><g transform="rotate(18 163 167)">${E(163, 167, 5.5, 3.6, INK)}</g>`
    + C(147.5, 166, 1.1, '#FFF') + C(161.5, 166, 1.1, '#FFF') + smile(156, 175)
    + S('M140 188L132 182M172 188L180 182', green, 4) + C(180, 181, 2.4, '#FFE58A', 'opacity=".9"');
}
function littleDino() {
  const green = '#6FB36A', belly = '#CFE8B4';
  return P('M170 190Q186 192 194 178Q190 196 172 200Z', green)
    + [150, 160, 170].map(x => P(`M${x - 4} ${182 - (x - 150) * .2}L${x} ${172 - (x - 150) * .2}L${x + 4} ${182 - (x - 150) * .2}Z`, '#4F8F4C')).join('')
    + E(160, 192, 20, 14, green) + E(156, 195, 11, 8, belly)
    + C(146, 166, 12, green) + E(136, 171, 10, 6.5, green)
    + C(147, 162, 2, INK) + C(147.6, 161.3, .6, '#FFF') + C(130, 168, .9, INK)
    + S('M128 175Q136 178 144 174', INK, 1.2) + P('M131 175L133 178L135 175.6ZM137 176L139 179L141 175.5Z', '#FFF')
    + S('M146 184L140 188M150 186L145 191', green, 3);
}
// Fonds : pluie de code, hyperespace, pellicule de cinéma.
function codeRain() {
  let s = '';
  for (let col = 0; col < 13; col++) {
    const x = 6 + col * 15.5, offset = (col * 37) % 60;
    for (let row = 0; row < 14; row++) {
      const y = (offset + row * 15) % 210 - 6, fade = ((row + col) % 5 + 1) / 6;
      s += R(x.toFixed(1), y, 4, row % 3 ? 7 : 4, 1, '#3BE37A', `opacity="${(fade * .55).toFixed(2)}"`);
    }
  }
  return s;
}
function hyperspace(k) {
  let s = '';
  for (let i = 0; i < 28; i++) {
    const a = i * 2 * Math.PI / 28 + (i % 3) * .05, r1 = 70 + (i * 13) % 30, r2 = r1 + 20 + (i * 7) % 26;
    const pt = r => [(100 + r * Math.cos(a)).toFixed(1), (92 + r * Math.sin(a)).toFixed(1)];
    const [x1, y1] = pt(r1), [x2, y2] = pt(r2);
    s += S(`M${x1} ${y1}L${x2} ${y2}`, i % 2 ? '#FFFFFF' : k.bgTone, i % 4 ? 1.6 : 2.6, 'opacity=".8"');
  }
  return s;
}
function filmStrip() {
  const strip = y => R(-4, y, 208, 22, 0, '#252D3B') + Array.from({ length: 12 }, (_, i) => R(4 + i * 17, y + 6, 9, 10, 2, '#F3F0EA', 'opacity=".9"')).join('');
  return strip(0) + strip(178);
}

/* ---------- Compagnons de bureau ---------- */
function growingPlant() {
  const leaf = (x, y, a, s) => `<g transform="rotate(${a} ${x} ${y})">${E(x, y, 6 * s, 11 * s, '#4F9A5A')}${S(`M${x} ${y + 10 * s}V${y - 9 * s}`, '#357A44', 1)}</g>`;
  return S('M156 170V146M156 160L146 150M156 154L166 142', '#357A44', 2)
    + leaf(144, 146, -40, 1) + leaf(168, 138, 35, 1.1) + leaf(156, 136, 0, .9) + leaf(150, 160, -70, .8) + leaf(163, 158, 70, .8)
    + P('M138 170H174L169 200H143Z', '#C9734D') + R(136, 166, 40, 7, 3, '#B4613F')
    + eyes(156, 183) + smile(156, 189);
}
function keyboardCat() {
  const orange = '#E8A15B';
  let keys = '';
  for (let r = 0; r < 2; r++) for (let c = 0; c < 6; c++) keys += R(137 + c * 7, 189 + r * 5, 5, 3.4, .8, '#F3F0EA');
  return R(132, 184, 50, 16, 3, '#8D97A8') + keys
    + E(158, 182, 20, 10, orange) + S('M176 184Q188 180 184 170', orange, 4)
    + C(142, 170, 10, orange) + P('M134 164L135 154L142 160Z', orange) + P('M150 164L149 154L142 160Z', orange)
    + S('M137 170Q139 172 141 170M143 170Q145 172 147 170', INK, 1.1) + P('M141 174H143L142 175.4Z', '#E2445C')
    + S('M150 176L156 180M163 176L167 180', '#C9793A', 1.4);
}
function chattyStapler() {
  return R(134, 190, 46, 9, 3, '#3E4453')
    + P('M134 182C134 170 142 166 150 166H176C182 166 184 172 180 178L176 186H138Z', '#C3312F')
    + R(140, 184, 40, 4, 1.5, '#8D97A8')
    + eyes(160, 174) + P('M150 186Q160 194 170 186Z', INK) + P('M154 186L156 189L158 186Z', '#FFF');
}
// Pins d'ancienneté, au revers.
const pin = years => () => C(124, 168, 9, GOLD) + C(124, 168, 7, '#F6D77A')
  + P('M118 175L114 188L119 185L121 190L124 176Z', '#36579A') + P('M130 175L134 188L129 185L127 190L124 176Z', '#E08A6D')
  + C(124, 168, 9, GOLD) + C(124, 168, 7, '#F6D77A') + label(124, 171.2, years, years.length > 1 ? 7.4 : 8.6, INK);

export const culteOptions = [
  { id: 'lunettes-sorcier', slot: 'glasses', draw: wizardGlasses },
  { id: 'echarpe-rouge-or', slot: 'neck', draw: houseScarf },
  { id: 'chapeau-aventurier', slot: 'hat', covers: 1, draw: adventurerHat },
  { id: 'bure-de-chevalier', slot: 'top', base: 'tshirt', draw: knightRobe },
  { id: 'sabre-lumineux', slot: 'pet', draw: lightSaber },
  { id: 'petit-extraterrestre', slot: 'pet', draw: littleAlien },
  { id: 'petit-dinosaure', slot: 'pet', draw: littleDino },
  { id: 'pluie-de-code', slot: 'bgPattern', draw: codeRain },
  { id: 'hyperespace', slot: 'bgPattern', draw: hyperspace },
  { id: 'pellicule-cinema', slot: 'bgPattern', draw: filmStrip },
  { id: 'plante-qui-pousse', slot: 'pet', draw: growingPlant },
  { id: 'chat-clavier', slot: 'pet', draw: () => `<g transform="translate(-10 -4)">${keyboardCat()}</g>` },
  { id: 'agrafeuse-bavarde', slot: 'pet', draw: () => `<g transform="translate(-12 -6)">${chattyStapler()}</g>` },
  { id: 'pin-1-an', slot: 'neck', draw: pin('1') },
  { id: 'pin-5-ans', slot: 'neck', draw: pin('5') },
  { id: 'pin-10-ans', slot: 'neck', draw: pin('10') },
];
