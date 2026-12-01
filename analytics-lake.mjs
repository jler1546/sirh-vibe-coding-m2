// Analyses Synapse : datalake du SIRH (lecture seule) et moteur d'analyse croisée.
// - Les sources du SIRH sont lues telles quelles et exposées comme des tables documentées (dictionnaire).
// - Une analyse est un « plan » JSON (dimensions, mesures, filtres, période, vue) validé avant exécution.
// - Le résultat est toujours agrégé : aucun nom ni identifiant, et tout groupe de moins de 5 personnes est masqué.
// Les formules d'indicateurs existantes (hr-rates.js) sont réutilisées.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { runtimeDirectory } from './core-data.mjs';
import { computeAbsenteeism, computeTurnover } from './hr-rates.js';
import { analyticsSex, isAnalyticsProvider, civilToday, isCivilDate } from './adp-rules.js';
import { isExcludedFromIndicators } from './staff-policy.mjs';

export const MIN_GROUP = 5;
export const MAX_GROUPS = 600;
const CACHE_MS = 3 * 60 * 1000;
const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const monthLabel = key => `${MONTHS[Number(key.slice(5, 7)) - 1]} ${key.slice(0, 4)}`;
const exitOf = p => isCivilDate(p.date_sortie) ? p.date_sortie : isCivilDate(p.date_fin_contrat) ? p.date_fin_contrat : null;
const presentOn = (p, date) => isCivilDate(p.date_embauche) && p.date_embauche <= date && !(exitOf(p) && exitOf(p) < date);
const yearsBetween = (from, to) => isCivilDate(from) ? (Date.parse(to) - Date.parse(from)) / (365.25 * 86400000) : null;
const median = values => { const list = values.filter(Number.isFinite).sort((a, b) => a - b); if (!list.length) return null; const mid = Math.floor(list.length / 2); return list.length % 2 ? list[mid] : (list[mid - 1] + list[mid]) / 2; };
const round = (value, digits = 1) => value == null || !Number.isFinite(value) ? null : Math.round(value * 10 ** digits) / 10 ** digits;
const readJson = async (file, fallback) => { try { return JSON.parse(await readFile(file, 'utf8')); } catch { return fallback; } };

// ---- Dictionnaire des tables (ce que l'agent voit : jamais de données) ----
export const TABLES = Object.freeze({
  collaborateurs: { label: 'Collaborateurs', source: 'Référentiel collaborateurs', sensitivity: 'personnelle', description: 'Une ligne par fiche (actuels et anciens) : organisation, contrat, classification, sexe, âge, ancienneté, salaire.' },
  absences: { label: 'Arrêts et absences', source: 'Temps & activités', sensitivity: 'santé', description: 'Arrêts maladie, accidents du travail et absences injustifiées : dates et durée. Le motif médical n’est jamais exposé.' },
  conges: { label: 'Congés', source: 'Temps & activités', sensitivity: 'personnelle', description: 'Demandes de congés, RTT et télétravail : type, dates, nombre de jours, statut.' },
  entretiens: { label: 'Entretiens', source: 'Entretiens & performance', sensitivity: 'personnelle', description: 'Entretiens annuels et professionnels : année, date prévue, statut (brouillon, en cours, soumis, signé).' },
  objectifs: { label: 'Objectifs', source: 'Entretiens & performance', sensitivity: 'personnelle', description: 'Objectifs fixés en entretien : poids, échéance, statut de suivi.' },
  competences: { label: 'Compétences évaluées', source: 'Entretiens & performance', sensitivity: 'personnelle', description: 'Compétences notées en entretien (note de 1 à 4).' },
  visites: { label: 'Visites médicales', source: 'Administration du personnel', sensitivity: 'santé', description: 'Date et type de la dernière visite, prochaine échéance. Aucun avis médical.' },
  documents: { label: 'Documents', source: 'GED', sensitivity: 'personnelle', description: 'Métadonnées des documents déposés (catégorie, date, origine). Jamais le contenu.' },
  arrivees: { label: 'Parcours d’arrivée', source: 'Collaborateurs', sensitivity: 'publique', description: 'Étapes cochées du parcours d’intégration des nouveaux arrivants.' },
  imports: { label: 'Imports', source: 'Administration', sensitivity: 'publique', description: 'Historique des imports de fichiers : date, type, lignes créées et rejetées.' },
  journal: { label: 'Journal des modifications', source: 'Administration', sensitivity: 'publique', description: 'Modifications enregistrées : module, type, date (hors effacements RGPD).' },
});

