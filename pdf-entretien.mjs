// pdf-entretien.mjs — Compte rendu d'entretien au format « document officiel signable » (CDC §7.3, critère qualité).
// PDF 1.4 sans dépendance : en-tête DRH « CONFIDENTIEL » + référence + pagination, bloc d'identité, sections en
// bandeaux, compétences et objectifs en tableaux, évaluation en cases, deux cadres de signature, pied de page paraphes.

const W = 595, H = 842, ML = 50, MR = 50, CW = W - ML - MR, TOP = 760, BOTTOM = 70;
const INK = '0.19 0.16 0.14', MUTED = '0.44 0.42 0.40', RULE = '0.81 0.79 0.76', PRIMARY = '0.38 0.50 0.51', RED = '0.60 0.35 0.29';
const SIG_INK = '0.11 0.22 0.47';
/** Paraphe sous la signature : boucle et trait de soulignement ondulé, variant selon le nom (déterministe). */
function flourish(x, y, w, seed) {
  const h = [...String(seed)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 997, 7), a = 3 + (h % 4), b = 5 + (h % 6);
  return `q ${SIG_INK} RG 0.9 w 1 J ${x.toFixed(1)} ${(y + 2).toFixed(1)} m ${(x + w * 0.25).toFixed(1)} ${(y - a).toFixed(1)} ${(x + w * 0.5).toFixed(1)} ${(y + b).toFixed(1)} ${(x + w * 0.7).toFixed(1)} ${(y - 1).toFixed(1)} c ${(x + w * 0.85).toFixed(1)} ${(y - a - 2).toFixed(1)} ${(x + w + 6).toFixed(1)} ${(y + b + 4).toFixed(1)} ${(x + w - 4).toFixed(1)} ${(y + 6).toFixed(1)} c ${(x + w - 12).toFixed(1)} ${(y + 2).toFixed(1)} ${(x + w * 0.6).toFixed(1)} ${(y - 3).toFixed(1)} ${(x + w + 12).toFixed(1)} ${(y - 2).toFixed(1)} c S Q`;
}
const BAND = '0.93 0.95 0.91', HEAD = '0.96 0.96 0.94', GOOD = '0.90 0.94 0.87';

// Largeurs Helvetica (1/1000 em), caractères ASCII 32 à 126 ; le gras est approché à +6 %.
const WIDTHS = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015,
  667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333,
  556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
const latin = str => Array.from(String(str ?? '')).map(ch => {
  const code = ch.codePointAt(0);
  if (code <= 0xff) return ch;
  return { '’': "'", '‘': "'", '“': '"', '”': '"', '…': '...', '–': '-', '—': '-', '•': '-', ' ': ' ', '€': '\x80', '≥': '>=', '≤': '<=' }[ch] ?? '?';
}).join('');
const esc = s => latin(s).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
function textWidth(text, size, bold = false) {
  let w = 0;
  for (const ch of latin(text).normalize('NFD').replace(/\p{M}/gu, '')) { const c = ch.charCodeAt(0); w += c >= 32 && c <= 126 ? WIDTHS[c - 32] : 556; }
  return w * size / 1000 * (bold ? 1.06 : 1);
}
function wrap(text, width, size, bold = false) {
  const out = [];
  for (const para of String(text ?? '').split('\n')) {
    let line = '';
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (textWidth(next, size, bold) <= width) { line = next; continue; }
      if (line) out.push(line);
      line = word;
      while (textWidth(line, size, bold) > width) { let cut = line.length - 1; while (cut > 1 && textWidth(line.slice(0, cut), size, bold) > width) cut--; out.push(line.slice(0, cut)); line = line.slice(cut); }
    }
    out.push(line);
  }
  return out.length ? out : [''];
}
const txt = (s, x, y, size, bold, color = INK) => `BT ${color} rg /${bold ? 'F2' : 'F1'} ${size} Tf ${x.toFixed(1)} ${y.toFixed(1)} Td (${esc(s)}) Tj ET`;
const rect = (x, y, w, h, fill, stroke) => `q ${fill ? `${fill} rg` : ''} ${stroke ? `${stroke} RG 0.6 w` : ''} ${x.toFixed(1)} ${y.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)} re ${fill && stroke ? 'B' : fill ? 'f' : 'S'} Q`;
const line = (x1, y1, x2, y2, color = RULE, width = 0.6) => `q ${color} RG ${width} w ${x1} ${y1} m ${x2} ${y2} l S Q`;

