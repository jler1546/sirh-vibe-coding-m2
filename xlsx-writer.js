// Générateur minimal de classeurs Excel (.xlsx) sans dépendance.
// Archive ZIP non compressée contenant les parties Office Open XML nécessaires.
// Types de cellule : nombre, texte, date (« AAAA-MM-JJ », affichée jj/mm/aaaa).

const encoder = new TextEncoder();
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();
function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function zip(files) {
  const chunks = [], central = [];
  let offset = 0;
  for (const [name, content] of files) {
    const nameBytes = encoder.encode(name), data = encoder.encode(content), crc = crc32(data);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true); local.setUint16(4, 20, true); local.setUint16(6, 0x0800, true);
    local.setUint16(8, 0, true); local.setUint32(14, crc, true); local.setUint32(18, data.length, true);
    local.setUint32(22, data.length, true); local.setUint16(26, nameBytes.length, true);
    chunks.push(new Uint8Array(local.buffer), nameBytes, data);
    const entry = new DataView(new ArrayBuffer(46));
    entry.setUint32(0, 0x02014b50, true); entry.setUint16(4, 20, true); entry.setUint16(6, 20, true); entry.setUint16(8, 0x0800, true);
    entry.setUint32(16, crc, true); entry.setUint32(20, data.length, true); entry.setUint32(24, data.length, true);
    entry.setUint16(28, nameBytes.length, true); entry.setUint32(42, offset, true);
    central.push(new Uint8Array(entry.buffer), nameBytes);
    offset += 30 + nameBytes.length + data.length;
  }
  const size = central.reduce((s, c) => s + c.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
  end.setUint32(12, size, true); end.setUint32(16, offset, true);
  return new Blob([...chunks, ...central, new Uint8Array(end.buffer)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

const xml = value => String(value ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const columnName = index => { let name = ''; for (let n = index + 1; n; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + (n - 1) % 26) + name; return name; };
const excelDate = iso => (Date.parse(iso + 'T00:00:00Z') - Date.UTC(1899, 11, 30)) / 86400000;

function cell(ref, value, type, header) {
  if (value == null || value === '') return '';
  if (header) return `<c r="${ref}" t="inlineStr" s="1"><is><t>${xml(value)}</t></is></c>`;
  if (type === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return `<c r="${ref}" s="2"><v>${excelDate(value)}</v></c>`;
  if (type === 'number' && Number.isFinite(Number(value))) return `<c r="${ref}"><v>${Number(value)}</v></c>`;
  return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xml(value)}</t></is></c>`;
}

function sheetXml({ columns, rows, filter = true, firstColumn = false }) {
  const widths = columns.map((c, i) => Math.min(60, Math.max(10, String(c.label).length + 2, ...rows.slice(0, 500).map(r => String(r[i] ?? '').length + 2))));
  const lines = [columns.map((c, i) => cell(columnName(i) + 1, c.label, 'text', true)).join(''),
    ...rows.map((row, r) => columns.map((c, i) => cell(columnName(i) + (r + 2), row[i], c.type)).join(''))];
  const last = columnName(Math.max(columns.length - 1, 0)) + (rows.length + 1);
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1"${firstColumn ? ' xSplit="1" topLeftCell="B2" activePane="bottomRight"' : ' topLeftCell="A2" activePane="bottomLeft"'} state="frozen"/></sheetView></sheetViews><cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"${firstColumn ? ' style="3"' : ''}/>`).join('')}</cols><sheetData>${lines.map((line, r) => `<row r="${r + 1}">${line}</row>`).join('')}</sheetData>${firstColumn ? '<sheetProtection sheet="1" insertColumns="1" deleteColumns="1" formatColumns="1"/>' : ''}${filter && columns.length ? `<autoFilter ref="A1:${last}"/>` : ''}</worksheet>`;
}

function definedNames(sheets, names, layouts = []) {
  const defined = sheets.map((s, i) => {
    const quoted = `'${names[i].replace(/'/g, "''")}'`, layout = layouts[i];
    if (!layout) return s.filter !== false && s.columns.length
      ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">${quoted}!$A$1:$${columnName(s.columns.length - 1)}$${s.rows.length + 1}</definedName>` : '';
    return (layout.filterRef ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">${quoted}!${layout.filterRef}</definedName>` : '')
      + (layout.printTitles ? `<definedName name="_xlnm.Print_Titles" localSheetId="${i}">${quoted}!${layout.printTitles}</definedName>` : '');
  }).join('');
  return defined ? `<definedNames>${defined}</definedNames>` : '';
}