// ---- Dimensions (axes de regroupement) ----
const ageBand = age => age == null ? 'Non renseigné' : age < 30 ? 'Moins de 30 ans' : age < 40 ? '30 à 39 ans' : age < 50 ? '40 à 49 ans' : '50 ans et plus';
const seniorityBand = years => years == null ? 'Non renseigné' : years < 2 ? 'Moins de 2 ans' : years < 5 ? '2 à 5 ans' : years < 10 ? '5 à 10 ans' : '10 ans et plus';
export const DIMENSIONS = Object.freeze({
  direction: { label: 'Direction', kind: 'person' },
  service: { label: 'Service', kind: 'person' },
  equipe_manager: { label: 'Équipe de manager', kind: 'person', note: 'Équipes numérotées : le nom du manager n’apparaît jamais.' },
  etablissement: { label: 'Établissement', kind: 'person' },
  structure: { label: 'Structure juridique', kind: 'person' },
  contrat: { label: 'Type de contrat', kind: 'person' },
  classification: { label: 'Classification', kind: 'person' },
  sexe: { label: 'Sexe', kind: 'person' },
  tranche_age: { label: 'Tranche d’âge', kind: 'person', order: ['Moins de 30 ans', '30 à 39 ans', '40 à 49 ans', '50 ans et plus', 'Non renseigné'] },
  tranche_anciennete: { label: 'Ancienneté', kind: 'person', order: ['Moins de 2 ans', '2 à 5 ans', '5 à 10 ans', '10 ans et plus', 'Non renseigné'] },
  entretien_annuel: { label: 'Dernier entretien annuel', kind: 'person', order: ['Signé', 'Non signé', 'Aucun'] },
  absence_longue: { label: 'Arrêt de plus de 10 jours (12 mois)', kind: 'person', order: ['Oui', 'Non'] },
  depart: { label: 'Départ dans l’année', kind: 'person', order: ['Parti', 'Présent'] },
  visite: { label: 'Visite médicale', kind: 'person', order: ['À jour', 'En retard', 'Aucune'] },
  mois: { label: 'Mois', kind: 'month' },
  competence: { label: 'Compétence', kind: 'competence', note: 'Les compétences les plus évaluées.' },
});