function logo(x, y) {
  return [[0, 9, '0.43 0.60 0.63'], [9, 9, '0.65 0.73 0.60'], [0, 0, '0.85 0.73 0.55'], [9, 0, '0.72 0.80 0.81']]
    .map(([dx, dy, c]) => rect(x + dx, y + dy, 7.5, 7.5, c)).join('\n');
}

/** Mise en page : renvoie la liste des pages (flux de dessin), en-têtes et pieds ajoutés à la fin (nombre de pages connu). */
function layout(doc) {
  const pages = [[]];
  let y = TOP;
  const op = s => pages.at(-1).push(s);
  const newPage = () => { pages.push([]); y = TOP; };
  const ensure = h => { if (y - h < BOTTOM) newPage(); };
  const para = (text, { size = 10, bold = false, color = INK, gap = 4, x = ML, width = CW } = {}) => {
    for (const l of wrap(text, width, size, bold)) { ensure(size + 4); op(txt(l, x, y - size, size, bold, color)); y -= size + 4; }
    y -= gap;
  };
  const band = (title, keep = 80) => { ensure(keep); y -= 8; op(rect(ML, y - 18, CW, 18, BAND)); op(rect(ML, y - 18, 3, 18, PRIMARY)); op(txt(title, ML + 9, y - 13, 10.5, true)); y -= 26; };
  // Tableau : cols = [{ label, w (fraction) }], rows = [[cell…]] (cell = texte ou { text, bold }).
  const table = (cols, rows, { size = 9.5 } = {}) => {
    const widths = cols.map(c => c.w * CW), pad = 5, lh = size + 3.5;
    const drawRow = (cells, header) => {
      const isBold = cell => typeof cell === 'object' && cell !== null && Boolean(cell.bold);
      const lines = cells.map((cell, i) => wrap(typeof cell === 'object' ? cell.text : cell, widths[i] - 2 * pad, size, header || isBold(cell)));
      const h = Math.max(...lines.map(l => l.length)) * lh + 2 * pad - 2;
      if (y - h < BOTTOM) { newPage(); if (!header) drawRow(cols.map(c => c.label), true); }
      let x = ML;
      cells.forEach((cell, i) => {
        op(rect(x, y - h, widths[i], h, header ? HEAD : null, RULE));
        lines[i].forEach((l, k) => op(txt(l, x + pad, y - pad - size + 1 - k * lh, size, header || isBold(cell), header ? MUTED : INK)));
        x += widths[i];
      });
      y -= h;
    };
    ensure(60);
    drawRow(cols.map(c => c.label), true);
    rows.forEach(r => drawRow(r, false));
    y -= 8;
  };
  const choices = (options, selected) => {
    ensure(30); let x = ML;
    for (const o of options) {
      const w = textWidth(o, 9.5, o === selected) + 26;
      if (x + w > ML + CW) { x = ML; y -= 24; }
      op(rect(x, y - 20, w, 20, o === selected ? GOOD : null, o === selected ? PRIMARY : RULE));
      op(rect(x + 6, y - 14, 8, 8, null, o === selected ? INK : MUTED));
      if (o === selected) op(`q ${INK} RG 1 w ${x + 6} ${y - 14} m ${x + 14} ${y - 6} l ${x + 6} ${y - 6} m ${x + 14} ${y - 14} l S Q`);
      op(txt(o, x + 18, y - 13.5, 9.5, o === selected, o === selected ? INK : MUTED));
      x += w + 6;
    }
    y -= 30;
  };
  const signatures = boxes => {
    const h = 112, gap = 14, bw = (CW - gap) / 2;
    ensure(h + 10);
    boxes.forEach((b, i) => {
      const x = ML + i * (bw + gap); let yy = y - 14;
      op(rect(x, y - h, bw, h, null, RULE));
      const put = (s, size, bold, color) => { for (const l of wrap(s, bw - 16, size, bold)) { op(txt(l, x + 8, yy, size, bold, color)); yy -= size + 4; } };
      put(b.title, 10, true); put(b.who, 9.5, false);
      if (b.checked) { op(rect(x + 8, yy - 1, 8, 8, null, INK)); op(`q ${INK} RG 1 w ${x + 8} ${yy - 1} m ${x + 16} ${yy + 7} l ${x + 8} ${yy + 7} m ${x + 16} ${yy - 1} l S Q`); op(txt(b.checked, x + 20, yy, 9.5, false)); yy -= 14; }
      if (b.signer) {
        // Signature manuscrite fictive (démonstration) : nom en italique + paraphe vectoriel, puis mention datée.
        yy -= 6; put('Signature :', 8.5, false, MUTED);
        const sx = x + 14, sy = yy - 10, tw = textWidth(b.signer, 17) * 0.82;
        op(`BT ${SIG_INK} rg /F3 17 Tf ${sx.toFixed(1)} ${sy.toFixed(1)} Td (${esc(b.signer)}) Tj ET`);
        op(flourish(sx - 4, sy - 7, tw + 18, b.signer));
        op(txt(`Signé électroniquement le ${b.date}`, x + 8, y - h + 8, 7.5, false, MUTED));
      } else { yy -= 10; put('Signature :', 9, false, MUTED); }
    });
    y -= h + 10;
  };

  // Contenu
  for (const l of wrap(doc.title, CW, 18, true)) { op(txt(l, ML, y - 18, 18, true)); y -= 23; }
  para(doc.subtitle, { size: 10, color: MUTED, gap: 8 });
  table([{ label: 'Collaborateur', w: 0.5 }, { label: 'Évaluateur', w: 0.5 }], [[doc.collaborateur, doc.evaluateur]]);
  para(doc.dates, { size: 9.5, gap: 2 });
  for (const s of doc.sections) {
    band(s.title);
    if (s.table) table(s.table.cols, s.table.rows);
    if (s.note) para(s.note, { size: 8.5, color: MUTED, gap: 2 });
    if (s.text !== undefined) para(s.text || '—', { size: 10 });
    if (s.choices) choices(s.choices.options, s.choices.selected);
  }
  band('Validation et signatures', 150);
  signatures(doc.signatures);
  para(doc.legal, { size: 8, color: MUTED });
  return pages;
}

