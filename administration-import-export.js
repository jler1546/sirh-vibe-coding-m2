import { adminAlert, adminContext, adminStatus, mountAdminChrome } from './administration-ui.js';
// Nom de fichier téléchargé sans accents : Chrome ignore un nom accentué et enregistre « download », sans extension.
const safeFileName=name=>String(name||'document').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[’'«»]/g,'-').replace(/[^\x20-\x7E]/g,'-');

const $ = selector => document.querySelector(selector);
const form = $('#operation-form');
const statusLabels = { imported: '✓ Importée', warning: '! Importée avec avertissement', rejected: '× Rejetée' };
const statusIcons = { imported: '✓', warning: '!', rejected: '×' };
const typeLabels = { create: 'Création', update: 'Mise à jour' };
const directionIcons = { import: '↓', export: '↑', fix: '✎', undo: '↺' };
const directionLabels = { import: 'Import', export: 'Export', fix: 'Correction', undo: 'Annulation' };
const fmtDate = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Paris' });
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const ref = reference => encodeURIComponent(reference);
const safeText = value => esc(value ?? '—');
const dataForm = () => Object.fromEntries(new FormData(form));
const currentType = () => dataForm().type;
const apiRoot = '/api/administration/';
let context, schema, operations = [], source, result, finalResult = false, schemaDraft, schemaDraftVersion, busy = false;
let filter = 'all', issueFilter = 'all', whichLine = '', countVersion = 0, count;
let checkedRows = new Set();

async function api(action, payload, raw = false) {
  const response = await fetch(apiRoot + action, payload === undefined ? {} : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw Error(body.error || 'L’opération n’a pas pu aboutir.');
  }
  return raw ? response : response.json();
}

function announce(message, error = false) {
  const node = $('#admin-message');
  node.textContent = message;
  $('#admin-toast').hidden = !message;
  node.setAttribute('role', error ? 'alert' : 'status');
}

async function action(callback) {
  if (busy) return;
  busy = true;
  form.inert = true;
  $('#admin-control').inert = true;
  $('#journal').inert = true;
  announce('');
  try { await callback(); }
  catch (error) { announce(error.message || 'Une erreur est survenue.', true); }
  finally {
    busy = false;
    form.inert = false;
    $('#admin-control').inert = false;
    $('#journal').inert = false;
    if (!$('#undo-panel').hidden && document.activeElement === document.body) $('#undo-heading')?.focus();
    refreshSubmit();
  }
}

function options() {
  const values = dataForm();
  return { atomic: values.atomic === 'yes', duplicate: values.duplicate, empty: values.empty };
}

function headers() {
  return currentType() === 'create' ? ['nom', 'prenom', 'date_naissance', 'email'] : ['matricule', ...schema.fields.map(field => field.name)];
}

function payload() {
  return { ...source, options: options(), schemaVersion: schema.version };
}

function exportPayload() {
  const { type, scope, format, encoding, from, to } = dataForm();
  return { type, scope, format, encoding, from, to, columns: [...$('#export-columns').querySelectorAll('input:checked')].map(input => input.value) };
}

function refreshSubmit() {
  const button = $('#operation-submit');
  const importing = dataForm().direction === 'import';
  button.disabled = busy || (importing ? !source : !count || !writable());
  button.textContent = importing ? 'Contrôler et importer' : count == null ? 'Exporter les dossiers' : 'Exporter ' + count + ' dossier(s)';
}

const writable = () => !context?.demo || Boolean(context.sandboxSource?.isolated);

function toggleOptions(rebuildColumns = false) {
  const { type, direction, scope, format } = dataForm();
  $('#import-options').hidden = direction !== 'import';
  $('#export-options').hidden = direction !== 'export';
  $('#creation-options').hidden = type !== 'create';
  $('#update-options').hidden = type !== 'update';
  $('#export-period').hidden = scope !== 'period';
  $('#encoding-option').hidden = format !== 'csv';
  $('#template-link').href = apiRoot + 'template?type=' + type;
  $('#schema-version').textContent = 'Schéma v' + schema.version;
  if (rebuildColumns) {
    $('#export-columns').innerHTML = headers().map(column => `<label><input type="checkbox" value="${esc(column)}" checked ${type === 'update' ? 'disabled' : ''}> ${esc(column)}</label>`).join('') +
      (type === 'update' ? '<p class="muted">Le fichier de mise à jour conserve toutes les colonnes et le matricule en premier.</p>' : '');
  }
  refreshSubmit();
  if (direction === 'export') void refreshCount();
}

async function refreshCount() {
  const version = ++countVersion;
  count = undefined;
  refreshSubmit();
  $('#export-count').textContent = 'Calcul de l’aperçu…';
  try {
    const data = await api('export-count', exportPayload());
    if (version !== countVersion) return;
    count = data.count;
    $('#export-count').textContent = count + ' dossier(s)' + (data.excluded ? ' · ' + data.excluded + ' écarté(s), matricule absent ou non unique' : '');
  } catch (error) {
    if (version === countVersion) $('#export-count').textContent = error.message;
  } finally { refreshSubmit(); }
}

function clearAnalysis() {
  result = undefined;
  finalResult = false;
  filter = 'all';
  issueFilter = 'all';
  whichLine = '';
  checkedRows = new Set();
  renderControl();
}

function setFileSummary(meta) {
  const node = $('#file-summary');
  node.textContent = source ? source.filename + (meta
    ? ` · ${new Intl.NumberFormat('fr-FR').format(meta.size)} octets · ${(meta.count ?? '—')} ligne(s) · ${meta.encoding || 'non détecté'} · séparateur ${meta.separator === '\t' ? 'tabulation' : meta.separator || 'non détecté'}` : '') : '';
  $('#change-file').hidden = !source;
  $('#download-source').hidden = !source;
}

async function loadFile(file) {
  if (!file || !/\.csv$/i.test(file.name)) throw Error('Choisissez un fichier CSV.');
  if (file.size > 20 * 1024 * 1024) throw Error('La taille maximale est de 20 Mo.');
  const content = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(Error('Impossible de lire le fichier.'));
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.readAsDataURL(file);
  });
  source = { type: currentType(), filename: file.name, content, edits: [], remove: [] };
  clearAnalysis();
  setFileSummary({ size: file.size, count: '…', encoding: '…', separator: '…' });
  const inspection = await api('analyze', payload());
  setFileSummary(inspection.meta);
}

