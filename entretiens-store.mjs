// entretiens-store.mjs — Données et règles du module Entretiens & performance (CDC §7).
//
// Source initiale : data/entretiens/*.csv (jeu fictif versionné).
// Enregistrement : fichier de travail JSON dans le répertoire d'exécution (ignoré par Git),
// pour que les saisies survivent au rechargement. Si les CSV versionnés changent,
// le fichier de travail est réinitialisé à partir d'eux.
// Droits : RH_ADMIN voit tout ; un évaluateur voit les entretiens qu'il conduit ;
// un collaborateur voit ses propres entretiens ; au statut « Brouillon » (le manager n'a pas encore commencé), il peut
// déjà préparer son bilan et ses souhaits (rien du manager n'est encore saisi à ce stade).
import { bilanTitle } from './entretiens-labels.js';
import { readFile, writeFile, rename, mkdir } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { parseCSV } from './import-api.mjs';
import { runtimeDirectory } from './core-data.mjs';
import { rosterFromSupabase } from './data-source.mjs';
// Sur Vercel (référentiel Supabase) : tables Supabase du module, disque en lecture seule (étape 12c).
const inDb = () => rosterFromSupabase();
const db = () => import('./entretiens-db.mjs');
import { generateEntretienPdf } from './pdf-entretien.mjs';

export class EpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

const SOURCE_DIR = fileURLToPath(new URL('./data/entretiens/', import.meta.url));
const SOURCES = {
  echelle: '02_echelle_evaluation.csv', campagnes: '04_campagnes.csv', entretiens: '05_entretiens.csv',
  competences: '06_entretien_competences.csv', objectifs: '07_entretien_objectifs.csv',
  suivis: '08_objectif_suivis.csv', potentiels: '09_potentiels.csv', notifications: '10_entretien_notifications.csv'
};
const storeFile = () => process.env.SYNAPSE_ENTRETIENS_STORE || path.join(runtimeDirectory, 'entretiens-store.json');

export const STATUTS = ['Brouillon', 'En cours', 'Soumis', 'Signé'];
export const STATUTS_OBJECTIF = ['Non démarré', 'En cours', 'Atteint', 'Non atteint'];
export const EVALUATIONS = ['Insuffisant', 'À améliorer', 'Atteint', 'Dépasse les attentes', 'Exceptionnel'];
const TYPES = ['Annuel', 'Professionnel', 'Mi-année'];

export const today = () => new Date().toISOString().slice(0, 10);
const now = () => new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');

// ---------------------------------------------------------------- chargement / enregistrement
let state = null;
let queue = Promise.resolve();

async function readSource(name) {
  const text = await readFile(SOURCE_DIR + name, 'utf8');
  const [head, ...rows] = parseCSV(text).filter(row => row.some(Boolean));
  return { text, rows: rows.map(row => Object.fromEntries(head.map((key, i) => [key, row[i] ?? '']))) };
}

const bool = value => value === true || value === 'true';
const num = value => value === '' || value === null || value === undefined ? null : Number(value);

async function fromSources() {
  const hash = createHash('sha256');
  const raw = {};
  for (const [key, file] of Object.entries(SOURCES)) {
    const { text, rows } = await readSource(file);
    hash.update(text);
    raw[key] = rows;
  }
  return {
    signature: hash.digest('hex'),
    echelle: raw.echelle.map(s => ({ libelle: s.libelle, valeur: Number(s.valeur), colonne_9box: Number(s.colonne_9box), description: s.description })),
    campagnes: raw.campagnes.map(c => ({ ...c, annee: Number(c.annee) })),
    entretiens: raw.entretiens.map(e => ({ ...e, annee: Number(e.annee), approuve_par_collaborateur: bool(e.approuve_par_collaborateur), finalise_par_manager: bool(e.finalise_par_manager) })),
    competences: raw.competences.map(c => ({ ...c, ordre: Number(c.ordre), note: num(c.note) })),
    objectifs: raw.objectifs.map(o => ({ ...o, ordre: Number(o.ordre), poids: Number(o.poids) })),
    suivis: raw.suivis,
    potentiels: raw.potentiels.map(p => ({ ...p, potentiel: Number(p.potentiel) })),
    notifications: raw.notifications
  };
}

export async function loadStore() {
  if (inDb()) {
    const { state: current } = await (await db()).loadEntretiensDb();
    applyCampaignCalendar(current);
    return current;
  }
  if (state) return state;
  const fresh = await fromSources();
  try {
    const saved = JSON.parse(await readFile(storeFile(), 'utf8'));
    state = saved.signature === fresh.signature ? saved : fresh;
  } catch { state = fresh; }
  applyCampaignCalendar(state);
  return state;
}

/** Applique une modification puis l'enregistre ; les écritures sont faites une par une. */
export function mutate(change) {
  const run = queue.then(async () => {
    if (inDb()) {
      const store = await db();
      const { state: data } = await store.loadEntretiensDb();
      const before = structuredClone(data); // avant calendrier : ses changements de statut sont aussi enregistrés
      applyCampaignCalendar(data);
      try {
        const result = await change(data);
        await store.saveEntretiensDb(before, data);
        return result;
      } catch (error) {
        store.resetEntretiensDb(); // état en mémoire peut-être modifié à moitié : relu à la prochaine demande
        throw error;
      }
    }
    const data = await loadStore();
    const result = await change(data);
    const file = storeFile();
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file + '.tmp', JSON.stringify(data));
    await rename(file + '.tmp', file);
    return result;
  });
  queue = run.catch(() => {});
  return run;
}

/** Pour les tests : oublie l'état en mémoire. */
export function resetMemory() { state = null; if (inDb()) db().then(store => store.resetEntretiensDb()); }

