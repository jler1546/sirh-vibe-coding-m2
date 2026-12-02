// Export Excel des visites médicales, destiné à la médecine du travail.
// Contient uniquement des données d'organisation : aucune donnée de santé, aucun salaire,
// aucune coordonnée personnelle. Les textes sont écrits comme cellules texte (jamais comme formules).
import { daysBetween, isCivilDate } from './adp-rules.js';

export const VISIT_FILTER_LABELS = {
  toOrganize: 'À organiser (retards, 90 jours et sans visite)',
  upcoming: 'À planifier dans les 90 jours',
  overdue: 'En retard',
  missing: 'Sans visite ou échéance à renseigner',
  all: 'Tous les salariés',
};

const STATUS = {
  overdue: { label: 'En retard', fill: 'FBE3E0', color: 'B83A32' },
  none: { label: 'Aucune visite enregistrée', fill: 'EFE8DF', color: '5F5A54' },
  toSet: { label: 'Échéance à renseigner', fill: 'EFE8DF', color: '5F5A54' },
  upcoming: { label: 'À planifier', fill: 'F8EBCF', color: '8A6A12' },
  ok: { label: 'À jour', fill: 'E3F0E6', color: '2E6B3F' },
};
const ORDER = ['overdue', 'none', 'toSet', 'upcoming', 'ok'];
const TYPE_LABELS = { embauche: 'Embauche', 'périodique': 'Périodique', reprise: 'Reprise', 'pre-reprise': 'Pré-reprise',
  'mi-carriere': 'Mi-carrière', demande: 'À la demande', aptitude: 'Examen d’aptitude', intermediaire: 'Intermédiaire' };
const VIP = 'Visite d’information et de prévention (embauche)';
const NA = 'Non renseigné';

const GROUPS = [
  { label: 'Salarié', fill: '36579A', columns: [['Matricule'], ['Nom'], ['Prénom'], ['Sexe'], ['Date de naissance', 'date']] },
  { label: 'Poste', fill: '4A6BAE', columns: [['Intitulé de poste'], ['Service'], ['Direction'], ['Catégorie professionnelle'], ['Manager']] },
  { label: 'Lieu de travail', fill: '5B7A8F', columns: [['Établissement'], ['Adresse professionnelle'], ['Code postal'], ['Ville']] },
  { label: 'Contrat', fill: '7A6A9E', columns: [['Type de contrat'], ['Date d’embauche', 'date'], ['Temps de travail']] },
  { label: 'Contact pour la convocation', fill: '8A6A3A', columns: [['E-mail professionnel'], ['Téléphone professionnel']] },
  { label: 'Suivi médical', fill: 'B84E30', columns: [['Visite à organiser'], ['Type de la dernière visite'], ['Date de la dernière visite', 'date'], ['Prochaine échéance', 'date'], ['Jours restants', 'number'], ['Statut']] },
];
const COLUMNS = GROUPS.flatMap(group => group.columns.map(([label, type]) => (type ? { label, type } : { label })));
const MEDICAL_FROM = COLUMNS.length - 6;
const WIDTHS = [11, 15, 13, 8, 12, 30, 30, 40, 18, 20, 24, 24, 10, 14, 11, 12, 11, 32, 15, 46, 14, 13, 13, 10, 24];

const text = value => (value == null || String(value).trim() === '' ? NA : String(value));
const date = value => (isCivilDate(value) ? value : '');
const frDate = iso => iso.split('-').reverse().join('/');

// Statut détaillé : le statut « missing » de listVisits couvre deux cas distincts.
export function exportStatus(visit) {
  if (visit.status === 'missing') return visit.date ? 'toSet' : 'none';
  return visit.status;
}

function workTime(person) {
  if (person.quotite_activite) return person.quotite_activite;
  const rate = Number(person.taux_temps_travail);
  if (Number.isFinite(rate) && rate > 0) return `${Math.round(rate * 100)} %`;
  return person.regime_temps_travail || NA;
}

/**
 * Prépare les lignes de la feuille « Visites » (une par salarié, triées).
 * @param {object[]} visits lignes de listVisits()
 * @param {object[]} people salariés du périmètre (fiches complètes)
 * @param {object[]} everyone tout le référentiel (pour le nom du manager)
 */