const actionButton = (action, text, data = '', css = 'text-button') => `<button type="button" class="${css}" data-action="${action}" ${data}>${esc(text)}</button>`;
const badge = (value, finalized) => adminStatus(value, statusIcons[value], finalized || value === 'rejected'
  ? statusLabels[value].slice(2) : value === 'warning' ? 'Prête avec avertissement' : 'Prête à importer');

function findGroups(rows) {
  const groups = new Map();
  for (const row of rows) {
    for (const issue of row.issues.filter(item => !item.warning)) {
      const key = [issue.column, issue.code, issue.code === 'date-us' ? 'conversion ISO' : issue.suggestion ?? 'saisie manuelle'].join('|');
      if (!groups.has(key)) groups.set(key, { issue, lines: [] });
      groups.get(key).lines.push({ line: row.line, ...issue });
    }
  }
  return [...groups.values()];
}

function renderControl() {
  const root = $('#admin-control');
  if (!result) { root.innerHTML = '<p class="muted">Sélectionnez un fichier CSV pour lancer le contrôle.</p>'; return; }
  const rows = result.rows;
  if (result.error) {
    root.innerHTML = `${adminAlert('error', '×', result.error)}
      ${!finalResult && writable() ? actionButton('confirm', 'Enregistrer le refus dans le journal') : ''}`;
    return;
  }
  const isUpdate = currentType() === 'update';
  const counts = rows.reduce((totals, row) => ({ ...totals, [row.status]: totals[row.status] + 1 }), { imported: 0, warning: 0, rejected: 0 });
  const causes = [...new Set(rows.flatMap(row => row.issues.map(issue => issue.code)))];
  const groups = findGroups(rows);
  const invalidMatricules = rows.filter(row => row.issues.some(issue => issue.column === 'matricule'));
  const effective = rows.filter(row => row.changes.length).flatMap(row => row.changes.map(change => ({ row, change })));
  const rowFilter = rows.filter(row => (filter === 'all' || row.status === filter) &&
    (issueFilter === 'all' || row.issues.some(issue => issue.code === issueFilter)) &&
    (!whichLine || row.line === Number(whichLine)));
  const rowsShown = rowFilter.slice(0, 250);
  const issueText = issue => `<p>${esc(issue.message)}${issue.suggestion != null ? ' Proposition : ' + esc(issue.suggestion) : ''}</p>`;
  let body = adminAlert('success', '✓', 'Structure conforme');
  if (result.refused) body += adminAlert('error', '×', 'Fichier refusé : aucune ligne n’a été importée · ' + (invalidMatricules.length || result.rejected) + ' ligne(s) en cause');
  if (finalResult) body += `<p>Opération enregistrée · ${esc(result.reference)}</p>`;
  if (!isUpdate) {
    const mat = value => String(value).padStart(6, '0');
    body += `<p>Dernier matricule avant import <strong>${mat(result.previous)}</strong> · Plage ${result.last > result.previous ? mat(result.previous + 1) + ' → ' + mat(result.last) : 'aucune'} · Prochain disponible <strong>${mat(result.next)}</strong>${finalResult ? '' : ' · Simulation'}</p>`;
  } else if (!invalidMatricules.length && !result.refused) {
    body += adminAlert('success', '✓', 'Tous les matricules sont valides');
  }
  body += `<div class="adm-grid adm-grid-four" data-columns>${[['all', 'Toutes les lignes', rows.length], ...Object.keys(statusLabels).map(key => [key, statusLabels[key], counts[key]])].map(([key, label, count]) =>
    `<button type="button" class="adm-kpi" data-status="${key}" data-action="filter" data-value="${key}" aria-pressed="${filter === key}"><span>${esc(label)}</span><strong>${count}</strong></button>`).join('')}</div>
    <div class="adm-progress-parts" role="img" aria-label="${counts.imported} valides, ${counts.warning} avec avertissement, ${counts.rejected} rejetées">${Object.keys(counts).filter(key => counts[key] > 0).map(key =>
      `<span data-status="${key}" style="flex-grow:${counts[key]}"></span>`).join('')}</div>`;
  if (!isUpdate && groups.length && !finalResult) {
    body += '<h3>Corrections groupées</h3><div class="file-admin-options">' + groups.map(({ issue, lines }, i) => `<div class="card file-admin-section">
      <strong>${esc(issue.column)} · ${lines.length} ligne(s)</strong>${issueText(issue)}
      ${lines.slice(0, 2).map(line => `<p>${esc(line.value || 'Vide')}${line.suggestion == null ? ' · Correction manuelle' : ' → ' + esc(line.suggestion)}</p>`).join('')}
      ${issue.code === 'date-us' ? `<label><input type="checkbox" id="remember-${i}"> Mémoriser comme règle pour les prochains imports</label>` : ''}
      ${issue.suggestion == null ? '' : actionButton('group', 'Appliquer à ' + lines.length + ' ligne(s)', `data-group="${i}"`, 'secondary')}
      ${actionButton('show-group', 'Voir les lignes', `data-group="${i}"`)}
    </div>`).join('') + '</div>';
  }
  body += `<div class="file-admin-actions">
    <label>Anomalie <select id="issue-filter"><option value="all">Toutes</option>${causes.map(code => `<option value="${esc(code)}" ${issueFilter === code ? 'selected' : ''}>${esc(code.replaceAll('-', ' '))}</option>`).join('')}</select></label>
    <label>Aller à la ligne <input id="line-filter" type="number" min="2" value="${esc(whichLine)}"></label>
    ${writable() ? actionButton('issues', 'Exporter les lignes en cause + motif (.csv)') : ''}
  </div>`;
  if (isUpdate && invalidMatricules.length) {
    body += `<div class="table-scroll"><table><thead><tr><th scope="col">Ligne</th><th scope="col">Matricule lu</th><th scope="col">Problème</th><th scope="col">Identité lue</th><th scope="col">Rapprochement proposé</th><th scope="col">Actions</th></tr></thead><tbody>
      ${invalidMatricules.slice(0, 250).map(row => {
        const issue = row.issues.find(item => item.column === 'matricule');
        return `<tr data-status="${row.status}"><td class="adm-mono">${row.line}</td><td class="adm-mono">${safeText(issue.value)}</td><td>${esc(issue.message)}</td><td>${esc([row.raw.nom, row.raw.prenom, row.raw.date_naissance].filter(Boolean).join(' · '))}</td>
          <td class="adm-mono">${safeText(issue.suggestion)}</td><td>${finalResult ? '' : (issue.suggestion ? actionButton('suggest', 'Utiliser ' + issue.suggestion, `data-line="${row.line}" data-issue="${row.issues.indexOf(issue)}"`) : '') + actionButton('remove', 'Retirer la ligne du fichier', `data-line="${row.line}"`)}</td></tr>`;
      }).join('')}</tbody></table></div>`;
  } else if (isUpdate && effective.length && !result.refused) {
    body += `<h3>Aperçu des changements</h3><div class="table-scroll"><table><thead><tr><th scope="col">Matricule</th><th scope="col">Collaborateur</th><th scope="col">Champ</th><th scope="col">Valeur en base → Nouvelle valeur</th></tr></thead><tbody>
      ${effective.slice(0, 250).map(({ row, change }) => `<tr><td class="adm-mono">${esc(row.matricule)}</td><td>${esc(row.personName)}</td><td>${esc(change.column)}</td><td class="adm-mono">${safeText(change.before)} → ${safeText(change.after)}</td></tr>`).join('')}</tbody></table></div>`;
  }
  body += `<div class="table-scroll"><table><thead><tr><th scope="col">Ligne</th><th scope="col">Statut</th><th scope="col">Matricule</th><th scope="col">Anomalie</th><th scope="col">Colonne et valeur lue</th><th scope="col">Explication et suggestion</th><th scope="col">Action</th></tr></thead><tbody>`;
  body += rowsShown.map(row => {
    const attributes = `data-line="${row.line}"`;
    const controls = !finalResult ? row.issues.map((issue, i) => {
      const issueAttributes = attributes + ` data-issue="${i}"`;
      if (!Object.hasOwn(row.raw, issue.column) || row.issues.some(entry => entry.code === 'structure-ligne')) return '';
      return actionButton('edit', 'Corriger ' + issue.column + ' sur place', issueAttributes) +
        (issue.suggestion != null ? actionButton('suggest', 'Appliquer la suggestion', issueAttributes) : '');
    }).join('') : '';
    const verified = row.issues.some(issue => issue.warning) ? row.verified || checkedRows.has(row.line) ? '<p>✓ Vérifiée</p>' : finalResult ? '' :
      actionButton('verified', 'Marquer comme vérifiée', attributes) : '';
    return `<tr data-status="${row.status}"><td class="adm-mono">${row.line}</td><td>${badge(row.status, finalResult)}</td><td class="adm-mono">${esc(row.matricule || 'Non attribué')}</td>
      <td>${row.issues.map(issue => `<p>${esc(issue.code.replaceAll('-', ' '))}</p>`).join('')}</td>
      <td>${row.issues.map(issue => `<p><code>${esc(issue.column)} · ${esc(issue.value || 'Vide')}</code></p>`).join('')}</td>
      <td>${row.issues.map(issueText).join('')}</td><td>${controls}${verified}</td></tr>`;
  }).join('');
  body += '</tbody></table></div>';
  if (rowFilter.length > rowsShown.length) body += '<p class="muted">250 premières lignes affichées. Utilisez « Aller à la ligne » ou exportez les anomalies pour consulter le reste.</p>';
  body += '<div id="line-editor" hidden></div>';
  if (!finalResult && writable()) {
    const label = result.refused ? 'Enregistrer le refus dans le journal' :
      isUpdate ? 'Importer les ' + result.changesCount + ' mises à jour' : 'Importer ' + result.imported + ' dossier(s)';
    body += actionButton('confirm', label, '', 'primary');
  }
  if (!writable() && !finalResult) body += '<p>Simulation disponible. Pour enregistrer des opérations en démo, ouvrez le bac à sable.</p>';
  root.innerHTML = body;
}

