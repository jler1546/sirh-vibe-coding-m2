import { randomBytes } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { hashPassword, loadEmployees, normalizeEmail } from '../core-auth.mjs';

const destination = process.env.SYNAPSE_ACCOUNTS_FILE || new URL('../.core-accounts.json', import.meta.url);
const { collaborateurs } = await loadEmployees();
const roles = ['COLLABORATEUR', 'MANAGER', 'RH_ADMIN'];
const selected = roles.map(role => collaborateurs.find(emp => emp.role === role && normalizeEmail(emp.email)));
if (selected.some(emp => !emp)) throw new Error('Il faut un collaborateur avec une adresse e-mail pour chaque profil.');

const accounts = [];
const credentials = [];
for (const emp of selected) {
  const email = normalizeEmail(emp.email);
  if (collaborateurs.filter(other => normalizeEmail(other.email) === email).length !== 1) {
    throw new Error('Les adresses e-mail des comptes doivent être uniques.');
  }
  const password = randomBytes(18).toString('base64url');
  accounts.push({ id: emp.id, email, ...await hashPassword(password) });
  credentials.push({ profil: emp.role, email, motDePasse: password });
}

await writeFile(destination, JSON.stringify(accounts, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
console.table(credentials);
