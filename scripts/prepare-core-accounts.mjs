import { existsSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { readFile, writeFile, rename, unlink } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hashPassword, loadEmployees, normalizeEmail } from '../core-auth.mjs';
import { defaultRosterSource, syncedRosterSource, demoRosterSource } from '../core-data.mjs';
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
  const byId = new Map(lines.map(row => [row[idIndex], (row[passwordIndex] || '').trim()])
    .filter(([id, password]) => !partial || (rosterIds.has(id) && password)));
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

// Les identifiants de démo existants sont lus dans le fichier de recette historique.
const rosterSource = resolve(process.env.SYNAPSE_ROSTER_SOURCE || defaultRosterSource);
const passwordSource = rosterSource === syncedRosterSource ? demoRosterSource : rosterSource;

// Pour une personne sans mot de passe de démo dans le CSV, garder le mot de
// passe local précédent ou en générer un lors du premier démarrage.
async function previousPasswords() {
  try {
    const [headers, ...rows] = parseCSV((await readFile(credentialsFile, 'utf8')).replace(/^\uFEFF/, ''));
    const id = headers.indexOf('id_collaborateur'), pass = headers.indexOf('mot_de_passe');
    return new Map(rows.filter(row => row[id] && row[pass]).map(row => [row[id], row[pass]]));
  } catch (error) {
    if (error.code === 'ENOENT') return new Map();
    throw error;
  }
}

async function readRosterPasswords() {
  if (!existsSync(passwordSource)) return null;
  const passwords = passwordsFromCsv(await readFile(passwordSource, 'utf8'), passwordSource, { partial: true });
  if (!passwords?.byId) return passwords;
  if (passwords.missing.length) {
    const previous = await previousPasswords();
    for (const id of passwords.missing) {
      const kept = previous.get(id);
      passwords.byId.set(id, kept && kept.length >= 12 && !bcrypt.truncates(kept) ? kept : 'S-' + randomBytes(18).toString('base64url'));
    }
    console.log(`${passwords.missing.length} compte(s) sans mot de passe dans le CSV : mot de passe propre conservé ou généré (voir .core-credentials.csv).`);
  }
  return { byId: passwords.byId };
}

const passwords = await readRosterPasswords();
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
    console.log('Mots de passe individuels de démonstration préparés.');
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
    if (csvPassword) console.log('Mot de passe commun repris de la colonne mot_de_passe du fichier collaborateurs.');
    else if (process.env.SYNAPSE_ADP_DEMO !== '1') console.log('Mot de passe commun de démonstration : ' + password);
    console.log('Compte RH pour le proxy : ' + roster.find(emp => emp.profil_acces === 'RH_ADMIN')?.email);
    console.log(`${accounts.length} comptes prêts. Tous les identifiants sont dans .core-credentials.csv.`);
  }
} finally {
  for (const file of [accountsTemp, credentialsTemp, lock]) {
    await unlink(file).catch(error => { if (error.code !== 'ENOENT') throw error; });
  }
}