// ---- Mesures ----
const pct = (part, total) => total ? part / total * 100 : null;
// Règle des 5 personnes appliquée aussi aux personnes qui ont réellement une valeur (notes, salaires, entretiens…).
const enough = list => new Set(list.map(item => item.id ?? item)).size >= MIN_GROUP;
const inRange = (date, start, end) => isCivilDate(date) && date >= start && date <= end;
export const MEASURES = Object.freeze({
  effectif: { label: 'Effectif', unit: 'pers.', tables: ['collaborateurs'], compute: c => c.people.filter(p => presentOn(p, c.end)).length },
  taux_absenteisme: { label: 'Taux d’absentéisme', unit: '%', tables: ['absences', 'collaborateurs'], compute: c => round(computeAbsenteeism(c.people, c.lake.absences.filter(a => c.ids.has(a.id)), c.start, c.end).rate, 1) },
  jours_absence: { label: 'Jours d’arrêt', unit: 'j', tables: ['absences'], compute: c => round(computeAbsenteeism(c.people, c.lake.absences.filter(a => c.ids.has(a.id)), c.start, c.end).absent, 0) },
  turnover: { label: 'Turnover', unit: '%', tables: ['collaborateurs'], compute: c => round(computeTurnover(c.people, c.start, c.end).turnover, 1) },
  departs: { label: 'Départs', unit: 'pers.', tables: ['collaborateurs'], compute: c => c.people.filter(p => inRange(exitOf(p), c.start, c.end) && exitOf(p) < c.end).length },
  entretiens_non_signes: { label: 'Entretiens non signés', unit: '', tables: ['entretiens'], compute: c => c.lake.entretiens.filter(e => c.ids.has(e.id) && inRange(e.date, c.start, c.end) && e.statut !== 'Signé').length },
  part_entretiens_non_signes: { label: 'Part d’entretiens non signés', unit: '%', tables: ['entretiens'], compute: c => { const list = c.lake.entretiens.filter(e => c.ids.has(e.id) && inRange(e.date, c.start, c.end)); return enough(list) ? round(pct(list.filter(e => e.statut !== 'Signé').length, list.length), 1) : null; } },
  objectifs_atteints: { label: 'Objectifs atteints', unit: '%', tables: ['objectifs'], compute: c => { const list = c.lake.objectifs.filter(o => c.ids.has(o.id) && ['Atteint', 'Non atteint'].includes(o.statut)); return enough(list) ? round(pct(list.filter(o => o.statut === 'Atteint').length, list.length), 1) : null; } },
  note_competences: { label: 'Note moyenne des compétences', unit: '/4', tables: ['competences'], compute: c => { const list = c.lake.competences.filter(s => c.ids.has(s.id) && (!c.competence || s.competence === c.competence) && Number.isFinite(s.note)); return enough(list) ? round(list.reduce((sum, s) => sum + s.note, 0) / list.length, 2) : null; } },
  salaire_median: { label: 'Salaire brut mensuel médian', unit: '€', sensitive: 'salariale', tables: ['collaborateurs'], compute: c => { const staff = c.people.filter(p => presentOn(p, c.end) && !isAnalyticsProvider(p) && Number(p.salaire_brut_mensuel) > 0); return staff.length >= MIN_GROUP ? round(median(staff.map(p => Number(p.salaire_brut_mensuel))), 0) : null; } },
  ecart_salarial_fh: { label: 'Écart salarial femmes-hommes', unit: '%', sensitive: 'salariale', tables: ['collaborateurs'], note: 'Écart des salaires médians, rapporté au salaire médian des hommes ; masqué si l’un des deux groupes compte moins de 5 personnes.',
    compute: c => { const staff = c.people.filter(p => presentOn(p, c.end) && !isAnalyticsProvider(p)); const paid = staff.filter(p => Number(p.salaire_brut_mensuel) > 0), men = paid.filter(p => analyticsSex(p) === 'homme'), women = paid.filter(p => analyticsSex(p) === 'femme');
      if (men.length < MIN_GROUP || women.length < MIN_GROUP) return null; const m = median(men.map(p => Number(p.salaire_brut_mensuel))), w = median(women.map(p => Number(p.salaire_brut_mensuel))); return m ? round((m - w) / m * 100, 1) : null; } },
  visites_en_retard: { label: 'Visites médicales en retard', unit: 'pers.', sensitive: 'santé', tables: ['visites'], compute: c => c.people.filter(p => presentOn(p, c.end) && c.lake.visitOf.get(p.id) === 'En retard').length },
  documents_deposes: { label: 'Documents déposés', unit: '', tables: ['documents'], compute: c => c.lake.documents.filter(d => c.ids.has(d.id) && inRange(d.date, c.start, c.end)).length },
  jours_conges: { label: 'Jours de congés posés', unit: 'j', tables: ['conges'], compute: c => round(c.lake.conges.filter(l => c.ids.has(l.id) && inRange(l.start, c.start, c.end)).reduce((s, l) => s + (Number(l.days) || 0), 0), 1) },
  personnes: { label: 'Personnes', unit: 'pers.', tables: ['collaborateurs'], compute: c => c.people.length },
});

export const VIEWS = ['heatmap', 'bar', 'line', 'bubble', 'sankey', 'treemap', 'radar', 'sites', 'table'];

// ---- Chargement du datalake ----
let cache = null;
export function clearLakeCache() { cache = null; }

