import { isCivilDate, civilToday } from './alert-dates.js';
import { DOSSIER_FIELDS } from './dossier-fields.js';
import { COLUMNS } from './import-api.mjs';
import { validatePersonnel } from './staff-policy.mjs';

export const creationHeaders = ['nom', 'prenom', 'date_naissance', 'email'];
const mappings = DOSSIER_FIELDS.filter(field => !['id_collaborateur', 'matricule_paie'].includes(field.csv));
export const defaultSchema = {
  version: 1,
  fields: mappings.map(({ csv, type }) => ({ name: csv, type: csv.startsWith('email') ? 'email' : type, required: false })),
  creationEmailRequired: true
};
export const fieldKey = name => mappings.find(field => field.csv === name)?.field ?? ('admin_custom_' + name);
export const headersFor = (type, schema) => type === 'create' ? creationHeaders : ['matricule', ...schema.fields.map(field => field.name)];
export const matriculeOf = person => {
  const value = [person.matricule_paie, person.id].find(candidate => /^\d{1,6}$/.test(candidate));
  return value == null ? null : String(value).padStart(6, '0');
};
const identityKey = person => [person.nom, person.prenom, person.date_naissance]
  .map(value => String(value ?? '').trim().normalize('NFC').toLocaleLowerCase('fr')).join('\0');

export function decodeCsv(buffer) {
  if (buffer.includes(0)) throw Error('Enregistrez le fichier en CSV UTF-8 ou Windows-1252.');
  try {
    return { text: new TextDecoder('utf-8', { fatal: true }).decode(buffer), encoding: 'UTF-8' };
  } catch {
    return { text: new TextDecoder('windows-1252').decode(buffer), encoding: 'Windows-1252' };
  }
}

function parse(text, separator) {
  const rows = [];
  let line = 1, start = 1, value = '', mode = 'start', cells = [], malformed = false;
  const field = () => { cells.push(value); value = ''; mode = 'start'; };
  const row = () => {
    field();
    if (malformed || cells.length > 1 || cells[0].trim()) rows.push({ line: start, cells, malformed });
    cells = [];
    malformed = false;
    start = line + 1;
  };
  text = text.replace(/\r\n?/g, '\n');
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (mode === 'quoted') {
      if (ch === '"' && text[i + 1] === '"') { value += '"'; i++; }
      else if (ch === '"') mode = 'closed';
      else { value += ch; if (ch === '\n') line++; }
    } else if (ch === separator) field();
    else if (ch === '\n') { row(); line++; }
    else if (ch === '"' && mode === 'start') mode = 'quoted';
    else {
      if (ch === '"' || mode === 'closed') malformed = true;
      value += ch;
      mode = 'plain';
    }
  }
  if (mode === 'quoted') malformed = true;
  if (value || cells.length || mode !== 'start') row();
  return rows;
}

export function readTable(buffer, type, schema) {
  const { text, encoding } = decodeCsv(buffer);
  const first = text.split(/\r\n|\r|\n/, 1)[0];
  const separator = [';', ',', '\t'].map(mark => ({ mark, count: parse(first, mark)[0]?.cells.length || 0 }))
    .sort((a, b) => b.count - a.count)[0].mark;
  const [header] = parse(first, separator);
  const names = header?.cells.map(name => name.trim()) || [];
  const expected = headersFor(type, schema);
  let error;
  if (type === 'create' && names.some(name => /^(matricule|matricule_paie|id_collaborateur)$/i.test(name))) {
    error = 'Retirez la colonne matricule : il est attribué automatiquement.';
  } else if (!header || header.malformed || (type === 'update' && names[0] !== 'matricule') ||
    names.length !== expected.length || new Set(names).size !== names.length || expected.some(name => !names.includes(name))) {
    error = 'Reprenez les en-têtes de la maquette du type sélectionné' + (type === 'update' ? ' et placez « matricule » en première colonne.' : '.');
  }
  const rows = error ? [] : parse(text, separator).slice(1);
  if (!error && !rows.length) error = 'Le fichier ne contient aucune ligne de données.';
  return { names, rows, separator, encoding, error };
}

const formulaLike = /^\s*[=+\-@\t\r]/;
const slashDate = /^(\d{2})\/(\d{2})\/(\d{4})$/;
function dateOrder(table, fields) {
  const dateIndices = table.names.flatMap((name, i) => fields.get(name)?.type === 'date' ? [i] : []);
  let european = 0, american = 0;
  for (const { cells } of table.rows) {
    for (const i of dateIndices) {
      const parts = slashDate.exec(cells[i]?.trim());
      if (!parts) continue;
      if (+parts[1] > 12 && +parts[2] <= 12) european++;
      if (+parts[2] > 12 && +parts[1] <= 12) american++;
    }
  }
  return american > european ? 'us' : 'fr';
}

