// Annuaire · widgets « Nouveaux arrivants », « Événements RH » et « Actualités RH ».
// Lecture seule des jeux fictifs du portail (data/demo-sirh-complet) et enregistrement des
// messages de bienvenue : dossier d'exécution en local (isolé en bac à sable), Supabase sur Vercel
// (roster-store.mjs : référentiel et petits fichiers JSON, comme les autres modules de l'étape 12).
// Minimisation : l'Annuaire ne reçoit jamais la date d'embauche, seulement l'ordre des arrivées.
// Aucun e-mail n'est envoyé : le message apparaît dans Mon espace de la personne accueillie.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runtimeDirectory } from './core-data.mjs';
import { loadJsonStore, readRoster, saveJsonStore } from './roster-store.mjs';
import { canLogin, isFormer } from './staff-policy.mjs';
import { isNewHire } from './core-auth.mjs';

const PORTAL_DIRECTORY = fileURLToPath(new URL('./data/demo-sirh-complet/', import.meta.url));
const WELCOME_FILE = path.resolve(runtimeDirectory, 'bienvenues.json');
// Événements et actualités gérés par les RH (Administration). Au premier accès, la liste part des jeux de démonstration.
const PORTAL_FILE = path.resolve(runtimeDirectory, 'portail-annuaire.json');
export const EVENT_TYPES = { VIE_EQUIPE: 'Vie d’équipe', FORMATION: 'Formation', INFORMATION: 'Information', INTEGRATION: 'Intégration', RSE: 'RSE' };
export const AUDIENCES = { TOUS: 'Tout le monde', MANAGERS: 'Managers et RH', RH: 'RH uniquement' };
const TEXT_MAX = 600;
export const WELCOME_MAX = 280;
const MAX_STORED = 2000;

const fail = (code, error) => ({ code, error });
const fullName = person => [person?.prenom, person?.nom].filter(Boolean).join(' ');

/** Lecture CSV minimale (séparateur virgule, guillemets doubles possibles). */
export function parseCsv(text) {
  const rows = [];
  let row = [], field = '', quoted = false;
  const source = String(text || '').replace(/^﻿/, '');
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (quoted) {
      if (char === '"' && source[i + 1] === '"') { field += '"'; i++; }
      else if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"') quoted = true;
    else if (char === ',') { row.push(field); field = ''; }
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && source[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some(value => value !== '')) rows.push(row);
      row = [];
    } else field += char;
  }
  row.push(field);
  if (row.some(value => value !== '')) rows.push(row);
  const [head = [], ...body] = rows;
  return body.map(values => Object.fromEntries(head.map((key, index) => [key.trim(), (values[index] ?? '').trim()])));
}

async function readPortalFile(name) {
  try { return parseCsv(await readFile(path.join(PORTAL_DIRECTORY, name), 'utf8')); }
  catch (error) { if (error.code === 'ENOENT') return []; throw error; }
}
const loadData = () => readRoster();

const eventOf = row => ({ id: row.id_evenement, titre: row.titre, date: row.date_evenement, heure: row.heure, lieu: row.lieu, type: row.type, audience: row.audience || 'TOUS', description: row.description });
const newsOf = row => ({ id: row.id_actualite, titre: row.titre, categorie: row.categorie, date: row.date_publication, audience: row.audience || 'TOUS', resume: row.resume, auteur: row.auteur });
/** Événements et actualités : liste gérée par les RH, sinon jeux de démonstration du portail. */
export async function loadPortalContent() {
  const stored = await loadJsonStore(PORTAL_FILE, null).catch(() => null);
  if (stored && Array.isArray(stored.evenements) && Array.isArray(stored.actualites)) return stored;
  const [news, events] = await Promise.all([readPortalFile('38_portail_actualites.csv'), readPortalFile('40_portail_evenements.csv')]);
  return { evenements: events.map(eventOf), actualites: news.map(newsOf) };
}
const byEventDate = (a, b) => `${a.date} ${a.heure || ''}`.localeCompare(`${b.date} ${b.heure || ''}`);
const byNewsDate = (a, b) => String(b.date).localeCompare(String(a.date)) || String(b.id).localeCompare(String(a.id));
const validDay = value => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(new Date(`${value}T12:00:00Z`).getTime()) && new Date(`${value}T12:00:00Z`).toISOString().slice(0, 10) === value;
const clean = (value, max) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