/** Construit (ou relit en cache) le datalake à partir du référentiel et des sources du SIRH. */
export async function loadLake(data, today = civilToday()) {
  if (cache && cache.data === data && Date.now() - cache.at < CACHE_MS) return cache.lake;
  const people = (data.collaborateurs || []).filter(p => !isExcludedFromIndicators(p));
  const ids = new Set(people.map(p => String(p.id)));
  const sources = {};
  const [absences, leave, store, visits, ged, onboarding, imports] = await Promise.all([
    import('./hr-history.mjs').then(m => m.readHrHistory('absences', ids, today)).then(r => r.items).catch(() => []),
    import('./leave-store.mjs').then(m => m.loadRequests()).catch(() => []),
    import('./entretiens-store.mjs').then(m => m.loadStore()).catch(() => ({})),
    import('./adp-medical.mjs').then(m => m.listVisits(people, today)).catch(() => []),
    import('./ged-api.mjs').then(ged => ged.readGedMetadata()).catch(() => ({ documents: [] })),
    readJson(path.resolve(runtimeDirectory, 'parcours-arrivee.json'), {}),
    readJson(path.resolve(runtimeDirectory, 'import-history.json'), []),
  ]);
  const byInterview = new Map((store.entretiens || []).map(e => [e.id, e]));
  const entretiens = (store.entretiens || []).filter(e => ids.has(String(e.collaborateur_id)))
    .map(e => ({ id: String(e.collaborateur_id), type: e.type, annee: e.annee, statut: e.statut, date: e.date_prevue || e.date_entretien }));
  const linked = list => (list || []).map(row => ({ row, interview: byInterview.get(row.entretien_id) })).filter(({ interview }) => interview && ids.has(String(interview.collaborateur_id)));
  const objectifs = linked(store.objectifs).map(({ row, interview }) => ({ id: String(interview.collaborateur_id), statut: row.statut_suivi, poids: row.poids, date: row.echeance }));
  const competences = linked(store.competences).map(({ row, interview }) => ({ id: String(interview.collaborateur_id), competence: row.competence, note: Number(row.note), date: interview.date_prevue }));
  const leaveRows = Array.isArray(leave) ? leave : leave?.requests || [];
  const conges = leaveRows.filter(r => r.leave_type !== 'MALADIE' && ids.has(String(r.employee_id)) && !/refus|annul/i.test(r.status || ''))
    .map(r => ({ id: String(r.employee_id), type: r.leave_type, start: r.start_date, end: r.end_date, days: r.days }));
  const documents = (ged.documents || []).filter(d => ids.has(String(d.collaborateurId))).map(d => ({ id: String(d.collaborateurId), category: d.category, date: d.dateDepot }));
  const visitOf = new Map(visits.map(v => [String(v.empId), v.status === 'overdue' ? 'En retard' : v.status === 'missing' ? 'Aucune' : 'À jour']));
  Object.assign(sources, { collaborateurs: people.length, absences: absences.length, conges: conges.length, entretiens: entretiens.length, objectifs: objectifs.length,
    competences: competences.length, visites: visits.length, documents: documents.length, arrivees: Object.keys(onboarding || {}).length, imports: (imports || []).length });
  try { const { readJournal } = await import('./audit-log.mjs'); sources.journal = (await readJournal()).filter(e => e.type !== 'gdpr-erase').length; } catch { sources.journal = 0; }

  // Attributs calculés par personne (servent de dimensions ; jamais renvoyés tels quels).
  const label = (code, dict, fallback) => dict?.[code] ? (typeof dict[code] === 'string' ? dict[code] : dict[code].label) : fallback || code || 'Non renseigné';
  const yearAgo = new Date(Date.parse(today) - 365 * 86400000).toISOString().slice(0, 10);
  const managers = [...new Set(people.map(p => String(p.id_manager || '')).filter(id => id && ids.has(id)))].sort((a, b) => a.localeCompare(b, 'fr', { numeric: true }));
  const teamNumber = new Map(managers.map((id, index) => [id, index + 1]));
  const byId = new Map(people.map(p => [String(p.id), p]));
  const longStops = new Set(absences.filter(a => a.end >= yearAgo && (Date.parse(a.end) - Date.parse(a.start)) / 86400000 + 1 > 10).map(a => a.id));
  const year = Number(today.slice(0, 4));
  const lastAnnual = new Map();
  for (const e of entretiens.filter(e => e.type === 'Annuel').sort((a, b) => a.annee - b.annee)) lastAnnual.set(e.id, e);
  const attributes = new Map(people.map(p => {
    const id = String(p.id), manager = byId.get(String(p.id_manager || '')), annual = lastAnnual.get(id);
    const service = label(p.code_service, data.services, p.libelle_service);
    return [id, {
      direction: label(p.code_direction, data.directions, p.libelle_direction), service,
      equipe_manager: manager ? `Équipe ${teamNumber.get(String(manager.id))} · ${label(manager.code_service, data.services, manager.libelle_service)}` : 'Sans manager',
      etablissement: label(p.code_etablissement, data.etablissements, p.libelle_etablissement),
      structure: label(p.code_entite_juridique, data.entitesJuridiques, p.entite_juridique),
      contrat: p.type_contrat || 'Non renseigné', classification: p.categorie_professionnelle || p.classification || 'Non renseigné',
      sexe: { femme: 'Femme', homme: 'Homme' }[analyticsSex(p)] || 'Non renseigné',
      tranche_age: ageBand(yearsBetween(p.date_naissance, today)), tranche_anciennete: seniorityBand(yearsBetween(p.date_embauche, exitOf(p) && exitOf(p) < today ? exitOf(p) : today)),
      entretien_annuel: !annual || annual.annee < year - 1 ? 'Aucun' : annual.statut === 'Signé' ? 'Signé' : 'Non signé',
      absence_longue: longStops.has(id) ? 'Oui' : 'Non',
      depart: inRange(exitOf(p), yearAgo, today) ? 'Parti' : 'Présent',
      visite: visitOf.get(id) || 'Aucune',
    }];
  }));
  const topCompetences = [...competences.reduce((map, s) => map.set(s.competence, (map.get(s.competence) || 0) + 1), new Map())]
    .sort((a, b) => b[1] - a[1]).slice(0, 8).map(([name]) => name);
  const lake = { people, attributes, absences, conges, entretiens, objectifs, competences, documents, visitOf, topCompetences, sources, today, updatedAt: new Date().toISOString() };
  cache = { data, at: Date.now(), lake };
  return lake;
}

