// Rapport d'import des collaborateurs : consultable à l'écran (JSON), téléchargeable en Excel ou CSV.
// Construit côté serveur à partir de l'historique (rapport définitif) ou d'une nouvelle analyse
// du fichier (rapport prévisionnel). Ne contient ni salaire ni coordonnées personnelles :
// seuls l'identifiant, le nom, le prénom, les noms de colonnes modifiées et, pour les erreurs,
// la valeur reçue dans la colonne en erreur.

const MODE_LABELS = {
  create_modify: 'Ajouter les nouveaux et actualiser les existants',
  create: 'Création uniquement',
  modify: 'Modification uniquement',
};
const TYPE_LABELS = { dossier: 'Matrice dossier collaborateur', referentiel: 'Référentiel collaborateurs' };
const ACTION_LABELS = { create: 'Création', modify: 'Modification' };
const STATUS_LABELS = { success: 'Import réussi', partial: 'Import partiel', rejected: 'Fichier rejeté' };

const clean = value => String(value ?? '').trim();
// Les messages de contrôle du personnel répètent parfois la colonne (« sexe : sexe : … ») : on la retire.
function cleanIssue(issue, withValue) {
  const column = clean(issue.column);
  let problem = clean(issue.problem);
  while (column && problem.toLowerCase().startsWith(column.toLowerCase() + ' :')) problem = problem.slice(column.length + 2).trim();
  return { column, ...(withValue ? { value: clean(issue.value) } : {}), problem, fix: clean(issue.fix) };
}
const person = line => ({ line: line.line, id: clean(line.id), nom: clean(line.nom), prenom: clean(line.prenom) });

function duplicateNotes(rejected, type) {
  const ids = [...new Set(rejected.filter(r => r.errors.some(e => /Identifiant dupliqué/.test(e.problem))).map(r => r.id))];
  if (!ids.length) return [];
  return [type === 'dossier'
    ? `Identifiant en double (${ids.join(', ')}) : dans l’import de la matrice dossier, toutes les lignes portant cet identifiant sont rejetées, pour ne pas écraser un collaborateur par erreur.`
    : `Identifiant en double (${ids.join(', ')}) : seule la seconde ligne est rejetée, la première est importée.`];
}

function finish(model) {
  model.notes = [...duplicateNotes(model.rejected, model.type), ...(model.notes || [])];
  return model;
}

/** Rapport définitif, à partir d'un enregistrement d'historique. */
export function reportFromHistory(record, { authorName = '' } = {}) {
  const type = record.type || 'dossier';
  const rejected = (record.rejectedLines || []).map(line => ({ ...person(line), errors: (line.errors || []).map(e => cleanIssue(e, true)) }));
  return finish({
    kind: 'definitif', id: record.id, date: record.date, filename: record.filename, author: authorName || record.userId || '',
    type, typeLabel: TYPE_LABELS[type] || type, mode: record.mode, modeLabel: MODE_LABELS[record.mode] || record.mode,
    status: record.status, statusLabel: STATUS_LABELS[record.status] || record.status, summary: record.summary,
    imported: (record.importedLines || []).map(line => ({ ...person(line), action: line.action, actionLabel: ACTION_LABELS[line.action] || line.action, columns: line.columns || [] })),
    rejected,
    warnings: (record.warningLines || []).map(line => ({ ...person(line), imported: line.imported ?? null, warnings: (line.warnings || []).map(w => cleanIssue(w, false)) })),
    notes: record.importedLines ? [] : ['Import antérieur à l’enrichissement de l’historique : la liste détaillée des lignes importées n’est pas disponible.'],
  });
}