// ---------------------------------------------------------------- outils
const index = (list, key = 'id') => new Map(list.map(item => [item[key], item]));
const text = (value, max, label) => {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string' || value.length > max) throw new EpError(400, `${label} : texte invalide ou trop long.`);
  return value.trim();
};
const isDate = value => /^\d{4}-\d{2}-\d{2}$/.test(value || '') && !Number.isNaN(Date.parse(value));
const fullName = p => p ? `${p.prenom || ''} ${p.nom || ''}`.trim() : '';
const peopleOf = data => index(data.collaborateurs || []);
const isFormer = p => p?.statut_collaborateur === 'SORTI' || p?.statut_collaborateur === 'Ancien collaborateur' || Boolean(p?.date_sortie && p.date_sortie <= today());

function notify(data, destinataire_id, type, message, entretien_id = '', campagne_id = '') {
  data.notifications.push({ id: randomUUID(), type, destinataire_id, entretien_id, campagne_id, message, created_at: now(), lu_at: '' });
}

// ---------------------------------------------------------------- droits
export const canSeeAll = user => user.role === 'RH_ADMIN';
export function visibility(user, entretien) {
  if (canSeeAll(user)) return 'rh';
  if (entretien.evaluateur_id === user.id) return 'manager';
  if (entretien.collaborateur_id === user.id) return 'collaborateur';
  return null;
}
function getVisible(data, user, id) {
  const entretien = data.entretiens.find(e => e.id === id);
  const role = entretien && visibility(user, entretien);
  if (!role) throw new EpError(404, 'Entretien introuvable.');
  return { entretien, role };
}

/** Équipe d'un évaluateur : collaborateurs dont l'entretien le plus récent est conduit par lui. */
export function teamOf(data, userId) {
  const campaigns = index(data.campagnes);
  const latest = new Map();
  for (const e of data.entretiens) {
    const start = campaigns.get(e.campagne_id)?.date_debut || `${e.annee}-01-01`;
    const current = latest.get(e.collaborateur_id);
    if (!current || start > current.start) latest.set(e.collaborateur_id, { start, evaluateur: e.evaluateur_id });
  }
  return new Set([...latest].filter(([, v]) => v.evaluateur === userId).map(([id]) => id));
}

// ---------------------------------------------------------------- lecture
export function lastSignedAnnual(data, collaborateurId) {
  return data.entretiens.filter(e => e.collaborateur_id === collaborateurId && e.type === 'Annuel' && e.statut === 'Signé')
    .sort((a, b) => b.annee - a.annee)[0] || null;
}

export function isLate(data, e) {
  const c = data.campagnes.find(x => x.id === e.campagne_id);
  return c?.statut === 'En cours' && ['Brouillon', 'En cours'].includes(e.statut) && Boolean(e.date_prevue) && e.date_prevue < today();
}

// ---------------------------------------------------------------- relances
// Une relance est une notification (aucun champ supplémentaire en base). Elle met en pause la tâche « Relancer »
// de son auteur pendant RELANCE_DAYS jours ; la tâche revient ensuite si rien n'a bougé.
export const RELANCE_DAYS = 7;
/** Date de la dernière relance de ce type envoyée à cette personne (pour cet entretien si indiqué). */
export function lastRelance(data, type, destinataireId, entretienId = '') {
  return data.notifications.filter(n => n.type === type && n.destinataire_id === destinataireId && (!entretienId || n.entretien_id === entretienId))
    .map(n => n.created_at).sort().at(-1) || '';
}
/** Entretiens d'un manager en retard (non soumis après la date prévue, campagne en cours). */
export const lateFor = (data, managerId) => data.entretiens.filter(e => e.evaluateur_id === managerId && isLate(data, e));
/** Dernière relance de la RH pour chaque manager. */
export const managerRelances = data => Object.fromEntries(data.notifications.filter(n => n.type === 'relance_rh')
  .sort((a, b) => a.created_at.localeCompare(b.created_at)).map(n => [n.destinataire_id, n.created_at]));

export function detail(data, user, id, roster) {
  const { entretien, role } = getVisible(data, user, id);
  const objectifs = data.objectifs.filter(o => o.entretien_id === id).sort((a, b) => a.ordre - b.ordre);
  const ids = new Set(objectifs.map(o => o.id));
  const people = peopleOf(roster);
  const name = pid => fullName(people.get(pid)) || `Collaborateur ${pid}`;
  return {
    role,
    entretien,
    campagne: data.campagnes.find(c => c.id === entretien.campagne_id) || null,
    collaborateur: { id: entretien.collaborateur_id, nom: name(entretien.collaborateur_id), poste: people.get(entretien.collaborateur_id)?.intitule_poste || '' },
    evaluateur: { id: entretien.evaluateur_id, nom: name(entretien.evaluateur_id) },
    competences: data.competences.filter(c => c.entretien_id === id).sort((a, b) => a.ordre - b.ordre),
    objectifs,
    suivis: data.suivis.filter(s => ids.has(s.objectif_id)).sort((a, b) => a.date_maj.localeCompare(b.date_maj)),
    potentiel: role === 'collaborateur' ? null : data.potentiels.find(p => p.collaborateur_id === entretien.collaborateur_id)?.potentiel ?? null,
    echelle: data.echelle,
    editable: {
      manager: (role === 'manager' || (role === 'rh' && entretien.evaluateur_id === user.id)) && ['Brouillon', 'En cours'].includes(entretien.statut)
        && (data.campagnes.find(c => c.id === entretien.campagne_id)?.statut !== 'Clôturée' || Boolean(entretien.rouvert_le)),
      finaliser: entretien.evaluateur_id === user.id && entretien.statut === 'Soumis' && !entretien.finalise_par_manager,
      // Verrouillé dès l'approbation : le contenu approuvé ne peut plus changer (le manager peut rouvrir l'entretien).
      collaborateur: entretien.collaborateur_id === user.id && ['Brouillon', 'En cours', 'Soumis'].includes(entretien.statut) && !entretien.approuve_par_collaborateur
        && (entretien.statut === 'Soumis' || Boolean(entretien.rouvert_le) || data.campagnes.find(c => c.id === entretien.campagne_id)?.statut !== 'Clôturée'),
      rouvrir: entretien.evaluateur_id === user.id && entretien.statut === 'Soumis',
      approuver: entretien.collaborateur_id === user.id && entretien.statut === 'Soumis' && !entretien.approuve_par_collaborateur
    },
    pdf: entretien.statut === 'Signé',
    // Relance du collaborateur pour sa signature (manager évaluateur et RH seulement).
    relance: role === 'collaborateur' ? null : {
      possible: entretien.evaluateur_id === user.id && entretien.statut === 'Soumis' && !entretien.approuve_par_collaborateur,
      derniere: lastRelance(data, 'relance_signature', entretien.collaborateur_id, entretien.id)
    }
  };
}

