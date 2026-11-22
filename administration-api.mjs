import { readFile, writeFile, rename, unlink, readdir } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { dataFile, runtimeDirectory, storageDirectory, withRosterLock } from './core-data.mjs';
import { buildXlsx } from './xlsx-writer.js';
import { canLogin } from './staff-policy.mjs';
import { civilToday, isCivilDate } from './alert-dates.js';
import { analyzeTable, defaultSchema, fieldKey, headersFor, makeCsv, matriculeOf, readTable } from './administration-csv.mjs';

const LIMIT = 20 * 1024 * 1024;
const WINDOW = 30 * 86400000;
const emptyState = () => ({ schema: defaultSchema, lastMatricule: 0, operations: [], rules: [] });
const readRoster = async () => JSON.parse(await readFile(dataFile, 'utf8'));
const stateOf = data => data.fileAdministration ?? emptyState();
const formatMatricule = value => String(value).padStart(6, '0');
const actorOf = user => ({ id: user.id, name: [user.prenom, user.nom].filter(Boolean).join(' '), role: 'Administrateur RH' });
const reject = (status, message) => Object.assign(Error(message), { status });

async function transact(user, action) {
  return withRosterLock(async () => {
    const data = await readRoster();
    const actor = data.collaborateurs.find(person => person.id === user.id);
    if (!canLogin(actor) || actor.role !== 'RH_ADMIN') throw reject(403, 'Accès réservé aux administrateurs RH.');
    const state = data.fileAdministration = stateOf(data);
    for (const entry of state.operations) {
      if (Date.now() >= Date.parse(entry.date) + WINDOW) {
        delete entry.changes;
        delete entry.source;
        delete entry.file;
      }
    }
    const result = await action(data, state);
    const temporary = dataFile + '.' + randomUUID();
    try {
      await writeFile(temporary, JSON.stringify(data), { flag: 'wx', mode: 0o600 });
      await rename(temporary, dataFile);
    } finally {
      await unlink(temporary).catch(error => { if (error.code !== 'ENOENT') throw error; });
    }
    return result;
  });
}

function record(state, user, direction, type, info = {}) {
  const date = new Date().toISOString();
  const prefix = { import: 'IMP', export: 'EXP', fix: 'COR', undo: 'ANN' }[direction];
  const day = civilToday(new Date(date)).replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$1-$2$3');
  const stem = prefix + '-' + day + '-';
  const sequence = 1 + state.operations.filter(entry => entry.reference.startsWith(stem)).length;
  const entry = { reference: stem + String(sequence).padStart(2, '0'), direction, type, date, actor: actorOf(user), schemaVersion: state.schema.version, ...info };
  state.operations.unshift(entry);
  return entry;
}

const publicEntry = ({ changes, source, report, file, ...entry }) => ({
  ...entry,
  downloadable: Boolean(file) && Date.now() < Date.parse(entry.date) + WINDOW,
  replayable: Boolean(source) && Date.now() < Date.parse(entry.date) + WINDOW,
  annulable: Boolean(changes?.length && !entry.undone) && Date.now() < Date.parse(entry.date) + WINDOW,
  daysRemaining: Math.max(0, Math.ceil((Date.parse(entry.date) + WINDOW - Date.now()) / 86400000))
});
const findEntry = (state, reference) => {
  const entry = state.operations.find(item => item.reference === reference);
  if (!entry) throw reject(404, 'Opération introuvable.');
  return entry;
};
const operationType = value => {
  if (!['create', 'update'].includes(value)) throw reject(400, 'Sélectionnez un type de dossier.');
  return value;
};
const fileName = value => String(value || 'collaborateurs.csv').replace(/[\x00-\x1f]/g, '').slice(0, 160);
const optionsOf = source => ({
  atomic: source.atomic === true,
  duplicate: source.duplicate === 'reject' ? 'reject' : 'warn',
  empty: source.empty === 'clear' ? 'clear' : 'keep'
});

