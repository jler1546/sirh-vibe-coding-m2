import { validatePersonnel } from '../staff-policy.mjs';
import { readFile, writeFile, rename, unlink, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { COLUMN_NAMES, parseCSV } from '../import-api.mjs';
import { dataFile, runtimeDirectory } from '../core-data.mjs';

const source = process.argv[2] || (existsSync('data/collaborateurs-test.csv') ? 'data/collaborateurs-test.csv' : existsSync('.collaborateurs-drive.csv') ? '.collaborateurs-drive.csv' : '.collaborateurs-drive.csv.csv');
const roles = new Set(['COLLABORATEUR', 'MANAGER', 'RH_ADMIN']);
const aliases = { id_collaborateur: 'id', profil_acces: 'role', niveau_classification: 'classification' };
const dateFields = new Set(['date_naissance', 'date_embauche', 'date_fin_contrat']);
const numericFields = new Set(['salaire_brut_mensuel', 'taux_temps_travail', 'solde_cp', 'solde_rtt', 'honoraires_mensuels']);
const serviceLabels = {
  RH: 'Ressources humaines', IT: 'Informatique', COMPTA: 'Comptabilité', VENTES: 'Ventes',
  LOG: 'Logistique', MKT: 'Marketing', JUR: 'Juridique', DIR: 'Direction', ACHAT: 'Achats'
};

function parseDate(value) {
  let iso = value;
  const french = value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (french) {
    const [, day, month, year] = french;
    iso = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  }
  if (/^\d{5}$/.test(value)) iso = new Date(Date.UTC(1899, 11, 30) + Number(value) * 86400000).toISOString().slice(0, 10);
  const date = new Date(iso + 'T00:00:00Z');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== iso) {
    throw new Error('Date invalide.');
  }
  return iso;
}

function normalize(field, value) {
  if (!value) return null;
  if (dateFields.has(field)) return parseDate(value);
  if (numericFields.has(field)) {
    const number = Number(value.replace(/[\s\u00a0\u202f]/g, '').replace(',', '.'));
    if (!Number.isFinite(number)) throw new Error(`Valeur numérique invalide dans ${field}.`);
    return number;
  }
  return value;
}

const [headers, ...rows] = parseCSV((await readFile(source, 'utf8')).replace(/^\uFEFF/, ''));
if (!headers || new Set(headers).size !== headers.length || ['id_collaborateur','nom','prenom','date_embauche','type_contrat','code_service','intitule_poste'].some(name => !headers.includes(name))) {
  throw new Error('Le CSV ne contient pas les colonnes obligatoires attendues.');
}
const collaborateurs = rows.filter(row => row.some(Boolean)).map((row, i) => {
  try {
    const record = Object.fromEntries(headers.map((header, index) => [header, (row[index] || '').trim()]));
    const emp = Object.fromEntries(COLUMN_NAMES.map(field => [aliases[field] || field, normalize(field, record[field])]));
    if (!/^[a-z0-9_-]+$/i.test(emp.id || '') || !roles.has(emp.role) || !emp.prenom || !emp.nom || !emp.code_service) {
      throw new Error('Identifiant, profil, nom, prénom ou service invalide.');
    }
    const errors=validatePersonnel(emp);
    if(errors.length)throw new Error(errors.join(' '));
    return {
      ...emp, email: emp.email || `${emp.id.toLowerCase()}@synapse360.test`,
      photo: null, photoMime: null, documents: [],
      date_derniere_visite_medicale: null, type_visite_medicale: 'embauche'
    };
  } catch (error) { throw new Error(`Ligne ${i + 2} : ${error.message}`); }
});
const ids = new Set(collaborateurs.map(emp => emp.id));
const emails = new Set(collaborateurs.map(emp => emp.email));
if (!ids.size || ids.size !== collaborateurs.length || emails.size !== collaborateurs.length) {
  throw new Error('Le référentiel est vide ou contient des doublons.');
}
if (collaborateurs.some(emp => emp.id_manager && (!ids.has(emp.id_manager) || emp.id_manager === emp.id))) {
  throw new Error('Le référentiel contient un rattachement manager invalide.');
}
for(const person of collaborateurs){
  const seen=new Set();let current=person;
  while(current){if(seen.has(current.id))throw new Error('Cycle hiérarchique dans le référentiel.');seen.add(current.id);current=collaborateurs.find(emp=>emp.id===current.id_manager);}
}
if (!collaborateurs.some(emp => emp.role === 'RH_ADMIN')) throw new Error('Un compte RH_ADMIN est nécessaire.');
const services = Object.fromEntries([...new Set(collaborateurs.map(emp => emp.code_service))]
  .map(code => [code, Object.hasOwn(serviceLabels, code) ? serviceLabels[code] : code]));
const temporary = dataFile + '.' + randomBytes(12).toString('hex');
try {
  await mkdir(runtimeDirectory, { recursive: true, mode: 0o700 });
  await writeFile(temporary, JSON.stringify({ services, collaborateurs }, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
  await rename(temporary, dataFile);
} finally {
  await unlink(temporary).catch(error => { if (error.code !== 'ENOENT') throw error; });
}
console.log(`${collaborateurs.length} collaborateurs chargés. Lancez npm run prepare:core-accounts.`);
