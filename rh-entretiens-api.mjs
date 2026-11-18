// rh-entretiens-api.mjs — Lecture seule des données Entretiens & performance pour le profil RH_ADMIN.
// Source : data/entretiens/*.csv (jeu fictif du CDC §7). Les noms, postes et services affichés
// viennent du référentiel collaborateurs de la session (même id_collaborateur).
import { readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { parseCSV } from './import-api.mjs';

const dir = fileURLToPath(new URL('./data/entretiens/', import.meta.url));
const FILES = {
  echelle: '02_echelle_evaluation.csv', campagnes: '04_campagnes.csv', entretiens: '05_entretiens.csv',
  competences: '06_entretien_competences.csv', objectifs: '07_entretien_objectifs.csv',
  suivis: '08_objectif_suivis.csv', potentiels: '09_potentiels.csv'
};
let cache = null;

async function readTable(name) {
  const [head, ...rows] = parseCSV(await readFile(dir + name, 'utf8')).filter(row => row.some(Boolean));
  return rows.map(row => Object.fromEntries(head.map((key, i) => [key, row[i] ?? ''])));
}

async function load() {
  const mtime = (await stat(dir + FILES.entretiens)).mtimeMs;
  if (cache?.mtime === mtime) return cache;
  const tables = {};
  for (const [key, file] of Object.entries(FILES)) tables[key] = await readTable(file);
  cache = { mtime, ...tables };
  return cache;
}

const bool = value => value === 'true';
const forbidden = { error: 'Rubrique réservée au profil RH_ADMIN.', code: 403 };

function people(data) {
  return Object.fromEntries(data.collaborateurs.map(p => [p.id, {
    prenom: p.prenom, nom: p.nom, poste: p.intitule_poste || '', service: p.code_service || '',
    serviceLabel: data.services?.[p.code_service] || p.code_service || '', contrat: p.type_contrat || '',
    sorti: p.statut_collaborateur === 'SORTI' || Boolean(p.date_sortie)
  }]));
}

export async function rhOverview(user, data) {
  if (user.role !== 'RH_ADMIN') return forbidden;
  const t = await load();
  const known = people(data);
  const entretiens = t.entretiens.map(e => ({
    id: e.id, campagne_id: e.campagne_id, collaborateur_id: e.collaborateur_id, evaluateur_id: e.evaluateur_id,
    type: e.type, annee: Number(e.annee), statut: e.statut, date_prevue: e.date_prevue, date_signature: e.date_signature,
    evaluation_globale: e.evaluation_globale, approuve: bool(e.approuve_par_collaborateur), finalise: bool(e.finalise_par_manager)
  }));
  const objectifs = t.objectifs.map(o => ({
    id: o.id, entretien_id: o.entretien_id, libelle: o.libelle, indicateur: o.indicateur, echeance: o.echeance,
    poids: Number(o.poids), statut_suivi: o.statut_suivi, date_derniere_maj: o.date_derniere_maj
  }));
  const missing = new Set(entretiens.map(e => e.collaborateur_id).filter(id => !known[id]));
  // Notes de compétences du dernier entretien annuel signé de chaque collaborateur.
  const latest = new Map();
  for (const e of t.entretiens) {
    if (e.type !== 'Annuel' || e.statut !== 'Signé') continue;
    const current = latest.get(e.collaborateur_id);
    if (!current || Number(e.annee) > Number(current.annee)) latest.set(e.collaborateur_id, e);
  }
  const latestIds = new Map([...latest.values()].map(e => [e.id, e]));
  const parCompetence = {}, parPersonne = {};
  for (const c of t.competences) {
    const e = latestIds.get(c.entretien_id), note = Number(c.note);
    if (!e || !note) continue;
    (parCompetence[c.competence] ||= { total: 0, nb: 0 }); parCompetence[c.competence].total += note; parCompetence[c.competence].nb++;
    (parPersonne[e.collaborateur_id] ||= { total: 0, nb: 0, annee: Number(e.annee) }); parPersonne[e.collaborateur_id].total += note; parPersonne[e.collaborateur_id].nb++;
  }
  const average = map => Object.fromEntries(Object.entries(map).map(([k, v]) => [k, { moyenne: Math.round(10 * v.total / v.nb) / 10, nb: v.nb, ...(v.annee ? { annee: v.annee } : {}) }]));
  return {
    today: '2026-11-18',
    campagnes: t.campagnes.map(c => ({ ...c, annee: Number(c.annee) })),
    entretiens, objectifs,
    potentiels: Object.fromEntries(t.potentiels.map(p => [p.collaborateur_id, Number(p.potentiel)])),
    echelle: t.echelle.map(s => ({ libelle: s.libelle, valeur: Number(s.valeur), colonne_9box: Number(s.colonne_9box) })),
    people: known,
    services: data.services || {},
    collaborateursHorsReferentiel: missing.size,
    notesParCompetence: average(parCompetence),
    notesParPersonne: average(parPersonne)
  };
}

export async function rhDetail(user, data, id) {
  if (user.role !== 'RH_ADMIN') return forbidden;
  const t = await load();
  const entretien = t.entretiens.find(e => e.id === id);
  if (!entretien) return { error: 'Entretien introuvable.', code: 404 };
  const objectifs = t.objectifs.filter(o => o.entretien_id === id).sort((a, b) => a.ordre - b.ordre);
  const ids = new Set(objectifs.map(o => o.id));
  return {
    entretien,
    campagne: t.campagnes.find(c => c.id === entretien.campagne_id) || null,
    competences: t.competences.filter(c => c.entretien_id === id).sort((a, b) => a.ordre - b.ordre),
    objectifs,
    suivis: t.suivis.filter(s => ids.has(s.objectif_id)).sort((a, b) => a.date_maj.localeCompare(b.date_maj)),
    potentiel: Number(t.potentiels.find(p => p.collaborateur_id === entretien.collaborateur_id)?.potentiel) || null,
    people: people(data)
  };
}
