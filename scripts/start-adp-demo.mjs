import { access, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

process.env.SYNAPSE_ADP_DEMO = '1';
// Port 5173 par défaut ; un port déjà fourni (tests, autre instance) est respecté.
if (!process.env.SYNAPSE_PORT) process.env.SYNAPSE_PORT = '5173';
const { dataFile, runtimeDirectory, storageDirectory, defaultRosterSource } = await import('../core-data.mjs');
process.env.SYNAPSE_ACCOUNTS_FILE = resolve(storageDirectory, '.core-accounts.json');
process.env.SYNAPSE_ROSTER_SOURCE = defaultRosterSource;
process.env.SYNAPSE_VISUAL_SOURCE = fileURLToPath(new URL('../data/demo-sirh-complet/43_core_identite_visuelle.csv', import.meta.url));
const initializeOnly = process.argv.includes('--initialize-only');
if (!initializeOnly) process.argv.push('--initialize-only');
await import('./start-core.mjs');
// Réconcilier les comptes existants avec le mot de passe de recette stable.
// Sans cette vérification, les comptes créés avant le correctif conservent
// un ancien mot de passe aléatoire tant que leur fichier local existe.
await import('./prepare-core-accounts.mjs');

const { parseCSV } = await import('../import-api.mjs');
const { civilToday, isCivilDate, addCalendarMonths } = await import('../adp-rules.js');
const { updateVisits } = await import('../adp-medical.mjs');
const { generateDocument, listDocuments } = await import('../ged-api.mjs');
const { canLogin } = await import('../staff-policy.mjs');
const marker = resolve(runtimeDirectory, 'adp-demo-ready');
const alreadySeeded = await access(marker).then(() => true, error => {
  if (error.code === 'ENOENT') return false;
  throw error;
});

if (!alreadySeeded) {
  const today = civilToday();
  const { collaborateurs } = JSON.parse(await readFile(dataFile, 'utf8'));
  const [headers, ...records] = parseCSV(await readFile(new URL('../data/adp-demo/visites.csv', import.meta.url), 'utf8'));
  const people = new Map(collaborateurs.map(person => [person.id, person]));
  const types = { EMBAUCHE: 'embauche', PERIODIQUE: 'périodique', REPRISE: 'reprise' };
  const visits = new Map();
  for (const record of records) {
    const row = Object.fromEntries(headers.map((name, i) => [name, record[i]]));
    const empId = row.id_collaborateur;
    if (!people.has(empId) || !isCivilDate(row.date_derniere_visite) || row.date_derniere_visite > today || !Object.hasOwn(types, row.type_derniere_visite)) continue;
    const type = types[row.type_derniere_visite];
    const nextDate = type !== 'périodique' && isCivilDate(row.date_prochaine_echeance) && row.date_prochaine_echeance > row.date_derniere_visite
      ? row.date_prochaine_echeance : null;
    visits.set(empId, { empId, date: row.date_derniere_visite, type, nextDate });
  }

  const current = collaborateurs.filter(person => canLogin(person) && person.date_embauche <= today);
  const rh = current.find(person => person.id === '1012' && person.role === 'RH_ADMIN') || current.find(person => person.role === 'RH_ADMIN');
  const examples = current.filter(person => person.role === 'COLLABORATEUR' && person.type_contrat === 'CDI');
  const daysFromToday = days => new Date(Date.parse(today) + days * 86400000).toISOString().slice(0, 10);
  for (const [index, days] of [-5, 15, 90, 91].entries()) {
    const person = examples[index];
    if (!person) continue;
    const nextDate = daysFromToday(days);
    const date = addCalendarMonths(nextDate, -60);
    const periodic = date >= person.date_embauche && addCalendarMonths(date, 60) === nextDate;
    visits.set(person.id, { empId: person.id, date: periodic ? date : daysFromToday(Math.min(0, days - 1)), type: periodic ? 'périodique' : 'reprise', nextDate: periodic ? null : nextDate });
  }
  await updateVisits(existing => {
    for (const entry of existing) visits.set(entry.empId, entry);
    return [...visits.values()];
  });

  for (const [index, model] of ['attestation-emploi', 'attestation-salaire'].entries()) {
    const person = examples[index];
    if (!rh || !person) continue;
    const existing = await listDocuments({ empId: person.id, userId: rh.id });
    if (existing.documents?.some(doc => doc.generatedModele === model)) continue;
    const result = await generateDocument({ empId: person.id, modele: model, userId: rh.id });
    if (!result.success) throw new Error(result.error || 'Impossible de générer le document de démonstration.');
  }
  await writeFile(marker, today + '\n', { flag: 'wx', mode: 0o600 });
  console.log(`${collaborateurs.length} profils fictifs et ${visits.size} dossiers de visite préparés.`);
}

console.log('Recette ADP : utilisez un compte RH_ADMIN dans data/.adp-demo/.core-credentials.csv.');
if (!initializeOnly) await import('../server.mjs');
// GED de démonstration (facultatif : absente des copies minimales utilisées par les tests).
// Remplie APRÈS l'ouverture du serveur : l'aperçu (Bolt notamment) s'affiche sans attendre la création des PDF.
const demoGed = import('./seed-demo-ged.mjs').catch(error => { if (error.code !== 'ERR_MODULE_NOT_FOUND') console.error('GED de démonstration incomplète :', error.message); });
if (initializeOnly) await demoGed;
