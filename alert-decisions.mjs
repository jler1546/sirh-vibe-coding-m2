// Suivi des échéances (lot 1) : décisions prises sur les alertes (fin de CDD ou de stage, fin d'essai,
// ancienneté). Les alertes restent calculées à la demande ; seule la décision est conservée, rattachée
// à la clé de l'alerte (salarié, type, date). Si la date change dans le dossier, l'alerte change aussi
// et l'ancienne décision ne s'applique plus.
// Fichier : <runtime>/alert-decisions.json (jamais versionné, jamais dans les données collaborateurs).
// Lot 2 : quand la RH valide (ou décide), la fiche est mise à jour par applyAlertDecisionFields (mêmes
// contrôles que les modifications de fiche par la RH, changements « avant → après » au journal) et, pour
// une sortie, les démarches de sortie sont ouvertes (offboarding-checklist.mjs).
import { readFile, writeFile, rename, mkdir } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { runtimeDirectory } from './core-data.mjs';
import { alertPeople, civilToday } from './adp-rules.js';
import { computeAllAlerts } from './alert-services.js';
import { alertKey, checkDecisionRequest, checkParams, effectsOf, effectLabel, needsHrReview, decisionLabel, ALERT_TYPE_LABELS, stateOf, decisionDeadline, isLate, reminderLevel, renewalChecks } from './alert-decision-rules.js';

const FILE = path.resolve(runtimeDirectory, 'alert-decisions.json');
let queue = Promise.resolve();
const serialized = task => (queue = queue.then(task, task));

// Fichier en local ; sur Vercel, enregistrement Supabase (roster-store.mjs : loadJsonStore / saveJsonStore).
const readAll = async () => (await import('./roster-store.mjs')).loadJsonStore(FILE, {});
const writeAll = async state => (await import('./roster-store.mjs')).saveJsonStore(FILE, state);
const fullName = person => [person?.prenom, person?.nom].filter(Boolean).join(' ');
const who = person => ({ id: String(person.id), name: fullName(person), role: person.role || null });

// Renouvellements déjà validés pour un salarié et un type d'échéance (plafonds légaux).
const renewalsOf = (all, salarieId, type) => Object.values(all).filter(record => record.salarieId === salarieId && record.type === type && record.decision === 'renouveler' && record.status === 'validated').length;

/**
 * Lot 3 · Enrichit des alertes (format des services : salarieId, type, dateEcheance, joursRestants) avec la
 * décision, l'état, la date limite de décision, le retard et le palier de relance.
 */
export async function enrichAlerts(alerts, people, today = civilToday()) {
  const all = await readAll();
  const byId = new Map(people.map(person => [person.id, person]));
  return alerts.map(alert => {
    const key = alertKey(alert);
    const record = all[key] ? publicRecord(all[key]) : null;
    const person = byId.get(alert.salarieId) || {};
    const deadline = decisionDeadline(alert.type, alert.dateEcheance, { dateEmbauche: person.date_embauche });
    return { ...alert, key, decision: record, etat: stateOf(record), retard: isLate(record, deadline, today),
      echeance: { ...deadline, reminder: reminderLevel(alert.joursRestants), dateEmbauche: person.date_embauche || null, typeContrat: person.type_contrat || null, categorie: alert.details?.categorie || null, renewals: renewalsOf(all, alert.salarieId, alert.type) } };
  });
}

/**
 * Annulation d'une décision depuis le journal : la décision est retirée (l'échéance redevient « à décider »)
 * et, si elle avait ouvert des démarches de sortie encore vierges, celles-ci sont refermées.
 * La décision est retrouvée par sa clé (journal récent) ou, pour les entrées plus anciennes, par la
 * personne et les valeurs qu'elle a écrites dans la fiche.
 */
export async function revertDecision({ empId, decisionKey, changes = [] }) {
  return serialized(async () => {
    const all = await readAll();
    const matches = record => record.salarieId === empId && record.status === 'validated' && record.applied
      && changes.every(change => String(record.applied.fields?.[change.field] ?? '') === String(change.after ?? '').split('/').reverse().join('-').replace(/^(\d{4}-\d{2}-\d{2})$/, '$1'));
    const key = decisionKey && all[decisionKey] ? decisionKey : Object.keys(all).find(k => matches(all[k]));
    if (!key) return { key: null };
    const record = all[key];
    delete all[key];
    await writeAll(all);
    if (record.applied?.exit) {
      const { closeUntouchedOffboarding } = await import('./offboarding-checklist.mjs');
      await closeUntouchedOffboarding(empId, record.applied.exit.date).catch(() => {});
    }
    return { key, decisionLabel: record.decisionLabel };
  });
}

/** Décisions des alertes données, indexées par clé (lecture seule, pour enrichir les listes). */
export async function decisionsFor(keys) {
  const all = await readAll();
  return Object.fromEntries([...new Set(keys)].filter(key => all[key]).map(key => [key, publicRecord(all[key])]));
}

// Ce qui est renvoyé au navigateur : décision, statut, auteurs et commentaires (jamais d'autre donnée du dossier).
function publicRecord(record) {
  const { key, type, decision, decisionLabel: label, status, comment, proposedBy, reviewedBy, reviewComment, decidedAt, params = {}, applied = null } = record;
  return { key, type, decision, decisionLabel: label, status, state: stateOf(record), comment, proposedBy, reviewedBy, reviewComment, decidedAt, params, applied };
}

/**
 * Proposer, décider, valider ou refuser. L'alerte doit exister aujourd'hui dans le périmètre de la personne
 * connectée (le manager : son équipe directe, hors lui-même ; la RH : tout le référentiel).
 */
