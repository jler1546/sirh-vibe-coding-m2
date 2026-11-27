import { ALERT_CONFIG } from './alert-config.js';

// Suivi des échéances (lot 1) : décisions possibles par type d'alerte et circuit de validation.
// Partagé navigateur / serveur, sans dépendance. Le serveur reste seul juge des droits.
//
// Circuit : À décider → Proposée (par le manager) → Validée par la RH (traitée) ; une proposition
// refusée par la RH revient « À décider » avec le motif. La RH peut aussi décider directement.
// Ancienneté : simple information, sans suivi de décision (aucune action possible).
// Lot 2 : la décision validée par la RH met à jour la fiche (fieldsFor) et, pour une sortie,
// ouvre la liste des démarches de sortie.

export const DECISIONS = Object.freeze({
  finContrat: Object.freeze([
    ['renouveler', 'Renouveler le contrat'],
    ['cdi', 'Proposer un CDI'],
    ['terminer', 'Laisser le contrat se terminer'],
  ]),
  periodeEssai: Object.freeze([
    ['confirmer', 'Confirmer à l’issue de la période d’essai'],
    ['renouveler', 'Renouveler la période d’essai'],
    ['rompre', 'Mettre fin à la période d’essai'],
  ]),
  anciennete: Object.freeze([
    ['pris-en-compte', 'Pris en compte'],
  ]),
});

export const ALERT_TYPE_LABELS = Object.freeze({ finContrat: 'Fin de CDD ou de stage', periodeEssai: 'Fin de période d’essai', anciennete: 'Anniversaire d’ancienneté' });

// État d'une alerte pour l'affichage et les filtres : todo (à décider), proposed (en attente RH), done (traitée).
export const STATES = Object.freeze({ todo: 'À décider', proposed: 'En attente de la RH', done: 'Traitée' });
// Filtre « à traiter » : ce qui n'est pas encore traité.
export const ETAT_FILTERS = Object.freeze(['a-traiter', 'en-retard', 'traitees']);

export const ACTIONS = Object.freeze(['propose', 'decide', 'validate', 'reject']);
export const COMMENT_MAX = 1000;

/** Clé stable d'une alerte : salarié, type interne, date d'échéance. Une date changée crée une nouvelle alerte. */
export const alertKey = alert => `${alert.salarieId}:${alert.type}:${alert.dateEcheance}`;
export function parseAlertKey(key) {
  const match = /^([^:]{1,64}):(finContrat|periodeEssai|anciennete):(\d{4}-\d{2}-\d{2})$/.exec(String(key || ''));
  return match ? { salarieId: match[1], type: match[2], dateEcheance: match[3] } : null;
}

export const decisionLabel = (type, decision) => DECISIONS[type]?.find(([id]) => id === decision)?.[1] || '';
/** Échéances suivies (décision attendue) : fins de CDD, de stage et de période d'essai. L'ancienneté est une information. */
export const hasFollowUp = type => type !== 'anciennete';
/** Les décisions suivies passent par la RH. */
export const needsHrReview = type => type !== 'anciennete';

export function stateOf(record) {
  if (!record || record.status === 'rejected') return 'todo';
  return record.status === 'proposed' ? 'proposed' : 'done';
}
export const matchesEtat = (record, etat) => !etat || (etat === 'traitees' ? stateOf(record) === 'done' : stateOf(record) !== 'done');

/**
 * Actions permises pour ce rôle sur cette alerte, compte tenu de la décision enregistrée.
 * Le manager propose (ou clôture une ancienneté) tant que la RH n'a pas tranché ;
 * la RH valide ou refuse une proposition, ou décide directement (y compris pour revenir sur une décision).
 */
export function allowedActions(role, type, record) {
  if (!hasFollowUp(type)) return [];
  const state = stateOf(record);
  if (role === 'RH_ADMIN') return state === 'proposed' ? ['validate', 'reject', 'decide'] : ['decide'];
  if (role === 'MANAGER') {
    if (state === 'done') return [];
    return needsHrReview(type) ? ['propose'] : ['decide'];
  }
  return [];
}

const isIso = value => /^\d{4}-\d{2}-\d{2}$/.test(String(value || '')) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;

/** Paramètres à saisir pour une décision : une date, avec son libellé. */
export function paramsFor(type, decision) {
  if (decision === 'renouveler') return { field: 'newEnd', label: type === 'finContrat' ? 'Nouvelle date de fin du contrat' : 'Nouvelle date de fin de la période d’essai' };
  if (type === 'periodeEssai' && decision === 'rompre') return { field: 'exitDate', label: 'Dernier jour dans l’entreprise' };
  return null;
}