function normalize(raw, name, field, order, issue) {
  const safePrefix = /^'+/.exec(raw);
  const unescaped = safePrefix && formulaLike.test(raw.slice(safePrefix[0].length)) ? raw.slice(1) : raw;
  const value = unescaped.trim();
  if (!value) return null;
  if (field.type === 'date') {
    const parts = slashDate.exec(value);
    let normalized = value;
    if (parts) {
      const [, left, right, year] = parts;
      const ambiguous = +left <= 12 && +right <= 12 && left !== right;
      const us = +right > 12 || (ambiguous && order === 'us');
      normalized = year + '-' + (us ? left + '-' + right : right + '-' + left);
      if (ambiguous && isCivilDate(normalized)) issue('date-ambigue', 'Date ambiguë interprétée selon le format majoritaire du fichier.', normalized, true);
      if (us && !ambiguous && isCivilDate(normalized)) issue('date-us', 'Date au format US. Utilisez AAAA-MM-JJ.', normalized);
    }
    if (!isCivilDate(normalized) || (name === 'date_naissance' && normalized > civilToday())) {
      issue('date-invalide', 'Date inexistante, future pour une naissance, ou format incorrect. Utilisez JJ/MM/AAAA ou AAAA-MM-JJ.');
    }
    return normalized;
  }
  if (field.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) issue('email', 'Adresse e-mail incorrecte. Exemple : prenom.nom@exemple.fr.');
  const legacy = COLUMNS.find(column => column.name === name);
  if (legacy?.type === 'enum' && !legacy.values.includes(value)) issue('referentiel', 'Choisissez une valeur autorisée : ' + legacy.values.join(', ') + '.');
  if (field.type === 'number' || legacy?.type === 'taux') {
    const number = Number(value.replace(',', '.'));
    if (!/^[-+]?(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(value) || !Number.isFinite(number) ||
      (legacy?.type === 'taux' && (number <= 0 || number > 1))) issue('nombre', 'Saisissez un nombre valide' + (legacy?.type === 'taux' ? ' entre 0 exclu et 1 inclus.' : '.'));
    return number;
  }
  if (unescaped !== value) issue('normalisation', 'Les espaces au début et à la fin sont supprimés.', value, true);
  return value;
}

export function analyzeTable(table, type, options, data, state) {
  const people = data.collaborateurs;
  const peopleById = new Map(people.map(person => [person.id, person]));
  const identities = new Map();
  const matricules = new Map();
  for (const person of people) {
    const key = identityKey(person);
    identities.set(key, [...(identities.get(key) || []), person]);
    const matricule = matriculeOf(person);
    if (matricule) matricules.set(matricule, matricules.has(matricule) ? null : person);
  }
  const fields = new Map(state.schema.fields.map(field => [field.name, field]));
  for (const name of creationHeaders) {
    if (type === 'create' || !fields.has(name)) fields.set(name, defaultSchema.fields.find(field => field.name === name));
  }
  const order = dateOrder(table, fields);
  const seenMatricules = new Map();
  const fileIdentities = new Set();
  const rows = table.rows.map(({ line, cells, malformed }) => {
    const raw = Object.fromEntries(table.names.map((name, i) => [name, cells[i] ?? '']));
    const result = { line, raw, issues: [], values: {}, changes: [] };
    const add = (column, code, message, suggestion = null, warning = false) => {
      result.issues.push({ column, value: raw[column] ?? '', code, message, suggestion, warning });
    };
    if (malformed || cells.length !== table.names.length) {
      add('Fichier', 'structure-ligne', 'Le nombre de cellules est incorrect ou un guillemet est mal placé ou non refermé.', null);
      return result;
    }
    let existing;
    if (type === 'update') {
      result.matricule = raw.matricule.trim();
      existing = matricules.get(result.matricule);
      if (!/^\d{6}$/.test(result.matricule) || !existing) {
        const familiar = /^\d{1,5}$/.test(result.matricule) && matricules.get(result.matricule.padStart(6, '0'));
        const birth = slashDate.exec(raw.date_naissance?.trim());
        const date = birth ? birth[3] + '-' + birth[2] + '-' + birth[1] : raw.date_naissance;
        const matches = raw.nom && raw.prenom && date ? identities.get(identityKey({ ...raw, date_naissance: date })) : null;
        const proposal = familiar || (matches?.length === 1 && matches[0]);
        const suggestion = proposal && matriculeOf(proposal);
        const reason = !result.matricule ? 'Matricule vide.' : !/^\d{6}$/.test(result.matricule) ? 'Matricule mal formé.' : 'Matricule inconnu ou non unique.';
        add('matricule', 'matricule', reason + ' Renseignez le matricule du dossier sur six chiffres.', suggestion && matricules.get(suggestion) === proposal ? suggestion : null);
      } else {
        result.personId = existing.id;
        result.personName = [existing.prenom, existing.nom].join(' ');
        const previous = seenMatricules.get(result.matricule);
        if (previous) {
          const message = 'Ce matricule apparaît plusieurs fois. Conservez une seule ligne par dossier.';
          if (!previous.issues.some(issue => issue.code === 'matricule-duplique')) previous.issues.push({ column: 'matricule', value: result.matricule, code: 'matricule-duplique', message, warning: false });
          add('matricule', 'matricule-duplique', message);
        } else seenMatricules.set(result.matricule, result);
      }
    }
    for (const name of table.names.filter(name => name !== 'matricule')) {
      const field = fields.get(name);
      const rule = state.rules.find(rule => rule.type === type && rule.version === state.schema.version && rule.column === name);
      let input = raw[name];
      if (rule?.code === 'date-us') {
        const parts = slashDate.exec(input);
        if (parts && +parts[2] > 12 && +parts[1] <= 12) {
          const corrected = parts[3] + '-' + parts[1] + '-' + parts[2];
          if (isCivilDate(corrected)) {
            input = corrected;
            add(name, 'regle', 'Règle mémorisée : date US convertie.', corrected, true);
          }
        }
      }
      if (!input.trim() && type === 'update' && options.empty !== 'clear') continue;
      if (!input.trim() && (field.required || ['nom', 'prenom'].includes(name) ||
        (type === 'create' && (name !== 'email' || state.schema.creationEmailRequired)))) {
        add(name, 'obligatoire', 'Valeur manquante. Renseignez ce champ obligatoire.');
        continue;
      }
      const value = normalize(input, name, field, order, (...args) => add(name, ...args));
      if (value && name === 'code_service' && !Object.hasOwn(data.services || {}, value)) add(name, 'referentiel', 'Service inconnu. Utilisez un code du référentiel.');
      if (value && name === 'id_manager' && (!peopleById.has(value) || value === existing?.id)) add(name, 'referentiel', 'Sélectionnez un manager existant, distinct de ce collaborateur.');
      result.values[fieldKey(name)] = value;
      if (existing && (existing[fieldKey(name)] ?? null) !== value) result.changes.push({ column: name, field: fieldKey(name), before: existing[fieldKey(name)] ?? null, after: value });
    }
    if (existing && result.changes.length) {
      for (const message of validatePersonnel({ ...existing, ...result.values })) add(message.split(':')[0], 'coherence', message);
    }
    if (type === 'create' && !result.issues.some(issue => !issue.warning)) {
      const key = identityKey(result.values);
      if (identities.has(key) || fileIdentities.has(key)) {
        add('nom', 'doublon-identite', 'Même nom, prénom et date de naissance qu’un autre dossier ou une autre ligne.', null, options.duplicate !== 'reject');
      }
      if (!result.issues.some(issue => !issue.warning)) fileIdentities.add(key);
    }
    return result;
  });
  if (type === 'update') {
    const emailOwners = new Map();
    const byPerson = new Map(rows.filter(row => row.personId).map(row => [row.personId, row]));
    for (const person of people) {
      const change = byPerson.get(person.id);
      const email = String((change && Object.hasOwn(change.values, 'email') ? change.values.email : person.email) ?? '').trim().toLowerCase();
      if (!email) continue;
      if (!emailOwners.has(email)) emailOwners.set(email, []);
      emailOwners.get(email).push(person.id);
    }
    for (const row of rows.filter(row => row.changes.some(change => change.field === 'email'))) {
      const email = String(row.values.email ?? '').toLowerCase();
      if (emailOwners.get(email)?.length > 1) row.issues.push({ column: 'email', value: row.raw.email, code: 'email-duplique', message: 'Cette adresse est déjà attribuée à un autre dossier. Utilisez une adresse unique.', warning: false });
    }
  }
  const updates = new Map(rows.filter(row => row.personId).map(row => [row.personId, row]));
  for (const row of updates.values()) {
    if (!Object.hasOwn(row.values, 'id_manager')) continue;
    const seen = new Set([row.personId]);
    let manager = row.values.id_manager;
    while (manager) {
      if (seen.has(manager)) {
        row.issues.push({ column: 'id_manager', value: row.raw.id_manager, code: 'hierarchie', message: 'Ce changement crée une boucle hiérarchique. Corrigez le manager.', warning: false });
        break;
      }
      seen.add(manager);
      const update = updates.get(manager);
      manager = update && Object.hasOwn(update.values, 'id_manager') ? update.values.id_manager : peopleById.get(manager)?.id_manager;
    }
  }
  return rows;
}

export function makeCsv(headers, rows, bom = true) {
  const escape = (value, protect) => {
    let text = String(value ?? '');
    if (protect && typeof value === 'string' && formulaLike.test(text.replace(/^'+/, ''))) text = "'" + text;
    return /[;"\r\n]/.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text;
  };
  return (bom ? '\uFEFF' : '') + [headers.join(';'), ...rows.map(row => row.map(value => escape(value, true)).join(';'))].join('\r\n') + '\r\n';
}