function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = safeFileName(name);
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function saveFile(actionName, data, name) {
  const response = await api(actionName, data, true);
  download(await response.blob(), name);
}

async function refreshJournal() {
  const journal = await api('journal');
  const changed = schema?.version !== journal.schema.version;
  schema = journal.schema;
  operations = journal.operations;
  renderJournal();
  if (changed) toggleOptions(true);
}

const withinMonth = entry => Date.now() - Date.parse(entry.date) < 30 * 86400000;
function renderJournal() {
  const recent = operations.filter(withinMonth);
  const imports = recent.filter(entry => entry.direction === 'import');
  const imported = imports.reduce((sum, entry) => sum + (entry.imported || 0), 0);
  const rejected = imports.reduce((sum, entry) => sum + (entry.rejected || 0), 0);
  const warnings = imports.reduce((sum, entry) => sum + (entry.warnings || 0), 0);
  const annulable = imports.filter(entry => entry.annulable).length;
  const causes = new Map();
  for (const entry of imports) {
    for (const [key, number] of Object.entries(entry.causes || {})) causes.set(key, (causes.get(key) || 0) + number);
  }
  const top = [...causes].sort((a, b) => b[1] - a[1])[0]?.[0];
  const cards = [
    ['Opérations sur 30 jours', recent.length, imports.length + ' import(s) · ' + recent.filter(entry => entry.direction === 'fix').length + ' correction(s) · ' + recent.filter(entry => entry.direction === 'export').length + ' export(s)'],
    ['Lignes importées', imported, warnings + ' avec avertissement'],
    ['Taux de rejet', imported + rejected ? Math.round(rejected / (imported + rejected) * 100) + ' %' : '—', top ? '1re cause · ' + top.replaceAll('-', ' ') : ''],
    ['Annulations', recent.filter(entry => entry.direction === 'undo').length, annulable + ' import(s) encore annulable(s)']
  ];
  $('#journal-indicators').innerHTML = cards.map(([label, value, detail]) => `<div class="adm-kpi"><p>${esc(label)}</p><strong>${esc(value)}</strong><p class="adm-help">${esc(detail)}</p></div>`).join('');
  const selected = $('#journal-filter input:checked').value;
  const rows = operations.filter(entry => selected === 'all' || entry.direction === selected);
  $('#journal-rows').innerHTML = rows.map(entry => {
    const data = `data-reference="${esc(entry.reference)}"`;
    const initials = entry.actor.name.split(/\s+/).slice(0, 2).map(part => part[0]).join('');
    const actor = entry.actor.id === context.connectedUserId ? 'Vous' : entry.actor.name;
    const label = entry.direction === 'import'
      ? (entry.status === 'rejected' ? 'Rejetée' : entry.status === 'warning' ? 'Importée avec avertissement' : 'Importée')
      : entry.direction === 'export' && entry.count != null ? entry.count + ' dossier(s)' : 'Enregistrée';
    const state = entry.status === 'rejected' ? ['rejected', '×'] : entry.status === 'warning' ? ['warning', '!'] : ['imported', '✓'];
    return `<tr><td>${fmtDate.format(new Date(entry.date))}<br><code>${esc(entry.reference)}</code></td>
      <td><span class="adm-chip" data-operation="${entry.direction}"><span aria-hidden="true">${directionIcons[entry.direction]}</span>${directionLabels[entry.direction]}</span></td><td><code>${esc(entry.filename || '—')}</code><br>${typeLabels[entry.type] || 'Schéma'}</td>
      <td><span class="adm-avatar" aria-hidden="true">${esc(initials)}</span> ${esc(actor)}<br><small>${esc(entry.actor.role)}</small></td>
      <td>${adminStatus(state[0], state[1], label)}</td>
      <td>${entry.annulable ? entry.daysRemaining + ' j <progress max="30" value="' + entry.daysRemaining + '" aria-label="Jours restants pour annuler"></progress>' : '—'}</td>
      <td><a class="text-button" href="${apiRoot}report?reference=${ref(entry.reference)}">Rapport</a>
      ${entry.direction === 'export' && entry.downloadable ? actionButton('redownload', 'Télécharger', data) : ''}
      ${entry.replayable ? actionButton('replay', 'Rejouer (simulation)', data) : ''}
      ${entry.annulable && writable() ? actionButton('impact', 'Annuler', data) : ''}</td></tr>`;
  }).join('') || '<tr><td colspan="7">Aucune opération enregistrée.</td></tr>';
}