function loadInput(payload) {
  const type = operationType(payload.type);
  const filename = fileName(payload.filename);
  if (!/\.csv$/i.test(filename) || typeof payload.content !== 'string') throw reject(400, 'Choisissez un fichier .csv.');
  if (payload.content.length > Math.ceil(LIMIT / 3) * 4) throw reject(413, 'La taille maximale est de 20 Mo.');
  const csv = Buffer.from(payload.content, 'base64');
  if (csv.length > LIMIT) throw reject(413, 'La taille maximale est de 20 Mo.');
  return { type, filename, content: payload.content, csv, options: optionsOf(payload.options || {}) };
}

function corrections(table, payload, state, type, options, data) {
  const selected = new Set(Array.isArray(payload.remove) ? payload.remove : []);
  const edits = Array.isArray(payload.edits) ? payload.edits : [];
  const rowsByLine = new Map(table.rows.map(row => [row.line, row]));
  const applied = [];
  const before = edits.length ? analyzeTable(table, type, options, data, state) : [];
  const analyzed = new Map(before.map(row => [row.line, row]));
  for (const edit of edits) {
    const row = rowsByLine.get(edit.line);
    const index = table.names.indexOf(edit.column);
    if (!row || index < 0 || typeof edit.value !== 'string' || row.malformed || row.cells.length !== table.names.length) continue;
    const original = row.cells[index];
    if (original === edit.value) continue;
    row.cells[index] = edit.value;
    applied.push({ line: edit.line, column: edit.column, before: original, after: edit.value });
    if (edit.remember && analyzed.get(edit.line)?.issues.some(issue => issue.code === 'date-us' && issue.column === edit.column && issue.suggestion === edit.value)) {
      if (!state.rules.some(rule => rule.type === type && rule.version === state.schema.version && rule.column === edit.column && rule.code === 'date-us')) {
        state.rules = [...state.rules, { type, version: state.schema.version, column: edit.column, code: 'date-us' }];
      }
    }
  }
  for (const line of selected) if (rowsByLine.has(line)) applied.push({ line, column: 'Fichier', before: 'Ligne présente', after: 'Ligne retirée' });
  table.rows = table.rows.filter(row => !selected.has(row.line));
  return applied;
}

function prepare(input, payload, data, state) {
  let table;
  try { table = readTable(input.csv, input.type, state.schema); }
  catch (error) {
    return { error: error.message, meta: { size: input.csv.length }, rows: [], imported: 0, warnings: 0, rejected: 0, refused: true };
  }
  const { encoding, separator, error } = table;
  const meta = { encoding, separator, size: input.csv.length,
    count: error ? undefined : table.rows.length };
  if (error) return { error, meta, rows: [], imported: 0, warnings: 0, rejected: table.rows.length, refused: true };
  const applied = corrections(table, payload, state, input.type, input.options, data);
  if (!table.rows.length) return { error: 'Ajoutez au moins une ligne avant de contrôler le fichier.', meta, rows: [], applied, imported: 0, warnings: 0, rejected: 0, refused: true };
  const rows = analyzeTable(table, input.type, input.options, data, state);
  const eligible = rows.filter(row => !row.issues.some(issue => !issue.warning));
  const rejected = rows.length - eligible.length;
  const refused = !eligible.length || (rejected > 0 && (input.type === 'update' || input.options.atomic));
  const previous = data.collaborateurs.reduce((highest, person) => Math.max(highest, Number(matriculeOf(person)) || 0, /^\d{1,6}$/.test(person.id) ? Number(person.id) : 0), state.lastMatricule);
  let last = previous;
  const changes = [];
  if (!refused && input.type === 'create' && previous + eligible.length > 999999) {
    return { error: 'La plage des matricules à six chiffres est épuisée.', meta, rows, applied, imported: 0, warnings: 0, rejected: rows.length, refused: true };
  }
  const byId = new Map(data.collaborateurs.map(person => [person.id, person]));
  for (const row of rows) {
    const invalid = row.issues.some(issue => !issue.warning);
    row.status = refused || invalid ? 'rejected' : row.issues.length ? 'warning' : 'imported';
    if (row.status === 'rejected') continue;
    if (input.type === 'create') {
      row.matricule = formatMatricule(++last);
      const after = { ...row.values, id: row.matricule, matricule_paie: row.matricule, role: 'COLLABORATEUR', statut_collaborateur: 'Courant', compte_actif: 'Non', documents: [] };
      changes.push({ id: after.id, after, before: null });
    } else if (row.changes.length) {
      const before = {};
      const after = {};
      for (const change of row.changes) {
        const person = byId.get(row.personId);
        if (Object.hasOwn(person, change.field)) before[change.field] = person[change.field];
        after[change.field] = change.after;
      }
      changes.push({ id: row.personId, before, after, fields: Object.keys(after) });
    }
  }
  const warnings = rows.filter(row => row.status === 'warning').length;
  return {
    meta, rows, refused, applied, changes, previous, last, next: last + 1,
    imported: refused ? 0 : eligible.length,
    warnings, rejected: refused ? rows.length : rejected
  };
}
const signature = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const preview = ({ changes, applied, ...result }) => ({ ...result, changesCount: changes?.length || 0, signature: signature(changes || []) });

