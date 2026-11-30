// pdf-generator.mjs — Génération d'un PDF 1.4 minimal côté serveur.
// Encodage WinAnsiEncoding : couvre les accents français et le symbole euro.
// Aucune dépendance externe : construit le fichier PDF octet par octet.

const MARGIN_LEFT = 70;
const CONTENT_WIDTH = 455;
// En-tête de 36 mm (102 pt) : logo, « Synapse 360 », SYNAPSE Services SAS, filet ardoise #36579A.
const HEADER_RULE_Y = 740;
const MARGIN_TOP = 712;
const MARGIN_BOTTOM = 66;
const LINE_HEIGHT = 16;
const PAGE_HEIGHT = 842; // A4 en points (72 dpi)
const PAGE_WIDTH = 595;

// Caractères qui doivent être échappés dans une chaîne PDF entre parenthèses
function escapePdfString(str) {
  return str.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

// Représente les octets WinAnsi dans une chaîne sérialisée en latin1.
// Les caractères sans équivalent sont remplacés par '?'.
function toLatin1(str) {
  return Array.from(str).map(ch => {
    const code = ch.codePointAt(0);
    if (code <= 0xff) return ch;
    // Remplacements fréquents français
    const map = { '\u2019': "'", '\u2018': "'", '\u201C': '"', '\u201D': '"',
      '\u2026': '...', '\u2013': '-', '\u2014': '-', '\u00A0': ' ',
      '\u2022': '-', '\u2027': '.', '\u00AB': '«', '\u00BB': '»',
      '\u20AC': '\x80', '\u202F': '\xA0' };
    if (map[ch]) return map[ch];
    return '?';
  }).join('');
}

// Couleurs de la charte « Ardoise et argile ».
const INK = '0.145 0.176 0.231';      // #252D3B
const MUTED = '0.349 0.373 0.416';    // #595F6A
const RULE = '0.910 0.867 0.827';     // #E8DDD3
const SURFACE = '0.961 0.933 0.902';  // #F5EEE6
const ACCENT_TEXT = '0.557 0.255 0.161'; // #8E4129

// Logo Synapse 360 (assets/logos/synapse360-icone-32.svg) tracé en vectoriel dans le PDF :
// anneau ouvert de 15 unités (trait 6, extrémités arrondies) et deux points de 4,5 unités,
// dans un carré de 48 unités ramené à `size` points, coin supérieur gauche en (x, top).
function brandLogoOps(x, top, size, ring, dot) {
  const f = n => n.toFixed(3);
  const arc = (cx, cy, r, from, to, segments) => {
    const rad = d => d * Math.PI / 180, step = (to - from) / segments, parts = [];
    parts.push(`${f(cx + r * Math.cos(rad(from)))} ${f(cy + r * Math.sin(rad(from)))} m`);
    for (let i = 0; i < segments; i += 1) {
      const a = rad(from + i * step), b = rad(from + (i + 1) * step), k = 4 / 3 * Math.tan((b - a) / 4);
      const x1 = cx + r * Math.cos(a), y1 = cy + r * Math.sin(a), x2 = cx + r * Math.cos(b), y2 = cy + r * Math.sin(b);
      parts.push(`${f(x1 - k * r * Math.sin(a))} ${f(y1 + k * r * Math.cos(a))} ${f(x2 + k * r * Math.sin(b))} ${f(y2 - k * r * Math.cos(b))} ${f(x2)} ${f(y2)} c`);
    }
    return parts.join(' ');
  };
  const scale = size / 48;
  return [
    'q', `${f(scale)} 0 0 ${f(-scale)} ${x} ${top} cm`,
    `${ring} RG 6 w 1 J`, `${arc(24, 24, 15, -9.98, 279.98, 4)} S`,
    `${ring} rg`, `${arc(24, 24, 4.5, 0, 360, 4)} h f`,
    `${dot} rg`, `${arc(34.61, 13.39, 4.5, 0, 360, 4)} h f`,
    'Q',
  ].join('\n');
}
const BRAND = '0.212 0.341 0.604';
const CLAY = '0.878 0.541 0.427';
function drawLogo() {
  return brandLogoOps(70, 812, 30, BRAND, CLAY);
}

function textLine(text, font, size, x, y, color = INK) {
  return `BT ${color} rg /${font} ${size} Tf ${x} ${y} Td (${escapePdfString(toLatin1(text))}) Tj ET`;
}

function buildContentStreams(title, blocks, signature) {
  const pages = [[]];
  let y = MARGIN_TOP;

  function reserve(height) {
    if (y - height < MARGIN_BOTTOM) {
      pages.push([]);
      y = MARGIN_TOP;
    }
  }

  function drawLine(text, font, size, height, color) {
    reserve(height);
    pages.at(-1).push(textLine(text, font, size, MARGIN_LEFT, y, color));
    y -= height;
  }

  // Bloc émetteur (gauche) et destinataire (droite), avant le titre, comme un courrier.
  const sender = blocks.find(block => block.type === 'sender');
  const recipient = blocks.find(block => block.type === 'recipient');
  if (sender || recipient) {
    const top = y;
    (sender?.lines || []).forEach((line, i) => pages.at(-1).push(textLine(line, i === 0 ? 'F2' : 'F1', 9.5, MARGIN_LEFT, top - i * 13, i === 0 ? INK : MUTED)));
    (recipient?.lines || []).forEach((line, i) => pages.at(-1).push(textLine(line, i === 0 ? 'F2' : 'F1', 10.5, 330, top - 6 - i * 14, i === 0 ? INK : MUTED)));
    y = top - Math.max((sender?.lines.length || 0) * 13, 6 + (recipient?.lines.length || 0) * 14) - 22;
  }

  for (const line of wrapText(title, 20)) drawLine(line, 'F2', 20, 26, BRAND);
  pages.at(-1).push(`q ${CLAY} RG 2 w ${MARGIN_LEFT} ${y + 14} m ${MARGIN_LEFT + 56} ${y + 14} l S Q`);
  y -= 16;

  for (const block of blocks) {
    if (block.type === 'sender' || block.type === 'recipient') continue;
    if (block.type === 'object') {
      const lines = wrapText(`Objet : ${block.text}`, 11);
      for (const line of lines) drawLine(line, 'F2', 11, LINE_HEIGHT);
      y -= 6;
      continue;
    }
    if (block.type === 'summary') {
      // Encadré récapitulatif : deux colonnes libellé / valeur sur fond crème.
      const rows = block.rows.filter(([, v]) => v != null && v !== '');
      const height = rows.length * 18 + 18;
      reserve(height + 8);
      pages.at(-1).push(`q ${SURFACE} rg ${MARGIN_LEFT} ${y - height + 12} ${CONTENT_WIDTH} ${height} re f Q`);
      pages.at(-1).push(`q ${CLAY} rg ${MARGIN_LEFT} ${y - height + 12} 3 ${height} re f Q`);
      let rowY = y - 6;
      for (const [label, value] of rows) {
        pages.at(-1).push(textLine(label, 'F1', 10, MARGIN_LEFT + 16, rowY, MUTED));
        pages.at(-1).push(textLine(String(value), 'F2', 10.5, MARGIN_LEFT + 170, rowY, INK));
        rowY -= 18;
      }
      y -= height + 10;
      continue;
    }
    if (block.type === 'field') {
      // Ligne à compléter à la main : libellé puis filet, sans chevauchement.
      reserve(LINE_HEIGHT + 6);
      pages.at(-1).push(textLine(block.label, 'F1', 11, MARGIN_LEFT, y, INK));
      pages.at(-1).push(`q ${RULE} RG 0.8 w ${MARGIN_LEFT + 170} ${y - 3} m ${MARGIN_LEFT + CONTENT_WIDTH} ${y - 3} l S Q`);
      y -= LINE_HEIGHT + 8;
      continue;
    }
    if (block.type === 'title' || block.type === 'subtitle') {
      const isTitle = block.type === 'title';
      const size = isTitle ? 16 : 11;
      const height = LINE_HEIGHT + 4;
      const heading = wrapText(block.text, size);
      reserve(Math.min(heading.length * height + LINE_HEIGHT, MARGIN_TOP - MARGIN_BOTTOM));
      for (const line of heading) {
        drawLine(line, 'F2', size, height);
      }
    } else if (block.type === 'paragraph') {
      for (const line of wrapText(block.text, 11)) drawLine(line, block.bold ? 'F2' : 'F1', 11, LINE_HEIGHT, block.muted ? MUTED : INK);
      y -= 4;
    } else if (block.type === 'spacer') {
      y -= 10;
    }
  }

  if (signature) {
    // Cadre de signature à droite : libellé, espace pour signer, filet, puis nom. Rien ne se chevauche.
    const names = wrapText(signature.name, 11);
    const roles = signature.role ? wrapText(signature.role, 10) : [];
    const boxHeight = 64 + (names.length + roles.length) * 14;
    reserve(boxHeight + 20);
    y -= 14;
    const x = 330, width = 195, top = y + 10;
    pages.at(-1).push(`q ${RULE} RG 0.8 w ${x} ${top - boxHeight} ${width} ${boxHeight} re S Q`);
    pages.at(-1).push(textLine('Signature et cachet', 'F1', 9, x + 12, top - 16, MUTED));
    let lineY = top - boxHeight + 12 + (names.length + roles.length - 1) * 14;
    pages.at(-1).push(`q ${RULE} RG 0.8 w ${x + 12} ${lineY + 16} m ${x + width - 12} ${lineY + 16} l S Q`);
    for (const line of names) { pages.at(-1).push(textLine(line, 'F2', 11, x + 12, lineY, INK)); lineY -= 14; }
    for (const line of roles) { pages.at(-1).push(textLine(line, 'F1', 10, x + 12, lineY, MUTED)); lineY -= 14; }
    y = top - boxHeight - 10;
  }

  return pages.map((lines, index) => [
    // En-tête (36 mm) : logo, marque et entité juridique, puis filet ardoise #36579A pleine largeur.
    drawLogo(),
    textLine('Synapse', 'F2', 16, 108, 790, BRAND),
    textLine('360', 'F1', 16, 177, 790, BRAND),
    textLine('SYNAPSE Services SAS', 'F2', 9, 108, 774, MUTED),
    `q ${BRAND} RG 1.2 w ${MARGIN_LEFT} ${HEADER_RULE_Y} m ${MARGIN_LEFT + CONTENT_WIDTH} ${HEADER_RULE_Y} l S Q`,
    `q ${RULE} RG 0.8 w 70 55 m 525 55 l S Q`,
    ...lines,
    textLine('SYNAPSE Services SAS · Document de démonstration, données fictives', 'F1', 8.5, 70, 40, MUTED),
    textLine(`Page ${index + 1} sur ${pages.length}`, 'F1', 8.5, 474, 40, MUTED),
  ].join('\n'));
}

// Bornes de largeur communes à Helvetica et Helvetica-Bold.
// Largeurs moyennes Helvetica (en fraction de la taille), légèrement majorées pour ne jamais déborder.
function glyphWidth(char) {
  if (/[MWmw@%&Ææ¼½¾]/.test(char)) return 0.96;
  if (/[A-Z]/.test(char)) return 0.7;
  if (/[iljft .,:;'!|\xA0]/.test(char)) return 0.3;
  if (/[0-9]/.test(char)) return 0.56;
  return 0.56;
}

function wrapText(text, size) {
  const limit = CONTENT_WIDTH / size;
  const widthOf = value => Array.from(toLatin1(value).normalize('NFD').replace(/\p{M}/gu, ''))
    .reduce((width, char) => width + glyphWidth(char), 0);
  const result = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const word of paragraph.split(' ')) {
      if (line && widthOf(line + ' ' + word) > limit) {
        result.push(line);
        line = '';
      }
      if (line) line += ' ';
      for (const char of word) {
        if (widthOf(line + char) > limit) {
          result.push(line);
          line = '';
        }
        line += char;
      }
    }
    result.push(line);
  }
  return result;
}

/**
 * Génère un PDF d'attestation.
 * @param {object} opts
 * @param {string} opts.title - Titre du document
 * @param {Array<{type:'paragraph'|'title'|'spacer', text?:string}>} opts.blocks - Contenu
 * @param {{name:string, role?:string}} [opts.signature] - Bloc de signature RH
 * @returns {Buffer} - Buffer PDF binaire
 */
export function generatePdf({ title, blocks, signature }) {
  const pages = buildContentStreams(title, blocks, signature);

  const pageIds = pages.map((_, index) => 5 + 2 * index);
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Kids [${pageIds.map(id => `${id} 0 R`).join(' ')}] /Count ${pages.length} >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
  ];
  for (const [index, content] of pages.entries()) {
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${pageIds[index] + 1} 0 R >>`);
    objects.push(`<< /Length ${Buffer.byteLength(content, 'latin1')} >>\nstream\n${content}\nendstream`);
  }

  // Assemblage du PDF
  const header = '%PDF-1.4\n';
  const parts = [];
  parts.push(Buffer.from(header, 'latin1'));

  const offsets = [];
  let position = header.length;

  for (let i = 0; i < objects.length; i++) {
    offsets.push(position);
    let objStr = `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
    const objBuf = Buffer.from(objStr, 'latin1');
    parts.push(objBuf);
    position += objBuf.length;
  }

  // Table xref
  const xrefStart = position;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) {
    xref += `${String(offset).padStart(10, '0')} 00000 n \n`;
  }
  parts.push(Buffer.from(xref, 'latin1'));

  // Trailer
  const trailer = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  parts.push(Buffer.from(trailer, 'latin1'));

  return Buffer.concat(parts);
}