/** Dictionnaire public (tables, dimensions, mesures, vues) : c'est tout ce que l'agent reçoit pour bâtir un plan. */
export function dictionary(lake = null) {
  return {
    tables: Object.entries(TABLES).map(([id, t]) => ({ id, ...t, rows: lake?.sources?.[id] ?? null })),
    dimensions: Object.entries(DIMENSIONS).map(([id, d]) => ({ id, label: d.label, kind: d.kind, ...(d.note ? { note: d.note } : {}) })),
    measures: Object.entries(MEASURES).map(([id, m]) => ({ id, label: m.label, unit: m.unit, tables: m.tables, ...(m.sensitive ? { sensitive: m.sensitive } : {}), ...(m.note ? { note: m.note } : {}) })),
    views: VIEWS,
    rules: [`Tout groupe de moins de ${MIN_GROUP} personnes est masqué.`, 'Les résultats sont agrégés : aucun nom ni identifiant.', 'Lecture seule.'],
  };
}

// ---- Validation d'un plan (venant de l'agent ou d'un clic sur le graphique) ----
const isMonth = value => /^\d{4}-\d{2}$/.test(value);
export function validatePlan(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { error: 'Plan d’analyse illisible.' };
  const allowed = new Set(['title', 'dims', 'measures', 'filters', 'period', 'view', 'question']);
  const unknownKey = Object.keys(input).find(key => !allowed.has(key));
  if (unknownKey) return { error: `Élément de plan non autorisé : ${unknownKey}.` };
  const dims = Array.isArray(input.dims) ? input.dims : [];
  const measures = Array.isArray(input.measures) ? input.measures : [];
  if (dims.length > 3) return { error: 'Trois axes au plus.' };
  for (const dim of dims) if (!DIMENSIONS[dim]) return { error: `Axe inconnu : ${dim}.` };
  if (new Set(dims).size !== dims.length) return { error: 'Axe répété.' };
  if (dims.filter(d => DIMENSIONS[d].kind !== 'person').length > 1) return { error: 'Un seul axe de temps ou de compétence à la fois.' };
  if (dims.length === 3 && dims.some(d => DIMENSIONS[d].kind !== 'person')) return { error: 'Trois axes : seulement des attributs de personnes (vue flux).' };
  if (!measures.length || measures.length > 3) return { error: 'Choisissez de 1 à 3 mesures.' };
  for (const measure of measures) if (!MEASURES[measure]) return { error: `Mesure inconnue : ${measure}.` };
  if (dims.includes('competence') && measures.some(m => m !== 'note_competences')) return { error: 'L’axe Compétence ne se croise qu’avec la note des compétences.' };
  const filters = [];
  for (const filter of Array.isArray(input.filters) ? input.filters : []) {
    if (!filter || !DIMENSIONS[filter.dim] || DIMENSIONS[filter.dim].kind !== 'person') return { error: 'Filtre non autorisé.' };
    const values = (Array.isArray(filter.values) ? filter.values : []).map(v => String(v).slice(0, 120)).slice(0, 30);
    if (!values.length) return { error: 'Filtre vide.' };
    filters.push({ dim: filter.dim, values });
  }
  const period = input.period || {};
  let end = isMonth(period.end) ? period.end : null, start = isMonth(period.start) ? period.start : null;
  const months = Number(period.months);
  if (period.months !== undefined && (!Number.isInteger(months) || months < 1 || months > 36)) return { error: 'Période de 1 à 36 mois.' };
  if (start && end && start > end) return { error: 'Période inversée.' };
  const view = VIEWS.includes(input.view) ? input.view : null;
  return { plan: { title: String(input.title || '').slice(0, 140), dims, measures, filters, period: { start, end, months: start ? null : months || 12 }, view } };
}

