// Période d'essai renseignée dans le dossier collaborateur (Administration du personnel, rubrique « Suivi RH »).
// Historique : chaque saisie ajoute un événement daté et signé (début, renouvellement, confirmation, rupture, note).
// Confirmation, renouvellement et rupture mettent aussi la fiche à jour par applyAlertDecisionFields (mêmes champs,
// mêmes contrôles et même journal que le suivi des décisions) : les alertes et la cloche suivent sans autre changement.
// Fichier : <runtime>/adp-periodes-essai.json (Supabase sur Vercel, via roster-store.mjs).
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { runtimeDirectory } from './core-data.mjs';
import { addCalendarMonths, civilToday, isCivilDate } from './alert-dates.js';
import { normalizedCategory, probationDuration } from './periodeEssaiAlertService.js';
import { ALERT_CONFIG } from './alert-config.js';

const FILE = path.resolve(runtimeDirectory, 'adp-periodes-essai.json');
const EXIT_MOTIF = 'Fin de période d’essai';
let queue = Promise.resolve();
const serialized = task => (queue = queue.then(task, task));
const loadStore = async () => (await import('./roster-store.mjs')).loadJsonStore(FILE, []);
const saveStore = async entries => (await import('./roster-store.mjs')).saveJsonStore(FILE, entries);
const fullName = person => [person?.prenom, person?.nom].filter(Boolean).join(' ');

export const TRIAL_EVENT_LABELS = Object.freeze({
  debut: 'Période d’essai prévue',
  renouvellement: 'Renouvellement',
  confirmation: 'Confirmation',
  rupture: 'Rupture pendant l’essai',
  note: 'Note',
});
/** Lien vers la rubrique « Essai et suivi médical » du dossier administratif (RH uniquement). */
export const suiviHref = (empId, anchor) => `/core-rh.html?${new URLSearchParams({ view: 'adp', employee: empId, section: 'suivi', focus: anchor })}#dossiers`;
// Pas de période d'essai suivie pour les stages et les prestataires.
export const trialApplies = person => !['Stage', 'Freelance'].includes(person?.type_contrat) && person?.categorie_personnel !== 'Prestataire';

const byDate = (a, b) => String(a.date).localeCompare(String(b.date)) || String(a.createdAt || '').localeCompare(String(b.createdAt || ''));

/** Situation de la période d'essai à partir de la fiche et des événements saisis. */
export function trialSummary(person, events = [], today = civilToday()) {
  const own = events.filter(event => event.empId === person.id).sort(byDate);
  if (!trialApplies(person)) return { applies: false, status: 'sans-objet', events: own };
  const last = kind => own.filter(event => event.kind === kind).at(-1) || null;
  const planned = last('debut');
  const months = person.type_contrat === 'CDI' ? probationDuration(person.classification) : null;
  const defaultEnd = months && isCivilDate(person.date_embauche) ? addCalendarMonths(person.date_embauche, months)
    : isCivilDate(person.date_fin_periode_essai_simulee) ? person.date_fin_periode_essai_simulee : null;
  const initialEnd = planned?.dateFin || defaultEnd;
  const renewal = last('renouvellement');
  const renewedEnd = renewal?.dateFin || (isCivilDate(person.date_fin_essai_renouvelee) ? person.date_fin_essai_renouvelee : null);
  const end = renewedEnd || initialEnd;
  const confirmedOn = last('confirmation')?.date || (isCivilDate(person.date_confirmation_essai) ? person.date_confirmation_essai : null);
  const brokenOn = last('rupture')?.date || (person.motif_sortie === EXIT_MOTIF && isCivilDate(person.date_sortie) ? person.date_sortie : null);
  const status = brokenOn ? 'rompue' : confirmedOn ? 'confirmee' : !end ? 'a-renseigner'
    : end < today ? 'terminee' : renewedEnd ? 'renouvelee' : 'en-cours';
  return {
    applies: true, status, start: planned?.date || person.date_embauche || null, initialEnd, renewedEnd, end, confirmedOn, brokenOn,
    source: planned ? 'saisie' : months ? 'classification' : defaultEnd ? 'référentiel' : null,
    categorie: normalizedCategory(person.classification), months,
    maxMonths: ALERT_CONFIG.decision.probationMaxMonths[normalizedCategory(person.classification)] || null,
    renewals: own.filter(event => event.kind === 'renouvellement').length + (renewal || !renewedEnd ? 0 : 1),
    filled: own.length > 0,
    events: own,
  };
}

export async function listTrialEvents(empId) {
  return (await loadStore()).filter(event => event.empId === empId).sort(byDate);
}

/** Ensemble des salariés pour lesquels au moins un événement a été saisi (parcours d'arrivée, tâches RH). */
export async function trialFilledIds() {
  return new Set((await loadStore()).map(event => event.empId));
}