export async function applyDecision(identity, { key, action, decision, comment = '', params = {} } = {}) {
  const actor = identity.actor || identity.user;
  const user = identity.user;
  if (!['RH_ADMIN', 'MANAGER'].includes(user.role)) return { error: 'Accès réservé aux RH et managers.', code: 403 };
  const today = civilToday();
  const alert = computeAllAlerts(alertPeople(user, identity.data.collaborateurs, today), today).find(item => alertKey(item) === key);
  if (!alert) return { error: 'Échéance introuvable dans votre périmètre (elle a pu changer ou être déjà passée).', code: 404 };
  return serialized(async () => {
    const all = await readAll();
    const current = all[key] || null;
    const refusal = checkDecisionRequest({ role: user.role, type: alert.type, record: current, action, decision, comment });
    if (refusal) return refusal;
    // Paramètres (nouvelle date, dernier jour) : saisis à la proposition ou à la décision ; la RH peut les corriger en validant.
    const chosen = action === 'validate' ? current.decision : decision;
    let checked = { params: {} };
    if (action !== 'reject') {
      const given = action === 'validate' && !Object.keys(params || {}).length ? current.params : params;
      checked = checkParams(alert.type, chosen, given, { dateEcheance: alert.dateEcheance, today });
      if (checked.error) return checked;
    }
    // Lot 3 · Plafonds légaux du renouvellement : bloquants pour la période d'essai, avertissements sinon.
    let warnings = [];
    if (action !== 'reject' && chosen === 'renouveler') {
      const person = identity.data.collaborateurs.find(item => item.id === alert.salarieId) || {};
      const checks = renewalChecks(alert.type, checked.params.newEnd, { dateEmbauche: person.date_embauche, typeContrat: person.type_contrat, categorie: alert.details?.categorie, renewals: renewalsOf(all, alert.salarieId, alert.type) });
      const blocking = checks.find(item => item.blocking);
      if (blocking) return { error: blocking.text, code: 400 };
      warnings = checks.map(item => item.text);
    }
    // Décision validée par la RH : la fiche est mise à jour d'abord ; en cas d'échec, rien n'est enregistré.
    let applied = null;
    if (['decide', 'validate'].includes(action) && user.role === 'RH_ADMIN' && needsHrReview(alert.type)) {
      const person = identity.data.collaborateurs.find(item => item.id === alert.salarieId);
      const effects = effectsOf(alert.type, chosen, checked.params, { dateEcheance: alert.dateEcheance, today, typeContrat: person?.type_contrat });
      try {
        const { applyAlertDecisionFields } = await import('./self-profile.mjs');
        if (Object.keys(effects.fields).length) await applyAlertDecisionFields(user.id, alert.salarieId, effects.fields);
      } catch (error) {
        return { error: `La fiche n’a pas pu être mise à jour : ${error.status ? error.message : 'erreur inattendue'}. La décision n’est pas enregistrée.`, code: error.status || 500 };
      }
      if (effects.exit) {
        const { openOffboarding } = await import('./offboarding-checklist.mjs');
        await openOffboarding({ actor, empId: alert.salarieId, exit: effects.exit });
      }
      applied = { fields: effects.fields, exit: effects.exit, label: effectLabel(alert.type, chosen, checked.params, { dateEcheance: alert.dateEcheance }), at: new Date().toISOString() };
    }
    const now = new Date().toISOString();
    const text = String(comment || '').trim();
    const base = { key, salarieId: alert.salarieId, type: alert.type, dateEcheance: alert.dateEcheance, history: current?.history || [] };
    let record;
    if (action === 'propose') {
      record = { ...base, decision, decisionLabel: decisionLabel(alert.type, decision), params: checked.params, status: 'proposed', comment: text, proposedBy: { ...who(actor), at: now }, reviewedBy: null, reviewComment: '', decidedAt: null, applied: null };
    } else if (action === 'decide') {
      record = { ...base, decision, decisionLabel: decisionLabel(alert.type, decision), params: checked.params, status: 'validated', comment: text, proposedBy: current?.status === 'proposed' ? current.proposedBy : null, reviewedBy: { ...who(actor), at: now }, reviewComment: '', decidedAt: now, applied };
    } else if (action === 'validate') {
      record = { ...current, ...base, params: checked.params, status: 'validated', reviewedBy: { ...who(actor), at: now }, reviewComment: text, decidedAt: now, applied };
    } else {
      record = { ...current, ...base, status: 'rejected', reviewedBy: { ...who(actor), at: now }, reviewComment: text, decidedAt: null };
    }
    record.history = [...base.history, { at: now, action, decision: record.decision, by: who(actor), comment: text }].slice(-20);
    all[key] = record;
    await writeAll(all);
    const person = identity.data.collaborateurs.find(item => item.id === alert.salarieId);
    const verbs = { propose: 'proposée', decide: 'décidée', validate: 'validée', reject: 'refusée' };
    return {
      ok: true, employeeId: alert.salarieId, decisionKey: key, decision: publicRecord(record), warnings,
      // Résumé du journal : type d'échéance, date, décision et étape ; jamais d'autre donnée du dossier.
      journalSummary: [`${ALERT_TYPE_LABELS[alert.type]} au ${alert.dateEcheance.split('-').reverse().join('/')}`, `${record.decisionLabel} (${verbs[action]})`, applied?.label && `fiche : ${applied.label}`, text && `« ${text.slice(0, 160)} »`].filter(Boolean).join(' · '),
      personName: fullName(person),
    };
  });
}