function restoreSource(data) {
  source = data.source;
  form.elements.type.value = source.type;
  form.elements.direction.value = 'import';
  form.elements.atomic.value = source.options.atomic ? 'yes' : 'no';
  form.elements.duplicate.value = source.options.duplicate;
  form.elements.empty.value = source.options.empty;
  clearAnalysis();
  result = data.result;
  toggleOptions(true);
  setFileSummary(result.meta);
  renderControl();
  $('#controle-heading').focus();
}

async function showImpact(reference) {
  const { impact, signature } = await api('undo-impact?reference=' + ref(reference));
  const groups = { unchanged: 'Inchangés depuis l’import', changed: 'Modifiés depuis', referenced: 'Référencés ailleurs ou indisponibles · conservés' };
  const panel = $('#undo-panel');
  panel.hidden = false;
  panel.innerHTML = `<h3 id="undo-heading" tabindex="-1">Analyse d’impact · ${esc(reference)}</h3>` +
    Object.entries(groups).map(([group, label]) => {
      const items = impact.filter(item => item.group === group);
      return `<details><summary>${esc(label)} · ${items.length}</summary><ul>${items.map(item => `<li>${esc(item.matricule || '')} ${esc(item.name)}${group === 'changed' ? ' · ' + esc(item.editor) : ''}</li>`).join('')}</ul></details>`;
    }).join('') +
    `<form id="undo-form" data-reference="${esc(reference)}" data-signature="${esc(signature)}"><fieldset><legend>Que souhaitez-vous annuler ?</legend>
      <label class="import-mode-opt"><input type="radio" name="scope" value="unchanged" checked> Annuler uniquement les inchangés</label>
      <label class="import-mode-opt"><input type="radio" name="scope" value="changed"> Annuler aussi les modifiés — les modifications ultérieures seront perdues</label>
      <label class="import-mode-opt"><input type="radio" name="scope" value="corrective"> Ne rien annuler : créer un import correctif</label>
      <button class="primary">Confirmer le choix</button></fieldset></form>`;
  $('#undo-heading').focus();
}