export function generateEntretienPdf(doc) {
  const pages = layout(doc), n = pages.length;
  const streams = pages.map((ops, i) => [
    logo(ML, 790),
    txt('SYNAPSE', ML + 24, 801, 11, true),
    txt('Direction des ressources humaines', ML + 24, 790, 8, false, MUTED),
    txt('CONFIDENTIEL', W - MR - textWidth('CONFIDENTIEL', 8.5, true), 806, 8.5, true, RED),
    txt(`Réf. ${doc.reference}`, W - MR - textWidth(`Réf. ${doc.reference}`, 8), 795, 8, false, MUTED),
    txt(`Page ${i + 1} / ${n}`, W - MR - textWidth(`Page ${i + 1} / ${n}`, 8), 785, 8, false, MUTED),
    line(ML, 776, W - MR, 776, PRIMARY, 1.4),
    ...ops,
    line(ML, 52, W - MR, 52),
    txt(doc.footer, ML, 40, 7.5, false, MUTED),
    txt('Paraphes : ____ / ____', W - MR - textWidth('Paraphes : ____ / ____', 7.5), 40, 7.5, false, MUTED)
  ].join('\n'));
  const pageIds = streams.map((_, i) => 6 + 2 * i);
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Kids [${pageIds.map(id => `${id} 0 R`).join(' ')}] /Count ${n} >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Times-Italic /Encoding /WinAnsiEncoding >>'
  ];
  streams.forEach((content, i) => {
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents ${pageIds[i] + 1} 0 R >>`);
    objects.push(`<< /Length ${Buffer.byteLength(content, 'latin1')} >>\nstream\n${content}\nendstream`);
  });
  const parts = [Buffer.from('%PDF-1.4\n', 'latin1')], offsets = [];
  let pos = parts[0].length;
  objects.forEach((o, i) => { offsets.push(pos); const b = Buffer.from(`${i + 1} 0 obj\n${o}\nendobj\n`, 'latin1'); parts.push(b); pos += b.length; });
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const o of offsets) xref += `${String(o).padStart(10, '0')} 00000 n \n`;
  parts.push(Buffer.from(xref + `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info << /Title (${esc(doc.title)}) /Producer (Synapse 360) >> >>\nstartxref\n${pos}\n%%EOF\n`, 'latin1'));
  return Buffer.concat(parts);
}
