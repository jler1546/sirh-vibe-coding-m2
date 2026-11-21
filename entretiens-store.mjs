// entretiens-store.mjs — Données et règles du module Entretiens & performance (CDC §7).
//
// Source initiale : data/entretiens/*.csv (jeu fictif versionné).
// Enregistrement : fichier de travail JSON dans le répertoire d'exécution (ignoré par Git),
// pour que les saisies survivent au rechargement. Si les CSV versionnés changent,
// le fichier de travail est réinitialisé à partir d'eux.
// Droits : RH_ADMIN voit tout ; un évaluateur voit les entretiens qu'il conduit ;
// un collaborateur voit ses propres entretiens à partir du statut « En cours ».
import { bilanTitle } from './entretiens-labels.js';
import { readFile, writeFile, rename, mkdir } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { parseCSV } from './import-api.mjs';
import { runtimeDirectory } from './core-data.mjs';
import { generatePdf } from './pdf-generator.mjs';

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
  if (state) return state;
  const fresh = await fromSources();
  try {
    const saved = JSON.parse(await readFile(storeFile(), 'utf8'));
    state = saved.signature === fresh.signature ? saved : fresh;
  } catch { state = fresh; }
  return state;
}

/** Applique une modification puis l'enregistre ; les écritures sont faites une par une. */
export function mutate(change) {
  const run = queue.then(async () => {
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
export function resetMemory() { state = null; }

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
  if (entretien.collaborateur_id === user.id && entretien.statut !== 'Brouillon') return 'collaborateur';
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
      manager: (role === 'manager' || (role === 'rh' && entretien.evaluateur_id === user.id)) && ['Brouillon', 'En cours'].includes(entretien.statut),
      finaliser: entretien.evaluateur_id === user.id && entretien.statut === 'Soumis' && !entretien.finalise_par_manager,
      collaborateur: entretien.collaborateur_id === user.id && ['En cours', 'Soumis'].includes(entretien.statut),
      approuver: entretien.collaborateur_id === user.id && entretien.statut === 'Soumis' && !entretien.approuve_par_collaborateur
    },
    pdf: entretien.statut === 'Signé'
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
    applyManager(data, entretien, validateManagerPayload(data, entretien, payload));
    if (entretien.statut === 'Brouillon') entretien.statut = 'En cours';
    if (payload.soumettre) {
      const problems = submissionProblems(data, entretien);
      if (problems.length) return { problems };
      entretien.statut = 'Soumis';
      entretien.date_soumission = now();
      if (!entretien.date_entretien) entretien.date_entretien = entretien.date_prevue && entretien.date_prevue <= today() ? entretien.date_prevue : today();
      notify(data, entretien.collaborateur_id, 'entretien_soumis', 'Votre manager a soumis votre entretien. Vous pouvez ajouter vos commentaires et l’approuver.', entretien.id, entretien.campagne_id);
    }
    return detail(data, user, entretien.id, roster);
  });
  if (result.problems) throw new EpError(422, 'Brouillon enregistré, mais l’entretien ne peut pas encore être soumis. ' + result.problems.join(' '));
  return result;
}