/** Objectifs de l'année en cours : ceux fixés au dernier entretien annuel signé de l'année précédente. */
export function objectifsAnnee(data, collaborateurId, year = Number(today().slice(0, 4))) {
  const e = data.entretiens.find(x => x.collaborateur_id === collaborateurId && x.type === 'Annuel' && x.statut === 'Signé' && x.annee + 1 === year);
  // Objectifs fixés à l'entretien annuel N-1, plus ceux ajoutés en cours d'année par le manager (rattachés au collaborateur et à l'année).
  const objectifs = data.objectifs.filter(o => (e && o.entretien_id === e.id) || (!o.entretien_id && o.collaborateur_id === collaborateurId && Number(o.annee) === year))
    .sort((a, b) => a.ordre - b.ordre).map(o => ({
      ...o, historique: data.suivis.filter(s => s.objectif_id === o.id).sort((a, b) => a.date_maj.localeCompare(b.date_maj))
    }));
  return { annee: year, entretien_id: e?.id || null, evaluateur_id: e?.evaluateur_id || null, objectifs };
}

/** Contexte de la rubrique Objectifs d'une fiche quand il n'y a pas (encore) d'objectifs de l'année :
 * entretien annuel de l'année en cours (statut, date, objectifs proposés) et derniers objectifs connus. */
export function objectifsContexte(data, collaborateurId, year = Number(today().slice(0, 4))) {
  const annuels = data.entretiens.filter(x => x.collaborateur_id === collaborateurId && x.type === 'Annuel').sort((a, b) => b.annee - a.annee);
  const courant = annuels.find(x => x.annee === year);
  const objectifsDe = e => data.objectifs.filter(o => o.entretien_id === e.id).sort((a, b) => a.ordre - b.ordre);
  const dernierSigne = annuels.find(x => x.statut === 'Signé' && x.annee + 1 < year && objectifsDe(x).length);
  return {
    entretien_en_cours: courant ? { annee: courant.annee, statut: courant.statut, date_prevue: courant.date_prevue || '', date_entretien: courant.date_entretien || '',
      evaluateur_id: courant.evaluateur_id, objectifs_proposes: objectifsDe(courant).map(o => ({ libelle: o.libelle, indicateur: o.indicateur, echeance: o.echeance, poids: o.poids })) } : null,
    derniers_objectifs: dernierSigne ? { annee: dernierSigne.annee + 1, objectifs: objectifsDe(dernierSigne).map(o => ({ libelle: o.libelle, indicateur: o.indicateur, echeance: o.echeance, poids: o.poids, statut_suivi: o.statut_suivi })) } : null
  };
}

export function canReadPerson(data, user, collaborateurId) {
  return canSeeAll(user) || user.id === collaborateurId || teamOf(data, user.id).has(collaborateurId);
}

// ---------------------------------------------------------------- écritures : manager
function validateManagerPayload(data, entretien, payload) {
  if (!payload || typeof payload !== 'object') throw new EpError(400, 'Données invalides.');
  const changes = {
    bilan_manager: text(payload.bilan_manager, 5000, 'Bilan du manager'),
    evaluation_globale: text(payload.evaluation_globale, 40, 'Évaluation globale')
  };
  if (changes.evaluation_globale && !EVALUATIONS.includes(changes.evaluation_globale)) throw new EpError(400, 'Évaluation globale inconnue.');
  if (entretien.type === 'Professionnel') changes.evaluation_globale = '';
  for (const key of ['date_prevue', 'date_entretien']) {
    if (payload[key] !== undefined && payload[key] !== '' && !isDate(payload[key])) throw new EpError(400, 'Date invalide (AAAA-MM-JJ).');
    if (payload[key] !== undefined) changes[key] = payload[key] || '';
  }
  const own = index(data.competences.filter(c => c.entretien_id === entretien.id));
  const competences = (Array.isArray(payload.competences) ? payload.competences : []).map(c => {
    if (!own.has(c?.id)) throw new EpError(400, 'Compétence inconnue pour cet entretien.');
    const note = c.note === '' || c.note === null || c.note === undefined ? null : Number(c.note);
    if (note !== null && !(Number.isInteger(note) && note >= 1 && note <= 5)) throw new EpError(400, 'Les notes vont de 1 à 5.');
    return { id: c.id, note, commentaire_manager: text(c.commentaire_manager, 2000, 'Commentaire de compétence') };
  });
  let objectifs = null;
  if (Array.isArray(payload.objectifs)) {
    if (entretien.type !== 'Annuel' && payload.objectifs.length) throw new EpError(400, 'Les objectifs N+1 concernent les entretiens annuels.');
    if (payload.objectifs.length > 5) throw new EpError(400, 'Cinq objectifs au maximum.');
    objectifs = payload.objectifs.map((o, i) => {
      const poids = Number(o?.poids);
      if (!Number.isInteger(poids) || poids < 0 || poids > 100) throw new EpError(400, `Objectif ${i + 1} : poids entre 0 et 100 %.`);
      if (o.echeance && !isDate(o.echeance)) throw new EpError(400, `Objectif ${i + 1} : échéance invalide.`);
      return { libelle: text(o.libelle, 300, `Objectif ${i + 1}`), indicateur: text(o.indicateur, 300, `Indicateur ${i + 1}`), echeance: o.echeance || '', poids };
    });
  }
  return { changes, competences, objectifs };
}

