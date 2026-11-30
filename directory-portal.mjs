// Annuaire · widgets « Nouveaux arrivants », « Événements RH » et « Actualités RH ».
// Lecture seule des jeux fictifs du portail (data/demo-sirh-complet) et enregistrement des
// messages de bienvenue dans le dossier d'exécution (ignoré par Git, isolé en bac à sable).
// Minimisation : l'Annuaire ne reçoit jamais la date d'embauche, seulement l'ordre des arrivées.
// Aucun e-mail n'est envoyé : le message apparaît dans Mon espace de la personne accueillie.
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { dataFile, runtimeDirectory } from './core-data.mjs';
import { canLogin, isFormer } from './staff-policy.mjs';
import { isNewHire } from './core-auth.mjs';

const PORTAL_DIRECTORY = fileURLToPath(new URL('./data/demo-sirh-complet/', import.meta.url));
const WELCOME_FILE = path.resolve(runtimeDirectory, 'bienvenues.json');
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
async function loadData() { return JSON.parse(await readFile(dataFile, 'utf8')); }
async function loadWelcomes() {
  if (!existsSync(WELCOME_FILE)) return [];
  try { const list = JSON.parse(await readFile(WELCOME_FILE, 'utf8')); return Array.isArray(list) ? list : []; }
  catch { return []; }
}
async function saveWelcomes(list) {
  await mkdir(path.dirname(WELCOME_FILE), { recursive: true, mode: 0o700 });
  const temporary = WELCOME_FILE + '.tmp';
  await writeFile(temporary, JSON.stringify(list.slice(-MAX_STORED), null, 1), { mode: 0o600 });
  await rename(temporary, WELCOME_FILE);
}

/** Audience « RH » réservée aux administrateurs RH ; « TOUS » visible de chacun. */
export function visibleForRole(audience, role) {
  const value = String(audience || 'TOUS').toUpperCase();
  return value === 'TOUS' || (value === 'RH' && role === 'RH_ADMIN') || (value === 'MANAGERS' && ['MANAGER', 'RH_ADMIN'].includes(role));
}

export async function readDirectoryPortal({ userId, today = new Date() }) {
  const data = await loadData();
  const user = data.collaborateurs.find(person => person.id === userId);
  if (!user || isFormer(user)) return fail(403, 'Accès refusé.');
  const [news, reactions, events] = await Promise.all([
    readPortalFile('38_portail_actualites.csv'),
    readPortalFile('39_portail_reactions.csv'),
    readPortalFile('40_portail_evenements.csv'),
  ]);
  const reactionCount = new Map();
  reactions.forEach(item => reactionCount.set(item.id_actualite, (reactionCount.get(item.id_actualite) || 0) + 1));
  const actualites = news.filter(item => visibleForRole(item.audience, user.role))
    .sort((a, b) => String(b.date_publication).localeCompare(String(a.date_publication)) || String(b.id_actualite).localeCompare(String(a.id_actualite)))
    .map(item => ({ id: item.id_actualite, titre: item.titre, categorie: item.categorie, date: item.date_publication, resume: item.resume, auteur: item.auteur, reactions: reactionCount.get(item.id_actualite) || 0 }));
  const evenements = events.filter(item => visibleForRole(item.audience, user.role))
    .sort((a, b) => `${a.date_evenement} ${a.heure}`.localeCompare(`${b.date_evenement} ${b.heure}`))
    .map(item => ({ id: item.id_evenement, titre: item.titre, date: item.date_evenement, heure: item.heure, lieu: item.lieu, type: item.type, description: item.description }));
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