/**
 * Paramètres d'une décision, contrôlés : { params } ou { error, code }.
 * Renouvellement : nouvelle date après l'échéance actuelle. Rupture de l'essai : entre aujourd'hui
 * et la fin de l'essai (le contrat ne peut pas se poursuivre au-delà de la période d'essai).
 */
export function checkParams(type, decision, params = {}, { dateEcheance, today }) {
  const need = paramsFor(type, decision);
  if (!need) return { params: {} };
  const value = String(params?.[need.field] || '');
  if (!isIso(value)) return { error: `${need.label} : date invalide.`, code: 400 };
  if (need.field === 'newEnd' && value <= dateEcheance) return { error: `${need.label} : elle doit être postérieure au ${dateEcheance.split('-').reverse().join('/')}.`, code: 400 };
  if (need.field === 'exitDate' && (value < today || value > dateEcheance)) return { error: `${need.label} : entre aujourd’hui et la fin de la période d’essai (${dateEcheance.split('-').reverse().join('/')}).`, code: 400 };
  return { params: { [need.field]: value } };
}

/**
 * Champs du dossier à mettre à jour quand la RH valide une décision (lot 2).
 * exit : sortie à préparer (démarches de sortie), sinon null.
 */
export function effectsOf(type, decision, params = {}, { dateEcheance, today, typeContrat }) {
  if (type === 'finContrat') {
    if (decision === 'renouveler') return { fields: { date_fin_contrat: params.newEnd }, exit: null };
    if (decision === 'cdi') return { fields: { type_contrat: 'CDI', date_fin_contrat: '' }, exit: null };
    if (decision === 'terminer') return { fields: { date_sortie: dateEcheance, motif_sortie: 'Fin de contrat' }, exit: { date: dateEcheance, motif: typeContrat === 'Stage' ? 'Fin de stage' : 'Fin de CDD', kind: typeContrat === 'Stage' ? 'stage' : 'cdd' } };
  }
  if (type === 'periodeEssai') {
    if (decision === 'confirmer') return { fields: { date_confirmation_essai: today }, exit: null };
    if (decision === 'renouveler') return { fields: { date_fin_essai_renouvelee: params.newEnd }, exit: null };
    if (decision === 'rompre') return { fields: { date_sortie: params.exitDate, motif_sortie: 'Fin de période d’essai' }, exit: { date: params.exitDate, motif: 'Fin de période d’essai', kind: 'essai' } };
  }
  return { fields: {}, exit: null };
}

/** Résumé lisible de l'effet sur la fiche, pour le panneau et le journal. */
export function effectLabel(type, decision, params = {}, { dateEcheance } = {}) {
  const fr = iso => String(iso || '').split('-').reverse().join('/');
  if (type === 'finContrat' && decision === 'renouveler') return `Date de fin du contrat portée au ${fr(params.newEnd)}`;
  if (type === 'finContrat' && decision === 'cdi') return 'Contrat passé en CDI, sans date de fin';
  if (type === 'finContrat' && decision === 'terminer') return `Sortie enregistrée le ${fr(dateEcheance)} (fin de contrat) et démarches de sortie ouvertes`;
  if (type === 'periodeEssai' && decision === 'confirmer') return 'Période d’essai confirmée (date notée au dossier)';
  if (type === 'periodeEssai' && decision === 'renouveler') return `Fin de période d’essai portée au ${fr(params.newEnd)}`;
  if (type === 'periodeEssai' && decision === 'rompre') return `Sortie enregistrée le ${fr(params.exitDate)} (fin de période d’essai) et démarches de sortie ouvertes`;
  return '';
}

/* ---------- Lot 3 : date limite de décision, retard, relances, plafonds ---------- */
const DAY = 86400000;
const shiftDays = (iso, days) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);
const daysBetween = (from, to) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY);
const addMonths = (iso, months) => { const [y, m, d] = iso.split('-').map(Number); const last = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate(); return new Date(Date.UTC(y, m - 1 + months, Math.min(d, last))).toISOString().slice(0, 10); };
const C = ALERT_CONFIG.decision;

// Prévenance applicable si la rupture est annoncée à la date donnée (présence en jours, puis en mois calendaires).
function noticeAt(dateEmbauche, announced) {
  return C.probationNotice.find(([unit, limit]) => limit === Infinity || announced < (unit === 'jours' ? shiftDays(dateEmbauche, limit) : addMonths(dateEmbauche, limit)))[2];
}
/**
 * Délai de prévenance (jours) pour mettre fin à l'essai à sa date de fin : le plus long délai compatible, c'est-à-dire
 * celui qui s'applique quand la rupture est annoncée ce nombre de jours avant la fin.
 */
