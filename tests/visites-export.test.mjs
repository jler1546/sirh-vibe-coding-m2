import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { filterVisits, VISIT_FILTERS } from '../adp-rules.js';
import { buildVisitWorkbook } from '../adp-medical-export.mjs';
import { buildXlsx } from '../xlsx-writer.js';

const today = '2026-11-22';
const person = (id, nom, extra = {}) => ({
  id, nom, prenom: 'Test', sexe: 'Femme', date_naissance: '1990-01-15', matricule_paie: 'P' + id, intitule_poste: 'Poste ' + id,
  code_service: 'SRV', libelle_service: 'Service A', libelle_direction: 'Direction A', categorie_professionnelle: 'Cadre',
  id_manager: 'M', libelle_etablissement: 'Siège', adresse_professionnelle: '1 rue X', code_postal_professionnel: '92000',
  ville_professionnelle: 'Nanterre', type_contrat: 'CDI', date_embauche: '2020-01-01', quotite_activite: '100%',
  email: id + '@synapse360.fr', telephone_professionnel: '0100000000',
  salaire_brut_mensuel: 98765, email_personnel: 'secret@personnel.example', telephone_personnel: '0699999999',
  adresse_personnelle: '9 rue Privée', passwordHash: 'hash-secret', ...extra,
});
const people = [
  person('A', 'AUBRY'),
  person('B', 'BLANC', { date_embauche: '2026-10-03', type_contrat: 'Stage' }),
  person('C', 'COLIN'),
  person('D', 'DUPONT'),
  person('E', 'EVRARD'),
  person('F', 'FABRE', { date_embauche: '2026-09-01' }),
  person('G', '=HYPERLINK("http://x")'),
];
const everyone = [...people, { id: 'M', nom: 'MARTIN', prenom: 'Manon' }];
const visits = [
  { empId: 'A', nom: 'AUBRY', prenom: 'Test', date: '2021-10-01', type: 'périodique', nextDate: '2026-10-01', days: -52, status: 'overdue' },
  { empId: 'B', nom: 'BLANC', prenom: 'Test', date: null, type: null, nextDate: null, days: null, status: 'missing' },
  { empId: 'C', nom: 'COLIN', prenom: 'Test', date: '2026-01-10', type: 'embauche', nextDate: null, days: null, status: 'missing' },
  { empId: 'D', nom: 'DUPONT', prenom: 'Test', date: '2021-12-01', type: 'périodique', nextDate: '2026-12-01', days: 9, status: 'upcoming' },
  { empId: 'E', nom: 'EVRARD', prenom: 'Test', date: '2024-01-01', type: 'périodique', nextDate: '2029-01-01', days: 771, status: 'ok' },
  { empId: 'F', nom: 'FABRE', prenom: 'Test', date: null, type: null, nextDate: null, days: null, status: 'missing' },
  { empId: 'G', nom: '=HYPERLINK("http://x")', prenom: 'Test', date: '2021-11-30', type: 'périodique', nextDate: '2026-11-30', days: 8, status: 'upcoming' },
];
const workbook = filter => buildVisitWorkbook({ visits: { all: visits, selected: filterVisits(visits, filter) }, people, everyone,
  services: {}, directions: {}, filter, today });

// Classeur non compressé : chaque partie XML est lisible telle quelle dans l'archive.
async function parts(sheets) {
  const text = Buffer.from(await buildXlsx(sheets).arrayBuffer()).toString('utf8');
  return { text, sheets: text.split('<?xml').filter(part => part.includes('<worksheet')), styles: text.split('<?xml').find(part => part.includes('<styleSheet')) };
}

test('Filtres de visites : « à organiser » regroupe retards, 90 jours et sans visite', () => {
  assert.deepEqual(VISIT_FILTERS, ['toOrganize', 'upcoming', 'overdue', 'missing', 'all']);
  assert.deepEqual(filterVisits(visits, 'toOrganize').map(v => v.empId), ['A', 'B', 'C', 'D', 'F', 'G']);
  assert.deepEqual(filterVisits(visits, 'missing').map(v => v.empId), ['B', 'C', 'F']);
  assert.equal(filterVisits(visits, 'all').length, visits.length);
  assert.deepEqual(filterVisits(visits, 'toOrganize', 'dupont').map(v => v.empId), ['D']);
});

