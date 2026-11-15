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

// Colonne mot_de_passe d'un CSV : un mot de passe commun (même valeur partout)
// ou un mot de passe propre à chaque collaborateur (au moins 12 caractères chacun).
function passwordsFromCsv(text, source, { partial = false } = {}) {
  const [headers, ...rows] = parseCSV(text.replace(/^﻿/, ''));
  const passwordIndex = headers?.indexOf('mot_de_passe') ?? -1;
  if (passwordIndex < 0) return null;
  const idIndex = headers.indexOf('id_collaborateur');
  const lines = rows.filter(row => row.some(Boolean));
  const rosterIds = new Set(roster.map(emp => emp.id_collaborateur));
  const byId = new Map(lines.map(row => [row[idIndex], (row[passwordIndex] || '').trim()]).filter(([id]) => !partial || rosterIds.has(id)));
  // Recette : le référentiel peut avoir évolué dans l'application (recrutement, import) ; on ne bloque jamais le démarrage.
  const missing = roster.filter(emp => !byId.has(emp.id_collaborateur)).map(emp => emp.id_collaborateur);
  if (!partial && (lines.length !== roster.length || byId.size !== roster.length || missing.length)) {
    throw new Error(`Le CSV ${source} ne correspond pas au référentiel chargé. Relancez npm run import:core-roster.`);
  }
  if (!byId.size) return null;
  const values = new Set(byId.values());
  if (values.size === 1 && !missing.length) {
    const [password] = values;
    if (!password || password.length < 12 || bcrypt.truncates(password)) throw new Error(`Mot de passe commun invalide dans ${source} (12 caractères minimum).`);
    return { common: password };
  }
  const invalid = [...byId].filter(([, password]) => !password || password.length < 12 || bcrypt.truncates(password)).map(([id]) => id);
  if (invalid.length) throw new Error(`Mots de passe absents ou trop courts (12 caractères minimum) dans ${source} : ${invalid.slice(0, 10).join(', ')}${invalid.length > 10 ? '…' : ''}`);
  return { byId, missing };
}

async function readSharedPassword() {
  const source = process.env.SYNAPSE_ROSTER_SOURCE || (existsSync('data/collaborateurs-test.csv') ? 'data/collaborateurs-test.csv' : existsSync('.collaborateurs-drive.csv') ? '.collaborateurs-drive.csv' : '.collaborateurs-drive.csv.csv');
  try { return passwordsFromCsv(await readFile(source, 'utf8'), source); }
  catch (error) { if (error.code === 'ENOENT') return null; throw error; }
}

// Recette ADP (comptes exclusivement fictifs) : mots de passe du CSV de démo s'il
// contient la colonne mot_de_passe, sinon mot de passe commun du jeu de test versionné.
async function readAdpDemoPassword() {
  const source = process.env.SYNAPSE_ROSTER_SOURCE;
  const common = await readFixturePassword();
  if (source && existsSync(source)) {
    try {
      const passwords = passwordsFromCsv(await readFile(source, 'utf8'), source, { partial: true });
      if (passwords?.byId) {
        // Personnes absentes du CSV (ajoutées dans l'application) : mot de passe commun de recette.
        for (const id of passwords.missing) passwords.byId.set(id, common.common);
        if (passwords.missing.length) console.log(`${passwords.missing.length} compte(s) absent(s) du CSV de démo : mot de passe commun de data/collaborateurs-test.csv.`);
        return { byId: passwords.byId };
      }
      if (passwords) return passwords;
    } catch (error) {
      console.warn(`Mots de passe individuels ignorés (${error.message}) : mot de passe commun de recette utilisé.`);
    }
  }
  return common;
}

async function readFixturePassword() {
  const fixture = await readFile(new URL('../data/collaborateurs-test.csv', import.meta.url), 'utf8');
  const [headers, ...rows] = parseCSV(fixture.replace(/^﻿/, ''));
  const passwordIndex = headers?.indexOf('mot_de_passe') ?? -1;
  if (passwordIndex < 0) throw new Error('Mot de passe de recette absent du jeu de test commun.');
  const passwords = new Set(rows.filter(row => row.some(Boolean)).map(row => row[passwordIndex]));
  const [password] = passwords;
  if (passwords.size !== 1 || !password || password.length < 12 || bcrypt.truncates(password)) {
    throw new Error('Mot de passe de recette invalide dans le jeu de test commun.');
  }
  return { common: password };
}

const passwords = process.env.SYNAPSE_ADP_DEMO === '1'
  ? await readAdpDemoPassword()
  : await readSharedPassword();
const csvPassword = passwords?.common || null;
const individual = passwords?.byId || null;
// Empreinte de la liste des mots de passe individuels : évite de recalculer les comptes à chaque démarrage.
// (FNV-1a 64 bits en JavaScript pur : compatible avec les environnements navigateur comme Bolt.)
function fingerprint(text) {
  let hash = 0xcbf29ce484222325n;
  for (const byte of new TextEncoder().encode(text)) hash = BigInt.asUintN(64, (hash ^ BigInt(byte)) * 0x100000001b3n);
  return hash.toString(16).padStart(16, '0');
}
const individualDigest = individual
  ? fingerprint(roster.map(emp => `${emp.id_collaborateur}:${individual.get(emp.id_collaborateur)}`).join('\n'))
  : null;
// Comptes fictifs individuels : bcrypt (bibliothèque JavaScript, sans dépendance native) au coût 8,
// pour créer 250 comptes en quelques secondes ; core-auth accepte les coûts 8 à 12.
const individualCost = 8;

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
      account.profile === emp.profil_acces && account.mode === (individual ? 'individual-demo' : 'shared-demo') &&
      (!individual || account.passwordDigest === individualDigest))
  );
  const passwordMatches = individual ? current : !csvPassword || (current && await bcrypt.compare(csvPassword, existing[0].hash));
  if (current && passwordMatches && !process.argv.includes('--rotate')) {
    console.log(`Les ${roster.length} comptes sont prêts. Consultez .core-credentials.csv pour les identifiants.`);
  } else if (individual) {
    // Un mot de passe par collaborateur : empreintes bcrypt calculées une à une.
    const accounts = [];
    for (const emp of roster) {
      const hash = await bcrypt.hash(individual.get(emp.id_collaborateur), individualCost);
      accounts.push({ id: emp.id_collaborateur, email: emp.email, profile: emp.profil_acces, mode: 'individual-demo', passwordDigest: individualDigest, hash });
    }
    const credentials = roster.map(emp => ({ ...emp, mot_de_passe: individual.get(emp.id_collaborateur) }));
    await writeFile(credentialsTemp, rowsToCSV(credentials, columns), { flag: 'wx', mode: 0o600 });
    await writeFile(accountsTemp, JSON.stringify(accounts, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
    await rename(credentialsTemp, credentialsFile);
    await rename(accountsTemp, accountsFile);
    console.log('Mots de passe individuels repris de la colonne mot_de_passe du CSV des collaborateurs.');
    console.log(`${accounts.length} comptes prêts. Tous les identifiants sont dans .core-credentials.csv.`);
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
