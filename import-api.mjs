import { DOSSIER_FIELDS } from './dossier-fields.js';
import { validatePersonnel } from './staff-policy.mjs';
import { dataFile as DATA_FILE, runtimeDirectory } from './core-data.mjs';
import { referentialCodes } from './settings-admin.mjs';
// import-api.mjs — Moteur d'import CSV pour Core RH.
// Parseur CSV robuste, validation des 19 colonnes, exécution atomique, historique.
// Aucune base de données : fichiers JSON. Données fictives, démonstration.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readRosterForWrite, writeRoster, rosterFromSupabase, readAppRecord, writeAppRecord } from './roster-store.mjs';

const root = fileURLToPath(new URL('.', import.meta.url));

const HISTORY_FILE = path.resolve(runtimeDirectory, 'import-history.json');
const IMPORTS_DIR = path.resolve(root, 'data/imports');

// ---- Définition des 19 colonnes ----
const COLUMNS = [
  { name: 'id_collaborateur', required: true, type: 'id' },
  { name: 'nom', required: true, type: 'text' },
  { name: 'prenom', required: true, type: 'text' },
  { name: 'email', required: false, type: 'email' },
  { name: 'date_naissance', required: false, type: 'date' },
  { name: 'date_embauche', required: true, type: 'date' },
  { name: 'type_contrat', required: true, type: 'enum', values: ['CDI', 'CDD', 'Stage', 'Alternance', 'Freelance'] },
  { name: 'code_service', required: true, type: 'service' },
  { name: 'intitule_poste', required: true, type: 'text' },
  { name: 'niveau_classification', required: false, type: 'enum', values: ['Employé', 'TAM', 'Agent de maîtrise', 'Cadre', 'Cadre confirmé', 'Cadre dirigeant', ...['Employé', 'TAM', 'Cadre'].flatMap(category => [1, 2, 3].map(level => `${category} N${level}`))] },
  { name: 'salaire_brut_mensuel', required: false, type: 'number' },
  { name: 'taux_temps_travail', required: false, type: 'taux' },
  { name: 'solde_cp', required: false, type: 'number' },
  { name: 'solde_rtt', required: false, type: 'number' },
  { name: 'id_manager', required: false, type: 'manager' },
  { name: 'profil_acces', required: false, type: 'enum', values: ['COLLABORATEUR', 'MANAGER', 'RH_ADMIN'] },
  { name: 'niveau_formation', required: false, type: 'text' },
  { name: 'competences_cles', required: false, type: 'text' },
  { name: 'date_fin_contrat', required: false, type: 'date' },
  { name: 'sexe', required: false, type: 'enum', values: ['Homme','Femme'] },
  { name: 'categorie_personnel', required: false, type: 'enum', values: ['Personnel salarié / formation','Prestataire'] },
  { name: 'honoraires_mensuels', required: false, type: 'number' },
  { name: 'statut_collaborateur', required: false, type: 'enum', values: ['Courant','Ancien collaborateur'] },
  { name: 'compte_actif', required: false, type: 'enum', values: ['Oui','Non'] }
];

for (const spec of DOSSIER_FIELDS) {
  if (!COLUMNS.some(c => c.name === spec.csv)) COLUMNS.push({name: spec.csv, required: false, type: spec.type});
}
const COLUMN_NAMES = COLUMNS.map(c => c.name);
const GTA_COLUMNS = new Set(['solde_cp', 'solde_rtt', 'date_reference_soldes', 'debut_periode_cp', 'fin_periode_cp']);

// Mapping colonne CSV -> champ JSON existant
const FIELD_MAP = {
  id_collaborateur: 'id', niveau_classification: 'classification', profil_acces: 'role',
  taux_temps_travail: 'taux_temps_travail', solde_cp: 'solde_cp', solde_rtt: 'solde_rtt',
  email: 'email', niveau_formation: 'niveau_formation', competences_cles: 'competences_cles'
};

// ---- Parseur CSV (RFC 4180 : guillemets, virgules, retours à la ligne dans les champs) ----
export function parseCSV(text) {
  // Retirer le BOM UTF-8
  if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
  let commas=0,semicolons=0,quoted=false;
  for(let index=0;index<text.length;index++){const ch=text[index];if(ch==='"'){if(quoted&&text[index+1]==='"'){index++;continue;}quoted=!quoted;}else if(!quoted){if(ch==='\n'||ch==='\r')break;if(ch===',')commas++;if(ch===';')semicolons++;}}
  const delimiter=semicolons>commas?';':',';
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i += 2; continue; }
        inQuotes = false; i++; continue;
      }
      field += ch; i++; continue;
    }
    if (ch === '"') { inQuotes = true; i++; continue; }
    if (ch === delimiter) { row.push(field); field = ''; i++; continue; }
    if (ch === '\r') { i++; continue; }
    if (ch === '\n') {
      row.push(field); rows.push(row); row = []; field = ''; i++; continue;
    }
    field += ch; i++;
  }
  if (inQuotes) throw new SyntaxError('Champ CSV entre guillemets non terminé.');
  // Dernier champ/ligne
  if (field.length > 0 || row.length > 0) { row.push(field); rows.push(row); }
  // Ignorer les lignes entièrement vides
  return rows.filter(r => r.some(c => c.trim() !== ''));
}