export function visitExportRows(visits, people, everyone, { services = {}, directions = {}, today }) {
  const byId = new Map(everyone.map(person => [person.id, person]));
  const scoped = new Map(people.map(person => [person.id, person]));
  return visits.map(visit => {
    const person = scoped.get(visit.empId) || byId.get(visit.empId) || {};
    const key = exportStatus(visit);
    const manager = byId.get(person.id_manager);
    const days = key === 'none' ? (isCivilDate(person.date_embauche) ? daysBetween(today, person.date_embauche) : null)
      : key === 'toSet' ? null : visit.days;
    const visitToOrganize = key === 'none' ? VIP : key === 'toSet' ? 'Périodique (échéance à fixer)' : 'Périodique';
    return {
      key, days, person,
      cells: [
        text(person.matricule_paie || person.id), text(person.nom), text(person.prenom), text(person.sexe), date(person.date_naissance),
        text(person.intitule_poste), text(person.libelle_service || services[person.code_service] || person.code_service),
        text(person.libelle_direction || directions[person.code_direction] || person.code_direction),
        text(person.categorie_professionnelle || person.classification), manager ? `${manager.prenom} ${manager.nom}` : NA,
        text(person.libelle_etablissement), text(person.adresse_professionnelle), text(person.code_postal_professionnel), text(person.ville_professionnelle),
        text(person.type_contrat), date(person.date_embauche), workTime(person),
        text(person.email), text(person.telephone_professionnel),
        visitToOrganize, key === 'none' ? 'Aucune' : TYPE_LABELS[visit.type] || NA, date(visit.date), date(visit.nextDate),
        days ?? '', STATUS[key].label,
      ],
    };
  }).sort((a, b) => {
    const group = ORDER.indexOf(a.key) - ORDER.indexOf(b.key);
    if (group) return group;
    // Aucune visite : embauche la plus ancienne d'abord ; échéance à fixer : dernière visite la plus ancienne ;
    // sinon échéance la plus proche (les plus gros retards en tête).
    const within = a.key === 'none' ? String(a.person.date_embauche || '9999').localeCompare(String(b.person.date_embauche || '9999'))
      : a.key === 'toSet' ? String(a.cells[21]).localeCompare(String(b.cells[21]))
      : (a.days ?? Infinity) - (b.days ?? Infinity);
    return within || String(a.cells[1]).localeCompare(String(b.cells[1]), 'fr') || String(a.cells[2]).localeCompare(String(b.cells[2]), 'fr');
  });
}

function countsBy(rows, label) {
  const table = new Map();
  for (const row of rows) {
    const name = row.cells[label];
    if (!table.has(name)) table.set(name, Object.fromEntries(ORDER.map(key => [key, 0])));
    table.get(name)[row.key]++;
  }
  return [...table.entries()].sort(([nameA, a], [nameB, b]) => (b.overdue + b.none + b.toSet) - (a.overdue + a.none + a.toSet)
    || b.upcoming - a.upcoming || nameA.localeCompare(nameB, 'fr'))
    .map(([name, counts]) => [name, ...ORDER.map(key => counts[key]), ORDER.reduce((sum, key) => sum + counts[key], 0)]);
}

/**
 * Construit les trois feuilles du classeur (pour buildXlsx).
 * @returns {{sheets: object[], filename: string, count: number}}
 */