export function probationNoticeDays(dateEmbauche, dateFin) {
  if (!isIso(dateEmbauche) || !isIso(dateFin)) return C.probationNotice.at(-1)[2];
  const candidates = [...new Set(C.probationNotice.map(band => band[2]))].sort((a, b) => b - a);
  return candidates.find(days => noticeAt(dateEmbauche, shiftDays(dateFin, -days)) >= days) ?? candidates.at(-1);
}

/**
 * Date limite de décision : fin d'essai moins le délai de prévenance ; fin de CDD ou de stage moins le délai
 * de préparation (configurable) ; ancienneté : la date elle-même. basis : explication affichée.
 */
export function decisionDeadline(type, dateEcheance, { dateEmbauche } = {}) {
  if (type === 'periodeEssai') {
    const notice = probationNoticeDays(dateEmbauche, dateEcheance);
    const label = notice === 1 ? '24 heures' : notice === 2 ? '48 heures' : notice === 14 ? '2 semaines' : '1 mois';
    return { decideBy: shiftDays(dateEcheance, -notice), noticeDays: notice, basis: `Délai de prévenance de ${label} pour mettre fin à l’essai (selon le temps de présence).` };
  }
  const lead = C.leadDays[type] ?? 0;
  return { decideBy: shiftDays(dateEcheance, -lead), noticeDays: null, basis: lead ? `Décision à prendre ${lead} jours avant l’échéance pour préparer l’avenant ou prévenir le salarié.` : '' };
}

/** En retard : pas encore traitée et date limite dépassée. */
export const isLate = (record, deadline, today) => stateOf(record) !== 'done' && Boolean(deadline?.decideBy) && deadline.decideBy < today;

/** Palier de relance atteint (30, 15 ou 7 jours avant l'échéance), ou null. */
export function reminderLevel(days) {
  return [...C.reminders].sort((a, b) => a - b).find(level => days <= level) ?? null;
}

/**
 * Plafonds légaux d'un renouvellement. blocking : interdit (période d'essai) ; sinon avertissement
 * (CDD et stage : des exceptions existent, la RH reste juge).
 */
export function renewalChecks(type, newEnd, { dateEmbauche, typeContrat, categorie, renewals = 0 } = {}) {
  const out = [];
  if (!isIso(newEnd)) return out;
  if (type === 'periodeEssai') {
    if (renewals >= 1) out.push({ blocking: true, text: 'La période d’essai ne peut être renouvelée qu’une seule fois.' });
    const max = C.probationMaxMonths[categorie];
    if (max && isIso(dateEmbauche) && newEnd > addMonths(dateEmbauche, max)) out.push({ blocking: true, text: `Durée totale de l’essai supérieure au maximum de ${max} mois (${categorie}, renouvellement compris).` });
    out.push({ blocking: false, text: 'Renouvellement possible seulement si un accord de branche étendu le prévoit, si le contrat le mentionne et avec l’accord écrit du salarié, avant la fin de l’essai.' });
  }
  if (type === 'finContrat') {
    if (typeContrat === 'Stage') {
      if (isIso(dateEmbauche) && newEnd > addMonths(dateEmbauche, C.stageMaxMonths)) out.push({ blocking: false, text: `Un stage ne peut pas dépasser ${C.stageMaxMonths} mois par année d’enseignement.` });
    } else {
      if (renewals >= C.cddMaxRenewals) out.push({ blocking: false, text: `Le contrat a déjà été renouvelé ${renewals} fois : le maximum courant est de ${C.cddMaxRenewals} renouvellements (sauf accord de branche).` });
      if (isIso(dateEmbauche) && newEnd > addMonths(dateEmbauche, C.cddMaxMonths)) out.push({ blocking: false, text: `Durée totale supérieure à ${C.cddMaxMonths} mois, maximum le plus courant pour un CDD (vérifier le motif de recours).` });
    }
  }
  return out;
}

/** Contrôle d'une demande (forme et cohérence) : null si elle est acceptable, sinon { error, code }. */
export function checkDecisionRequest({ role, type, record, action, decision, comment }) {
  if (!ACTIONS.includes(action)) return { error: 'Action inconnue.', code: 400 };
  if (!allowedActions(role, type, record).includes(action)) return { error: 'Cette action n’est pas possible pour votre profil ou dans l’état actuel de l’échéance.', code: 409 };
  const text = String(comment ?? '');
  if (text.length > COMMENT_MAX) return { error: `Le commentaire doit faire ${COMMENT_MAX} caractères au plus.`, code: 400 };
  if (action === 'reject') return text.trim() ? null : { error: 'Indiquez le motif du refus : il est transmis au manager.', code: 400 };
  if (action === 'validate') return null;
  if (!decisionLabel(type, decision)) return { error: 'Choisissez une décision.', code: 400 };
  return null;
}
