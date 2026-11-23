// Agent d'Analyses Synapse : traduit une question en plan d'analyse, puis rédige une lecture courte.
// Deux temps, et l'agent ne voit jamais de données individuelles :
//   1. plan : l'agent reçoit la question et le dictionnaire (tables, axes, mesures) — aucune donnée ;
//   2. lecture : l'agent reçoit les seuls résultats agrégés (groupes de 5 personnes et plus).
// Sans clé d'API (ou en démonstration), un moteur local répond avec des plans préparés.
import { readFile, writeFile, rename, mkdir } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { runtimeDirectory } from './core-data.mjs';
import { dictionary, validatePlan, runPlan, loadLake, DIMENSIONS, MIN_GROUP } from './analytics-lake.mjs';

const MODEL = process.env.SYNAPSE_ANALYSES_MODEL || 'claude-sonnet-5-5';
const normalize = text => String(text || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// Questions proposées (et plans préparés du mode démonstration).
export const SUGGESTIONS = Object.freeze([
  { question: 'Croise l’absentéisme par service et par mois avec les entretiens non signés',
    plan: { title: 'Absentéisme et entretiens non signés, par service et par mois', dims: ['service', 'mois'], measures: ['taux_absenteisme', 'part_entretiens_non_signes'], period: { months: 6 }, view: 'heatmap' } },
  { question: 'Turnover des moins de 2 ans d’ancienneté par manager',
    plan: { title: 'Turnover des moins de 2 ans d’ancienneté, par équipe de manager', dims: ['equipe_manager'], measures: ['turnover', 'effectif', 'departs'], filters: [{ dim: 'tranche_anciennete', values: ['Moins de 2 ans'] }], view: 'bar' } },
  { question: 'Écart salarial femmes-hommes par classification',
    plan: { title: 'Écart salarial femmes-hommes, par classification', dims: ['classification'], measures: ['ecart_salarial_fh', 'salaire_median', 'effectif'], view: 'bubble' } },
  { question: 'Niveau des compétences clés, par direction',
    plan: { title: 'Niveau des compétences clés (note moyenne sur 4), par direction', dims: ['competence', 'direction'], measures: ['note_competences'], view: 'radar' } },
  { question: 'Parcours : entretien annuel, arrêt long et départ dans l’année',
    plan: { title: 'Parcours : entretien annuel → arrêt de plus de 10 jours → départ', dims: ['entretien_annuel', 'absence_longue', 'depart'], measures: ['personnes'], view: 'sankey' } },
]);

// ---- Questions visant une personne : refusées avant tout appel à l'agent ----
const STOP = new Set(['service', 'direction', 'equipe', 'manager', 'salaire', 'analyse', 'absence', 'conges', 'entretien', 'cadre', 'agent', 'femme', 'homme', 'france', 'paris']);
export function personalTarget(question, people) {
  const text = ` ${normalize(question).replace(/[^a-z0-9]+/g, ' ')} `;
  for (const person of people) {
    const first = normalize(person.prenom).trim(), last = normalize(person.nom).trim();
    if (first && last && (text.includes(` ${first} ${last} `) || text.includes(` ${last} ${first} `))) return true;
    if (last.length >= 4 && !STOP.has(last) && text.includes(` ${last} `)) return true;
  }
  // Matricule cité (en dehors des années).
  const ids = new Set(people.map(p => String(p.id)));
  return (normalize(question).match(/\b\d{3,6}\b/g) || []).some(token => ids.has(token) && !/^(19|20)\d{2}$/.test(token));
}

// ---- Mode démonstration : plan déduit de mots-clés ----
const MEASURE_WORDS = [
  [/absenteisme|absences?|arrets?|maladie/, 'taux_absenteisme'], [/turnover|rotation/, 'turnover'], [/departs?|demission/, 'departs'],
  [/ecart|egalite|femmes?.hommes?/, 'ecart_salarial_fh'], [/salaires?|remuneration|paie/, 'salaire_median'],
  [/entretiens?.*(non signe|signe|retard)|non signe/, 'part_entretiens_non_signes'], [/objectifs?/, 'objectifs_atteints'],
  [/competences?/, 'note_competences'], [/visites?/, 'visites_en_retard'], [/conges?|rtt/, 'jours_conges'], [/documents?/, 'documents_deposes'], [/effectifs?|combien/, 'effectif'],
];
const DIM_WORDS = [
  [/par mois|mensuel|evolution|tendance|au fil/, 'mois'], [/par service|services/, 'service'], [/par direction|directions/, 'direction'],
  [/manager|equipes?/, 'equipe_manager'], [/etablissements?|sites?/, 'etablissement'], [/contrats?/, 'contrat'], [/classification|categorie|statut cadre/, 'classification'],
  [/sexe|genre|femmes?|hommes?/, 'sexe'], [/age/, 'tranche_age'], [/anciennete/, 'tranche_anciennete'], [/competences?/, 'competence'],
];
export function demoPlan(question) {
  const text = normalize(question);
  const prepared = SUGGESTIONS.find(s => normalize(s.question) === text.trim());
  if (prepared) return structuredClone(prepared.plan);
  const measures = [...new Set(MEASURE_WORDS.filter(([re]) => re.test(text)).map(([, m]) => m))].slice(0, 3);
  let dims = [...new Set(DIM_WORDS.filter(([re]) => re.test(text)).map(([, d]) => d))];
  if (!measures.length) return null;
  if (measures.includes('note_competences')) { dims = ['competence', ...dims.filter(d => DIMENSIONS[d].kind === 'person')].slice(0, 2); return { title: question, dims, measures: ['note_competences'], view: 'radar' }; }
  dims = dims.filter(d => d !== 'competence');
  if (measures.includes('ecart_salarial_fh')) dims = dims.filter(d => d !== 'sexe');
  const nonPerson = dims.filter(d => DIMENSIONS[d].kind !== 'person');
  dims = [...dims.filter(d => DIMENSIONS[d].kind === 'person').slice(0, nonPerson.length ? 1 : 2), ...nonPerson.slice(0, 1)];
  if (!dims.length) dims = ['service'];
  const filters = /moins de 2 ans/.test(text) ? [{ dim: 'tranche_anciennete', values: ['Moins de 2 ans'] }] : [];
  return { title: question, dims, measures, filters, period: { months: dims.includes('mois') ? 12 : 12 } };
}

// ---- Appel à l'API Claude (côté serveur uniquement) ----
export function claudeClient(apiKey = process.env.SYNAPSE_ANALYSES_API_KEY) {
  if (!apiKey) return null;
  return async ({ system, user, maxTokens = 900 }) => {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model: MODEL, max_tokens: maxTokens, system, messages: [{ role: 'user', content: user }] }),
      signal: AbortSignal.timeout(25_000),
    });
    if (!response.ok) throw new Error(`Agent indisponible (${response.status}).`);
    const body = await response.json();
    return (body.content || []).filter(part => part.type === 'text').map(part => part.text).join('\n');
  };
}