// ---- Validations ----
function isValidDate(s) {
  if (!s) return true; // vide = non requis géré ailleurs
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  // Une date civile CSV ne doit pas changer selon le fuseau du serveur.
  const d = new Date(s + 'T00:00:00Z');
  return !isNaN(d) && d.toISOString().slice(0, 10) === s;
}
function isValidEmail(s) {
  if (!s) return true;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
}
function isValidNumber(s) {
  if (s === '' || s == null) return true;
  return !isNaN(Number(s.replace(',', '.')));
}

// ---- Chargement/sauvegarde des données ----
// Fichier local ou Supabase selon l'environnement (roster-store.mjs).
async function loadData() {
  return readRosterForWrite();
}
async function saveData(data) {
  if (!rosterFromSupabase()) { await writeFile(DATA_FILE, JSON.stringify(data, null, 2), 'utf8'); return; }
  await writeRoster(data);
}
// Historique des imports : fichier local, ou sirh_app_records (store « import-history ») sur Supabase.
async function loadHistory() {
  if (rosterFromSupabase()) return (await readAppRecord('import-history', 'historique'))?.imports || [];
  if (!existsSync(HISTORY_FILE)) return [];
  return JSON.parse(await readFile(HISTORY_FILE, 'utf8'));
}
async function saveHistory(history) {
  if (rosterFromSupabase()) { await writeAppRecord('import-history', 'historique', { imports: history }); return; }
  await mkdir(path.dirname(HISTORY_FILE), { recursive: true });
  await writeFile(HISTORY_FILE, JSON.stringify(history, null, 2), 'utf8');
}
async function saveImportFile(filename, content) {
  // Supabase (Vercel) : disque en lecture seule ; le contenu importé est déjà enregistré dans la base.
  if (rosterFromSupabase()) return null;
  await mkdir(IMPORTS_DIR, { recursive: true });
  const safe = filename.replace(/[^a-zA-Z0-9._-]/g, '_');
  const filepath = path.resolve(IMPORTS_DIR, `${Date.now()}_${safe}`);
  await writeFile(filepath, content, 'utf8');
  return filepath;
}

