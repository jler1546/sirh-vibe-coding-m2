// pdf-generator.mjs — Génération d'un PDF 1.4 minimal côté serveur.
// Encodage WinAnsiEncoding : couvre les accents français et le symbole euro.
// Aucune dépendance externe : construit le fichier PDF octet par octet.

const MARGIN_LEFT = 70;
const MARGIN_TOP = 770;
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

function buildContentStreams(blocks) {
  const pages = [];
  let lines = [];
  let y = MARGIN_TOP;

  function drawLine(text, font, size, x, height) {
    if (y < MARGIN_BOTTOM) {
      pages.push(lines.join('\n'));
      lines = [];
      y = MARGIN_TOP;
    }
    lines.push(`BT /${font} ${size} Tf ${x} ${y} Td (${escapePdfString(toLatin1(text))}) Tj ET`);
    y -= height;
  }

  for (const block of blocks) {
    if (block.type === 'title') {
      drawLine(block.text, 'F2', 16, (PAGE_WIDTH / 2) - 120, LINE_HEIGHT + 6);
    } else if (block.type === 'subtitle') {
      if (y < MARGIN_BOTTOM + LINE_HEIGHT) y = MARGIN_BOTTOM - 1;
      drawLine(block.text, 'F2', 11, MARGIN_LEFT, LINE_HEIGHT + 2);
    } else if (block.type === 'paragraph') {
      for (const line of wrapText(block.text, 90)) drawLine(line, 'F1', 11, MARGIN_LEFT, LINE_HEIGHT);
      y -= 6;
    } else if (block.type === 'spacer') {
      y -= 14;
    }
  }

  pages.push(lines.join('\n'));
  return pages;
}

function wrapText(text, maxChars) {
  const paragraphs = text.split('\n');
  const result = [];
  for (const para of paragraphs) {
    if (para.trim() === '') { result.push(''); continue; }
    const words = para.split(' ');
    let current = '';
    for (const word of words) {
      if ((current + ' ' + word).trim().length > maxChars) {
        if (current) result.push(current);
        current = word;
      } else {
        current = current ? current + ' ' + word : word;
      }
    }
    if (current) result.push(current);
  }
  return result;
}

/**
 * Génère un PDF d'attestation.
 * @param {object} opts
 * @param {string} opts.title - Titre du document
 * @param {Array<{type:'paragraph'|'title'|'spacer', text?:string}>} opts.blocks - Contenu
 * @returns {Buffer} - Buffer PDF binaire
 */
export function generatePdf({ title, blocks }) {
  const pages = buildContentStreams([
    { type: 'title', text: title },
    { type: 'spacer' },
    ...blocks,
  ]);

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