async function applyEdits(edits, removals = []) {
  const oldSource = source;
  const nextEdits = [...source.edits];
  for (const edit of edits) {
    const existing = nextEdits.findIndex(item => item.line === edit.line && item.column === edit.column);
    if (existing < 0) nextEdits.push(edit);
    else nextEdits[existing] = edit;
  }
  source = { ...source, edits: nextEdits, remove: [...new Set([...source.remove, ...removals])],
    operationEdits: edits, operationRemove: removals };
  try {
    result = await api(writable() ? 'fix' : 'analyze', payload());
    delete source.operationEdits;
    delete source.operationRemove;
  } catch (error) {
    source = oldSource;
    throw error;
  }
  if (writable()) await refreshJournal();
  renderControl();
  $('#controle-heading').focus();
}

function openEditor(row, issue) {
  const editor = $('#line-editor');
  editor.hidden = false;
  editor.innerHTML = `<form id="line-editor-form" data-line="${row.line}" data-column="${esc(issue.column)}">
    <label for="edit-value">Ligne ${row.line} · ${esc(issue.column)}</label>
    <input id="edit-value" value="${esc(row.raw[issue.column])}">
    <button class="secondary">Appliquer la correction</button>
  </form>`;
  $('#edit-value').focus();
}

form.addEventListener('change', event => {
  const input = event.target;
  if (input.name === 'type') {
    source = undefined;
    $('#csv-file').value = '';
    setFileSummary();
    clearAnalysis();
  } else if (['atomic', 'duplicate', 'empty'].includes(input.name)) clearAnalysis();
  toggleOptions(input.name === 'type');
});