test('Feuille Visites : colonnes, tri par statut et salariés sans visite', () => {
  const { sheets, filename, count } = workbook('all');
  assert.equal(filename, 'Synapse360-visites-medicales-2026-11-22.xlsx');
  assert.deepEqual(sheets.map(s => s.name), ['Visites', 'Synthèse', 'Informations']);
  const [visitsSheet] = sheets;
  assert.deepEqual(visitsSheet.columns.map(c => c.label), ['Matricule', 'Nom', 'Prénom', 'Sexe', 'Date de naissance',
    'Intitulé de poste', 'Service', 'Direction', 'Catégorie professionnelle', 'Manager',
    'Établissement', 'Adresse professionnelle', 'Code postal', 'Ville',
    'Type de contrat', 'Date d’embauche', 'Temps de travail', 'E-mail professionnel', 'Téléphone professionnel',
    'Visite à organiser', 'Type de la dernière visite', 'Date de la dernière visite', 'Prochaine échéance', 'Jours restants', 'Statut']);
  assert.deepEqual(visitsSheet.groups.map(g => [g.label, g.span]), [['Salarié', 5], ['Poste', 5], ['Lieu de travail', 4], ['Contrat', 3], ['Contact pour la convocation', 2], ['Suivi médical', 6]]);
  assert.equal(count, 7);
  // En retard → aucune visite (embauche la plus ancienne d'abord) → échéance à renseigner → à planifier → à jour.
  assert.deepEqual(visitsSheet.rows.map(r => r[0]), ['PA', 'PF', 'PB', 'PC', 'PG', 'PD', 'PE']);
  assert.deepEqual(visitsSheet.rows.map(r => r[24]), ['En retard', 'Aucune visite enregistrée', 'Aucune visite enregistrée', 'Échéance à renseigner', 'À planifier', 'À planifier', 'À jour']);
  const none = visitsSheet.rows.find(r => r[0] === 'PB');
  assert.equal(none[19], 'Visite d’information et de prévention (embauche)');
  assert.equal(none[20], 'Aucune');
  assert.equal(none[21], ''); assert.equal(none[22], '');
  assert.equal(none[23], -50, 'jours écoulés depuis l’embauche, en négatif');
  assert.equal(visitsSheet.rows.find(r => r[0] === 'PA')[9], 'Manon MARTIN');
  const info = Object.fromEntries(sheets[2].rows);
  assert.equal(info['Dont salariés sans visite'], '2');
  assert.equal(info['Filtre appliqué'], 'Tous les salariés');
});

test('Export « à organiser » : lignes filtrées, synthèse sur tout le périmètre', () => {
  const { sheets } = workbook('toOrganize');
  assert.equal(sheets[0].rows.length, 6);
  assert.ok(!sheets[0].rows.some(r => r[24] === 'À jour'));
  const byStatus = Object.fromEntries(sheets[1].sections[0].rows);
  assert.deepEqual(byStatus, { 'En retard': 1, 'Aucune visite enregistrée': 2, 'Échéance à renseigner': 1, 'À planifier': 2, 'À jour': 1, Total: 7 });
  assert.equal(sheets[1].sections[1].columns[0].label, 'Établissement');
  assert.equal(sheets[1].sections[2].columns[0].label, 'Service');
});

test('Classeur Excel : trois feuilles, vraies dates, aucune donnée exclue, aucune formule', async () => {
  const { text, sheets, styles } = await parts(workbook('all').sheets);
  assert.equal(sheets.length, 3);
  for (const name of ['Visites', 'Synthèse', 'Informations']) assert.ok(text.includes(`<sheet name="${name}"`));
  for (const secret of ['98765', 'secret@personnel.example', '0699999999', '9 rue Privée', 'hash-secret']) assert.ok(!text.includes(secret), secret);
  assert.ok(!text.includes('<f>'), 'aucune cellule formule');
  assert.ok(sheets[0].includes('<t xml:space="preserve">=HYPERLINK(&quot;http://x&quot;)</t>'), 'texte conservé comme texte');
  // Date de naissance (colonne E) de la première ligne de données (ligne 6) : nombre au format date jj/mm/aaaa.
  const [, style, serial] = sheets[0].match(/<c r="E6" s="(\d+)"><v>(\d+)<\/v><\/c>/);
  assert.equal(Number(serial), 32888); // 15/01/1990
  const xfs = styles.match(/<cellXfs count="\d+">(.*?)<\/cellXfs>/)[1].match(/<xf[^>]*?(?:\/>|>.*?<\/xf>)/g);
  assert.match(xfs[Number(style)], /numFmtId="164"/);
  assert.ok(styles.includes('formatCode="dd/mm/yyyy"'));
  assert.ok(sheets[0].includes('<pane xSplit="3" ySplit="5" topLeftCell="D6"'), 'en-têtes et identité figés');
  assert.ok(sheets[0].includes('<autoFilter ref="A5:Y12"/>'));
  assert.ok(sheets[0].includes('<mergeCell ref="T4:Y4"/>'));
  assert.ok(sheets[0].includes('<pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/>'));
  assert.ok(text.includes(`<definedName name="_xlnm.Print_Titles" localSheetId="0">'Visites'!$4:$5</definedName>`));
});

test('Exports existants : buildXlsx produit exactement le même fichier qu’avant', async () => {
  const hash = async sheets => createHash('sha256').update(Buffer.from(await buildXlsx(sheets).arrayBuffer())).digest('hex');
  // Empreintes relevées avant l'ajout de la mise en forme enrichie.
  assert.equal(await hash([{ name: 'Positions', columns: [{ label: 'Code' }, { label: 'Date', type: 'date' }, { label: 'N', type: 'number' }], rows: [['A', '2026-01-02', 3], ['=B', '', null]] },
    { name: 'Informations', filter: false, columns: [{ label: 'Paramètre' }, { label: 'Valeur' }], rows: [['x', 'y']] }]),
  '7b743a0e6f6bd52a59cb7686b927061c424d14d1bb0fab8e161ef801c74d6df6');
  assert.equal(await hash([{ name: 'Collaborateurs', columns: [{ label: 'id' }, { label: 'nom' }], rows: [], filter: false, firstColumn: true }]),
    '855bd3fceb2f9eae87b07882be84320c4be7175caca4951171448ca65bb1e6e8');
  assert.equal(await hash([{ name: 'Données <&>', columns: [{ label: 'a' }], rows: [['é"<']] }]),
    'c1dd85dbeb352ebea5b6740eec3de52ac72662433fc665c15322f6a23b73f732');
});