function applyManager(data, entretien, { changes, competences, objectifs }) {
  Object.assign(entretien, changes);
  const comps = index(data.competences);
  for (const c of competences) Object.assign(comps.get(c.id), { note: c.note, commentaire_manager: c.commentaire_manager });
  if (objectifs) {
    const previous = data.objectifs.filter(o => o.entretien_id === entretien.id);
    data.objectifs = data.objectifs.filter(o => o.entretien_id !== entretien.id);
    objectifs.forEach((o, i) => data.objectifs.push({
      id: previous[i]?.id || randomUUID(), entretien_id: entretien.id, ordre: i + 1, ...o,
      statut_suivi: 'Non démarré', commentaire_suivi: '', date_derniere_maj: ''
    }));
  }
}

/** Contrôles avant soumission (CDC §7.2) ; renvoie la liste des manques. */
export function submissionProblems(data, entretien) {
  const problems = [];
  if (!entretien.bilan_manager) problems.push('Section 1 : rédigez le bilan du manager.');
  const comps = data.competences.filter(c => c.entretien_id === entretien.id);
  if (comps.some(c => !c.note)) problems.push('Section 2 : notez toutes les compétences de 1 à 5.');
  if (entretien.type === 'Annuel') {
    const objs = data.objectifs.filter(o => o.entretien_id === entretien.id);
    if (objs.length < 3 || objs.length > 5) problems.push(`Section 3 : fixez 3 à 5 objectifs (actuellement ${objs.length}).`);
    if (objs.some(o => !o.libelle || !o.indicateur || !o.echeance)) problems.push('Section 3 : chaque objectif a un libellé, un indicateur et une échéance.');
    const total = objs.reduce((s, o) => s + Number(o.poids), 0);
    if (total !== 100) problems.push(`Section 3 : la somme des poids doit faire 100 % (actuellement ${total} %).`);
  }
  if (entretien.type !== 'Professionnel' && !entretien.evaluation_globale) problems.push('Section 5 : choisissez l’évaluation globale.');
  return problems;
}

export async function managerSave(user, roster, payload) {
  // Le brouillon est toujours enregistré ; une soumission incomplète renvoie ensuite la liste des manques.
  const result = await mutate(data => {
    const { entretien, role } = getVisible(data, user, payload?.id);
    if (entretien.evaluateur_id !== user.id) throw new EpError(403, 'Seul l’évaluateur peut remplir cet entretien.');
    if (!['Brouillon', 'En cours'].includes(entretien.statut)) throw new EpError(409, 'Cet entretien a déjà été soumis.');
    // Campagne clôturée : un entretien jamais soumis n'est plus réalisable ; un entretien rouvert par le manager reste à terminer.
    if (data.campagnes.find(c => c.id === entretien.campagne_id)?.statut === 'Clôturée' && !entretien.rouvert_le) throw new EpError(409, 'La campagne est clôturée : cet entretien n’a pas été réalisé à temps.');
    applyManager(data, entretien, validateManagerPayload(data, entretien, payload));
    if (entretien.statut === 'Brouillon') entretien.statut = 'En cours';
    if (payload.soumettre) {
      const problems = submissionProblems(data, entretien);
      if (problems.length) return { problems };
      entretien.statut = 'Soumis';
      entretien.date_soumission = now();
      if (!entretien.date_entretien) entretien.date_entretien = entretien.date_prevue && entretien.date_prevue <= today() ? entretien.date_prevue : today();
      // Pas d'information « soumis » : l'alerte « à relire et signer » de la cloche suffit (pas de doublon).
    }
    return detail(data, user, entretien.id, roster);
  });
  if (result.problems) throw new EpError(422, 'Brouillon enregistré, mais l’entretien ne peut pas encore être soumis. ' + result.problems.join(' '));
  return result;
}

const TYPE_LABELS = { Annuel: 'annuel', 'Mi-année': 'de mi-année', Professionnel: 'professionnel' };
const kindOf = entretien => `entretien ${TYPE_LABELS[entretien.type] || String(entretien.type || '').toLocaleLowerCase('fr')} ${entretien.annee}`;

// Les deux signatures sont posées, dans n'importe quel ordre. Le collaborateur n'est informé que si c'est
// le manager qui signe en dernier (jamais pour confirmer sa propre action).
function signIfComplete(data, entretien, { byCollaborator = false } = {}) {
  if (entretien.approuve_par_collaborateur && entretien.finalise_par_manager && entretien.statut !== 'Signé') {
    entretien.statut = 'Signé';
    entretien.date_signature = now();
    if (!byCollaborator) notify(data, entretien.collaborateur_id, 'entretien_signe', `Votre ${kindOf(entretien)} est signé : le compte rendu PDF est dans Mes documents.`, entretien.id, entretien.campagne_id);
  }
}

export function managerFinalize(user, roster, id) {
  return mutate(data => {
    const { entretien } = getVisible(data, user, id);
    if (entretien.evaluateur_id !== user.id) throw new EpError(403, 'Seul l’évaluateur peut finaliser cet entretien.');
    if (entretien.statut !== 'Soumis' || entretien.finalise_par_manager) throw new EpError(409, 'Cet entretien ne peut pas être finalisé maintenant.');
    entretien.finalise_par_manager = true;
    entretien.date_finalisation_manager = now();
    signIfComplete(data, entretien);
    return detail(data, user, id, roster);
  });
}

/** Le manager relance son collaborateur qui n'a pas encore signé (une fois par jour au plus). */
export function managerRelance(user, roster, id) {
  return mutate(data => {
    const { entretien } = getVisible(data, user, id);
    if (entretien.evaluateur_id !== user.id) throw new EpError(403, 'Seul l’évaluateur peut relancer le collaborateur.');
    if (entretien.statut !== 'Soumis' || entretien.approuve_par_collaborateur) throw new EpError(409, 'Le collaborateur n’a plus de signature en attente.');
    if (lastRelance(data, 'relance_signature', entretien.collaborateur_id, entretien.id).slice(0, 10) === today()) throw new EpError(409, 'Le collaborateur a déjà été relancé aujourd’hui.');
    const manager = fullName(peopleOf(roster).get(user.id)) || 'Votre manager';
    notify(data, entretien.collaborateur_id, 'relance_signature', `${manager} attend votre signature pour votre ${kindOf(entretien)}.`, entretien.id, entretien.campagne_id);
    return detail(data, user, id, roster);
  });
}