const fail = (code, error) => ({ code, error });

/**
 * Ajoute un événement. Contrôles : dates valides, renouvellement unique et durée maximale (CDI),
 * rupture avant la fin de l'essai. Renvoie aussi les champs de fiche à mettre à jour.
 */
export function checkTrialEvent(person, current, payload, today = civilToday()) {
  const kind = String(payload?.kind || '');
  if (!TRIAL_EVENT_LABELS[kind]) return fail(400, 'Type d’événement inconnu.');
  if (!current.applies) return fail(409, 'Pas de période d’essai suivie pour ce type de contrat.');
  if (['confirmee', 'rompue'].includes(current.status) && kind !== 'note') return fail(409, 'La période d’essai est déjà close (confirmée ou rompue).');
  const date = String(payload.date || '');
  const dateFin = String(payload.dateFin || '');
  const commentaire = String(payload.commentaire || '').trim();
  if (commentaire.length > 300) return fail(400, 'Le commentaire est limité à 300 caractères.');
  if (!isCivilDate(date)) return fail(400, 'Date invalide.');
  if (isCivilDate(person.date_embauche) && date < person.date_embauche) return fail(400, 'La date précède la date d’embauche.');
  const fields = {};
  if (kind === 'debut') {
    if (!isCivilDate(dateFin) || dateFin <= date) return fail(400, 'La fin prévue doit être postérieure au début.');
    if (current.maxMonths && person.type_contrat === 'CDI' && dateFin > addCalendarMonths(date, current.maxMonths)) return fail(400, `Durée supérieure au maximum de ${current.maxMonths} mois (${current.categorie}, renouvellement compris).`);
  }
  if (kind === 'renouvellement') {
    if (current.renewals >= 1) return fail(409, 'La période d’essai ne peut être renouvelée qu’une seule fois.');
    if (!current.end) return fail(409, 'Renseignez d’abord la période d’essai prévue.');
    if (!isCivilDate(dateFin) || dateFin <= current.end) return fail(400, `La nouvelle fin doit être postérieure à la fin actuelle (${current.end.split('-').reverse().join('/')}).`);
    if (current.maxMonths && person.type_contrat === 'CDI' && isCivilDate(person.date_embauche) && dateFin > addCalendarMonths(person.date_embauche, current.maxMonths)) return fail(400, `Durée totale supérieure au maximum de ${current.maxMonths} mois (${current.categorie}, renouvellement compris).`);
    fields.date_fin_essai_renouvelee = dateFin;
  }
  if (kind === 'confirmation') {
    if (date > today) return fail(400, 'La confirmation ne peut pas être datée dans le futur.');
    fields.date_confirmation_essai = date;
  }
  if (kind === 'rupture') {
    if (current.end && date > current.end) return fail(400, 'La rupture doit intervenir au plus tard le dernier jour de l’essai.');
    Object.assign(fields, { date_sortie: date, motif_sortie: EXIT_MOTIF });
  }
  return { event: { kind, date, ...(['debut', 'renouvellement'].includes(kind) ? { dateFin } : {}), ...(commentaire ? { commentaire } : {}) }, fields };
}

export async function addTrialEvent({ actor, person, payload, today = civilToday(), applyFields }) {
  return serialized(async () => {
    const all = await loadStore();
    const current = trialSummary(person, all, today);
    const checked = checkTrialEvent(person, current, payload, today);
    if (checked.error) return checked;
    // La fiche d'abord : si elle refuse la mise à jour, l'événement n'est pas enregistré.
    if (Object.keys(checked.fields).length) {
      try { await applyFields(checked.fields); }
      catch (error) { return fail(error.status || 500, `La fiche n’a pas pu être mise à jour : ${error.status ? error.message : 'erreur inattendue'}.`); }
    }
    const event = { id: randomUUID(), empId: person.id, ...checked.event, createdAt: new Date().toISOString(), createdBy: fullName(actor) };
    all.push(event);
    await saveStore(all);
    if (checked.event.kind === 'rupture') {
      const { openOffboarding } = await import('./offboarding-checklist.mjs');
      await openOffboarding({ actor, empId: person.id, exit: { date: checked.event.date, motif: EXIT_MOTIF, kind: 'essai' } });
    }
    return { success: true, event };
  });
}

/** Suppression réservée aux événements sans effet sur la fiche (période prévue, note). */
export async function deleteTrialEvent(id, empIds) {
  return serialized(async () => {
    const all = await loadStore();
    const event = all.find(item => item.id === id && empIds.has(item.empId));
    if (!event) return fail(404, 'Événement introuvable.');
    if (!['debut', 'note'].includes(event.kind)) return fail(409, 'Cet événement a mis à jour la fiche : annulez-le depuis l’historique de la fiche.');
    await saveStore(all.filter(item => item !== event));
    return { success: true, empId: event.empId };
  });
}