const PLAN_SYSTEM = `Tu traduis une question RH en plan d'analyse JSON pour le SIRH Synapse 360.
Réponds uniquement par un objet JSON : {"title": string, "dims": [axes], "measures": [mesures], "filters": [{"dim": axe, "values": [valeurs]}], "period": {"months": n} ou {"start": "AAAA-MM", "end": "AAAA-MM"}, "view": vue}.
Règles : 0 à 3 axes (un seul axe de temps ou de compétence), 1 à 3 mesures, uniquement les identifiants du dictionnaire.
L'axe "competence" ne se croise qu'avec "note_competences". Trois axes : seulement des attributs de personnes, avec la mesure "personnes" et la vue "sankey".
Si la question ne peut pas être traitée avec le dictionnaire, réponds {"error": "explication courte en français"}.`;
const READ_SYSTEM = `Tu es l'analyste RH de Synapse 360. Tu reçois une question et des résultats agrégés (groupes d'au moins ${MIN_GROUP} personnes).
Écris en français, en 3 à 4 phrases simples : le constat principal, un chiffre clé, une nuance (une corrélation n'est pas une causalité ; petits effectifs).
Termine par une ligne « Question de suite : … » proposant une analyse utile. Ne cite jamais de personne.`;

const parseJson = text => { const match = String(text).match(/\{[\s\S]*\}/); if (!match) return null; try { return JSON.parse(match[0]); } catch { return null; } };
const fmt = (value, unit) => value == null ? '—' : `${String(value).replace('.', ',')}${unit === '%' ? ' %' : unit ? ` ${unit}` : ''}`;

/** Résultats envoyés à l'agent pour la lecture : seulement les agrégats non masqués. */
export function aggregatesForAgent(result) {
  return {
    axes: result.dims.map(d => d.label), mesures: result.measures.map(m => `${m.label}${m.unit ? ` (${m.unit})` : ''}`),
    periode: result.period, indicateurs: result.kpis.map(k => ({ mesure: k.label, valeur: k.value })), correlation: result.correlation,
    groupes: result.rows.filter(r => !r.masked).slice(0, 120).map(r => ({ ...r.keys, ...Object.fromEntries(result.measures.map(m => [m.label, r.values[m.id]])) })),
    groupes_masques: result.masked,
  };
}

/** Lecture locale (mode démonstration ou agent indisponible). */
export function localReading(result) {
  const first = result.measures[0], kpi = result.kpis[0];
  const parts = [];
  if (kpi?.value != null) parts.push(`${first.label} sur l’ensemble : ${fmt(kpi.value, first.unit)}.`);
  if (result.top) parts.push(`Valeur la plus haute : ${fmt(result.top.value, first.unit)} (${Object.values(result.top.keys).join(' · ')}).`);
  if (result.correlation != null) parts.push(`Lien entre « ${result.measures[0].label} » et « ${result.measures[1].label} » : r = ${String(result.correlation).replace('.', ',')}${Math.abs(result.correlation) >= 0.5 ? ' (marqué)' : Math.abs(result.correlation) >= 0.3 ? ' (modéré)' : ' (faible)'} ; une corrélation n’est pas une causalité.`);
  if (result.masked) parts.push(`${result.masked} groupe${result.masked > 1 ? 's' : ''} de moins de ${MIN_GROUP} personnes ${result.masked > 1 ? 'sont masqués' : 'est masqué'}.`);
  const next = result.dims.some(d => d.id === 'mois') ? 'Comparer avec la même période l’an dernier.' : result.dims.some(d => d.id === 'service') ? 'Zoomer sur le service le plus touché, mois par mois.' : 'Croiser avec l’ancienneté.';
  return { text: parts.join(' ') || 'Pas assez de données pour conclure sur cette période.', followUp: next };
}