/** La RH relance un manager pour ses entretiens en retard (une fois par jour au plus). */
export function rhRelanceManager(user, managerId) {
  return mutate(data => {
    if (!canSeeAll(user)) throw new EpError(403, 'Action réservée au profil RH_ADMIN.');
    const late = lateFor(data, String(managerId || ''));
    if (!late.length) throw new EpError(409, 'Ce manager n’a aucun entretien en retard.');
    if (lastRelance(data, 'relance_rh', managerId).slice(0, 10) === today()) throw new EpError(409, 'Ce manager a déjà été relancé aujourd’hui.');
    notify(data, managerId, 'relance_rh', `Le service RH vous relance : ${late.length} entretien${late.length > 1 ? 's' : ''} de votre équipe ${late.length > 1 ? 'sont' : 'est'} en retard sur la date prévue.`);
    return { ok: true, manager_id: managerId, relance: managerRelances(data)[managerId] || '', entretiens: late.length };
  });
}

/** Le manager rouvre un entretien soumis (non signé) : retour « En cours », les deux validations sont retirées. */
export function managerReopen(user, roster, id) {
  return mutate(data => {
    const { entretien } = getVisible(data, user, id);
    if (entretien.evaluateur_id !== user.id) throw new EpError(403, 'Seul l’évaluateur peut rouvrir cet entretien.');
    if (entretien.statut !== 'Soumis') throw new EpError(409, 'Seul un entretien soumis et non signé peut être rouvert.');
    Object.assign(entretien, { statut: 'En cours', rouvert_le: now(), approuve_par_collaborateur: false, finalise_par_manager: false, date_soumission: '', date_approbation_collaborateur: '', date_finalisation_manager: '' });
    notify(data, entretien.collaborateur_id, 'entretien_rouvert', `Votre manager a rouvert votre ${kindOf(entretien)} pour le corriger : vous pourrez le relire et le signer à nouveau après sa prochaine soumission.`, entretien.id, entretien.campagne_id);
    return detail(data, user, id, roster);
  });
}

// ---------------------------------------------------------------- écritures : collaborateur
export function collaboratorSave(user, roster, payload) {
  return mutate(data => {
    const { entretien } = getVisible(data, user, payload?.id);
    if (entretien.collaborateur_id !== user.id) throw new EpError(403, 'Seul le collaborateur peut compléter ses sections.');
    if (!['Brouillon', 'En cours', 'Soumis'].includes(entretien.statut)) throw new EpError(409, 'Cet entretien ne peut plus être modifié.');
    if (entretien.statut !== 'Soumis' && !entretien.rouvert_le && data.campagnes.find(c => c.id === entretien.campagne_id)?.statut === 'Clôturée') throw new EpError(409, 'La campagne est clôturée : cet entretien ne peut plus être préparé.');
    if (entretien.approuve_par_collaborateur) throw new EpError(409, 'Vous avez approuvé votre entretien : vos sections sont verrouillées. Demandez à votre manager de le rouvrir si une correction est nécessaire.');
    const changes = {
      bilan_collaborateur: text(payload.bilan_collaborateur, 5000, 'Bilan'),
      souhaits_evolution: text(payload.souhaits_evolution, 5000, 'Souhaits'),
      ...(payload.commentaire_collaborateur !== undefined ? { commentaire_collaborateur: text(payload.commentaire_collaborateur, 3000, 'Commentaire') } : {})
    };
    const own = index(data.competences.filter(c => c.entretien_id === entretien.id));
    const comments = (Array.isArray(payload.competences) ? payload.competences : []).map(c => {
      if (!own.has(c?.id)) throw new EpError(400, 'Compétence inconnue pour cet entretien.');
      return [c.id, text(c.commentaire_collaborateur, 2000, 'Commentaire de compétence')];
    });
    // Tout est validé avant d'écrire. Le collaborateur commente sans modifier la note ni le commentaire du manager.
    Object.assign(entretien, changes);
    for (const [id, comment] of comments) own.get(id).commentaire_collaborateur = comment;
    return detail(data, user, entretien.id, roster);
  });
}

export function collaboratorApprove(user, roster, id) {
  return mutate(data => {
    const { entretien } = getVisible(data, user, id);
    if (entretien.collaborateur_id !== user.id) throw new EpError(403, 'Seul le collaborateur peut approuver son entretien.');
    if (entretien.statut !== 'Soumis' || entretien.approuve_par_collaborateur) throw new EpError(409, 'Cet entretien ne peut pas être approuvé maintenant.');
    entretien.approuve_par_collaborateur = true;
    entretien.date_approbation_collaborateur = now();
    // Le manager n'est pas informé : l'alerte « entretiens signés par vos collaborateurs à finaliser » de la cloche s'en charge.
    signIfComplete(data, entretien, { byCollaborator: true });
    return detail(data, user, id, roster);
  });
}

// ---------------------------------------------------------------- écritures : objectifs en cours d'année (§7.4)
/** Manager habilité sur les objectifs d'un collaborateur : son responsable dans l'organigramme ou l'évaluateur de l'entretien d'origine. */
function managesObjectives(roster, user, collaborateurId, entretien) {
  const person = (roster?.collaborateurs || []).find(p => p.id === collaborateurId);
  return (person && String(person.id_manager) === String(user.id)) || (entretien && entretien.evaluateur_id === user.id);
}