// ---- Analyse d'un fichier CSV ----
// Retourne : { status, rows, errors, warnings, summary, mode, headers }
export async function analyzeImport({ csvContent, filename, mode, userId, dossierOnly = false }) {
  const data = await loadData();
  const services = Object.keys(data.services);
  // Valeurs des référentiels administrées dans la page Administration (codes déjà présents dans les fiches compris).
  const referentials = Object.fromEntries(Object.entries({ code_direction: 'direction', code_etablissement: 'etablissement', code_equipe: 'equipe', code_entite_juridique: 'juridique' })
    .map(([column, kind]) => [column, referentialCodes(data, kind)]));
  const existingIds = new Set(data.collaborateurs.map(e => e.id));

  const errors = []; // erreurs bloquantes du fichier
  const rowResults = []; // résultats par ligne

  // 1. Parser le CSV
  let rows;
  try {
    rows = parseCSV(csvContent);
  } catch (e) {
    return {
      status: 'rejected',
      fileError: 'Le fichier n\'a pas pu être lu. Vérifiez l\'encodage UTF-8.',
      rows: [], summary: { read: 0, created: 0, modified: 0, unchanged: 0, rejected: 0, warnings: 0 }
    };
  }

  if (rows.length === 0) {
    return {
      status: 'rejected',
      fileError: 'Le fichier est vide ou ne contient aucune ligne exploitable.',
      rows: [], summary: { read: 0, created: 0, modified: 0, unchanged: 0, rejected: 0, warnings: 0 }
    };
  }

  // 2. Vérifier les en-têtes
  const headers = rows[0].map(h => h.trim());
  // Vérifier doublons d'en-têtes
  const seen = new Set();
  for (const h of headers) {
    if (seen.has(h)) errors.push({ line: 1, column: h, value: h, problem: 'En-tête dupliqué.', fix: 'Chaque colonne ne doit apparaître qu\'une seule fois.' });
    seen.add(h);
    if (dossierOnly && !COLUMN_NAMES.includes(h)) errors.push({ line: 1, column: h, problem: 'Colonne inconnue.', fix: 'Utilisez la matrice du dossier collaborateur.' });
    if (dossierOnly && GTA_COLUMNS.has(h)) errors.push({ line: 1, column: h, problem: 'Colonne de compteur GTA.', fix: 'Retirez cette colonne du fichier dossier collaborateur.' });
  }
  // Colonnes obligatoires : une seule erreur, au niveau du fichier (jamais répétée sur chaque ligne).
  // En création + modification, une colonne absente ne bloque que si le fichier crée au moins une fiche.
  const missingColumns = COLUMNS.filter(col => col.required && col.type !== 'id' && !headers.includes(col.name)).map(col => col.name);
  const idIndex = headers.indexOf('id_collaborateur');
  const createsSomeone = idIndex >= 0 && rows.slice(1).some(row => { const value = (row[idIndex] || '').trim(); return value && !existingIds.has(value); });
  if (missingColumns.length && (!dossierOnly || mode === 'create' || (mode !== 'modify' && createsSomeone))) {
    const label = missingColumns.length > 1 ? 'Colonnes obligatoires absentes du fichier' : 'Colonne obligatoire absente du fichier';
    errors.push({ line: 1, column: missingColumns.join(', '), value: '', problem: `${label} : ${missingColumns.join(', ')}.`, fix: `Ajoutez ${missingColumns.length > 1 ? 'ces colonnes' : 'cette colonne'} puis relancez l’analyse.` });
  }
  // Vérifier qu'il y a au moins id_collaborateur
  if (!headers.includes('id_collaborateur')) {
    return {
      status: 'rejected',
      fileError: 'La colonne obligatoire « id_collaborateur » est absente. Aucun import possible.',
      rows: [], summary: { read: 0, created: 0, modified: 0, unchanged: 0, rejected: 0, warnings: 0 }
    };
  }

  if (errors.length > 0) {
    return {
      status: 'rejected',
      fileError: errors[0].problem + ' ' + errors[0].fix,
      fileErrors: errors,
      rows: [], summary: { read: 0, created: 0, modified: 0, unchanged: 0, rejected: 0, warnings: 0 }
    };
  }

  // Index des colonnes
  const colIndex = Object.create(null);
  headers.forEach((h, i) => { colIndex[h] = i; });

  // 3. Analyser chaque ligne de données
  const dataRows = rows.slice(1);
  // Collecter tous les IDs du fichier pour détecter les doublons et les managers créés dans le lot
  const fileIds = new Set();
  const duplicateIds = {};
  const firstLines = new Map();
  dataRows.forEach((r, idx) => {
    const idVal = (r[colIndex['id_collaborateur']] || '').trim();
    if (idVal) {
      if (fileIds.has(idVal)) {
        duplicateIds[idx + 2] = idVal;
        if (dossierOnly) duplicateIds[firstLines.get(idVal)] = idVal;
      } else firstLines.set(idVal, idx + 2);
      fileIds.add(idVal);
    }
  });

  if (dossierOnly && dataRows.length === 0) {
    return { status: 'rejected', fileError: 'Le fichier ne contient aucune donnée à importer.', rows: [] };
  }
  for (let r = 0; r < dataRows.length; r++) {
    const rawRow = dataRows[r];
    const lineNo = r + 2; // ligne 1 = en-têtes
    const rowErrors = [];
    const rowWarnings = [];
    const record = {};

    // Vérifier le nombre de cellules
    if (rawRow.length !== headers.length) {
      rowErrors.push({ line: lineNo, column: 'structure', value: '', problem: `Nombre de cellules incohérent (${rawRow.length} au lieu de ${headers.length}).`, fix: 'Vérifiez les virgules et les guillemets.' });
      rowResults.push({ line: lineNo, id: '', action: 'error', state: 'error', errors: rowErrors, warnings: rowWarnings, data: {}, changes: [] });
      continue;
    }

    // Extraire et valider chaque colonne présente
    for (const col of COLUMNS) {
      // Colonne absente du fichier : déjà signalée en tête (colonne obligatoire) ou simplement non fournie.
      if (!(col.name in colIndex)) continue;
      const rawVal = rawRow[colIndex[col.name]];
      let val = rawVal ? rawVal.trim() : '';
      if(col.type==='date' && /^\d{2}\/\d{2}\/\d{4}$/.test(val)){const [day,month,year]=val.split('/');val=`${year}-${month}-${day}`;}
      if(col.name==='sexe' && ['HOMME','FEMME'].includes(val.toUpperCase()))val=val.toUpperCase()==='HOMME'?'Homme':'Femme';
      if(col.name==='statut_collaborateur')val=val==='PRESENT'?'Courant':val==='SORTI'?'Ancien collaborateur':val;
      record[col.name] = val;

      // Valeur obligatoire manquante
      if (col.required && !val && (!dossierOnly || col.type === 'id' || !existingIds.has(rawRow[colIndex.id_collaborateur]?.trim()))) {
        rowErrors.push({ line: lineNo, column: col.name, value: val, problem: `Valeur obligatoire manquante.`, fix: `Saisissez une valeur pour « ${col.name} ».` });
        continue;
      }

      if (!val) continue; // vide = non requis ou laissé inchangé en modification

      // Validations par type
      if (col.type === 'date') {
        if (!isValidDate(val)) {
          rowErrors.push({ line: lineNo, column: col.name, value: val, problem: `"${val}" n'est pas une date valide.`, fix: 'Saisissez une date au format AAAA-MM-JJ.' });
        }
      } else if (col.type === 'email') {
        if (!isValidEmail(val)) {
          rowErrors.push({ line: lineNo, column: col.name, value: val, problem: `"${val}" n'est pas un e-mail valide.`, fix: 'Saisissez un e-mail au format nom@entreprise.fr.' });
        }
      } else if (col.type === 'number') {
        if (!isValidNumber(val)) {
          rowErrors.push({ line: lineNo, column: col.name, value: val, problem: `"${val}" n'est pas un nombre valide.`, fix: 'Saisissez un nombre avec un point comme séparateur décimal.' });
        }
      } else if (col.type === 'taux') {
        if (!isValidNumber(val)) {
          rowErrors.push({ line: lineNo, column: col.name, value: val, problem: `"${val}" n'est pas un nombre valide.`, fix: 'Saisissez un nombre décimal avec un point.' });
        } else {
          const n = Number(val.replace(',', '.'));
          if (n <= 0 || n > 1) {
            rowErrors.push({ line: lineNo, column: col.name, value: val, problem: `Le taux doit être supérieur à 0 et inférieur ou égal à 1.`, fix: 'Saisissez une valeur entre 0.01 et 1 (ex. 1 pour temps plein).' });
          }
        }
      } else if (col.type === 'enum') {
        if (!col.values.includes(val)) {
          rowErrors.push({ line: lineNo, column: col.name, value: val, problem: `Valeur non autorisée. Reçu : « ${val} ». Valeurs autorisées : ${col.values.join(', ')}.`, fix: 'Choisissez l’une des valeurs autorisées.' });
        }
      } else if (col.type === 'service') {
        if (!services.includes(val)) {
          rowErrors.push({ line: lineNo, column: col.name, value: val, problem: `Service inconnu. Reçu : « ${val} ». Services acceptés : ${services.join(', ')}.`, fix: 'Utilisez un code de service existant, ou créez-le dans Administration → Valeurs des référentiels.' });
        }
      } else if (referentials[col.name]?.length && !referentials[col.name].includes(val)) {
        // Liste vide (référentiel jamais renseigné) : pas de contrôle, comme avant.
        rowErrors.push({ line: lineNo, column: col.name, value: val, problem: `Valeur absente du référentiel. Reçu : « ${val} ». Valeurs acceptées : ${referentials[col.name].slice(0, 15).join(', ')}${referentials[col.name].length > 15 ? ', …' : ''}.`, fix: 'Ajoutez-la dans Administration → Valeurs des référentiels, ou utilisez une valeur acceptée.' });
      } else if (col.type === 'manager') {
        // Le manager peut exister dans la base OU être créé dans le même lot
        if (!existingIds.has(val) && !fileIds.has(val)) {
          rowErrors.push({ line: lineNo, column: col.name, value: val, problem: `Manager inexistant. Reçu : « ${val} ».`, fix: 'Le manager doit exister dans la base ou être créé dans ce même fichier.' });
        }
        // Auto-rattachement
        const currentId = (rawRow[colIndex['id_collaborateur']] || '').trim();
        if (val === currentId) {
          rowErrors.push({ line: lineNo, column: col.name, value: val, problem: 'Auto-rattachement détecté.', fix: 'Un collaborateur ne peut pas être son propre manager.' });
        }
      } else if (col.type === 'id') {
        // Vérifier le format de l'identifiant (au moins 2 caractères alphanumériques)
        if (val.length < 2) {
          rowErrors.push({ line: lineNo, column: col.name, value: val, problem: 'Identifiant trop court.', fix: 'L\'identifiant doit contenir au moins 2 caractères.' });
        }
        if (duplicateIds[lineNo]) {
          rowErrors.push({ line: lineNo, column: col.name, value: val, problem: `Identifiant dupliqué dans le fichier.`, fix: 'Chaque identifiant ne doit apparaître qu\'une seule fois.' });
        }
      }
    }

    // Vérifier la cohérence des dates
    if (record.date_embauche && record.date_fin_contrat && isValidDate(record.date_embauche) && isValidDate(record.date_fin_contrat)) {
      if (new Date(record.date_fin_contrat) < new Date(record.date_embauche)) {
        rowErrors.push({ line: lineNo, column: 'date_fin_contrat', value: record.date_fin_contrat, problem: 'La fin de contrat est antérieure à la date d\'embauche.', fix: 'Corrigez la date de fin de contrat.' });
      }
    }

    // Déterminer l'action
    const id = record.id_collaborateur;
    const exists = existingIds.has(id);
    // Fiche anonymisée ou archivée (RGPD) : son identifiant reste réservé, la ligne est rejetée avec ce seul motif.
    const reserved = data.collaborateurs.find(person => person.id === id && ['Anonymisé', 'Archivé'].includes(person.statut_collaborateur));
    if (reserved) {
      rowResults.push({ line: lineNo, id, action: 'error', state: 'error', data: record, changes: [], warnings: [],
        errors: [{ line: lineNo, column: 'id_collaborateur', value: id, problem: 'Identifiant réservé : ce profil a été anonymisé ou archivé et ne peut pas être réutilisé.', fix: 'Utilisez un autre identifiant.' }] });
      continue;
    }
    let action = 'none';
    if (mode === 'create') {
      action = exists ? 'exists' : 'create';
      if (exists) rowWarnings.push({ line: lineNo, column: 'id_collaborateur', value: id, problem: 'Identifiant déjà présent en base.', fix: 'Cette ligne sera ignorée en mode création.' });
    } else if (mode === 'modify') {
      action = exists ? 'modify' : 'unknown';
      if (!exists) rowErrors.push({ line: lineNo, column: 'id_collaborateur', value: id, problem: 'Identifiant inconnu en base.', fix: 'En mode modification, l\'identifiant doit déjà exister.' });
    } else { // create_modify
      action = exists ? 'modify' : 'create';
    }

    const existingPerson=data.collaborateurs.find(person=>person.id===id)||{};
    const candidate={...existingPerson};
    for(const [field,value] of Object.entries(record)) {
      if(value || (!dossierOnly && 'statut_collaborateur' in colIndex)) candidate[FIELD_MAP[field]||field]=value||null;
    }
    for(const message of validatePersonnel(candidate)) {
      rowErrors.push({line:lineNo,column:message.split(':')[0],value:'',problem:message,fix:'Corrigez les champs de personnel.'});
    }

    // Calculer les changements en cas de modification
    let changes = [];
    if (action === 'modify') {
      const existing = data.collaborateurs.find(e => e.id === id);
      for (const col of COLUMNS) {
        if (!(col.name in colIndex)) continue;
        const newVal = record[col.name];
        if (!newVal && (dossierOnly || !('statut_collaborateur' in colIndex))) continue; // ancien format : vide = inchangé
        if(col.name==='id_collaborateur') continue;
        const jsonField = FIELD_MAP[col.name] || col.name;
        const oldVal = existing[jsonField];
        const numeric=['number','taux'].includes(col.type);
        const equal=numeric && newVal!=='' && oldVal!=null ? Number(String(oldVal).replace(',','.'))===Number(newVal.replace(',','.')) : String(oldVal??'')===String(newVal??'');
        if (!equal) {
          changes.push({ column: col.name, field: jsonField, oldValue: oldVal, newValue: newVal });
        }
      }
      if (changes.length === 0) action = 'none';
    }

    // Manager rattaché à une autre direction que le collaborateur (vigilance non bloquante ; même direction, autre service : rien).
    if (record.id_manager && rowErrors.length === 0) {
      // Direction déduite du service (référentiel Administration), sinon celle de la fiche.
      const directionOf = person => data.serviceDirections?.[person?.code_service] || person?.code_direction || '';
      const managerRow = dataRows.find(rw => (rw[colIndex['id_collaborateur']] || '').trim() === record.id_manager);
      const managerInFile = managerRow ? Object.fromEntries(headers.map((h, i) => [h, (managerRow[i] || '').trim()])) : null;
      const managerInDb = data.collaborateurs.find(e => e.id === record.id_manager);
      const manager = { ...(managerInDb || {}), ...(managerInFile ? Object.fromEntries(Object.entries(managerInFile).filter(([, v]) => v)) : {}) };
      const self = { ...existingPerson, ...Object.fromEntries(Object.entries(record).filter(([, v]) => v)) };
      const ownDirection = directionOf(self), managerDirection = directionOf(manager);
      if (ownDirection && managerDirection && ownDirection !== managerDirection) {
        const label = code => data.directions?.[code] ? `${data.directions[code]} (${code})` : `la direction ${code}`;
        rowWarnings.push({ line: lineNo, column: 'id_manager', value: record.id_manager, problem: 'Manager rattaché à une autre direction.',
          fix: `Le collaborateur dépend de ${label(ownDirection)}, son manager de ${label(managerDirection)}. Vérifiez le rattachement.` });
      }
    }

    // profil_acces : vigilance si changement de rôle (validation distincte requise)
    if (action === 'modify' && changes.some(c => c.field === 'role')) {
      rowWarnings.push({ line: lineNo, column: 'profil_acces', value: record.profil_acces, problem: 'Modification du profil d\'accès détectée.', fix: 'Une validation distincte par un RH habilité est requise pour tout changement de profil.' });
    }

    let state = 'valid';
    if (rowErrors.length > 0) state = 'error';
    else if (rowWarnings.length > 0) state = 'warning';

    rowResults.push({
      line: lineNo,
      id,
      action,
      state,
      errors: rowErrors,
      warnings: rowWarnings,
      data: record,
      changes
    });
  }

  // Libellé d'une personne du fichier ou de la base : « 1006 — Amina HADDAD (Paie) ».
  const fileRecord = id => rowResults.find(row => row.id === id && row.data?.id_collaborateur)?.data;
  const personLabel = id => {
    if (!id) return '';
    const inFile = fileRecord(id), inDb = data.collaborateurs.find(e => e.id === id);
    const prenom = inFile?.prenom || inDb?.prenom || '', nom = inFile?.nom || inDb?.nom || '';
    const service = inFile?.code_service || inDb?.code_service || '';
    const name = [prenom, nom].filter(Boolean).join(' ');
    return `${id}${name ? ` — ${name}` : ''}${service ? ` (${data.services?.[service] || service})` : ''}`;
  };

  // Cycle hiérarchique : chaîne complète, affichée une seule fois (sur la première ligne du cycle).
  const keepsDbManager = dossierOnly || !('statut_collaborateur' in colIndex);
  const managerOf = id => {
    const row = rowResults.find(r => r.id === id && r.data?.id_collaborateur);
    if (row) return row.data.id_manager || (keepsDbManager ? data.collaborateurs.find(e => e.id === id)?.id_manager || '' : '');
    return data.collaborateurs.find(e => e.id === id)?.id_manager || '';
  };
  const reported = new Set();
  for (const row of rowResults) {
    if (!row.data?.id_manager || reported.has(row.id)) continue;
    const path = [row.id];
    let next = managerOf(row.id), guard = 0;
    while (next && !path.includes(next) && guard++ < 500) { path.push(next); next = managerOf(next); }
    if (next !== row.id) continue; // pas de boucle passant par cette ligne
    const lines = path.map(id => rowResults.find(r => r.id === id && r.data?.id_collaborateur)?.line);
    const describe = (id, index) => { const record = fileRecord(id) || data.collaborateurs.find(e => e.id === id) || {};
      const name = [record.prenom, record.nom].filter(Boolean).join(' ');
      return `${id}${name ? ` ${name}` : ''} (${lines[index] ? `ligne ${lines[index]}` : 'en base'})`; };
    const chain = `${path.map(describe).join(' → ')} → ${row.id}`;
    const first = Math.min(...lines.filter(Boolean));
    path.forEach((id, index) => {
      reported.add(id);
      const target = rowResults.find(r => r.id === id && r.line === lines[index]);
      if (!target) return;
      target.errors.push(target.line === first
        ? { line: target.line, column: 'id_manager', value: target.data.id_manager, problem: `Cycle hiérarchique : ${chain}.`, fix: 'Corrigez le manager de l’une de ces lignes.' }
        : { line: target.line, column: 'id_manager', value: target.data.id_manager, problem: `Fait partie du cycle hiérarchique signalé ligne ${first}.`, fix: 'Corrigez le manager de l’une des lignes du cycle.' });
      target.state = 'error';
    });
  }
  // Manager affiché partout avec matricule, nom et service.
  for (const row of rowResults) {
    if (row.data?.id_manager) row.managerLabel = personLabel(row.data.id_manager);
    else if (row.action === 'modify' || row.action === 'none') { const current = data.collaborateurs.find(e => e.id === row.id)?.id_manager; if (current) row.managerLabel = personLabel(current); }
    for (const change of row.changes || []) if (change.field === 'id_manager') { change.oldLabel = personLabel(change.oldValue); change.newLabel = personLabel(change.newValue); }
  }

  // 4. Réévaluer les lignes dont le manager a été rejeté
  const rejectedIds = new Set(rowResults.filter(r => r.state === 'error').map(r => r.id));
  rowResults.forEach(r => {
    if (r.state === 'error') return;
    const mgrId = r.data.id_manager;
    if (mgrId && rejectedIds.has(mgrId) && !existingIds.has(mgrId)) {
      r.state = 'error';
      r.errors.push({ line: r.line, column: 'id_manager', value: mgrId, problem: 'Le manager référencé a été rejeté dans ce lot.', fix: 'Corrigez la ligne du manager ou changez le manager.' });
    }
  });

  // 5. Bilan prévisionnel
  const summary = {
    read: rowResults.length,
    created: rowResults.filter(r => r.action === 'create' && r.state !== 'error').length,
    modified: rowResults.filter(r => r.action === 'modify' && r.state !== 'error').length,
    unchanged: rowResults.filter(r => r.action === 'none' && r.state !== 'error').length,
    rejected: rowResults.filter(r => r.state === 'error').length,
    warnings: rowResults.filter(r => r.state === 'warning' && r.state !== 'error').length
  };

  let status = 'success';
  if (summary.rejected > 0 && summary.created + summary.modified + summary.unchanged === 0) {
    status = 'rejected';
  } else if (summary.rejected > 0 || summary.warnings > 0) {
    status = 'partial';
  }

  // Vérifier qu'il y a au moins une ligne exploitable
  if (summary.created + summary.modified + summary.unchanged === 0 && summary.rejected === rowResults.length) {
    status = 'rejected';
  }

  return { status, headers, rows: rowResults, summary, mode, filename };
}

