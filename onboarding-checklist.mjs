// F3 · Mon parcours d'arrivée (CDC 6.5 et 8.2).
// Checklist d'intégration d'un nouvel arrivant : le manager direct (ou le service RH) coche
// les étapes ; le salarié suit sa progression et la date de fin de sa période d'essai.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { dataFile, runtimeDirectory } from './core-data.mjs';
import { canLogin, isFormer } from './staff-policy.mjs';
import { isNewHire } from './core-auth.mjs';

const FILE = path.resolve(runtimeDirectory, 'parcours-arrivee.json');

export const ONBOARDING_STEPS = Object.freeze([
  { key: 'accueil-rh', label: 'Accueil par le service RH', hint: 'Présentation de l’entreprise, du règlement intérieur et des avantages.' },
  { key: 'materiel', label: 'Remise du matériel', hint: 'Ordinateur, badge, téléphone si besoin.' },
  { key: 'acces-informatiques', label: 'Accès informatiques', hint: 'Compte Synapse 360, messagerie et outils du service.' },
  { key: 'equipe', label: 'Présentation de l’équipe', hint: 'Rencontre avec l’équipe et les interlocuteurs clés.' },
  { key: 'formation', label: 'Formation d’intégration', hint: 'Parcours de formation prévu pour le poste.' },
  { key: 'point-essai', label: 'Point de fin de période d’essai', hint: 'Entretien avec le manager avant la fin de la période d’essai.' },
]);

const fail = (code, error) => ({ code, error });
const fullName = person => [person?.prenom, person?.nom].filter(Boolean).join(' ');
// Référentiel et état des parcours : fichiers en local, Supabase sur Vercel (roster-store.mjs).
const loadData = async () => (await import('./roster-store.mjs')).readRoster();
const loadStore = async () => (await import('./roster-store.mjs')).loadJsonStore(FILE, {});
const saveStore = async store => (await import('./roster-store.mjs')).saveJsonStore(FILE, store);

function access(user, person) {
  if (!user || !person) return { read: false, write: false };
  const manager = person.id_manager === user.id && user.id !== person.id;
  const rh = user.role === 'RH_ADMIN';
  return { read: rh || manager || user.id === person.id, write: rh || manager };
}

function view(person, entry, rights) {
  const steps = ONBOARDING_STEPS.map(step => ({ ...step, ...(entry?.[step.key] || { done: false }) }));
  return {
    empId: person.id,
    name: fullName(person),
    dateEmbauche: person.date_embauche || null,
    finEssai: person.date_fin_periode_essai_simulee || null,
    steps,
    done: steps.filter(step => step.done).length,
    total: steps.length,
    canEdit: rights.write,
  };
}

export async function getOnboarding({ userId, empId }) {
  const data = await loadData();
  const user = data.collaborateurs.find(item => item.id === userId);
  const person = data.collaborateurs.find(item => item.id === (empId || userId));
  if (!person || isFormer(person)) return fail(404, 'Collaborateur introuvable.');
  const rights = access(user, person);
  if (!rights.read) return fail(403, 'Accès refusé.');
  if (!isNewHire(person.date_embauche)) return { onboarding: null };
  const store = await loadStore();
  return { onboarding: view(person, store[person.id], rights) };
}

export async function checkOnboardingStep({ userId, empId, key, done }) {
  if (!ONBOARDING_STEPS.some(step => step.key === key)) return fail(400, 'Étape inconnue.');
  const data = await loadData();
  const user = data.collaborateurs.find(item => item.id === userId);
  const person = data.collaborateurs.find(item => item.id === empId);
  if (!user || !canLogin(user)) return fail(403, 'Compte indisponible.');
  if (!person || isFormer(person)) return fail(404, 'Collaborateur introuvable.');
  const rights = access(user, person);
  if (!rights.write) return fail(403, 'Seuls le manager direct et le service RH cochent les étapes.');
  if (!isNewHire(person.date_embauche)) return fail(409, 'Le parcours d’arrivée concerne les 3 premiers mois.');
  const store = await loadStore();
  store[person.id] = store[person.id] || {};
  store[person.id][key] = done ? { done: true, by: fullName(user), at: new Date().toISOString() } : { done: false };
  await saveStore(store);
  return { success: true, empId: person.id, onboarding: view(person, store[person.id], rights) };
}
