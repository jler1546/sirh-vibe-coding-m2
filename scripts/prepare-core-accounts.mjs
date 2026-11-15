import { existsSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { readFile, writeFile, rename, unlink } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hashPassword, loadEmployees, normalizeEmail } from '../core-auth.mjs';
import bcrypt from 'bcryptjs';
import { parseCSV, rowsToCSV } from '../import-api.mjs';

const accountsFile = process.env.SYNAPSE_ACCOUNTS_FILE
  ? resolve(process.env.SYNAPSE_ACCOUNTS_FILE)
  : fileURLToPath(new URL('../.core-accounts.json', import.meta.url));
const credentialsFile = resolve(dirname(accountsFile), '.core-credentials.csv');
const columns = ['id_collaborateur', 'email', 'profil_acces', 'mot_de_passe'];
const roles = new Set(['COLLABORATEUR', 'MANAGER', 'RH_ADMIN']);
const { collaborateurs } = await loadEmployees();
const roster = collaborateurs.map(emp => ({
  id_collaborateur: emp.id,
  email: normalizeEmail(emp.email),
  profil_acces: emp.role
}));

if (!roster.length || roster.some(emp => !emp.id_collaborateur || !emp.email || !roles.has(emp.profil_acces))) {
  throw new Error('Chaque collaborateur doit avoir un identifiant, un e-mail et un profil valide.');
}
for (const field of ['id_collaborateur', 'email']) {
  if (new Set(roster.map(emp => emp[field])).size !== roster.length) {
    throw new Error(`Valeurs en double dans ${field}.`);
  }
}

async function readSharedPassword() {
  let csv;
  const source = process.env.SYNAPSE_ROSTER_SOURCE || (existsSync('data/collaborateurs-test.csv') ? 'data/collaborateurs-test.csv' : existsSync('.collaborateurs-drive.csv') ? '.collaborateurs-drive.csv' : '.collaborateurs-drive.csv.csv');
  try { csv = await readFile(source, 'utf8'); }
  catch (error) { if (error.code === 'ENOENT') return null; throw error; }

  const [headers, ...rows] = parseCSV(csv);
  const passwordIndex = headers?.indexOf('mot_de_passe') ?? -1;
  if (passwordIndex < 0) return null;
  const idIndex = headers.indexOf('id_collaborateur');
  const ids = new Set(rows.map(row => row[idIndex]));
  if (rows.length !== roster.length || ids.size !== roster.length ||
      !roster.every(emp => ids.has(emp.id_collaborateur))) {
    throw new Error('Le CSV ne correspond pas au référentiel chargé. Relancez npm run import:core-roster.');
  }
  const passwords = new Set(rows.map(row => row[passwordIndex]));
  const [password] = passwords;
  if (passwords.size !== 1 || !password || password.length < 12 || bcrypt.truncates(password)) {
    throw new Error('Renseignez le même mot de passe de démonstration sur toutes les lignes du CSV.');
  }
  return password;
}

// Les comptes du scénario ADP sont exclusivement fictifs. On réutilise le
// mot de passe commun du fixture de test versionné, pour éviter un nouveau
// secret aléatoire à chaque réinitialisation de Bolt.
async function readAdpDemoPassword() {
  const fixture = await readFile(new URL('../data/collaborateurs-test.csv', import.meta.url), 'utf8');
  const [headers, ...rows] = parseCSV(fixture.replace(/^\uFEFF/, ''));
  const passwordIndex = headers?.indexOf('mot_de_passe') ?? -1;
  if (passwordIndex < 0) throw new Error('Mot de passe de recette absent du jeu de test commun.');
  const passwords = new Set(rows.filter(row => row.some(Boolean)).map(row => row[passwordIndex]));
  const [password] = passwords;
  if (passwords.size !== 1 || !password || password.length < 12 || bcrypt.truncates(password)) {
    throw new Error('Mot de passe de recette invalide dans le jeu de test commun.');
  }
  return password;
}

const csvPassword = process.env.SYNAPSE_ADP_DEMO === '1'
  ? await readAdpDemoPassword()
  : await readSharedPassword();

async function readExisting() {
  try {
    const accounts = JSON.parse(await readFile(accountsFile, 'utf8'));
    await readFile(credentialsFile, 'utf8');
    return accounts;
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
}

const lock = accountsFile + '.lock';
const suffix = '.' + randomBytes(12).toString('hex');
const accountsTemp = accountsFile + suffix;
const credentialsTemp = credentialsFile + suffix;
await writeFile(lock, '', { flag: 'wx', mode: 0o600 });
try {
  const existing = await readExisting();
  const current = existing.length === roster.length && roster.every(emp =>
    existing.some(account => account.id === emp.id_collaborateur && account.email === emp.email &&
      account.profile === emp.profil_acces && account.mode === 'shared-demo')
  );
  const passwordMatches = !csvPassword || (current && await bcrypt.compare(csvPassword, existing[0].hash));
  if (current && passwordMatches && !process.argv.includes('--rotate')) {
    console.log(`Les ${roster.length} comptes sont prêts. Consultez .core-credentials.csv pour les identifiants.`);
  } else {
    const password = csvPassword || 'S-' + randomBytes(18).toString('base64url');
    const credentialHash = await hashPassword(password);
    const credentials = roster.map(emp => ({ ...emp, mot_de_passe: password }));
    const accounts = roster.map(emp => ({
      id: emp.id_collaborateur, email: emp.email, profile: emp.profil_acces,
      mode: 'shared-demo', ...credentialHash
    }));
    await writeFile(credentialsTemp, rowsToCSV(credentials, columns), { flag: 'wx', mode: 0o600 });
    await writeFile(accountsTemp, JSON.stringify(accounts, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
    await rename(credentialsTemp, credentialsFile);
    await rename(accountsTemp, accountsFile);
    if (csvPassword) console.log(process.env.SYNAPSE_ADP_DEMO === '1' ? 'Recette ADP : mot de passe identique au jeu commun data/collaborateurs-test.csv (colonne mot_de_passe).' : 'Mot de passe commun repris de la colonne mot_de_passe du CSV.');
    else if (process.env.SYNAPSE_ADP_DEMO !== '1') console.log('Mot de passe commun de démonstration : ' + password);
    console.log('Compte RH pour le proxy : ' + roster.find(emp => emp.profil_acces === 'RH_ADMIN')?.email);
    console.log(`${accounts.length} comptes prêts. Tous les identifiants sont dans .core-credentials.csv.`);
  }
} finally {
  for (const file of [accountsTemp, credentialsTemp, lock]) {
    await unlink(file).catch(error => { if (error.code !== 'ENOENT') throw error; });
  }
}