form.addEventListener('submit', event => {
  event.preventDefault();
  void action(async () => {
    if (dataForm().direction === 'export') {
      const data = exportPayload();
      await saveFile('export', data, 'collaborateurs-' + data.type + '.' + data.format);
      await refreshJournal();
      announce('Export enregistré dans le journal.');
      return;
    }
    clearAnalysis();
    result = await api('analyze', payload());
    setFileSummary(result.meta);
    renderControl();
    $('#controle-heading').focus();
  });
});

$('#csv-file').addEventListener('change', event => {
  const file = event.target.files[0];
  if (file) void action(() => loadFile(file));
});
for (const name of ['dragover', 'dragleave', 'drop']) {
  $('#drop-zone').addEventListener(name, event => {
    event.preventDefault();
    $('#drop-zone').toggleAttribute('data-drag', name === 'dragover');
    if (name === 'drop' && event.dataTransfer.files[0]) void action(() => loadFile(event.dataTransfer.files[0]));
  });
}
$('#change-file').addEventListener('click', () => { $('#csv-file').value = ''; $('#csv-file').click(); });
$('#download-source').addEventListener('click', () => {
  const bytes = Uint8Array.from(atob(source.content), char => char.charCodeAt(0));
  download(new Blob([bytes], { type: 'text/csv' }), source.filename);
});
$('#load-example').addEventListener('click', () => void action(async () => {
  const type = currentType();
  const file = await api('example?type=' + type, undefined, true);
  await loadFile(new File([await file.blob()], 'exemple-' + type + '.csv', { type: 'text/csv' }));
}));