// ---- Exécution ----
const monthEnd = key => { const [y, m] = key.split('-').map(Number); return new Date(Date.UTC(y, m, 0, 12)).toISOString().slice(0, 10); };
function periodOf(plan, today) {
  const endMonth = plan.period.end || today.slice(0, 7);
  let startMonth = plan.period.start;
  if (!startMonth) { const d = new Date(Date.UTC(Number(endMonth.slice(0, 4)), Number(endMonth.slice(5, 7)) - plan.period.months, 1)); startMonth = d.toISOString().slice(0, 7); }
  const months = [];
  for (let key = startMonth; key <= endMonth;) { months.push(key); const [y, m] = key.split('-').map(Number); key = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`; }
  const end = monthEnd(endMonth) > today ? today : monthEnd(endMonth);
  return { start: `${startMonth}-01`, end, months };
}
const pearson = pairs => {
  const list = pairs.filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y));
  if (list.length < 4) return null;
  const mx = list.reduce((s, [x]) => s + x, 0) / list.length, my = list.reduce((s, [, y]) => s + y, 0) / list.length;
  const cov = list.reduce((s, [x, y]) => s + (x - mx) * (y - my), 0), vx = list.reduce((s, [x]) => s + (x - mx) ** 2, 0), vy = list.reduce((s, [, y]) => s + (y - my) ** 2, 0);
  return vx && vy ? round(cov / Math.sqrt(vx * vy), 2) : null;
};

/** Exécute un plan validé. Renvoie uniquement des agrégats ; groupes de moins de 5 personnes masqués. */
export function runPlan(lake, plan) {
  const { start, end, months } = periodOf(plan, lake.today);
  const attr = p => lake.attributes.get(String(p.id));
  // Population : fiches présentes à un moment de la période (les départs de la période comptent).
  let population = lake.people.filter(p => isCivilDate(p.date_embauche) && p.date_embauche <= end && !(exitOf(p) && exitOf(p) < start));
  for (const filter of plan.filters) population = population.filter(p => filter.values.includes(attr(p)[filter.dim]));
  const axis = dim => {
    const spec = DIMENSIONS[dim];
    if (spec.kind === 'month') return months.map(key => ({ key, label: monthLabel(key) }));
    if (spec.kind === 'competence') return lake.topCompetences.map(name => ({ key: name, label: name }));
    const values = [...new Set(population.map(p => attr(p)[dim]))];
    const order = spec.order || [];
    return values.sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99) || a.localeCompare(b, 'fr', { numeric: true })).map(v => ({ key: v, label: v }));
  };
  const axes = plan.dims.map(axis);
  const combos = axes.reduce((acc, values, i) => acc.flatMap(prefix => values.map(v => [...prefix, { dim: plan.dims[i], ...v }])), [[]]);
  if (combos.length > MAX_GROUPS) return { error: `Trop de groupes à croiser (${combos.length}). Ajoutez un filtre ou retirez un axe.` };
  const rows = [];
  for (const combo of combos) {
    let people = population, cellStart = start, cellEnd = end, competence = null;
    for (const part of combo) {
      const kind = DIMENSIONS[part.dim].kind;
      if (kind === 'person') people = people.filter(p => attr(p)[part.dim] === part.key);
      else if (kind === 'month') { cellStart = `${part.key}-01`; cellEnd = monthEnd(part.key) > lake.today ? lake.today : monthEnd(part.key); }
      else competence = part.key;
    }
    if (!people.length && combo.every(part => DIMENSIONS[part.dim].kind === 'person')) continue;
    const masked = people.length < MIN_GROUP;
    const ctx = { people, ids: new Set(people.map(p => String(p.id))), start: cellStart, end: cellEnd, lake, competence };
    const values = Object.fromEntries(plan.measures.map(m => [m, masked ? null : MEASURES[m].compute(ctx)]));
    rows.push({ keys: Object.fromEntries(combo.map(part => [part.dim, part.label])), values, masked, size: masked ? null : people.length });
  }
  // Indicateurs clés : valeur globale de chaque mesure, extrêmes et corrélation entre les deux premières mesures.
  const globalCtx = { people: population, ids: new Set(population.map(p => String(p.id))), start, end, lake, competence: null };
  const kpis = plan.measures.map(m => ({ id: m, label: MEASURES[m].label, unit: MEASURES[m].unit, value: population.length < MIN_GROUP ? null : MEASURES[m].compute(globalCtx) }));
  const first = plan.measures[0], visible = rows.filter(r => !r.masked && r.values[first] != null);
  const top = visible.length ? visible.reduce((a, b) => b.values[first] > a.values[first] ? b : a) : null;
  const correlation = plan.measures.length >= 2 ? pearson(visible.map(r => [r.values[plan.measures[0]], r.values[plan.measures[1]]])) : null;
  const tables = [...new Set(plan.measures.flatMap(m => MEASURES[m].tables).concat(plan.dims.includes('competence') ? ['competences'] : []))];
  return {
    plan, period: { start, end }, dims: plan.dims.map(d => ({ id: d, label: DIMENSIONS[d].label })),
    measures: plan.measures.map(m => ({ id: m, label: MEASURES[m].label, unit: MEASURES[m].unit, ...(MEASURES[m].sensitive ? { sensitive: MEASURES[m].sensitive } : {}) })),
    rows, kpis, top: top ? { keys: top.keys, value: top.values[first], measure: first } : null, correlation,
    masked: rows.filter(r => r.masked).length, population: population.length >= MIN_GROUP ? population.length : null,
    tables, views: suggestViews(plan), updatedAt: lake.updatedAt,
  };
}

/** Vues pertinentes pour un résultat (la première est proposée par défaut). */
export function suggestViews(plan) {
  const kinds = plan.dims.map(d => DIMENSIONS[d].kind), personDims = kinds.filter(k => k === 'person').length;
  const views = [];
  if (plan.dims.length === 3 || (plan.dims.length === 2 && personDims === 2 && plan.measures[0] === 'personnes')) views.push('sankey');
  if (plan.dims.length === 2 && personDims < 3) views.push('heatmap');
  if (kinds.includes('competence')) views.push('radar');
  if (kinds.includes('month')) views.push('line');
  if (plan.measures.length >= 2 && plan.dims.length === 1) views.push('bubble');
  if ((plan.dims.includes('direction') || plan.dims.includes('service')) && personDims === plan.dims.length) views.push('treemap');
  if (plan.dims.includes('etablissement')) views.push('sites');
  if (plan.dims.length >= 1 && plan.dims.length <= 2) views.push('bar');
  views.push('table');
  const ordered = plan.view && views.includes(plan.view) ? [plan.view, ...views.filter(v => v !== plan.view)] : views;
  return [...new Set(ordered)];
}

/** Valeurs connues des axes « personnes » (pour la détection des questions nominatives et les filtres). */
export function personAxisValues(lake, dim) {
  return [...new Set(lake.people.map(p => lake.attributes.get(String(p.id))?.[dim]).filter(Boolean))];
}
