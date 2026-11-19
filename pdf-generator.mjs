// pdf-generator.mjs — Génération d'un PDF 1.4 minimal côté serveur.
// Encodage WinAnsiEncoding : couvre les accents français et le symbole euro.
// Aucune dépendance externe : construit le fichier PDF octet par octet.

const MARGIN_LEFT = 70;
const CONTENT_WIDTH = 455;
const MARGIN_TOP = 760;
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

const INK = '0.17 0.25 0.26';
const MUTED = '0.32 0.41 0.42';
const RULE = '0.79 0.84 0.82';

// Adaptation vectorielle des quatre carrés arrondis de design/logo.svg.
function drawLogo() {
  const squares = [
    [70, 800, '0.525 0.686 0.729'],
    [81, 800, '0.682 0.737 0.596'],
    [70, 789, '0.847 0.753 0.596'],
    [81, 789, '0.729 0.796 0.773'],
  ];
  return squares.map(([x, y, color]) => [
    'q', `1 0 0 1 ${x} ${y} cm`, `${color} rg`,
    '2 0 m 6 0 l 7.1 0 8 0.9 8 2 c 8 6 l 8 7.1 7.1 8 6 8 c',
    '2 8 l 0.9 8 0 7.1 0 6 c 0 2 l 0 0.9 0.9 0 2 0 c h f Q',
  ].join(' ')).join('\n');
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

  for (const line of wrapText(title, 18)) drawLine(line, 'F2', 18, 24);
  y -= 18;

  for (const block of blocks) {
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
      for (const line of wrapText(block.text, 11)) drawLine(line, 'F1', 11, LINE_HEIGHT);
      y -= 4;
    } else if (block.type === 'spacer') {
      y -= 10;
    }
  }

  if (signature) {
    const names = wrapText(signature.name, 11);
    const roles = signature.role ? wrapText(signature.role, 11) : [];
    reserve(22 + (names.length + roles.length + 1) * LINE_HEIGHT);
    y -= 12;
    pages.at(-1).push(`q ${RULE} RG 70 ${y + 8} m 245 ${y + 8} l S Q`);
    if (signature.role) drawLine('Signature RH', 'F2', 10, LINE_HEIGHT, MUTED);
    for (const line of names) drawLine(line, 'F2', 11, LINE_HEIGHT);
    for (const line of roles) drawLine(line, 'F1', 11, LINE_HEIGHT);
  }

  return pages.map((lines, index) => [
    drawLogo(),
    textLine('Synapse 360', 'F2', 12, 98, 794),
    `q ${RULE} RG 70 781 m 525 781 l S 70 55 m 525 55 l S Q`,
    ...lines,
    textLine('Synapse 360', 'F1', 9, 70, 38, MUTED),
    textLine(`Page ${index + 1} sur ${pages.length}`, 'F1', 9, 445, 38, MUTED),
  ].join('\n'));
}

// Bornes de largeur communes à Helvetica et Helvetica-Bold.
function glyphWidth(char) {
  if (/[MWmw@%&Ææ¼½¾]/.test(char)) return 1.05;
  if (/[A-Z]/.test(char)) return 0.8;
  if (/[iljft .,\xA0]/.test(char)) return 0.42;
  return 0.7;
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