$('#admin-control').addEventListener('click', event => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  const data = button.dataset;
  const row = result.rows.find(item => item.line === Number(data.line));
  const issue = row?.issues[data.issue];
  if (data.action === 'filter') {
    filter = data.value;
    renderControl();
    $('#admin-control [data-value="' + filter + '"]')?.focus();
  } else if (data.action === 'issues') void action(async () => {
    await saveFile('issues-export', { ...payload(), reportReference: finalResult ? result.reference : null }, 'lignes-en-cause.csv');
    await refreshJournal();
  });
  else if (data.action === 'verified') {
    checkedRows.add(row.line);
    renderControl();
    $('#controle-heading').focus();
  } else if (data.action === 'edit') openEditor(row, issue);
  else if (data.action === 'suggest') void action(() => applyEdits([{ line: row.line, column: issue.column, value: issue.suggestion }]));
  else if (data.action === 'remove') void action(() => applyEdits([], [row.line]));
  else if (data.action === 'group' || data.action === 'show-group') {
    const group = findGroups(result.rows)[data.group];
    if (data.action === 'show-group') {
      issueFilter = group.issue.code;
      filter = 'all';
      whichLine = '';
      renderControl();
      $('#issue-filter').focus();
    } else {
      const remember = $('#remember-' + data.group)?.checked || false;
      void action(() => applyEdits(group.lines.map(item => ({ line: item.line, column: item.column, value: item.suggestion, remember }))));
    }
  } else if (data.action === 'confirm') void action(async () => {
    result = await api('import', { ...payload(), signature: result.signature, verified: [...checkedRows] });
    finalResult = true;
    renderControl();
    await refreshJournal();
    announce(result.refused ? 'Fichier refusé. Le refus est enregistré dans le journal.' : 'Import enregistré dans le journal.');
    $('#controle-heading').focus();
  });
});