export function updateObjective(user, payload, roster) {
  return mutate(data => {
    const objectif = data.objectifs.find(o => o.id === payload?.id);
    const entretien = objectif && data.entretiens.find(e => e.id === objectif.entretien_id);
    if (!objectif || (objectif.entretien_id && !entretien)) throw new EpError(404, 'Objectif introuvable.');
    const collaborateurId = entretien ? entretien.collaborateur_id : objectif.collaborateur_id;
    const role = collaborateurId === user.id ? 'COLLABORATEUR' : managesObjectives(roster, user, collaborateurId, entretien) ? (user.role === 'RH_ADMIN' ? 'RH_ADMIN' : 'MANAGER') : null;
    if (!role) throw new EpError(403, 'Seuls le collaborateur et son manager peuvent mettre à jour cet objectif.');
    if (entretien && entretien.statut !== 'Signé') throw new EpError(409, 'Les objectifs se suivent une fois l’entretien signé.');
    if (!STATUTS_OBJECTIF.includes(payload.statut_suivi)) throw new EpError(400, 'Statut d’objectif inconnu.');
    const commentaire = text(payload.commentaire_suivi, 1000, 'Commentaire de suivi');
    const date = now();
    data.suivis.push({ id: randomUUID(), objectif_id: objectif.id, ancien_statut: objectif.statut_suivi, nouveau_statut: payload.statut_suivi, commentaire, auteur_id: user.id, auteur_role: role, date_maj: date, donnee_test: 'false' });
    // « Atteint » déclaré par le collaborateur : à valider par le manager ; toute mise à jour du manager vaut validation.
    const a_valider = role === 'COLLABORATEUR' ? payload.statut_suivi === 'Atteint' : false;
    Object.assign(objectif, { statut_suivi: payload.statut_suivi, commentaire_suivi: commentaire, date_derniere_maj: date, a_valider });
    return { ...objectif, historique: data.suivis.filter(s => s.objectif_id === objectif.id) };
  });
}

/** Ajout d'un objectif en cours d'année par le manager (y compris pour un collaborateur sans objectifs). */
export function addObjective(user, roster, payload) {
  return mutate(data => {
    const collaborateurId = String(payload?.collaborateur_id || '');
    const year = Number(today().slice(0, 4));
    const source = data.entretiens.find(x => x.collaborateur_id === collaborateurId && x.type === 'Annuel' && x.statut === 'Signé' && x.annee + 1 === year);
    if (!managesObjectives(roster, user, collaborateurId, source)) throw new EpError(403, 'Seul le manager du collaborateur peut lui fixer un objectif.');
    const libelle = text(payload.libelle, 300, 'Objectif'), indicateur = text(payload.indicateur, 300, 'Indicateur');
    if (!libelle || !indicateur) throw new EpError(400, 'L’objectif et son indicateur de mesure sont obligatoires.');
    if (!isDate(payload.echeance) || payload.echeance < today()) throw new EpError(400, 'Choisissez une échéance à venir.');
    const poids = Number(payload.poids);
    if (!Number.isInteger(poids) || poids < 5 || poids > 100) throw new EpError(400, 'Le poids va de 5 à 100 %.');
    const current = objectifsAnnee(data, collaborateurId, year).objectifs;
    if (current.length >= 8) throw new EpError(409, 'Huit objectifs au maximum dans l’année.');
    const date = now();
    const objectif = { id: randomUUID(), entretien_id: '', collaborateur_id: collaborateurId, annee: year, ordre: current.length + 1, libelle, indicateur, echeance: payload.echeance, poids,
      statut_suivi: 'Non démarré', commentaire_suivi: 'Objectif ajouté en cours d’année.', date_derniere_maj: date, ajoute_par: user.id, a_valider: false, donnee_test: 'false' };
    data.objectifs.push(objectif);
    data.suivis.push({ id: randomUUID(), objectif_id: objectif.id, ancien_statut: '', nouveau_statut: 'Non démarré', commentaire: 'Objectif ajouté en cours d’année.', auteur_id: user.id, auteur_role: user.role === 'RH_ADMIN' ? 'RH_ADMIN' : 'MANAGER', date_maj: date, donnee_test: 'false' });
    notify(data, collaborateurId, 'objectif_ajoute', `Votre manager vous a fixé un nouvel objectif : « ${libelle} ».`);
    return { ...objectif, historique: data.suivis.filter(s => s.objectif_id === objectif.id) };
  });
}

// ---------------------------------------------------------------- écritures : RH
export function setPotential(user, roster, payload) {
  if (!canSeeAll(user)) return Promise.reject(new EpError(403, 'Le potentiel est défini par les RH.'));
  return mutate(data => {
    const potentiel = Number(payload?.potentiel);
    if (![1, 2, 3].includes(potentiel)) throw new EpError(400, 'Le potentiel va de 1 à 3.');
    if (!peopleOf(roster).has(payload.collaborateur_id)) throw new EpError(404, 'Collaborateur introuvable.');
    if (String(payload.collaborateur_id) === String(user.id)) throw new EpError(403, 'Vous ne pouvez pas définir votre propre potentiel.');
    const row = { collaborateur_id: payload.collaborateur_id, potentiel, defini_par: user.id, date_evaluation: today(), commentaire: text(payload.commentaire, 500, 'Commentaire'), donnee_test: 'false' };
    data.potentiels = data.potentiels.filter(p => p.collaborateur_id !== row.collaborateur_id).concat(row);
    return row;
  });
}

/** Population éligible d'une campagne dans le référentiel de l'application (CDC §7.1). */
export function eligiblePopulation(roster, { date_debut, population_type, population_valeurs = [] }) {
  const values = new Set(population_valeurs);
  const valueOf = p => population_type === 'classification' ? (p.classification || p.niveau_classification) : p[{ service: 'code_service', type_contrat: 'type_contrat', direction: 'code_direction' }[population_type]];
  return (roster.collaborateurs || []).filter(p => p.id_manager && !isFormer(p) && (!p.date_embauche || p.date_embauche <= date_debut)
    && (population_type === 'tous' || values.has(valueOf(p))));
}