// ---- Exécution de l'import (écriture atomique) ----
export async function executeImport({ csvContent, filename, mode, userId, acceptedRowLines, acceptedWarnings, dossierOnly = false }) {
  // Recharger les données fraîches
  const data = await loadData();
  const analysis = await analyzeImport({ csvContent, filename, mode, userId, dossierOnly });

  // Vérifier que l'analyse n'est pas entièrement rejetée. Un lot partiellement rejeté reste importable :
  // seules les lignes valides (et les vigilances acceptées) sont écrites, les lignes en erreur sont ignorées.
  if (analysis.status === 'rejected') {
    return { status: 'rejected', fileError: analysis.fileError || 'Fichier rejeté.', summary: analysis.summary || { read: 0, created: 0, modified: 0, unchanged: 0, rejected: 0, warnings: 0 }, rows: analysis.rows };
  }

  // Filtrer les lignes acceptées (valides uniquement, ou valides + vigilances acceptées)
  const linesToImport = analysis.rows.filter(r => {
    if (r.state === 'error') return false;
    if (!acceptedRowLines.includes(r.line)) return false;
    // Les vigilances doivent être explicitement acceptées
    if (r.state === 'warning' && !acceptedWarnings.includes(r.line)) return false;
    return r.action === 'create' || r.action === 'modify';
  });

  if (linesToImport.length === 0) {
    return { status: 'rejected', fileError: 'Aucune ligne à importer après filtrage.', summary: analysis.summary, rows: analysis.rows };
  }

  // Snapshot pour rollback
  const snapshot = JSON.stringify(data);
  let created = 0, modified = 0, unchanged = 0;

  try {
    const colIndex = {};
    analysis.headers.forEach((h, i) => { colIndex[h] = i; });

    for (const row of linesToImport) {
      const id = row.data.id_collaborateur;
      const existing = data.collaborateurs.find(e => e.id === id);

      if (row.action === 'create') {
        const newEmp = {
          id,
          prenom: row.data.prenom || '',
          nom: row.data.nom || '',
          email: row.data.email || null,
          date_naissance: row.data.date_naissance || null,
          date_embauche: row.data.date_embauche,
          type_contrat: row.data.type_contrat,
          code_service: row.data.code_service,
          intitule_poste: row.data.intitule_poste,
          classification: row.data.niveau_classification || null,
          salaire_brut_mensuel: row.data.salaire_brut_mensuel ? Number(row.data.salaire_brut_mensuel.replace(',', '.')) : null,
          taux_temps_travail: row.data.taux_temps_travail ? Number(row.data.taux_temps_travail.replace(',', '.')) : null,
          solde_cp: row.data.solde_cp ? Number(row.data.solde_cp.replace(',', '.')) : null,
          solde_rtt: row.data.solde_rtt ? Number(row.data.solde_rtt.replace(',', '.')) : null,
          id_manager: row.data.id_manager || null,
          role: row.data.profil_acces || 'COLLABORATEUR',
          ...Object.fromEntries(['sexe','categorie_personnel','statut_collaborateur','compte_actif'].map(field=>[field,row.data[field]||null])),
          honoraires_mensuels: row.data.honoraires_mensuels ? Number(row.data.honoraires_mensuels.replace(',','.')) : null,
          niveau_formation: row.data.niveau_formation || null,
          competences_cles: row.data.competences_cles || null,
          date_fin_contrat: row.data.date_fin_contrat || null,
          date_derniere_visite_medicale: null,
          type_visite_medicale: 'embauche',
          photo: null,
          photoMime: null,
          documents: [] // Compatibilité ascendante ; la GED utilise ged-metadata.json
        };
        for (const col of COLUMNS) {
          const field = FIELD_MAP[col.name] || col.name;
          if (!(field in newEmp)) newEmp[field] = row.data[col.name] ? (col.type === 'number' ? Number(row.data[col.name].replace(',', '.')) : row.data[col.name]) : null;
        }
        data.collaborateurs.push(newEmp);
        created++;
      } else if (row.action === 'modify') {
        // Appliquer uniquement les champs non vides
        for (const change of row.changes) {
          // profil_acces nécessite une validation distincte : on l'applique seulement si accepté dans les vigilances
          if (change.field === 'role' && !acceptedWarnings.includes(row.line)) continue;
          let val = change.newValue === '' ? null : change.newValue;
          if (val !== null && COLUMNS.some(col => (FIELD_MAP[col.name] || col.name) === change.field && ['number','taux'].includes(col.type))) {
            val = Number(val.replace(',', '.'));
          }
          existing[change.field] = val;
        }
        if (row.changes.length > 0) modified++;
        else unchanged++;
      }
    }

    // Écriture atomique : sauvegarder
    await saveData(data);

    // Enregistrer dans l'historique
    const history = await loadHistory();
    const importedSet = new Set(linesToImport.map(r => r.line));
    const ignoredWarnings = analysis.rows.filter(r => r.state === 'warning' && !importedSet.has(r.line)).length;
    const importRecord = {
      id: `IMP-${Date.now()}`,
      date: new Date().toISOString(),
      filename,
      mode,
      type: dossierOnly ? 'dossier' : 'referentiel',
      userId,
      status: analysis.status === 'success' && !ignoredWarnings ? 'success' : 'partial',
      summary: { ...analysis.summary, created, modified, unchanged },
      rows: analysis.rows.length,
      // Lignes réellement écrites : noms des colonnes modifiées seulement, jamais les valeurs.
      importedLines: linesToImport.map(r => ({ line: r.line, id: r.id, nom: r.data.nom || '', prenom: r.data.prenom || '', action: r.action,
        columns: r.action === 'modify' ? r.changes.filter(c => c.field !== 'role' || acceptedWarnings.includes(r.line)).map(c => c.column) : [] })),
      rejectedLines: analysis.rows.filter(r => r.state === 'error').map(r => ({ line: r.line, id: r.id, nom: r.data.nom || '', prenom: r.data.prenom || '', errors: r.errors })),
      warningLines: analysis.rows.filter(r => r.state === 'warning').map(r => ({ line: r.line, id: r.id, nom: r.data.nom || '', prenom: r.data.prenom || '', imported: importedSet.has(r.line), warnings: r.warnings }))
    };
    history.unshift(importRecord);
    if (history.length > 50) history.length = 50; // conservation max 50 imports
    await saveHistory(history);

    // Sauvegarder le fichier original
    await saveImportFile(filename, csvContent);

    return {
      status: importRecord.status,
      summary: { ...analysis.summary, created, modified, unchanged },
      rows: analysis.rows,
      importId: importRecord.id
    };
  } catch (err) {
    // Rollback : restaurer le snapshot
    await saveData(JSON.parse(snapshot));
    return {
      status: 'rejected',
      fileError: `Échec technique lors de l'écriture : ${err.message}. Les écritures du lot ont été annulées.`,
      summary: { read: analysis.summary.read, created: 0, modified: 0, unchanged: 0, rejected: analysis.summary.read, warnings: 0 }
    };
  }
}

// ---- Historique ----
export async function getHistory() {
  return await loadHistory();
}

// ---- Génération du modèle CSV ----
export function generateTemplate() {
  return COLUMN_NAMES.filter(name => !GTA_COLUMNS.has(name)).join(';') + '\r\n';
}

// ---- Protection CSV contre l'injection de formules ----
export function sanitizeCSVCell(val) {
  if (val == null) return '';
  const s = String(val);
  if (/^[=+\-@]/.test(s)) return `'${s}`; // préfixer par apostrophe
  return s;
}

export function rowsToCSV(rows, headers) {
  const escapeCSV = (v) => {
    const s = sanitizeCSVCell(v == null ? '' : String(v));
    if (s.includes(',') || s.includes('"') || s.includes('\n')) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  return headers.join(',') + '\n' + rows.map(r => headers.map(h => escapeCSV(r[h])).join(',')).join('\n') + '\n';
}

export { COLUMNS, COLUMN_NAMES };

