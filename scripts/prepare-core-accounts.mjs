import { randomBytes } from 'node:crypto';
import { readFile, writeFile, rename, unlink } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hashPassword, loadEmployees, normalizeEmail } from '../core-auth.mjs';
import { rowsToCSV } from '../import-api.mjs';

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
      (!account.profile || account.profile === emp.profil_acces))
  );
  if (current && !process.argv.includes('--rotate')) {
    console.log(`Les ${roster.length} comptes sont prêts. Consultez .core-credentials.csv pour les identifiants.`);
  } else {
    const credentials = [];
    const accounts = [];
    for (const emp of roster) {
      const password = randomBytes(18).toString('base64url');
      credentials.push({ ...emp, mot_de_passe: password });
      accounts.push({ id: emp.id_collaborateur, email: emp.email, profile: emp.profil_acces, ...await hashPassword(password) });
    }
    await writeFile(credentialsTemp, rowsToCSV(credentials, columns), { flag: 'wx', mode: 0o600 });
    await writeFile(accountsTemp, JSON.stringify(accounts, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
    await rename(credentialsTemp, credentialsFile);
    await rename(accountsTemp, accountsFile);
    console.table(credentials.filter(emp => emp.profil_acces === 'RH_ADMIN'));
    console.log(`${accounts.length} comptes prêts. Tous les identifiants sont dans .core-credentials.csv.`);
  }
} finally {
  for (const file of [accountsTemp, credentialsTemp, lock]) {
    await unlink(file).catch(error => { if (error.code !== 'ENOENT') throw error; });
  }
}