export function createCampaign(user, roster, payload) {
  if (!canSeeAll(user)) return Promise.reject(new EpError(403, 'La création de campagne est réservée aux RH.'));
  return mutate(data => {
    const nom = text(payload?.nom, 150, 'Nom');
    if (!nom) throw new EpError(400, 'Donnez un nom à la campagne.');
    if (!TYPES.includes(payload.type)) throw new EpError(400, 'Type de campagne inconnu.');
    if (!isDate(payload.date_debut) || !isDate(payload.date_cloture) || payload.date_cloture < payload.date_debut) throw new EpError(400, 'Dates de campagne invalides.');
    if (!['tous', 'service', 'type_contrat', 'direction', 'classification'].includes(payload.population_type)) throw new EpError(400, 'Population inconnue.');
    const valeurs = Array.isArray(payload.population_valeurs) ? payload.population_valeurs.map(String) : [];
    if (payload.population_type !== 'tous' && !valeurs.length) throw new EpError(400, 'Choisissez au moins une valeur de population.');
    if (data.campagnes.some(c => c.nom.toLocaleLowerCase('fr') === nom.toLocaleLowerCase('fr'))) throw new EpError(409, 'Une campagne porte déjà ce nom.');
    const eligible = eligiblePopulation(roster, { ...payload, population_valeurs: valeurs });
    if (!eligible.length) throw new EpError(422, 'Aucun collaborateur ne correspond à cette population.');
    const campagne = {
      id: randomUUID(), nom, type: payload.type, annee: Number(payload.date_debut.slice(0, 4)), date_debut: payload.date_debut, date_cloture: payload.date_cloture,
      population_type: payload.population_type, population_valeurs: valeurs.join('|'), statut: payload.date_debut <= today() ? 'En cours' : 'Brouillon',
      cree_par: user.id, date_creation: now(), donnee_test: 'false'
    };
    data.campagnes.push(campagne);
    for (const p of eligible) {
      const id = randomUUID();
      data.entretiens.push({
        id, campagne_id: campagne.id, collaborateur_id: p.id, evaluateur_id: p.id_manager, type: campagne.type, annee: campagne.annee, statut: 'Brouillon',
        date_prevue: '', date_entretien: '', bilan_manager: '', bilan_collaborateur: '', souhaits_evolution: '', evaluation_globale: '', commentaire_collaborateur: '',
        approuve_par_collaborateur: false, finalise_par_manager: false, date_creation: now(), date_soumission: '', date_approbation_collaborateur: '',
        date_finalisation_manager: '', date_signature: '', document_pdf_ref: '', donnee_test: 'false'
      });
      String(p.competences_cles || '').split('|').map(s => s.trim()).filter(Boolean).forEach((competence, i) =>
        data.competences.push({ id: randomUUID(), entretien_id: id, ordre: i + 1, competence, note: null, commentaire_manager: '', commentaire_collaborateur: '' }));
    }
    for (const managerId of new Set(eligible.map(p => p.id_manager))) {
      notify(data, managerId, 'relance_campagne', `${nom} : ${eligible.filter(p => p.id_manager === managerId).length} entretien(s) à préparer dans votre équipe.`, '', campagne.id);
    }
    return { campagne, entretiens: eligible.length, managers: new Set(eligible.map(p => p.id_manager)).size };
  });
}

/**
 * Calendrier des campagnes (CDC §7.1) : « À venir » (Brouillon) passe « En cours » le jour de la date de début
 * (les managers sont notifiés) ; « En cours » passe « Clôturée » le lendemain de la date de clôture.
 */
export function applyCampaignCalendar(data, day = today()) {
  let changed = false;
  for (const c of data.campagnes || []) {
    if (c.statut === 'Brouillon' && c.date_debut <= day && c.date_cloture >= day) { startNow(data, c, day); changed = true; }
    if (c.statut !== 'Clôturée' && c.date_cloture && c.date_cloture < day) { c.statut = 'Clôturée'; c.date_cloture_effective ||= c.date_cloture; changed = true; }
  }
  return changed;
}
function startNow(data, c, day) {
  c.statut = 'En cours';
  c.date_demarrage = day;
  const es = data.entretiens.filter(e => e.campagne_id === c.id);
  for (const managerId of new Set(es.map(e => e.evaluateur_id))) {
    notify(data, managerId, 'relance_campagne', `${c.nom} démarre : ${es.filter(e => e.evaluateur_id === managerId).length} entretien(s) à préparer dans votre équipe.`, '', c.id);
  }
}
/** Actions RH sur le cycle de vie : « Démarrer maintenant » (À venir) et « Clôturer la campagne » (En cours). */
export function changeCampaignStatus(user, payload) {
  if (!canSeeAll(user)) return Promise.reject(new EpError(403, 'Le pilotage des campagnes est réservé aux RH.'));
  return mutate(data => {
    const c = data.campagnes.find(x => x.id === payload?.id);
    if (!c) throw new EpError(404, 'Campagne introuvable.');
    if (payload.action === 'start') {
      if (c.statut !== 'Brouillon') throw new EpError(409, 'Seule une campagne à venir peut être démarrée.');
      if (c.date_debut > today()) c.date_debut = today();
      startNow(data, c, today());
    } else if (payload.action === 'close') {
      if (c.statut !== 'En cours') throw new EpError(409, 'Seule une campagne en cours peut être clôturée.');
      c.statut = 'Clôturée';
      c.date_cloture_effective = today();
      c.cloturee_par = user.id;
    } else throw new EpError(400, 'Action inconnue.');
    return c;
  });
}

// ---------------------------------------------------------------- notifications
export function notificationsFor(data, userId) {
  return data.notifications.filter(n => n.destinataire_id === userId).sort((a, b) => b.created_at.localeCompare(a.created_at));
}
export function markRead(userId, entretienId) {
  return mutate(data => {
    for (const n of data.notifications) if (n.destinataire_id === userId && n.entretien_id === entretienId && !n.lu_at) n.lu_at = now();
    return { ok: true };
  });
}

// ---------------------------------------------------------------- PDF du compte rendu signé (§7.3)
const fr = value => value ? new Date(value.length === 10 ? value + 'T12:00:00' : value).toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' }) : '—';