function signIfComplete(data, entretien) {
  if (entretien.approuve_par_collaborateur && entretien.finalise_par_manager && entretien.statut !== 'Signé') {
    entretien.statut = 'Signé';
    entretien.date_signature = now();
    notify(data, entretien.collaborateur_id, 'entretien_signe', 'Votre entretien est signé. Le compte rendu PDF est disponible.', entretien.id, entretien.campagne_id);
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

// ---------------------------------------------------------------- écritures : collaborateur
export function collaboratorSave(user, roster, payload) {
  return mutate(data => {
    const { entretien } = getVisible(data, user, payload?.id);
    if (entretien.collaborateur_id !== user.id) throw new EpError(403, 'Seul le collaborateur peut compléter ses sections.');
    if (!['En cours', 'Soumis'].includes(entretien.statut)) throw new EpError(409, 'Cet entretien ne peut plus être modifié.');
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
    if (!entretien.finalise_par_manager) notify(data, entretien.evaluateur_id, 'finalisation_attendue', 'Un collaborateur a approuvé son entretien : il reste à cocher « Finalisé par le manager ».', entretien.id, entretien.campagne_id);
    signIfComplete(data, entretien);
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
  const field = { service: 'code_service', type_contrat: 'type_contrat', direction: 'code_direction' }[population_type];
  return (roster.collaborateurs || []).filter(p => p.id_manager && !isFormer(p) && (!p.date_embauche || p.date_embauche <= date_debut)
    && (population_type === 'tous' || values.has(p[field])));
}

export function createCampaign(user, roster, payload) {
  if (!canSeeAll(user)) return Promise.reject(new EpError(403, 'La création de campagne est réservée aux RH.'));
  return mutate(data => {
    const nom = text(payload?.nom, 150, 'Nom');
    if (!nom) throw new EpError(400, 'Donnez un nom à la campagne.');
    if (!TYPES.includes(payload.type)) throw new EpError(400, 'Type de campagne inconnu.');
    if (!isDate(payload.date_debut) || !isDate(payload.date_cloture) || payload.date_cloture < payload.date_debut) throw new EpError(400, 'Dates de campagne invalides.');
    if (!['tous', 'service', 'type_contrat', 'direction'].includes(payload.population_type)) throw new EpError(400, 'Population inconnue.');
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
  const e = d.entretien, people = peopleOf(roster), collab = people.get(e.collaborateur_id), service = roster.services?.[collab?.code_service] || collab?.code_service || '—';
  const blocks = [
    { type: 'subtitle', text: `${d.campagne?.nom || `Entretien ${e.type.toLowerCase()} ${e.annee}`}` },
    { type: 'paragraph', text: `Collaborateur : ${d.collaborateur.nom} (matricule ${e.collaborateur_id}) · ${d.collaborateur.poste || '—'} · ${service}` },
    { type: 'paragraph', text: `Évaluateur : ${d.evaluateur.nom} (matricule ${e.evaluateur_id})` },
    { type: 'paragraph', text: `Date de l'entretien : ${fr(e.date_entretien || e.date_prevue)} · Soumis le ${fr(e.date_soumission)} · Signé le ${fr(e.date_signature)}` },
    { type: 'spacer' },
    { type: 'subtitle', text: `1. ${bilanTitle(e.type)}` },
    { type: 'paragraph', text: `Bilan du manager : ${e.bilan_manager || '—'}` },
    { type: 'paragraph', text: `Bilan du collaborateur : ${e.bilan_collaborateur || '—'}` },
    { type: 'spacer' },
    { type: 'subtitle', text: '2. Évaluation des compétences' },
    ...d.competences.map(c => ({ type: 'paragraph', text: `- ${c.competence} : ${c.note ?? '—'}/5${c.commentaire_manager ? ` · Manager : ${c.commentaire_manager}` : ''}${c.commentaire_collaborateur ? ` · Collaborateur : ${c.commentaire_collaborateur}` : ''}` })),
    { type: 'spacer' }
  ];
  if (e.type === 'Annuel') {
    blocks.push({ type: 'subtitle', text: '3. Objectifs N+1' },
      ...d.objectifs.map((o, i) => ({ type: 'paragraph', text: `${i + 1}. ${o.libelle} · Indicateur : ${o.indicateur} · Échéance : ${fr(o.echeance)} · Poids : ${o.poids} %` })),
      { type: 'paragraph', text: `Total des poids : ${d.objectifs.reduce((s, o) => s + Number(o.poids), 0)} %` }, { type: 'spacer' });
  }
  blocks.push(
    { type: 'subtitle', text: '4. Souhaits d’évolution' },
    { type: 'paragraph', text: e.souhaits_evolution || '—' },
    { type: 'spacer' },
    { type: 'subtitle', text: '5. Évaluation globale' },
    { type: 'paragraph', text: e.type === 'Professionnel' ? 'Sans objet (entretien professionnel).' : (e.evaluation_globale || '—') },
    ...(e.commentaire_collaborateur ? [{ type: 'paragraph', text: `Commentaire du collaborateur : ${e.commentaire_collaborateur}` }] : []),
    { type: 'spacer' },
    { type: 'subtitle', text: 'Validation' },
    { type: 'paragraph', text: `[X] Vu et approuvé par le collaborateur le ${fr(e.date_approbation_collaborateur)}` },
    { type: 'paragraph', text: `[X] Finalisé par le manager le ${fr(e.date_finalisation_manager)}` },
    { type: 'spacer' },
    { type: 'paragraph', text: 'Signature du collaborateur : ______________________        Signature du manager : ______________________' },
    { type: 'spacer' },
    { type: 'paragraph', text: `Document généré le ${fr(today())} par Synapse 360 · SYNAPSE · Données fictives de démonstration.` }
  );
  const fileName = `Entretien_${e.type}_${e.annee}_${(collab?.nom || e.collaborateur_id).replace(/[^A-Za-z0-9]/g, '_')}.pdf`;
  return { buffer: generatePdf({ title: `Compte rendu d'entretien ${e.type.toLowerCase()} ${e.annee}`, blocks }), fileName };
}
