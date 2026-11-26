// Suivi des échéances (lot 1) : décisions possibles par type d'alerte et circuit de validation.
// Partagé navigateur / serveur, sans dépendance. Le serveur reste seul juge des droits.
//
// Circuit : À décider → Proposée (par le manager) → Validée par la RH (traitée) ; une proposition
// refusée par la RH revient « À décider » avec le motif. La RH peut aussi décider directement.
// Ancienneté : simple prise en compte, sans validation RH.
// Lot 1 : la décision est tracée ; la fiche du salarié n'est pas modifiée automatiquement (lot 2).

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
export const ETAT_FILTERS = Object.freeze(['a-traiter', 'traitees']);

export const ACTIONS = Object.freeze(['propose', 'decide', 'validate', 'reject']);
export const COMMENT_MAX = 1000;

/** Clé stable d'une alerte : salarié, type interne, date d'échéance. Une date changée crée une nouvelle alerte. */
export const alertKey = alert => `${alert.salarieId}:${alert.type}:${alert.dateEcheance}`;
export function parseAlertKey(key) {
  const match = /^([^:]{1,64}):(finContrat|periodeEssai|anciennete):(\d{4}-\d{2}-\d{2})$/.exec(String(key || ''));
  return match ? { salarieId: match[1], type: match[2], dateEcheance: match[3] } : null;
}

export const decisionLabel = (type, decision) => DECISIONS[type]?.find(([id]) => id === decision)?.[1] || '';
/** L'ancienneté se clôture directement ; les autres décisions passent par la RH. */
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
  const state = stateOf(record);
  if (role === 'RH_ADMIN') return state === 'proposed' ? ['validate', 'reject', 'decide'] : ['decide'];
  if (role === 'MANAGER') {
    if (state === 'done') return [];
    return needsHrReview(type) ? ['propose'] : ['decide'];
  }
  return [];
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