// ---- Mise en forme enrichie (optionnelle) ----
// Une feuille sans aucune des options ci-dessous est écrite exactement comme avant :
// title, subtitle, groups, headerFill, freezeColumns, cellStyle, sections, widths, print.
// Couleurs : hexadécimal sans « # » (ex. « 36579A »).
const EXTENDED_KEYS = ['title', 'subtitle', 'groups', 'headerFill', 'freezeColumns', 'cellStyle', 'sections', 'widths', 'print'];
const isExtended = sheet => EXTENDED_KEYS.some(key => sheet[key] != null);
const BASE_STYLES = `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE2ECED"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="4"><xf/><xf fontId="1" fillId="2" applyFont="1" applyFill="1"/><xf numFmtId="164" applyNumberFormat="1"/><xf numFmtId="0" applyProtection="1"><protection locked="0"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
const hexColor = value => /^[0-9a-f]{6}$/i.test(String(value || '')) ? 'FF' + String(value).toUpperCase() : null;

function styleRegistry() {
  const fonts = ['<font><sz val="11"/><name val="Calibri"/></font>', '<font><b/><sz val="11"/><name val="Calibri"/></font>'];
  const fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>', '<fill><patternFill patternType="solid"><fgColor rgb="FFE2ECED"/></patternFill></fill>'];
  const borders = ['<border/>'];
  const xfs = ['<xf/>', '<xf fontId="1" fillId="2" applyFont="1" applyFill="1"/>', '<xf numFmtId="164" applyNumberFormat="1"/>', '<xf numFmtId="0" applyProtection="1"><protection locked="0"/></xf>'];
  const indexOf = (list, value) => { const found = list.indexOf(value); return found >= 0 ? found : list.push(value) - 1; };
  return {
    style({ bold, italic, size = 11, color, fill, border, date, wrap, align, valign } = {}) {
      const fontColor = hexColor(color);
      const font = indexOf(fonts, `<font>${bold ? '<b/>' : ''}${italic ? '<i/>' : ''}<sz val="${Number(size) || 11}"/>${fontColor ? `<color rgb="${fontColor}"/>` : ''}<name val="Calibri"/></font>`);
      const fillColor = hexColor(fill);
      const fillId = fillColor ? indexOf(fills, `<fill><patternFill patternType="solid"><fgColor rgb="${fillColor}"/></patternFill></fill>`) : 0;
      const borderColor = hexColor(border);
      const borderId = borderColor ? indexOf(borders, `<border>${['left', 'right', 'top', 'bottom'].map(side => `<${side} style="thin"><color rgb="${borderColor}"/></${side}>`).join('')}<diagonal/></border>`) : 0;
      const alignment = wrap || align || valign ? `<alignment${align ? ` horizontal="${align}"` : ''}${valign ? ` vertical="${valign}"` : ''}${wrap ? ' wrapText="1"' : ''}/>` : '';
      return indexOf(xfs, `<xf numFmtId="${date ? 164 : 0}" fontId="${font}" fillId="${fillId}" borderId="${borderId}"${date ? ' applyNumberFormat="1"' : ''} applyFont="1"${fillId ? ' applyFill="1"' : ''}${borderId ? ' applyBorder="1"' : ''}${alignment ? ' applyAlignment="1">' + alignment + '</xf>' : '/>'}`);
    },
    xml() {
      return `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/></numFmts><fonts count="${fonts.length}">${fonts.join('')}</fonts><fills count="${fills.length}">${fills.join('')}</fills><borders count="${borders.length}">${borders.join('')}</borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
    },
  };
}