function schemaDiff(proposed, schema) {
  if (!proposed || !Array.isArray(proposed.fields) || proposed.fields.length > 100 || typeof proposed.creationEmailRequired !== 'boolean') {
    throw reject(400, 'Le JSON doit contenir les champs du schéma et la règle creationEmailRequired.');
  }
  const known = new Map(defaultSchema.fields.map(field => [field.name, field]));
  const seen = new Set();
  const fields = proposed.fields.map(field => {
    if (!field || !/^[a-z][a-z0-9_]{0,47}$/.test(field.name ?? '') || field.name.startsWith('admin_') ||
        ['matricule', 'id', 'id_collaborateur', 'matricule_paie', 'role', 'constructor'].includes(field.name) ||
        (!known.has(field.name) && /(?:password|secret|token|mot_de_passe)/i.test(field.name)) ||
        !['text', 'date', 'number', 'email'].includes(field.type) || typeof field.required !== 'boolean' || seen.has(field.name) ||
        (known.has(field.name) && known.get(field.name).type !== field.type)) {
      throw reject(400, 'Le schéma contient un nom, un type ou un doublon non autorisé.');
    }
    // Les champs supplémentaires sont rangés dans le dossier sous un préfixe dédié.
    seen.add(field.name);
    return { name: field.name, type: field.type, required: field.required };
  });
  if (creationHeadersMissing(seen)) throw reject(400, 'Conservez les champs nom, prenom, date_naissance et email.');
  const previous = new Map(schema.fields.map(field => [field.name, field]));
  return {
    next: { version: schema.version + 1, fields, creationEmailRequired: proposed.creationEmailRequired },
    added: fields.filter(field => !previous.has(field.name)).map(field => field.name),
    changed: [...fields.filter(field => previous.has(field.name) && !isDeepStrictEqual(previous.get(field.name), field)).map(field => field.name),
      ...(schema.creationEmailRequired !== proposed.creationEmailRequired ? ['E-mail obligatoire en création'] : [])],
    removed: schema.fields.filter(field => !seen.has(field.name)).map(field => field.name)
  };
}

function creationHeadersMissing(seen) {
  return ['nom', 'prenom', 'date_naissance', 'email'].some(name => !seen.has(name));
}

function exportData(data, state, payload) {
  const type = operationType(payload.type);
  const available = headersFor(type, state.schema);
  const chosen = Array.isArray(payload.columns) ? new Set(payload.columns) : new Set(available);
  const columns = available.filter(name => chosen.has(name) || type === 'update');
  if (!columns.length) throw reject(400, 'Sélectionnez au moins une colonne à exporter.');
  const lastExport = state.operations.find(entry => entry.direction === 'export' && entry.type === type && entry.kind === 'data');
  const dateFor = person => {
    const date = person.adminUpdatedAt || person.updated_at || person.date_embauche || '';
    return isCivilDate(date) ? date : date && Number.isFinite(Date.parse(date)) ? civilToday(new Date(date)) : '';
  };
  const idsChanged = new Set();
  if (lastExport && payload.scope === 'changed') {
    for (const entry of state.operations) {
      if (entry.reference === lastExport.reference) break;
      for (const id of entry.changedIds || []) idsChanged.add(id);
    }
  }
  let people = data.collaborateurs;
  if (payload.scope === 'changed' && lastExport) {
    people = people.filter(person => idsChanged.has(person.id) || (person.adminUpdatedAt || person.updated_at || '') > lastExport.date);
  } else if (payload.scope === 'period') {
    if (!isCivilDate(payload.from) || !isCivilDate(payload.to) || payload.from > payload.to) throw reject(400, 'Sélectionnez une période valide.');
    people = people.filter(person => dateFor(person) >= payload.from && dateFor(person) <= payload.to);
  }
  const numbers = new Map();
  if (type === 'update') {
    for (const person of data.collaborateurs) {
      const value = matriculeOf(person);
      if (value) numbers.set(value, (numbers.get(value) || 0) + 1);
    }
  }
  const eligible = type === 'update' ? people.filter(person => numbers.get(matriculeOf(person)) === 1) : people;
  return {
    type, columns, excluded: people.length - eligible.length,
    rows: eligible.map(person => columns.map(name => name === 'matricule' ? matriculeOf(person) : person[fieldKey(name)] ?? ''))
  };
}