/** Vue Administration : toutes les audiences, triées comme dans l'Annuaire. */
export async function readPortalAdmin() {
  const content = await loadPortalContent();
  return { evenements: [...content.evenements].sort(byEventDate), actualites: [...content.actualites].sort(byNewsDate), types: EVENT_TYPES, audiences: AUDIENCES };
}

/** Ajout, modification ou suppression d'un événement ou d'une actualité (administrateur RH). */
export async function savePortalItem({ actor, action = 'save', kind, id = '', item = {}, now = new Date() }) {
  if (actor?.role !== 'RH_ADMIN') return fail(403, 'Réservé à l’administrateur RH.');
  if (!['evenement', 'actualite'].includes(kind)) return fail(400, 'Type de contenu inconnu.');
  const content = await loadPortalContent();
  const list = kind === 'evenement' ? content.evenements : content.actualites;
  const noun = kind === 'evenement' ? 'Événement' : 'Actualité';
  if (action === 'delete') {
    const index = list.findIndex(entry => entry.id === id);
    if (index < 0) return fail(404, `${noun} introuvable.`);
    const [removed] = list.splice(index, 1);
    await saveJsonStore(PORTAL_FILE, content);
    return { ok: true, kind, id, titre: removed.titre, journalSummary: `${noun} supprimé${kind === 'actualite' ? 'e' : ''} : « ${removed.titre} »` };
  }
  const titre = clean(item.titre, 120), date = clean(item.date, 10), audience = String(item.audience || 'TOUS').toUpperCase();
  if (titre.length < 3) return fail(400, 'Indiquez un titre (3 caractères au moins).');
  if (!validDay(date)) return fail(400, 'Indiquez une date valide.');
  if (!AUDIENCES[audience]) return fail(400, 'Choisissez qui voit ce contenu.');
  let entry;
  if (kind === 'evenement') {
    const heure = clean(item.heure, 5), type = String(item.type || '').toUpperCase();
    if (heure && !/^([01]\d|2[0-3]):[0-5]\d$/.test(heure)) return fail(400, 'Heure invalide (format 09:30).');
    if (!EVENT_TYPES[type]) return fail(400, 'Choisissez un type d’événement.');
    entry = { titre, date, heure, lieu: clean(item.lieu, 120), type, audience, description: clean(item.description, TEXT_MAX) };
  } else {
    const categorie = clean(item.categorie, 60);
    if (!categorie) return fail(400, 'Indiquez une catégorie (par exemple Formation, Documents).');
    entry = { titre, date, categorie, audience, resume: clean(item.resume, TEXT_MAX), auteur: clean(item.auteur, 60) || 'RH' };
  }
  const existing = id ? list.find(row => row.id === id) : null;
  if (id && !existing) return fail(404, `${noun} introuvable.`);
  if (existing) Object.assign(existing, entry);
  else list.push({ id: `${kind === 'evenement' ? 'EVT' : 'ACTU'}-${now.getTime().toString(36).toUpperCase()}`, ...entry });
  await saveJsonStore(PORTAL_FILE, content);
  const saved = existing || list.at(-1);
  return { ok: true, kind, item: saved, journalSummary: `${noun} ${existing ? 'modifié' : 'publié'}${kind === 'actualite' ? 'e' : ''} : « ${saved.titre} » (${date})` };
}
async function loadWelcomes() {
  try { const list = await loadJsonStore(WELCOME_FILE, []); return Array.isArray(list) ? list : []; }
  catch { return []; }
}
const saveWelcomes = list => saveJsonStore(WELCOME_FILE, list.slice(-MAX_STORED));

