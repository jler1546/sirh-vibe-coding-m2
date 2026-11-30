// Suivi des échéances (lot 2) · Démarches de sortie : ouvertes quand la RH valide une fin de contrat,
// de stage ou une fin de période d'essai. Le service RH et le manager direct cochent les étapes ;
// le salarié n'y a pas accès. Fichier : <runtime>/parcours-depart.json (jamais versionné).
import { readFile, writeFile, mkdir, rename } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { dataFile, runtimeDirectory } from './core-data.mjs';
import { canLogin } from './staff-policy.mjs';

const FILE = path.resolve(runtimeDirectory, 'parcours-depart.json');
const step = (key, label, hint) => ({ key, label, hint });
// Étapes par type de sortie. À valider par l'équipe RH (pièces et délais selon la convention applicable).
export const OFFBOARDING_STEPS = Object.freeze({
  cdd: Object.freeze([
    step('indemnite', 'Indemnité de fin de contrat vérifiée', '10 % de la rémunération brute totale, sauf exceptions (CDI proposé et refusé, contrat saisonnier, étudiant…).'),
    step('certificat', 'Certificat de travail remis', 'Remis le dernier jour du contrat.'),
    step('solde', 'Solde de tout compte établi', 'Salaire, congés payés non pris, indemnité de fin de contrat.'),
    step('france-travail', 'Attestation France Travail transmise', 'Transmise au salarié et à France Travail.'),
    step('materiel', 'Matériel et badge restitués', 'Ordinateur, téléphone, badge, clés.'),
    step('acces', 'Accès informatiques désactivés', 'Le dernier jour, après la remise du matériel.'),
  ]),
  stage: Object.freeze([
    step('attestation-stage', 'Attestation de stage remise', 'Durée du stage et gratification versée.'),
    step('gratification', 'Dernière gratification versée', 'Au prorata des jours de présence.'),
    step('materiel', 'Matériel et badge restitués', 'Ordinateur, téléphone, badge, clés.'),
    step('acces', 'Accès informatiques désactivés', 'Le dernier jour, après la remise du matériel.'),
  ]),
  essai: Object.freeze([
    step('notification', 'Rupture notifiée par écrit', 'Lettre remise en main propre contre décharge ou recommandée, en respectant le délai de prévenance.'),
    step('certificat', 'Certificat de travail remis', 'Remis le dernier jour.'),
    step('solde', 'Solde de tout compte établi', 'Salaire et congés payés non pris.'),
    step('france-travail', 'Attestation France Travail transmise', 'Transmise au salarié et à France Travail.'),
    step('materiel', 'Matériel et badge restitués', 'Ordinateur, téléphone, badge, clés.'),
    step('acces', 'Accès informatiques désactivés', 'Le dernier jour, après la remise du matériel.'),
  ]),
});

const fail = (code, error) => ({ code, error });
const fullName = person => [person?.prenom, person?.nom].filter(Boolean).join(' ');
// Référentiel et état des démarches : fichiers en local, Supabase sur Vercel (roster-store.mjs).
const loadData = async () => (await import('./roster-store.mjs')).readRoster();
const loadStore = async () => (await import('./roster-store.mjs')).loadJsonStore(FILE, {});
const saveStore = async store => (await import('./roster-store.mjs')).saveJsonStore(FILE, store);
function access(user, person) {
  if (!user || !person || user.id === person.id) return { read: false, write: false };
  const allowed = user.role === 'RH_ADMIN' || (user.role === 'MANAGER' && person.id_manager === user.id);
  return { read: allowed, write: allowed };
}
function view(person, entry, rights) {
  const steps = (OFFBOARDING_STEPS[entry.kind] || []).map(item => ({ ...item, ...(entry.steps?.[item.key] || { done: false }) }));
  return { empId: person.id, name: fullName(person), kind: entry.kind, date: entry.date, motif: entry.motif, openedBy: entry.openedBy, openedAt: entry.openedAt,
    steps, done: steps.filter(item => item.done).length, total: steps.length, canEdit: rights.write };
}

/** Ouverture (ou mise à jour) des démarches de sortie après une décision validée. Les étapes déjà cochées sont gardées. */
export async function openOffboarding({ actor, empId, exit }) {
  if (!OFFBOARDING_STEPS[exit?.kind]) return fail(400, 'Type de sortie inconnu.');
  const store = await loadStore();
  const previous = store[empId];
  store[empId] = { kind: exit.kind, date: exit.date, motif: exit.motif, openedBy: fullName(actor), openedAt: new Date().toISOString(), steps: previous?.kind === exit.kind ? previous.steps || {} : {} };
  await saveStore(store);
  return { success: true };
}

/** Referme des démarches de sortie ouvertes par une décision annulée, si aucune étape n'a été cochée. */
export async function closeUntouchedOffboarding(empId, date) {
  const store = await loadStore();
  const entry = store[empId];
  if (!entry || (date && entry.date !== date) || Object.values(entry.steps || {}).some(Boolean)) return false;
  delete store[empId];
  await saveStore(store);
  return true;
}

export async function getOffboarding({ userId, empId }) {
  const data = await loadData();
  const user = data.collaborateurs.find(item => item.id === userId);
  const person = data.collaborateurs.find(item => item.id === empId);
  if (!person) return fail(404, 'Collaborateur introuvable.');
  const rights = access(user, person);
  if (!rights.read) return fail(403, 'Accès refusé.');
  const entry = (await loadStore())[person.id];
  return { offboarding: entry ? view(person, entry, rights) : null };
}

export async function checkOffboardingStep({ userId, empId, key, done }) {
  const data = await loadData();
  const user = data.collaborateurs.find(item => item.id === userId);
  const person = data.collaborateurs.find(item => item.id === empId);
  if (!user || !canLogin(user)) return fail(403, 'Compte indisponible.');
  if (!person) return fail(404, 'Collaborateur introuvable.');
  const rights = access(user, person);
  if (!rights.write) return fail(403, 'Seuls le manager direct et le service RH cochent les démarches de sortie.');
  const store = await loadStore();
  const entry = store[person.id];
  if (!entry) return fail(404, 'Aucune démarche de sortie ouverte pour ce collaborateur.');
  if (!(OFFBOARDING_STEPS[entry.kind] || []).some(item => item.key === key)) return fail(400, 'Étape inconnue.');
  entry.steps = entry.steps || {};
  entry.steps[key] = done ? { done: true, by: fullName(user), at: new Date().toISOString() } : { done: false };
  await saveStore(store);
  const label = OFFBOARDING_STEPS[entry.kind].find(item => item.key === key).label;
  return { success: true, empId: person.id, offboarding: view(person, entry, rights), journalSummary: `${label} : ${done ? 'fait' : 'à refaire'}` };
}