export function buildVisitWorkbook({ visits, people, everyone, services, directions, filter, search = '', today, author = 'Ressources humaines (RH_ADMIN)' }) {
  const all = visitExportRows(visits.all, people, everyone, { services, directions, today });
  const selectedIds = new Set(visits.selected.map(visit => visit.empId));
  const rows = all.filter(row => selectedIds.has(row.person.id));
  const statusIndex = COLUMNS.length - 1, daysIndex = COLUMNS.length - 2;
  const filterLabel = VISIT_FILTER_LABELS[filter] || filter;
  const withoutVisit = rows.filter(row => row.key === 'none').length;
  const visitsSheet = {
    name: 'Visites',
    title: 'Synapse 360 — Visites médicales à organiser',
    subtitle: `Extraction du ${frDate(today)} · Filtre : ${filterLabel} · ${rows.length} salarié${rows.length > 1 ? 's' : ''} · Document confidentiel — usage limité au suivi de santé au travail`,
    groups: GROUPS.map(group => ({ label: group.label, span: group.columns.length, fill: group.fill })),
    headerFill: 'F2EBE2', freezeColumns: 3, print: true, widths: WIDTHS,
    columns: COLUMNS,
    rows: rows.map(row => row.cells),
    cellStyle: (index, column) => {
      if (column < MEDICAL_FROM) return null;
      const status = STATUS[rows[index].key];
      return { fill: status.fill, ...(column === statusIndex || column === daysIndex ? { bold: true, color: status.color } : {}) };
    },
  };
  const statusColumns = [{ label: 'Statut' }, { label: 'Salariés', type: 'number' }];
  const counts = Object.fromEntries(ORDER.map(key => [key, all.filter(row => row.key === key).length]));
  const breakdownColumns = first => [{ label: first }, ...ORDER.map(key => ({ label: STATUS[key].label, type: 'number' })), { label: 'Total', type: 'number' }];
  const breakdownStyle = (_, column, row) => (column >= 1 && column <= ORDER.length && row[column]
    ? { fill: STATUS[ORDER[column - 1]].fill, color: STATUS[ORDER[column - 1]].color, bold: true }
    : column === ORDER.length + 1 ? { bold: true } : null);
  const summarySheet = {
    name: 'Synthèse',
    title: 'Synthèse du suivi médical',
    subtitle: `Tous les salariés du périmètre au ${frDate(today)} (${all.length}), quel que soit le filtre de l’export`,
    widths: [40, 14, 16, 16, 14, 12, 10], print: true,
    sections: [
      { title: 'Par statut', columns: statusColumns,
        rows: [...ORDER.map(key => [STATUS[key].label, counts[key]]), ['Total', all.length]],
        cellStyle: (index) => (index < ORDER.length ? { fill: STATUS[ORDER[index]].fill, color: STATUS[ORDER[index]].color, bold: true } : { bold: true }) },
      { title: 'Par établissement', columns: breakdownColumns('Établissement'), rows: countsBy(all, 10), cellStyle: breakdownStyle },
      { title: 'Par service', columns: breakdownColumns('Service'), rows: countsBy(all, 6), cellStyle: breakdownStyle },
    ],
  };
  const infoSheet = {
    name: 'Informations',
    title: 'Informations sur l’extraction',
    filter: false, widths: [32, 100], print: true, headerFill: 'F2EBE2',
    columns: [{ label: 'Paramètre' }, { label: 'Valeur' }],
    rows: [
      ['Exporté le', frDate(today)],
      ['Exporté par', author],
      ['Filtre appliqué', filterLabel],
      ['Recherche', search.trim() || '(aucune)'],
      ['Lignes exportées', String(rows.length)],
      ['Dont salariés sans visite', String(withoutVisit)],
      ['Visite périodique', 'Prochaine échéance = dernière visite + 5 ans.'],
      ['À planifier', 'Échéance dans les 90 prochains jours.'],
      ['En retard', 'Échéance dépassée.'],
      ['Aucune visite enregistrée', 'Aucune visite passée dans le dossier : visite d’information et de prévention à organiser. « Jours restants » = jours écoulés depuis l’embauche (négatif).'],
      ['Échéance à renseigner', 'Dernière visite d’embauche ou de reprise connue, sans prochaine échéance saisie.'],
      ['Confidentialité', 'Document confidentiel — usage limité à l’organisation du suivi de santé au travail.'],
      ['Données exclues', 'Aucune donnée de santé (aptitude, restrictions, pathologie, RQTH), ni salaire, ni coordonnées personnelles.'],
      ['À compléter par l’employeur', 'Risques du poste et type de suivi (SI / SIA / SIR) : absents du référentiel.'],
    ],
    cellStyle: (_, column) => (column === 0 ? { bold: true } : { wrap: true }),
  };
  return { sheets: [visitsSheet, summarySheet, infoSheet], filename: `Synapse360-visites-medicales-${today}.xlsx`, count: rows.length };
}