function styledCell(ref, value, type, style) {
  const s = style ? ` s="${style}"` : '';
  if (value == null || value === '') return style ? `<c r="${ref}"${s}/>` : '';
  if (type === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return `<c r="${ref}"${s}><v>${excelDate(value)}</v></c>`;
  if (type === 'number' && Number.isFinite(Number(value))) return `<c r="${ref}"${s}><v>${Number(value)}</v></c>`;
  return `<c r="${ref}" t="inlineStr"${s}><is><t xml:space="preserve">${xml(value)}</t></is></c>`;
}

const TEXT = '5F5A54', TITLE = '1B2B4E', LINE = 'E8DDD3';
function extendedSheetXml(sheet, registry) {
  const rows = [], merges = [], heights = new Map();
  const titleStyle = registry.style({ bold: true, size: 16, color: TITLE });
  const subtitleStyle = registry.style({ italic: true, size: 10, color: TEXT });
  let r = 1;
  if (sheet.title) rows.push([r++, styledCell('A' + (r - 1), sheet.title, 'text', titleStyle)]);
  if (sheet.subtitle) rows.push([r++, styledCell('A' + (r - 1), sheet.subtitle, 'text', subtitleStyle)]);
  if (sheet.title || sheet.subtitle) r++;
  const dataCells = (table, start, rowStyle) => table.rows.map((row, i) => [start + i, table.columns.map((column, c) => {
    const extra = table.cellStyle?.(i, c, row) || {};
    const style = registry.style({ size: 10, border: LINE, valign: 'center', date: column.type === 'date', align: column.type === 'date' || column.type === 'number' ? 'center' : undefined, ...rowStyle, ...extra });
    return styledCell(columnName(c) + (start + i), row[c], column.type, style);
  }).join('')]);
  let layout = {}, freeze = '';
  const widthsFrom = tables => {
    const count = Math.max(...tables.map(t => t.columns.length));
    return Array.from({ length: count }, (_, i) => sheet.widths?.[i] ?? Math.min(60, Math.max(10, ...tables.flatMap(t => [t.columns[i] ? String(t.columns[i].label).length + 2 : 0, ...t.rows.slice(0, 500).map(row => String(row[i] ?? '').length + 2)]))));
  };
  let widths;
  if (sheet.sections) {
    const sectionTitle = registry.style({ bold: true, size: 12, color: TITLE });
    const head = registry.style({ bold: true, color: 'FFFFFF', fill: sheet.headerFill || '36579A', border: LINE, wrap: true, align: 'center', valign: 'center' });
    for (const section of sheet.sections) {
      if (section.title) rows.push([r++, styledCell('A' + (r - 1), section.title, 'text', sectionTitle)]);
      heights.set(r, 30);
      rows.push([r, section.columns.map((column, c) => styledCell(columnName(c) + r, column.label, 'text', head)).join('')]); r++;
      rows.push(...dataCells(section, r)); r += section.rows.length + 1;
    }
    widths = widthsFrom(sheet.sections);
  } else {
    const columns = sheet.columns;
    if (sheet.groups) {
      let c = 0;
      const cells = sheet.groups.map(group => {
        const style = registry.style({ bold: true, color: 'FFFFFF', fill: group.fill || '36579A', align: 'center', valign: 'center' });
        const span = Math.max(1, group.span || 1), from = c;
        c += span;
        if (span > 1) merges.push(`${columnName(from)}${r}:${columnName(from + span - 1)}${r}`);
        return Array.from({ length: span }, (_, k) => styledCell(columnName(from + k) + r, k ? '' : group.label, 'text', style)).join('');
      });
      heights.set(r, 22);
      rows.push([r++, cells.join('')]);
    }
    const headerRow = r, groupRow = sheet.groups ? r - 1 : r;
    const head = registry.style({ bold: true, color: TITLE, fill: sheet.headerFill || 'E2ECED', border: LINE, wrap: true, valign: 'center' });
    heights.set(headerRow, 32);
    rows.push([r++, columns.map((column, c) => styledCell(columnName(c) + headerRow, column.label, 'text', head)).join('')]);
    rows.push(...dataCells(sheet, r));
    const last = columnName(Math.max(columns.length - 1, 0)) + (headerRow + sheet.rows.length);
    const x = sheet.freezeColumns ?? (sheet.firstColumn ? 1 : 0);
    freeze = `<pane${x ? ` xSplit="${x}"` : ''} ySplit="${headerRow}" topLeftCell="${columnName(x)}${headerRow + 1}" activePane="${x ? 'bottomRight' : 'bottomLeft'}" state="frozen"/>`;
    if (sheet.filter !== false && columns.length) layout.filterRef = `$A$${headerRow}:$${last.replace(/^([A-Z]+)(\d+)$/, '$1$$$2')}`;
    if (sheet.print) layout.printTitles = `$${groupRow}:$${headerRow}`;
    layout.autoFilter = layout.filterRef ? `<autoFilter ref="A${headerRow}:${last}"/>` : '';
    widths = widthsFrom([sheet]);
  }
  const body = rows.map(([index, line]) => `<row r="${index}"${heights.has(index) ? ` ht="${heights.get(index)}" customHeight="1"` : ''}>${line}</row>`).join('');
  layout.xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${sheet.print ? '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>' : ''}<sheetViews><sheetView workbookViewId="0">${freeze}</sheetView></sheetViews><cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${body}</sheetData>${layout.autoFilter || ''}${merges.length ? `<mergeCells count="${merges.length}">${merges.map(ref => `<mergeCell ref="${ref}"/>`).join('')}</mergeCells>` : ''}${sheet.print ? '<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/>' : ''}</worksheet>`;
  return layout;
}

/**
 * @param {{name:string,columns:{label:string,type?:'text'|'number'|'date'}[],rows:any[][],filter?:boolean}[]} sheets
 *   Options de mise en forme facultatives par feuille : title, subtitle, groups [{label,span,fill}],
 *   headerFill, freezeColumns, cellStyle(rowIndex, columnIndex, row) → {fill,color,bold}, widths,
 *   print (paysage, ajusté à la largeur, en-têtes répétés), sections [{title,columns,rows,cellStyle}].
 * @returns {Blob}
 */
export function buildXlsx(sheets) {
  const names = sheets.map((s, i) => xml(String(s.name || `Feuille${i + 1}`).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31)));
  const registry = sheets.some(isExtended) ? styleRegistry() : null;
  const layouts = sheets.map(s => registry && isExtended(s) ? extendedSheetXml(s, registry) : null);
  return zip([
    ['[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${names.map((n, i) => `<sheet name="${n}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>${definedNames(sheets, names, layouts)}</workbook>`],
    ['xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
${registry ? registry.xml() : BASE_STYLES}`],
    ...sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, layouts[i] ? layouts[i].xml : sheetXml(s)])
  ]);
}
