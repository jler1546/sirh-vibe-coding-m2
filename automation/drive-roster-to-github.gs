/**
 * Synchronise le Google Sheet maître des données RH fictives de Synapse 360.
 * L'identifiant de la feuille et le jeton restent dans les propriétés du script.
 * Le journal d'exécution indique les résultats sans afficher les lignes du jeu.
 */
const DRIVE_ROSTER_TAB = 'Collaborateurs';
const GITHUB_REPOSITORY = 'jler1546/sirh-vibe-coding-m2';
const GITHUB_BRANCH = 'feature/otp-supabase-authentification';
const GITHUB_PATH = 'data/adp-demo/referentiel-collaborateurs.csv';
const ROSTER_NUMBER_COLUMNS = new Set([
  'salaire_brut_mensuel', 'coefficient_interne_simule', 'taux_temps_travail',
  'quotite_activite', 'heures_hebdomadaires_contractuelles', 'forfait_jours_annuel',
  'solde_cp', 'solde_rtt'
]);

function syncDriveRosterToGitHub() {
  const properties = PropertiesService.getScriptProperties();
  const token = properties.getProperty('GITHUB_TOKEN');
  if (!token) throw new Error('Ajoutez GITHUB_TOKEN dans les propriétés du script avant le lancement.');
  const spreadsheetId = properties.getProperty('ROSTER_SPREADSHEET_ID');
  if (!spreadsheetId) throw new Error('Renseignez ROSTER_SPREADSHEET_ID pour le fichier collaborateurs SYNAPSE.');

  const encodedBranch = encodeURIComponent(GITHUB_BRANCH);
  const url = 'https://api.github.com/repos/' + GITHUB_REPOSITORY + '/contents/' +
    GITHUB_PATH + '?ref=' + encodedBranch;
  const headers = {
    Authorization: 'Bearer ' + token,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28'
  };
  const currentResponse = UrlFetchApp.fetch(url, { method: 'get', headers, muteHttpExceptions: true });
  const currentStatus = currentResponse.getResponseCode();
  if (currentStatus !== 200) throw new Error('Lecture GitHub refusée (HTTP ' + currentStatus + ').');
  const current = JSON.parse(currentResponse.getContentText());
  const previousCsv = Utilities.newBlob(Utilities.base64Decode(current.content.replace(/\s/g, '')))
    .getDataAsString('UTF-8').replace(/^\uFEFF/, '');
  const previousRows = Utilities.parseCsv(previousCsv).filter(row => row.some(Boolean));
  const spreadsheet = SpreadsheetApp.openById(spreadsheetId);
  const sheet = spreadsheet.getSheetByName(DRIVE_ROSTER_TAB);
  if (!sheet) throw new Error('Onglet maître introuvable : ' + DRIVE_ROSTER_TAB + '.');
  const range = sheet.getDataRange();
  const rows = buildSynapseRoster(range.getValues(), range.getDisplayValues(), spreadsheet.getSpreadsheetTimeZone(), previousRows);
  if (JSON.stringify(rows) === JSON.stringify(previousRows)) {
    console.log('Le fichier GitHub correspond au maître Drive.');
    return;
  }

  const csv = rows.map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
  const bytes = Utilities.newBlob(csv, 'text/csv').getBytes();
  const updateUrl = 'https://api.github.com/repos/' + GITHUB_REPOSITORY + '/contents/' + GITHUB_PATH;
  const payload = {
    message: 'data: synchroniser le référentiel collaborateurs SYNAPSE',
    content: Utilities.base64Encode(bytes),
    sha: current.sha,
    branch: GITHUB_BRANCH
  };
  const response = UrlFetchApp.fetch(updateUrl, {
    method: 'put',
    contentType: 'application/json',
    headers,
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  });
  const status = response.getResponseCode();
  if (status < 200 || status >= 300) {
    throw new Error('Écriture GitHub refusée (HTTP ' + status + '). Vérifiez le jeton et la branche.');
  }
  console.log('Référentiel synchronisé : ' + (rows.length - 1) + ' profils validés.');
}

function csvCell(value) {
  return /[",\r\n]/.test(value) ? '"' + value.replace(/"/g, '""') + '"' : value;
}

function rosterCell(value, display, field, timezone) {
  if (value === '' || value == null) return '';
  if (value instanceof Date) return Utilities.formatDate(value, timezone, 'yyyy-MM-dd');
  if (/^(date_|debut_periode_cp$|fin_periode_cp$)/.test(field)) {
    if (typeof value === 'number' && Number.isInteger(value)) {
      return Utilities.formatDate(new Date(Date.UTC(1899, 11, 30) + value * 86400000), 'UTC', 'yyyy-MM-dd');
    }
    const french = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(value).trim());
    if (french) return french[3] + '-' + french[2].padStart(2, '0') + '-' + french[1].padStart(2, '0');
  }
  if (/^(telephone_|code_postal_)/.test(field)) return String(display).trim();
  return String(value).trim();
}

function normalizeRosterCell(value, field) {
  const text = value.trim().normalize('NFC');
  if (!text || !ROSTER_NUMBER_COLUMNS.has(field)) return text;
  const normalized = text.replace(/\s/g, '').replace(',', '.');
  const percent = normalized.endsWith('%');
  const number = Number(percent ? normalized.slice(0, -1) : normalized);
  if (!Number.isFinite(number)) throw new Error('Valeur numérique invalide : ' + field + '.');
  return String(percent ? number / 100 : number);
}