/** Audience « RH » réservée aux administrateurs RH ; « TOUS » visible de chacun. */
export function visibleForRole(audience, role) {
  const value = String(audience || 'TOUS').toUpperCase();
  return value === 'TOUS' || (value === 'RH' && role === 'RH_ADMIN') || (value === 'MANAGERS' && ['MANAGER', 'RH_ADMIN'].includes(role));
}

export async function readDirectoryPortal({ userId, today = new Date() }) {
  const data = await loadData();
  const user = data.collaborateurs.find(person => person.id === userId);
  if (!user || isFormer(user)) return fail(403, 'Accès refusé.');
  const [content, reactions] = await Promise.all([loadPortalContent(), readPortalFile('39_portail_reactions.csv')]);
  const reactionCount = new Map();
  reactions.forEach(item => reactionCount.set(item.id_actualite, (reactionCount.get(item.id_actualite) || 0) + 1));
  const actualites = content.actualites.filter(item => visibleForRole(item.audience, user.role)).sort(byNewsDate)
    .map(item => ({ id: item.id, titre: item.titre, categorie: item.categorie, date: item.date, resume: item.resume, auteur: item.auteur, reactions: reactionCount.get(item.id) || 0 }));
  const evenements = content.evenements.filter(item => visibleForRole(item.audience, user.role)).sort(byEventDate)
    .map(item => ({ id: item.id, titre: item.titre, date: item.date, heure: item.heure, lieu: item.lieu, type: item.type, description: item.description }));
  // Ordre des arrivées (la plus récente d'abord), sans jamais exposer la date d'embauche.
  const arrivees = data.collaborateurs
    .filter(person => !isFormer(person) && isNewHire(person.date_embauche, today))
    .sort((a, b) => String(b.date_embauche).localeCompare(String(a.date_embauche)) || fullName(a).localeCompare(fullName(b), 'fr'))
    .map(person => person.id);
  const welcomes = await loadWelcomes();
  const byId = new Map(data.collaborateurs.map(person => [person.id, person]));
  return {
    actualites, evenements, arrivees,
    bienvenues: {
      envoyees: welcomes.filter(entry => entry.from === user.id).map(entry => entry.to),
      recues: welcomes.filter(entry => entry.to === user.id)
        .sort((a, b) => String(b.at).localeCompare(String(a.at)))
        .map(entry => ({ fromId: entry.from, fromName: fullName(byId.get(entry.from)) || 'Un collègue', fromPoste: byId.get(entry.from)?.intitule_poste || '', message: entry.message, at: entry.at })),
    },
  };
}

export async function sendWelcome({ userId, toId, message, now = new Date() }) {
  const text = String(message ?? '').trim();
  if (!text) return fail(400, 'Écrivez quelques mots de bienvenue.');
  if (text.length > WELCOME_MAX) return fail(400, `Votre message dépasse ${WELCOME_MAX} caractères.`);
  const data = await loadData();
  const user = data.collaborateurs.find(person => person.id === userId);
  if (!user || !canLogin(user)) return fail(403, 'Compte indisponible.');
  const target = data.collaborateurs.find(person => person.id === String(toId || ''));
  if (!target || isFormer(target)) return fail(404, 'Collaborateur introuvable.');
  if (target.id === user.id) return fail(400, 'Vous ne pouvez pas vous souhaiter la bienvenue.');
  if (!isNewHire(target.date_embauche, now)) return fail(409, 'Le message de bienvenue concerne les arrivées des trois derniers mois.');
  const welcomes = await loadWelcomes();
  const existing = welcomes.find(entry => entry.from === user.id && entry.to === target.id);
  if (existing) Object.assign(existing, { message: text, at: now.toISOString() });
  else welcomes.push({ from: user.id, to: target.id, message: text, at: now.toISOString() });
  await saveWelcomes(welcomes);
  return { success: true, to: target.id, toName: fullName(target), envoyees: welcomes.filter(entry => entry.from === user.id).map(entry => entry.to) };
}