/** Rapport prévisionnel, à partir d'une analyse (aucune écriture). */
export function reportFromAnalysis(analysis, { filename, mode, type = 'dossier', authorName = '', date = new Date().toISOString() } = {}) {
  const rows = analysis.rows || [];
  const name = row => ({ line: row.line, id: clean(row.id), nom: clean(row.data?.nom), prenom: clean(row.data?.prenom) });
  const rejected = rows.filter(r => r.state === 'error').map(r => ({ ...name(r), errors: r.errors.map(e => cleanIssue(e, true)) }));
  return finish({
    kind: 'previsionnel', id: null, date, filename, author: authorName,
    type, typeLabel: TYPE_LABELS[type] || type, mode, modeLabel: MODE_LABELS[mode] || mode,
    status: analysis.status, statusLabel: STATUS_LABELS[analysis.status] || analysis.status, summary: analysis.summary,
    imported: rows.filter(r => r.state !== 'error' && (r.action === 'create' || r.action === 'modify'))
      .map(r => ({ ...name(r), action: r.action, actionLabel: ACTION_LABELS[r.action], columns: (r.changes || []).map(c => c.column) })),
    rejected,
    warnings: rows.filter(r => r.state === 'warning').map(r => ({ ...name(r), imported: null, warnings: r.warnings.map(w => cleanIssue(w, false)) })),
    notes: analysis.fileError ? [analysis.fileError] : [],
  });
}

const frDateTime = iso => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString('fr-FR', { timeZone: 'Europe/Paris' });
};
const summaryRows = s => [
  ['Lignes lues', s?.read || 0], ['Collaborateurs créés', s?.created || 0], ['Collaborateurs modifiés', s?.modified || 0],
  ['Lignes sans modification', s?.unchanged || 0], ['Lignes ignorées ou rejetées', s?.rejected || 0], ['Lignes avec vigilance', s?.warnings || 0],
];

/** Rapport texte (format historique du fichier rapport_import.csv, complété des lignes importées). */
export function reportCsv(model) {
  const lines = [
    'RAPPORT D\'IMPORT — SYNAPSE 360' + (model.kind === 'previsionnel' ? ' (prévisionnel)' : ''),
    `Date : ${frDateTime(model.date)}`,
    `Fichier : ${model.filename || 'import.csv'}`,
    `Type : ${model.typeLabel}`,
    `Mode : ${model.modeLabel}`,
    ...(model.author ? [`Auteur : ${model.author}`] : []),
    `Statut : ${model.statusLabel}`,
    '',
    'BILAN',
    ...summaryRows(model.summary).map(([label, value]) => `${label} : ${value}`),
  ];
  if (model.notes.length) lines.push('', 'REMARQUES', ...model.notes);
  lines.push('', model.kind === 'previsionnel' ? 'LIGNES À IMPORTER' : 'LIGNES IMPORTÉES');
  for (const row of model.imported) lines.push(`Ligne ${row.line} — ${row.id} ${row.prenom} ${row.nom} : ${row.actionLabel}${row.columns.length ? ` (${row.columns.join(', ')})` : ''}`);
  lines.push('', 'ANOMALIES');
  for (const row of model.rejected) for (const e of row.errors) lines.push(`Ligne ${row.line} — ${e.column || 'structure'} : ${String(e.problem).replace(/\.$/, '')}${e.value && !/Reçu :/.test(e.problem) ? ` (reçu : "${e.value}")` : ''}. ${e.fix}`);
  if (model.warnings.length) {
    lines.push('', 'VIGILANCES');
    for (const row of model.warnings) for (const w of row.warnings) lines.push(`Ligne ${row.line} — ${w.column} : ${w.problem} ${w.fix}`);
  }
  return lines.join('\n') + '\n';
}

const RED = { fill: 'FBE3E0', color: 'B83A32' };
const ORANGE = { fill: 'F8EBCF', color: '8A6A12' };
const GREEN = { fill: 'E3F0E6', color: '2E6B3F' };