/**
 * Analyse complète : question (ou plan déjà connu, par exemple après un clic sur le graphique) → résultat agrégé + lecture.
 * `llm` : fonction d'appel à l'agent ({ system, user }) → texte ; absente = mode démonstration.
 */
export async function analyze({ data, question = '', plan = null, llm = null, today }) {
  const text = String(question || '').trim().slice(0, 300);
  if (!text && !plan) return { error: 'Posez une question ou choisissez une suggestion.', code: 400 };
  const lake = await loadLake(data, today);
  if (text && personalTarget(text, lake.people)) return { error: 'Les analyses portent sur des groupes, jamais sur une personne. Reformulez la question à l’échelle d’un service, d’une équipe ou d’une population.', code: 422, refused: true };
  let mode = llm ? 'agent' : 'demo', draft = plan, agentNote = null;
  if (!draft) {
    if (llm) {
      try {
        const answer = parseJson(await llm({ system: PLAN_SYSTEM, user: JSON.stringify({ question: text, dictionnaire: dictionary(lake) }) }));
        if (answer?.error) return { error: String(answer.error).slice(0, 300), code: 422 };
        draft = answer;
      } catch (error) { mode = 'demo'; agentNote = `${error.message} Réponse préparée à la place.`; }
    }
    if (!draft) draft = demoPlan(text);
    if (!draft) return { error: mode === 'demo' ? 'En mode démonstration, seules les questions proposées et leurs variantes simples sont comprises (absentéisme, turnover, salaires, entretiens, compétences…).' : 'Question non comprise.', code: 422 };
  }
  const checked = validatePlan(draft);
  if (checked.error) return { error: `Plan d’analyse refusé : ${checked.error}`, code: 422 };
  const result = runPlan(lake, checked.plan);
  if (result.error) return { error: result.error, code: 422 };
  let reading = localReading(result);
  if (llm && mode === 'agent') {
    try {
      const answer = await llm({ system: READ_SYSTEM, user: JSON.stringify({ question: text || checked.plan.title, resultats: aggregatesForAgent(result) }), maxTokens: 500 });
      const [body, follow] = String(answer).split(/Question de suite\s*:/i);
      reading = { text: body.trim(), followUp: (follow || reading.followUp).trim() };
    } catch { /* lecture locale conservée */ }
  }
  const title = checked.plan.title || text;
  return { ok: true, mode, agentNote, question: text || title, title, result, reading, sources: lake.sources,
    journalSummary: `« ${(text || title).slice(0, 160)} » · tables : ${result.tables.join(', ')} · ${result.rows.length} groupe${result.rows.length > 1 ? 's' : ''} agrégé${result.rows.length > 1 ? 's' : ''} · ${mode === 'agent' ? 'agent' : 'démonstration'}` };
}

// ---- « Mes analyses » : analyses épinglées, propres à chaque compte RH (question + plan, jamais de résultats) ----
const PINS_FILE = path.resolve(runtimeDirectory, 'analyses-epinglees.json');
const readPins = async () => { try { return JSON.parse(await readFile(PINS_FILE, 'utf8')); } catch { return {}; } };
export async function listPins(userId) { return (await readPins())[String(userId)] || []; }
export async function changePins(userId, { action, id, question, plan, view } = {}) {
  const store = await readPins(), mine = store[String(userId)] ||= [];
  if (action === 'add') {
    const checked = validatePlan(plan);
    if (checked.error) return { error: checked.error, code: 400 };
    if (mine.length >= 20) return { error: 'Vingt analyses épinglées au plus : retirez-en une.', code: 409 };
    mine.unshift({ id: randomUUID(), at: new Date().toISOString(), question: String(question || checked.plan.title).slice(0, 300), plan: checked.plan, view: String(view || '').slice(0, 20) });
  } else if (action === 'remove') {
    const index = mine.findIndex(pin => pin.id === id);
    if (index < 0) return { error: 'Analyse introuvable.', code: 404 };
    mine.splice(index, 1);
  } else return { error: 'Action inconnue.', code: 400 };
  await mkdir(path.dirname(PINS_FILE), { recursive: true });
  const temp = `${PINS_FILE}.${randomUUID()}`;
  await writeFile(temp, JSON.stringify(store, null, 2) + '\n', { mode: 0o600 });
  await rename(temp, PINS_FILE);
  return { ok: true, pins: mine };
}
