// F3 · Mon parcours d'arrivée (CDC 6.5 et 8.2).
// Checklist d'intégration d'un nouvel arrivant : le manager direct (ou le service RH) coche
// les étapes ; le salarié suit sa progression et la date de fin de sa période d'essai.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { dataFile, runtimeDirectory } from './core-data.mjs';
import { canLogin, isFormer } from './staff-policy.mjs';
import { isNewHire } from './core-auth.mjs';
import { suiviHref } from './adp-essai.mjs';

const FILE = path.resolve(runtimeDirectory, 'parcours-arrivee.json');

export const ONBOARDING_STEPS = Object.freeze([
  { key: 'accueil-rh', label: 'Accueil par le service RH', hint: 'Présentation de l’entreprise, du règlement intérieur et des avantages.' },
  { key: 'materiel', label: 'Remise du matériel', hint: 'Ordinateur, badge, téléphone si besoin.' },
  { key: 'acces-informatiques', label: 'Accès informatiques', hint: 'Compte Synapse 360, messagerie et outils du service.' },
  { key: 'equipe', label: 'Présentation de l’équipe', hint: 'Rencontre avec l’équipe et les interlocuteurs clés.' },
  { key: 'formation', label: 'Formation d’intégration', hint: 'Parcours de formation prévu pour le poste.' },
  // Étapes cochées automatiquement dès que l'information est saisie dans le dossier (Administration du personnel → Suivi RH).
  { key: 'visite-medicale', label: 'Visite d’information et de prévention', hint: 'À organiser dans les 3 mois suivant l’embauche. Cochée dès qu’une visite est enregistrée dans le dossier.', auto: 'visite', anchor: 'medical' },
  { key: 'periode-essai', label: 'Période d’essai renseignée', hint: 'Fin prévue, renouvellement ou confirmation, dans le dossier. Cochée dès qu’un événement est saisi.', auto: 'essai', anchor: 'essai' },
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

// État des étapes automatiques : visite enregistrée, période d'essai renseignée, ou sans objet (stage, prestataire).
async function autoState(person) {
  const [{ readVisits }, { trialApplies, trialFilledIds }] = await Promise.all([import('./adp-medical.mjs'), import('./adp-essai.mjs')]);
  const [visits, filled] = await Promise.all([readVisits().catch(() => []), trialFilledIds().catch(() => new Set())]);
  const exempt = !trialApplies(person);
  const visit = visits.filter(item => item.empId === person.id && item.date).sort((a, b) => String(b.date).localeCompare(String(a.date)))[0]?.date
    || person.date_derniere_visite_medicale || null;
  const essai = filled.has(person.id) || Boolean(person.date_confirmation_essai || person.date_fin_essai_renouvelee);
  return { visite: exempt ? 'exempt' : visit ? { at: visit } : null, essai: exempt ? 'exempt' : essai ? { at: null } : null };
}

export { suiviHref } from './adp-essai.mjs';

function view(person, entry, rights, auto = {}, isRh = false) {
  const steps = ONBOARDING_STEPS.map(step => {
    if (!step.auto) return { ...step, ...(entry?.[step.key] || { done: false }) };
    const state = auto[step.auto];
    const base = { ...step, automatic: true, exempt: state === 'exempt', done: Boolean(state) };
    if (state && state !== 'exempt' && state.at) base.at = state.at;
    if (!state && isRh) base.href = suiviHref(person.id, step.anchor);
    return base;
  });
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
  return { onboarding: view(person, store[person.id], rights, await autoState(person), user?.role === 'RH_ADMIN') };
}

export async function checkOnboardingStep({ userId, empId, key, done }) {
  if (!ONBOARDING_STEPS.some(step => step.key === key)) return fail(400, 'Étape inconnue.');
  if (ONBOARDING_STEPS.find(step => step.key === key).auto) return fail(400, 'Cette étape se coche automatiquement quand l’information est saisie dans le dossier.');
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
  return { success: true, empId: person.id, onboarding: view(person, store[person.id], rights, await autoState(person), user.role === 'RH_ADMIN') };
}
