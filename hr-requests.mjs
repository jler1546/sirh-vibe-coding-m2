// Demandes RH « libres » depuis Mon espace : RIB, formation, matériel, autre demande.
// Les congés, absences, attestations et coordonnées gardent leurs parcours existants.
// Stockage dans le répertoire d'exécution (isolé par révision dans le bac à sable de démo).
import { runtimeDirectory } from './core-data.mjs';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

const FILE = path.resolve(runtimeDirectory, 'hr-requests.json');

export const HR_REQUEST_TYPES = {
  question: 'Question RH',
  dossier: 'Correction du dossier professionnel',
  rib: 'Changement de RIB',
  formation: 'Demande de formation',
  materiel: 'Demande de matériel',
  autre: 'Autre demande RH',
};

// Fichier en local ; sur Vercel, enregistrement Supabase (roster-store.mjs).
async function load() {
  try { return await (await import('./roster-store.mjs')).loadJsonStore(FILE, []); } catch { return []; }
}
async function save(list) {
  await (await import('./roster-store.mjs')).saveJsonStore(FILE, list);
}

export async function submitHrRequest({ user, type, detail }) {
  if (!HR_REQUEST_TYPES[type]) return { error: 'Type de demande inconnu.', code: 400 };
  const text = String(detail || '').trim();
  if (text.length < 3) return { error: 'Précisez votre demande en quelques mots.', code: 400 };
  if (text.length > 1000) return { error: 'La demande dépasse 1 000 caractères.', code: 400 };
  const list = await load();
  const request = {
    id: randomUUID(), empId: user.id, empName: [user.prenom, user.nom].filter(Boolean).join(' '),
    type, label: HR_REQUEST_TYPES[type], detail: text, status: 'pending', submittedDate: new Date().toISOString(),
  };
  list.push(request);
  await save(list);
  return { request };
}

export async function listHrRequests({ user }) {
  const list = await load();
  const mine = list.filter(item => item.empId === user.id).sort((a, b) => b.submittedDate.localeCompare(a.submittedDate));
  const toReview = user.role === 'RH_ADMIN' ? list.filter(item => item.status === 'pending' && item.empId !== user.id) : [];
  return { mine, toReview };
}

export async function reviewHrRequest({ user, id, decision, message }) {
  if (user.role !== 'RH_ADMIN') return { error: 'Réservé au service RH.', code: 403 };
  if (!['done', 'rejected'].includes(decision)) return { error: 'Décision invalide.', code: 400 };
  const list = await load();
  const request = list.find(item => item.id === id);
  if (!request) return { error: 'Demande introuvable.', code: 404 };
  if (request.status !== 'pending') return { error: 'Demande déjà traitée.', code: 409 };
  Object.assign(request, { status: decision, reviewMessage: String(message || '').trim().slice(0, 500), reviewedDate: new Date().toISOString(), reviewerId: user.id });
  await save(list);
  return { request };
}
