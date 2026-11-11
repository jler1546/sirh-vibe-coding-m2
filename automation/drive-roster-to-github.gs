/**
 * Synchronise le CSV maître Drive vers le fichier de démonstration GitHub.
 * Aucun contenu de ligne n'est écrit dans les journaux. Les secrets restent
 * dans Script Properties (GITHUB_TOKEN), jamais dans ce fichier.
 */
const DRIVE_ROSTER_FILE_ID = '1FKB3NWTC547xm1ShPQxs6QusOptRtffm';
const GITHUB_REPOSITORY = 'jler1546/sirh-vibe-coding-m2';
const GITHUB_BRANCH = 'Connexion,-accueil-et-éléments-communs-(CORE-RH-FUSION)';
const GITHUB_PATH = 'data/adp-demo/collaborateurs.csv';
const SOURCE_HASH_PROPERTY = 'LAST_SYNCED_DRIVE_ROSTER_SHA256';

function syncDriveRosterToGitHub() {
  const properties = PropertiesService.getScriptProperties();
  const token = properties.getProperty('GITHUB_TOKEN');
  if (!token) throw new Error('Ajoutez GITHUB_TOKEN dans les propriétés du script avant le lancement.');

  const csv = DriveApp.getFileById(DRIVE_ROSTER_FILE_ID).getBlob().getDataAsString('UTF-8').replace(/^\uFEFF/, '');
  const rows = Utilities.parseCsv(csv);
  validateRoster(rows);
  const bytes = Utilities.newBlob(csv, 'text/csv').getBytes();
  const hash = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, bytes)
    .map(value => ('0' + (value & 255).toString(16)).slice(-2)).join('');
  if (properties.getProperty(SOURCE_HASH_PROPERTY) === hash) {
    console.log('Aucune modification du CSV maître ; synchronisation ignorée.');
    return;
  }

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
  const updateUrl = 'https://api.github.com/repos/' + GITHUB_REPOSITORY + '/contents/' + GITHUB_PATH;
  const payload = {
    message: 'data: synchroniser le maître Drive des 250 profils fictifs',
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
  properties.setProperty(SOURCE_HASH_PROPERTY, hash);
  console.log('Roster synchronisé : ' + (rows.length - 1) + ' profils validés ; SHA-256 ' + hash.slice(0, 12) + '…');
}

function validateRoster(rows) {
  if (!rows || rows.length !== 251) throw new Error('Le CSV maître doit contenir une ligne d’en-tête et 250 profils.');
  const headers = rows[0].map(value => String(value).trim().replace(/^\uFEFF/, ''));
  if (headers.length !== 55 || new Set(headers).size !== headers.length) {
    throw new Error('Le schéma attendu comporte exactement 55 colonnes uniques ; import bloqué.');
  }
  const index = Object.fromEntries(headers.map((name, i) => [name, i]));
  const required = [
    'id_collaborateur','nom','prenom','email','date_naissance','date_embauche','type_contrat',
    'code_service','intitule_poste','niveau_classification','salaire_brut_mensuel',
    'taux_temps_travail','solde_cp','solde_rtt','id_manager','profil_acces',
    'statut_collaborateur','sexe'
  ];
  if (required.some(name => index[name] === undefined) || index.mot_de_passe !== undefined) {
    throw new Error('En-têtes obligatoires manquants ou champ mot_de_passe détecté.');
  }
  const ids = new Set(), emails = new Set(), surnames = new Set();
  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    if (row.length !== headers.length) throw new Error('Nombre de cellules incorrect à la ligne ' + (r + 1) + '.');
    const value = name => String(row[index[name]] || '').trim();
    for (const name of required.filter(name => name !== 'id_manager')) {
      if (!value(name)) throw new Error('Champ essentiel vide à la ligne ' + (r + 1) + ' : ' + name + '.');
    }
    const id = value('id_collaborateur'), email = value('email').toLowerCase(), surname = value('nom').toLocaleLowerCase();
    if (ids.has(id) || emails.has(email) || surnames.has(surname)) {
      throw new Error('Identifiant, e-mail ou nom de famille répété à la ligne ' + (r + 1) + '.');
    }
    if (!['FEMME','HOMME'].includes(value('sexe'))) throw new Error('Sexe fictif manquant ou invalide à la ligne ' + (r + 1) + '.');
    if (!['PRESENT','SORTI'].includes(value('statut_collaborateur'))) throw new Error('Statut invalide à la ligne ' + (r + 1) + '.');
    if (!['COLLABORATEUR','MANAGER','RH_ADMIN'].includes(value('profil_acces'))) throw new Error('Profil d’accès invalide à la ligne ' + (r + 1) + '.');
    ids.add(id); emails.add(email); surnames.add(surname);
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