async function referencesById(ids) {
  const wanted = new Set(ids);
  const linked = new Set();
  const candidates = (await readdir(runtimeDirectory).catch(error => { if (error.code === 'ENOENT') return []; throw error; }))
    .filter(name => /(?:account|ged|leave|entretien|position|contrat|paie|visit|medical|equality|history).*\.json$/i.test(name) && !name.includes('import'));
  const keys = /(?:^id$|^id_|_id$|Id$|Ids$|_ids$|matricule|collaborateur)/i;
  const scan = (value, key = '') => {
    if (Array.isArray(value)) for (const item of value) scan(item, key);
    else if (value && typeof value === 'object') {
      for (const [name, item] of Object.entries(value)) {
        if (wanted.has(name)) linked.add(name);
        scan(item, name);
      }
    } else if (keys.test(key) && wanted.has(String(value))) linked.add(String(value));
  };
  const files = candidates.map(name => resolve(runtimeDirectory, name));
  files.push(resolve(storageDirectory, '.positions.json'), resolve(runtimeDirectory, 'accounts.json'),
    process.env.SYNAPSE_ACCOUNTS_FILE || new URL('./.core-accounts.json', import.meta.url));
  if (process.env.SYNAPSE_ENTRETIENS_STORE) files.push(process.env.SYNAPSE_ENTRETIENS_STORE);
  for (const file of files) {
    try { scan(JSON.parse(await readFile(file, 'utf8'))); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  return linked;
}

async function undoImpact(entry, data, state) {
  if (!publicEntry(entry).annulable) throw reject(409, 'Cette opération ne peut plus être annulée.');
  const ids = new Set(entry.changes.map(change => change.id));
  const linked = await referencesById([...ids]);
  for (const person of data.collaborateurs) {
    if (ids.has(person.id_manager)) linked.add(person.id_manager);
    if (ids.has(person.id) && (person.documents?.length || person.photo)) linked.add(person.id);
  }
  const byId = new Map(data.collaborateurs.map(person => [person.id, person]));
  return entry.changes.map(change => {
    const latest = state.operations.find(item => item.date >= entry.date && item.reference !== entry.reference &&
      item.changedIds?.includes(change.id) && item.direction === 'import');
    const person = byId.get(change.id);
    const same = Boolean(person && (change.fields
      ? person.adminUpdatedAt === change.updatedAt && Object.entries(change.after).every(([field, after]) => isDeepStrictEqual(after, person[field]))
      : isDeepStrictEqual(change.after, person)));
    const editor = latest?.actor?.name;
    return { id: change.id, matricule: person && matriculeOf(person), name: person ? [person.prenom, person.nom].join(' ') : 'Dossier indisponible',
      group: !person || linked.has(change.id) ? 'referenced' : same ? 'unchanged' : 'changed',
      editor: person?.adminUpdatedBy?.name || editor || 'Auteur non disponible', version: signature(person || null) };
  });
}

export async function handleAdministration({ req, res, pathname, url, identity, sendJSON, download, readBody }) {
  const user = identity.user;
  const command = pathname.slice('/api/administration/'.length);
  try {
    if (req.method === 'GET') {
      const data = await readRoster();
      const state = stateOf(data);
      if (command === 'journal') return sendJSON(res, 200, { schema: state.schema, operations: state.operations.map(publicEntry) });
      if (command === 'report') {
        const entry = findEntry(state, url.searchParams.get('reference'));
        return download(entry.reference + '.json', 'application/json', JSON.stringify({ ...publicEntry(entry), report: entry.report }, null, 2));
      }
      if (command === 'undo-impact') {
        const impact = await undoImpact(findEntry(state, url.searchParams.get('reference')), data, state);
        return sendJSON(res, 200, { impact, signature: signature(impact) });
      }
      if (command === 'replay') {
        const entry = findEntry(state, url.searchParams.get('reference'));
        if (!publicEntry(entry).replayable) throw reject(409, 'Le fichier de cette opération n’est plus disponible.');
        const input = loadInput(entry.source);
        return sendJSON(res, 200, { source: entry.source, result: preview(prepare(input, entry.source, data, state)) });
      }
      if (command === 'redownload') {
        const entry = findEntry(state, url.searchParams.get('reference'));
        if (!publicEntry(entry).downloadable) throw reject(404, 'Ce fichier n’est plus disponible.');
        return download(entry.filename, entry.file.mime, Buffer.from(entry.file.content, 'base64'));
      }
      if (command === 'corrective') {
        const entry = findEntry(state, url.searchParams.get('reference'));
        if (!publicEntry(entry).annulable) throw reject(409, 'Ce fichier correctif n’est plus disponible.');
        const columns = headersFor('update', state.schema);
        const byId = new Map(data.collaborateurs.map(person => [person.id, person]));
        const rows = entry.changes.filter(change => byId.get(change.id) && matriculeOf(byId.get(change.id))).map(change => columns.map(column => {
          if (column === 'matricule') return matriculeOf(byId.get(change.id));
          const person = byId.get(change.id);
          const field = fieldKey(column);
          return (change.fields?.includes(field) ? change.before[field] : person[field]) ?? '';
        }));
        if (!rows.length) throw reject(409, 'Aucun dossier avec un matricule valide pour la correction.');
        const source = { type: 'update', filename: 'correctif-' + entry.reference + '.csv',
          content: Buffer.from(makeCsv(columns, rows)).toString('base64'), edits: [], remove: [], options: optionsOf({ empty: 'clear' }) };
        return sendJSON(res, 200, { source, result: preview(prepare(loadInput(source), source, data, state)) });
      }
      if (command === 'template') {
        const type = operationType(url.searchParams.get('type'));
        const columns = headersFor(type, state.schema).map(label => ({ label }));
        const file = await buildXlsx([{ name: 'Collaborateurs', columns, rows: [], filter: false, firstColumn: type === 'update' }]).arrayBuffer();
        return download('maquette-' + type + '.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', Buffer.from(file));
      }
      if (command === 'example') {
        const type = operationType(url.searchParams.get('type'));
        const person = type === 'update' ? data.collaborateurs.find(person => matriculeOf(person)) : null;
        const columns = headersFor(type, state.schema);
        const row = type === 'create' ? ['Exemple', 'Camille', '1992-04-15', 'camille.exemple@example.com'] :
          columns.map(column => column === 'matricule' && person ? matriculeOf(person) : '');
        return download('exemple-' + type + '.csv', 'text/csv; charset=utf-8', makeCsv(columns, [row]));
      }
    }
    if (req.method !== 'POST') throw reject(404, 'Action inconnue.');
    const payload = JSON.parse(await readBody(req, 32 * 1024 * 1024));
    if (command === 'analyze') {
      const data = await readRoster();
      return sendJSON(res, 200, preview(prepare(loadInput(payload), payload, data, stateOf(data))));
    }
    if (command === 'schema-preview') return sendJSON(res, 200, schemaDiff(payload.schema, stateOf(await readRoster()).schema));
    if (command === 'export-count') {
      const data = await readRoster();
      const output = exportData(data, stateOf(data), payload);
      return sendJSON(res, 200, { count: output.rows.length, excluded: output.excluded });
    }
    if (identity.demo && process.env.SYNAPSE_SANDBOX_MODE !== '1') throw reject(403, 'Utilisez le bac à sable pour enregistrer une opération en démo.');
    if (['import', 'fix'].includes(command)) {
      const input = loadInput(payload);
      const result = await transact(user, (data, state) => {
        if (payload.schemaVersion !== state.schema.version) throw reject(409, 'Le schéma a changé. Rechargez la page avant de poursuivre.');
        const result = prepare(input, payload, data, state);
        if (command === 'fix' && result.applied?.length) {
          const targets = new Set((payload.operationEdits || []).map(edit => edit.line + ':' + edit.column));
          const removed = new Set(payload.operationRemove || []);
          const correction = (targets.size || removed.size) ? result.applied.filter(edit => targets.has(edit.line + ':' + edit.column) || (edit.column === 'Fichier' && removed.has(edit.line))) : result.applied;
          if (correction.length) record(state, user, 'fix', input.type, { filename: input.filename, status: 'success', report: correction });
        }
        if (command === 'fix') return preview(result);
        if (input.type === 'update' && !result.refused && payload.signature && payload.signature !== preview(result).signature) {
          throw reject(409, 'Le dossier a changé depuis le contrôle. Relancez le contrôle avant de confirmer.');
        }
        const changedIds = [];
        if (!result.refused) {
          const date = new Date().toISOString();
          const actor = actorOf(user);
          const byId = new Map(data.collaborateurs.map(person => [person.id, person]));
          for (const change of result.changes) {
            const metadata = { adminUpdatedAt: date, adminUpdatedBy: actor };
            change.updatedAt = date;
            if (change.before === null) {
              Object.assign(change.after, metadata);
              data.collaborateurs.push(change.after);
            } else Object.assign(byId.get(change.id), change.after, metadata);
            changedIds.push(change.id);
          }
          if (input.type === 'create') state.lastMatricule = result.last;
        }
        const { csv, ...source } = input;
        const report = preview(result);
        const verified = new Set(Array.isArray(payload.verified) ? payload.verified : []);
        for (const row of report.rows) if (verified.has(row.line) && row.issues.some(issue => issue.warning)) row.verified = true;
        const causes = {};
        if (result.error) causes.structure = result.rejected || 1;
        for (const row of result.rows) for (const issue of row.issues.filter(item => !item.warning)) {
          causes[issue.code] = (causes[issue.code] || 0) + 1;
        }
        const { reference } = record(state, user, 'import', input.type, { filename: input.filename, changedIds,
          ...(input.type === 'create' && !result.refused ? { range: [formatMatricule(result.previous + 1), formatMatricule(result.last)] } : {}),
          source: { ...source, edits: payload.edits, remove: payload.remove }, changes: result.changes,
          status: result.refused ? 'rejected' : result.rejected || result.warnings ? 'warning' : 'success',
          imported: result.imported, warnings: result.warnings, rejected: result.rejected, causes, report });
        return { ...report, reference };
      });
      return sendJSON(res, 200, result);
    }
    if (command === 'issues-export') {
      const input = loadInput(payload);
      const csv = await transact(user, (data, state) => {
        const committed = payload.reportReference && findEntry(state, payload.reportReference);
        const result = committed?.report?.rows ? committed.report : prepare(input, payload, data, { ...state });
        const original = Object.keys(result.rows[0]?.raw || {});
        const labels = { imported: 'Importée', warning: 'Importée avec avertissement', rejected: 'Rejetée' };
        const columns = ['Ligne', 'Statut', 'Matricule attribué', ...original, 'Colonne', 'Valeur', 'Motif', 'Suggestion'];
        const issues = result.rows.flatMap(row => row.issues.map(issue => [
          row.line, labels[row.status], row.matricule, ...original.map(column => row.raw[column]),
          issue.column, issue.value, issue.message, issue.suggestion
        ]));
        const content = makeCsv(columns, issues);
        const mime = 'text/csv; charset=utf-8';
        record(state, user, 'export', input.type, { filename: 'lignes-en-cause.csv', status: 'success', kind: 'issues', count: issues.length,
          report: { filename: input.filename, issues: issues.length }, file: { mime, content: Buffer.from(content).toString('base64') } });
        return { mime, content };
      });
      return download('lignes-en-cause.csv', csv.mime, csv.content);
    }
    if (command === 'schema-save') {
      const diff = await transact(user, (_, state) => {
        if (payload.version !== state.schema.version) throw reject(409, 'Le schéma a changé. Contrôlez à nouveau le fichier JSON.');
        const result = schemaDiff(payload.schema, state.schema);
        state.schema = result.next;
        record(state, user, 'fix', null, { filename: 'Schéma des champs', status: 'success', report: result });
        return result;
      });
      return sendJSON(res, 200, diff);
    }
    if (command === 'schema-export') {
      const schema = await transact(user, (_, state) => {
        record(state, user, 'export', null, { filename: 'schema.json', status: 'success', kind: 'schema',
          file: { mime: 'application/json', content: Buffer.from(JSON.stringify(state.schema, null, 2)).toString('base64') } });
        return state.schema;
      });
      return download('schema.json', 'application/json', JSON.stringify(schema, null, 2));
    }
    if (command === 'export') {
      const file = await transact(user, async (data, state) => {
        const { type, columns, rows, excluded } = exportData(data, state, payload);
        const excel = payload.format === 'xlsx';
        const filename = 'collaborateurs-' + type + (excel ? '.xlsx' : '.csv');
        const mime = excel ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : 'text/csv; charset=utf-8';
        const contents = excel
          ? Buffer.from(await buildXlsx([{ name: 'Collaborateurs', columns: columns.map(label => ({ label })), rows }]).arrayBuffer())
          : makeCsv(columns, rows, payload.encoding !== 'utf8');
        record(state, user, 'export', type, { filename, status: 'success', kind: 'data', count: rows.length, report: { count: rows.length, excluded, options: payload },
          file: { mime, content: Buffer.from(contents).toString('base64') } });
        return { filename, mime, contents };
      });
      return download(file.filename, file.mime, file.contents);
    }
    if (command === 'undo') {
      if (!['unchanged', 'changed'].includes(payload.scope)) throw reject(400, 'Choisissez les dossiers à annuler.');
      const result = await transact(user, async (data, state) => {
        const entry = findEntry(state, payload.reference);
        const impact = await undoImpact(entry, data, state);
        if (payload.signature && payload.signature !== signature(impact)) throw reject(409, 'L’impact a changé. Ouvrez à nouveau l’analyse avant d’annuler.');
        const ids = new Set(impact.filter(item => item.group === 'unchanged' || (item.group === 'changed' && payload.scope === 'changed')).map(item => item.id));
        if (!ids.size) throw reject(409, 'Aucun dossier ne peut être annulé avec cette option.');
        const byId = new Map(data.collaborateurs.map(person => [person.id, person]));
        const now = new Date().toISOString();
        const actor = actorOf(user);
        for (const change of entry.changes.filter(change => ids.has(change.id))) {
          if (!change.fields) continue;
          const person = byId.get(change.id);
          for (const field of change.fields) {
            if (Object.hasOwn(change.before, field)) person[field] = change.before[field];
            else delete person[field];
          }
          Object.assign(person, { adminUpdatedAt: now, adminUpdatedBy: actor });
        }
        if (entry.type === 'create') data.collaborateurs = data.collaborateurs.filter(person => !ids.has(person.id));
        const cancellation = record(state, user, 'undo', entry.type, { filename: entry.filename, status: 'success', count: ids.size,
          changedIds: [...ids], report: { reference: entry.reference, scope: payload.scope, impact } });
        entry.changes = entry.changes.filter(change => !ids.has(change.id));
        entry.undone = !entry.changes.length;
        return { count: ids.size, reference: cancellation.reference };
      });
      return sendJSON(res, 200, result);
    }
    throw reject(404, 'Action inconnue.');
  } catch (error) {
    if (!error.status && !(error instanceof SyntaxError)) console.error('Administration fichiers', error.code || error.name);
    sendJSON(res, error.status || (error instanceof SyntaxError ? 400 : 500),
      { error: error.status ? error.message : error instanceof SyntaxError ? 'Le contenu JSON est invalide.' : 'L’opération n’a pas pu aboutir. Réessayez ou contactez l’administrateur.' });
  }
}
