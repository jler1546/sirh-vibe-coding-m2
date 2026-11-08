// pdf-generator.mjs — Génération d'un PDF 1.4 minimal côté serveur.
// Encodage WinAnsiEncoding : couvre les accents français et le symbole euro.
// Aucune dépendance externe : construit le fichier PDF octet par octet.

const MARGIN_LEFT = 70;
const MARGIN_TOP = 770;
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

function buildContentStream(blocks) {
  const lines = [];
  let y = MARGIN_TOP;

  for (const block of blocks) {
    if (block.type === 'title') {
      lines.push('BT');
      lines.push('/F2 16 Tf');
      lines.push(`${(PAGE_WIDTH / 2) - 120} ${y} Td`);
      lines.push(`(${escapePdfString(toLatin1(block.text))}) Tj`);
      lines.push('ET');
      y -= LINE_HEIGHT + 6;
    } else if (block.type === 'subtitle') {
      lines.push('BT');
      lines.push('/F1 11 Tf');
      lines.push(`${MARGIN_LEFT} ${y} Td`);
      lines.push(`(${escapePdfString(toLatin1(block.text))}) Tj`);
      lines.push('ET');
      y -= LINE_HEIGHT + 2;
    } else if (block.type === 'paragraph') {
      const wrapped = wrapText(block.text, 95);
      lines.push('BT');
      lines.push('/F1 11 Tf');
      lines.push(`1 0 0 1 ${MARGIN_LEFT} ${y} Tm`);
      lines.push(`${LINE_HEIGHT} TL`);
      for (let i = 0; i < wrapped.length; i++) {
        if (i === 0) lines.push(`(${escapePdfString(toLatin1(wrapped[i]))}) Tj`);
        else lines.push(`T* (${escapePdfString(toLatin1(wrapped[i]))}) Tj`);
      }
      lines.push('ET');
      y -= wrapped.length * LINE_HEIGHT + 6;
    } else if (block.type === 'spacer') {
      y -= 14;
    }
  }

  return lines.join('\n');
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
  const content = buildContentStream([
    { type: 'title', text: title },
    { type: 'spacer' },
    ...blocks,
  ]);

  const contentBytes = Buffer.from(content, 'latin1');

  // Construction des objets PDF
  const objects = [];

  // Objet 1 : Catalog
  objects.push('<< /Type /Catalog /Pages 2 0 R >>');

  // Objet 2 : Pages
  objects.push('<< /Type /Pages /Kids [3 0 R] /Count 1 >>');

  // Objet 3 : Page
  objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> /Contents 4 0 R >>`);

  // Objet 4 : Content stream
  objects.push(`<< /Length ${contentBytes.length} >>\nstream\n${content}\nendstream`);

  // Objet 5 : Font Helvetica (corps)
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');

  // Objet 6 : Font Helvetica-Bold (titre)
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');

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
