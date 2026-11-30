import { buildRoster } from '../roster-build.mjs';
import { readFile, writeFile, rename, unlink, mkdir } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { parseCSV } from '../import-api.mjs';
import { dataFile, runtimeDirectory, defaultRosterSource } from '../core-data.mjs';

// Source : copie du Google Sheet « Fichier collaborateurs SYNAPSE » (voir automation/README.md).
const source = process.argv[2] || process.env.SYNAPSE_ROSTER_SOURCE || defaultRosterSource;
const visualSource = process.env.SYNAPSE_VISUAL_SOURCE || null;
const [headers, ...rows] = parseCSV((await readFile(source, 'utf8')).replace(/^\uFEFF/, ''));
const visualById = new Map();
if (visualSource) {
  const [visualHeaders, ...visualRows] = parseCSV((await readFile(visualSource, 'utf8')).replace(/^\uFEFF/, ''));
  const requiredVisual = ['id_collaborateur','code_entite_juridique','libelle_entite_juridique','code_equipe','libelle_equipe','avatar_initiales','avatar_couleur'];
  if (!visualHeaders || requiredVisual.some(name => !visualHeaders.includes(name))) {
    throw new Error('Le fichier identité visuelle ne contient pas les champs attendus.');
  }
  for (const row of visualRows.filter(row => row.some(value => value.trim()))) {
    const item = Object.fromEntries(visualHeaders.map((name, index) => [name, (row[index] || '').trim()]));
    if (!item.id_collaborateur || !item.libelle_entite_juridique || visualById.has(item.id_collaborateur)) {
      throw new Error('Le fichier identité visuelle contient un identifiant manquant, une entité vide ou un doublon.');
    }
    visualById.set(item.id_collaborateur, item);
  }
}
let previousById = new Map();
try { previousById = new Map(JSON.parse(await readFile(dataFile,'utf8')).collaborateurs.map(p=>[p.id,p])); } catch(error) { if(error.code!=='ENOENT')throw error; }
const { services, directions, collaborateurs } = buildRoster({ headers, rows, visualById, previousById });
const temporary = dataFile + '.' + randomBytes(12).toString('hex');
try {
  await mkdir(runtimeDirectory, { recursive: true, mode: 0o700 });
  await writeFile(temporary, JSON.stringify({ services, directions, collaborateurs }, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
  await rename(temporary, dataFile);
} finally {
  await unlink(temporary).catch(error => { if (error.code !== 'ENOENT') throw error; });
}
console.log(`${collaborateurs.length} collaborateurs chargés. Lancez npm run prepare:core-accounts.`);