export function entretienPdf(data, user, id, roster) {
  const d = detail(data, user, id, roster);
  if (!d.pdf) throw new EpError(409, 'Le compte rendu PDF est disponible une fois l’entretien signé.');
  const e = d.entretien, people = peopleOf(roster), collab = people.get(e.collaborateur_id), evalr = people.get(e.evaluateur_id);
  const serviceOf = p => roster.services?.[p?.code_service] || p?.code_service || '—';
  const classOf = p => p?.classification || p?.niveau_classification || '';
  const dfr = v => v ? new Date(String(v).slice(0, 10) + 'T12:00:00').toLocaleDateString('fr-FR') : '—';
  const typeLabel = { Annuel: 'annuel', 'Mi-année': 'de mi-année', Professionnel: 'professionnel' }[e.type] || String(e.type).toLowerCase();
  const prefix = { Annuel: 'EA', 'Mi-année': 'EM', Professionnel: 'EP' }[e.type] || 'EN';
  // Signature fictive : « Prénom Nom » en casse normale (ex. Bruno Morel).
  const signerName = (p, fallback) => { const cap = w => String(w || '').toLowerCase().replace(/(^|[\s-])\p{L}/gu, m => m.toUpperCase()); return p ? `${cap(p.prenom)} ${cap(p.nom)}`.trim() : cap(fallback); };
  const idCard = (p, nom, pid, extra) => `${nom} · matricule ${pid}\n${p?.intitule_poste || '—'}\nService ${serviceOf(p)}${classOf(p) ? ` · ${classOf(p)}` : ''}${extra || ''}`;
  const comps = d.competences, withCollabComment = comps.some(c => c.commentaire_collaborateur);
  const sections = [
    { title: `1. ${bilanTitle(e.type)}`, table: { cols: [{ label: 'Manager', w: 0.5 }, { label: 'Collaborateur', w: 0.5 }], rows: [[e.bilan_manager || '—', e.bilan_collaborateur || '—']] } },
    { title: '2. Évaluation des compétences', table: { cols: withCollabComment ? [{ label: 'Compétence', w: 0.27 }, { label: 'Note /5', w: 0.1 }, { label: 'Commentaire du manager', w: 0.33 }, { label: 'Commentaire du collaborateur', w: 0.3 }] : [{ label: 'Compétence', w: 0.38 }, { label: 'Note /5', w: 0.12 }, { label: 'Commentaire du manager', w: 0.5 }],
      rows: comps.length ? comps.map(c => [c.competence, c.note ? String(c.note) : '—', c.commentaire_manager || '', ...(withCollabComment ? [c.commentaire_collaborateur || ''] : [])]) : [['Aucune compétence', '', '', ...(withCollabComment ? [''] : [])]] },
      note: 'Échelle : 1 insuffisant · 2 à améliorer · 3 conforme · 4 maîtrisé · 5 expert' },
    e.type === 'Annuel'
      ? { title: `3. Objectifs N+1 (${e.annee + 1})`, table: { cols: [{ label: '#', w: 0.05 }, { label: 'Objectif', w: 0.38 }, { label: 'Indicateur de mesure', w: 0.3 }, { label: 'Échéance', w: 0.15 }, { label: 'Poids', w: 0.12 }],
        rows: [...d.objectifs.map((o, i) => [String(i + 1), o.libelle, o.indicateur || '', dfr(o.echeance), `${o.poids} %`]), ['', { text: 'Total', bold: true }, '', '', { text: `${d.objectifs.reduce((t, o) => t + Number(o.poids || 0), 0)} %`, bold: true }]] } }
      : { title: '3. Objectifs N+1', text: `Sans objet pour un entretien ${typeLabel}.` },
    { title: '4. Souhaits d’évolution (collaborateur)', text: e.souhaits_evolution },
    e.type === 'Professionnel' ? { title: '5. Évaluation globale', text: 'Sans objet (entretien professionnel).' } : { title: '5. Évaluation globale', choices: { options: EVALUATIONS, selected: e.evaluation_globale } },
    ...(e.commentaire_collaborateur ? [{ title: 'Commentaire du collaborateur', text: e.commentaire_collaborateur }] : [])
  ];
  const doc = {
    reference: `${prefix}-${e.annee}-${e.collaborateur_id}`,
    title: `Compte rendu d’entretien ${typeLabel}`,
    subtitle: `${d.campagne?.nom || `Entretien ${typeLabel} ${e.annee}`} · document établi en deux exemplaires`,
    collaborateur: idCard(collab, d.collaborateur.nom, e.collaborateur_id),
    evaluateur: idCard(evalr, d.evaluateur.nom, e.evaluateur_id),
    dates: `Entretien tenu le ${dfr(e.date_entretien || e.date_prevue)} · soumis le ${dfr(e.date_soumission)} · signé le ${dfr(e.date_signature)}`,
    sections,
    signatures: [
      { title: 'Le collaborateur', who: `${d.collaborateur.nom} · ${collab?.intitule_poste || ''}`, checked: `Vu et approuvé le ${dfr(e.date_approbation_collaborateur)}`, signer: signerName(collab, d.collaborateur.nom), date: dfr(e.date_approbation_collaborateur) },
      { title: 'Le manager', who: `${d.evaluateur.nom} · ${evalr?.intitule_poste || ''}`, checked: `Finalisé le ${dfr(e.date_finalisation_manager)}`, signer: signerName(evalr, d.evaluateur.nom), date: dfr(e.date_finalisation_manager) }
    ],
    legal: 'La signature du collaborateur atteste de la tenue de l’entretien et de la prise de connaissance du compte rendu ; elle ne vaut pas accord sur son contenu. Le collaborateur peut faire part de ses observations dans le cadre prévu à cet effet. Document confidentiel, à conserver dans le dossier du salarié.',
    footer: `Compte rendu d’entretien ${typeLabel} ${e.annee} · ${d.collaborateur.nom} · généré le ${dfr(today())} par Synapse 360`
  };
  // Nom de fichier ASCII (en-tête HTTP) : « Mi-année » donnait un caractère interdit et le navigateur rejetait le nom.
  const ascii = v => String(v).normalize('NFD').replace(/\p{M}/gu, '').replace(/[^A-Za-z0-9-]/g, '_');
  const fileName = `Entretien_${ascii(e.type)}_${e.annee}_${ascii(collab?.nom || e.collaborateur_id)}.pdf`;
  return { buffer: generateEntretienPdf(doc), fileName };
}