/** Feuilles du classeur Excel (pour buildXlsx). */
export function reportSheets(model) {
  const subtitle = `${model.filename || 'import.csv'} · ${frDateTime(model.date)} · ${model.typeLabel} · ${model.statusLabel}`;
  const bilanRows = [
    ['Rapport', model.kind === 'previsionnel' ? 'Prévisionnel (aucune écriture)' : 'Définitif'],
    ['Fichier', model.filename || 'import.csv'], ['Date', frDateTime(model.date)], ['Auteur', model.author || '—'],
    ['Type d’import', model.typeLabel], ['Mode', model.modeLabel], ['Statut', model.statusLabel],
    ...summaryRows(model.summary).map(([label, value]) => [label, String(value)]),
    ...model.notes.map(note => ['Remarque', note]),
  ];
  const statusOf = label => /rejet/i.test(label) ? RED : /vigilance/i.test(label) ? ORANGE : /créés|modifiés/.test(label) ? GREEN : null;
  const rejectedRows = model.rejected.flatMap(row => row.errors.map(e => [String(row.line), row.id, row.nom, row.prenom, e.column, e.value, e.problem, e.fix]));
  const warningRows = model.warnings.flatMap(row => row.warnings.map(w => [String(row.line), row.id, row.nom, row.prenom,
    row.imported == null ? '—' : row.imported ? 'Oui' : 'Non', w.column, w.problem, w.fix]));
  return [
    { name: 'Bilan', title: 'Rapport d’import — Synapse 360', subtitle, filter: false, widths: [30, 110], print: true, headerFill: 'F2EBE2',
      columns: [{ label: 'Élément' }, { label: 'Valeur' }], rows: bilanRows,
      cellStyle: (index, column) => { const tone = statusOf(bilanRows[index][0]); return column === 0 ? { bold: true } : tone && bilanRows[index][1] !== '0' ? { ...tone, bold: true } : { wrap: true }; } },
    { name: model.kind === 'previsionnel' ? 'À importer' : 'Importées', title: model.kind === 'previsionnel' ? 'Lignes à importer' : 'Lignes importées', subtitle, print: true, headerFill: 'F2EBE2',
      widths: [8, 12, 20, 18, 14, 70], freezeColumns: 2,
      columns: [{ label: 'Ligne', type: 'number' }, { label: 'ID' }, { label: 'Nom' }, { label: 'Prénom' }, { label: 'Action' }, { label: 'Colonnes modifiées' }],
      rows: model.imported.map(row => [String(row.line), row.id, row.nom, row.prenom, row.actionLabel, row.columns.join(', ')]) },
    { name: 'Rejetées', title: 'Lignes rejetées', subtitle, print: true, headerFill: 'F2EBE2', widths: [8, 12, 20, 18, 24, 26, 60, 60], freezeColumns: 2,
      columns: [{ label: 'Ligne', type: 'number' }, { label: 'ID' }, { label: 'Nom' }, { label: 'Prénom' }, { label: 'Colonne' }, { label: 'Valeur reçue' }, { label: 'Problème' }, { label: 'Correction attendue' }],
      rows: rejectedRows, cellStyle: (_, column) => (column === 6 ? { ...RED, bold: true } : { fill: RED.fill }) },
    { name: 'Vigilances', title: 'Vigilances', subtitle, print: true, headerFill: 'F2EBE2', widths: [8, 12, 20, 18, 10, 24, 60, 60], freezeColumns: 2,
      columns: [{ label: 'Ligne', type: 'number' }, { label: 'ID' }, { label: 'Nom' }, { label: 'Prénom' }, { label: 'Importée' }, { label: 'Colonne' }, { label: 'Problème' }, { label: 'Correction attendue' }],
      rows: warningRows, cellStyle: (_, column) => (column === 6 ? { ...ORANGE, bold: true } : { fill: ORANGE.fill }) },
  ];
}

export function reportFilename(model, extension) {
  const day = String(model.date || '').slice(0, 10) || new Date().toISOString().slice(0, 10);
  return `rapport_import${model.kind === 'previsionnel' ? '_previsionnel' : ''}_${day}.${extension}`;
}