$('#admin-control').addEventListener('change', event => {
  if (event.target.id === 'issue-filter') issueFilter = event.target.value;
  else if (event.target.id === 'line-filter') whichLine = event.target.value;
  else return;
  const id = event.target.id;
  renderControl();
  $('#' + id).focus();
});

$('#admin-control').addEventListener('submit', event => {
  if (event.target.id !== 'line-editor-form') return;
  event.preventDefault();
  const { line, column } = event.target.dataset;
  void action(() => applyEdits([{ line: Number(line), column, value: $('#edit-value').value }]));
});

$('#schema-file').addEventListener('change', event => {
  const file = event.target.files[0];
  if (!file) return;
  void action(async () => {
    const panel = $('#schema-preview');
    panel.hidden = true;
    if (file.size > 1024 * 1024) throw Error('Le schéma JSON doit être inférieur à 1 Mo.');
    try { schemaDraft = JSON.parse(await file.text()); }
    catch { throw Error('Le fichier JSON est invalide.'); }
    const delta = await api('schema-preview', { schema: schemaDraft });
    schemaDraftVersion = delta.next.version - 1;
    panel.hidden = false;
    panel.innerHTML = `<p>Schéma v${schema.version} → v${delta.next.version}</p>
      <ul>${[['Ajouts', delta.added], ['Modifications', delta.changed], ['Suppressions', delta.removed]].map(([label, fields]) =>
        `<li>${label} · ${fields.length ? fields.map(esc).join(', ') : 'Aucun changement'}</li>`).join('')}</ul>
        ${writable() ? actionButton('schema-save', 'Appliquer le schéma', '', 'secondary') : ''}`;
  });
});
$('#schema-preview').addEventListener('click', event => {
  if (event.target.dataset.action !== 'schema-save') return;
  void action(async () => {
    await api('schema-save', { version: schemaDraftVersion, schema: schemaDraft });
    $('#schema-preview').hidden = true;
    $('#schema-file').value = '';
    clearAnalysis();
    await refreshJournal();
    announce('Nouveau schéma enregistré.');
  });
});
$('#schema-export').addEventListener('click', () => void action(async () => {
  await saveFile('schema-export', {}, 'schema.json');
  await refreshJournal();
}));
$('#journal-filter').addEventListener('change', renderJournal);
$('#journal-rows').addEventListener('click', event => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  const { action: name, reference } = button.dataset;
  void action(async () => {
    if (name === 'impact') await showImpact(reference);
    if (name === 'replay') restoreSource(await api('replay?reference=' + ref(reference)));
    if (name === 'redownload') await saveFile('redownload?reference=' + ref(reference), undefined, operations.find(entry => entry.reference === reference).filename);
  });
});
$('#undo-panel').addEventListener('submit', event => {
  event.preventDefault();
  const { reference, signature } = event.target.dataset;
  const scope = new FormData(event.target).get('scope');
  void action(async () => {
    if (scope === 'corrective') restoreSource(await api('corrective?reference=' + ref(reference)));
    else {
      const cancellation = await api('undo', { reference, scope, signature });
      await refreshJournal();
      announce(cancellation.count + ' dossier(s) annulé(s) · ' + cancellation.reference);
    }
    $('#undo-panel').hidden = true;
  });
});

$('#admin-toast-close').addEventListener('click', () => {
  announce('');
  $('#operation-submit').focus();
});

try {
  mountAdminChrome();
  context = await adminContext();
  await refreshJournal();
  if (!writable()) {
    announce('Démo en lecture seule. Le bac à sable permet d’enregistrer des opérations.');
    $('#schema-export').disabled = true;
  }
} catch (error) {
  announce(error.message, true);
  form.inert = true;
}