function buildSynapseRoster(values, displays, timezone, previousRows) {
  const headers = previousRows[0];
  const masterHeaders = values[0].map(value => String(value).trim());
  const masterBusinessHeaders = masterHeaders.filter(field => field !== 'mot_de_passe');
  const sourceIndex = new Map(masterHeaders.map((field, index) => [field, index]));
  if (headers.includes('mot_de_passe') || sourceIndex.size !== masterHeaders.length || new Set(headers).size !== headers.length ||
      headers.length !== masterBusinessHeaders.length || headers.some(field => !sourceIndex.has(field))) {
    throw new Error('Colonnes différentes entre le maître Drive et le CSV GitHub.');
  }
  const idIndex = headers.indexOf('id_collaborateur');
  const oldById = new Map(previousRows.slice(1).map(row => [row[idIndex], row]));
  const sourceRows = values.slice(1).map((row, rowIndex) => {
    const id = String(row[sourceIndex.get('id_collaborateur')]).trim();
    const previous = oldById.get(id);
    return headers.map((field, index) => {
      const column = sourceIndex.get(field);
      const value = rosterCell(row[column], displays[rowIndex + 1][column], field, timezone);
      const normalized = normalizeRosterCell(value, field);
      return previous && normalizeRosterCell(previous[index], field) === normalized ? previous[index] : normalized;
    });
  }).filter(row => row.some(Boolean));

  validateRoster([headers, ...sourceRows]);
  const byId = new Map(sourceRows.map(row => [row[idIndex], row]));
  if ([...oldById.keys()].some(id => !byId.has(id))) {
    throw new Error('Des matricules ont disparu du maître Drive. Les départs doivent conserver leur ligne avec le statut SORTI.');
  }
  return [headers,
    ...[...oldById.keys()].map(id => byId.get(id)),
    ...sourceRows.filter(row => !oldById.has(row[idIndex]))
  ];
}

function validateRoster(rows) {
  if (rows.length < 2) throw new Error('Le fichier maître ne contient aucun profil.');
  const headers = rows[0].map(value => String(value).trim().replace(/^\uFEFF/, ''));
  const index = Object.fromEntries(headers.map((name, i) => [name, i]));
  const required = [
    'id_collaborateur','nom','prenom','email','date_naissance','date_embauche','type_contrat',
    'code_service','intitule_poste','niveau_classification','salaire_brut_mensuel',
    'taux_temps_travail','id_manager','profil_acces',
    'statut_collaborateur','sexe','email_personnel','date_fin_contrat','date_reference_soldes'
  ];
  if (required.some(name => index[name] === undefined)) throw new Error('En-têtes obligatoires manquants.');
  const optional = new Set(['id_manager', 'date_fin_contrat']);
  const ids = new Set(), emails = new Set(), personalEmails = new Set();
  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    if (row.length !== headers.length) throw new Error('Nombre de cellules incorrect à la ligne ' + (r + 1) + '.');
    const value = name => String(row[index[name]] || '').trim();
    for (const name of required.filter(name => !optional.has(name))) {
      if (!value(name)) throw new Error('Champ essentiel vide à la ligne ' + (r + 1) + ' : ' + name + '.');
    }
    const id = value('id_collaborateur'), email = value('email').toLowerCase(), personalEmail = value('email_personnel').toLowerCase();
    if (ids.has(id) || emails.has(email) || personalEmails.has(personalEmail)) {
      throw new Error('Identifiant ou e-mail répété à la ligne ' + (r + 1) + '.');
    }
    if (!/^[^\s@]+@synapse360\.fr$/.test(email) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(personalEmail)) throw new Error('Format d’e-mail invalide à la ligne ' + (r + 1) + '.');
    if (['CDD','Alternance','Stage'].includes(value('type_contrat')) && !value('date_fin_contrat')) throw new Error('Fin de contrat manquante à la ligne ' + (r + 1) + '.');
    if (!['FEMME','HOMME'].includes(value('sexe'))) throw new Error('Sexe fictif manquant ou invalide à la ligne ' + (r + 1) + '.');
    if (!['PRESENT','SORTI'].includes(value('statut_collaborateur'))) throw new Error('Statut invalide à la ligne ' + (r + 1) + '.');
    if (!['COLLABORATEUR','MANAGER','RH_ADMIN'].includes(value('profil_acces'))) throw new Error('Profil d’accès invalide à la ligne ' + (r + 1) + '.');
    ids.add(id); emails.add(email); personalEmails.add(personalEmail);
  }
  for (let r = 1; r < rows.length; r++) {
    const row = rows[r], manager = String(row[index.id_manager] || '').trim(), id = String(row[index.id_collaborateur] || '').trim();
    if (manager && (!ids.has(manager) || manager === id)) throw new Error('Rattachement manager invalide à la ligne ' + (r + 1) + '.');
  }
}

/**
 * Bouton unique de mise en service : synchronise immédiatement le CSV,
 * puis installe le contrôle périodique s'il n'existe pas encore.
 */
function setupDriveRosterAutomation() {
  syncDriveRosterToGitHub();
  installDriveRosterSyncTrigger();
  console.log('Mise en service terminée : synchronisation initiale et contrôle périodique configurés.');
}

function installDriveRosterSyncTrigger() {
  const triggers = ScriptApp.getProjectTriggers();
  if (triggers.some(trigger => trigger.getHandlerFunction() === 'syncDriveRosterToGitHub')) {
    console.log('Le déclencheur de synchronisation existe déjà.');
    return;
  }
  ScriptApp.newTrigger('syncDriveRosterToGitHub').timeBased().everyMinutes(15).create();
  console.log('Déclencheur installé : contrôle du CSV maître toutes les 15 minutes.');
}
