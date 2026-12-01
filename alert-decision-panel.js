// Suivi des échéances (lot 1) : panneau « Décider » ouvert sur place, depuis l'onglet Alertes
// (Administration du personnel) ou depuis les tuiles de l'Accueil (Mes tâches, Alertes, Fins d'essai).
// Le manager propose une décision à la RH ; la RH valide, refuse (avec motif) ou décide directement.
// Lot 2 : une décision validée par la RH met à jour la fiche ; le panneau demande la date utile
// (renouvellement, dernier jour) et annonce l'effet sur la fiche avant l'enregistrement.
import { icon, fillIcons } from './ui-icons.js';
import { escapeHtml as escape, tr, toast, setupModal } from './ui-kit.js';
import { DECISIONS, ALERT_TYPE_LABELS, STATES, allowedActions, parseAlertKey, stateOf, COMMENT_MAX, paramsFor, effectLabel, decisionDeadline, renewalChecks } from './alert-decision-rules.js';

const fmtDate = iso => iso ? String(iso).slice(0, 10).split('-').reverse().join('/') : '';
const fmtAt = iso => iso ? new Date(iso).toLocaleDateString(globalThis.SynapseI18n?.locale || 'fr-FR', { day: 'numeric', month: 'long' }) : '';

/** Badge d'état (À décider, En attente de la RH, Traitée) pour une décision enregistrée ou null ; « En retard » si late. */
export function decisionBadge(record, late = false) {
  const state = stateOf(record);
  if (late && state !== 'done') return `<span class="status-pill decision-pill is-error">${escape(tr('En retard', 'Late'))} · ${escape(STATES[state])}</span>`;
  const tone = { todo: 'is-warning', proposed: 'is-info', done: 'is-success' }[state];
  const text = state === 'done' && record?.decisionLabel ? `${STATES.done} · ${record.decisionLabel}` : STATES[state];
  return `<span class="status-pill decision-pill ${tone}" data-i18n-ignore>${escape(text)}</span>`;
}

/**
 * alert : { key, person: { id, prenom, nom }, dateEcheance, joursRestants, decision }
 * role : rôle de la personne connectée. onDone(record) : appelé après un enregistrement réussi.
 */
export function openDecisionPanel({ alert, role, onDone, trigger = document.activeElement }) {
  const parsed = parseAlertKey(alert.key);
  if (!parsed) return;
  const { type } = parsed;
  const record = alert.decision || null;
  const actions = allowedActions(role, type, record);
  const state = stateOf(record);
  const name = [alert.person?.prenom, alert.person?.nom].filter(Boolean).join(' ');
  const days = alert.joursRestants ?? null;
  // Lot 3 : date limite de décision (prévenance de l'essai, préparation du renouvellement) et retard.
  const followUp = alert.echeance || {};
  const deadline = followUp.decideBy ? followUp : decisionDeadline(type, parsed.dateEcheance, { dateEmbauche: followUp.dateEmbauche });
  const late = Boolean(alert.retard);
  const preselected = record?.decision || (DECISIONS[type].length === 1 ? DECISIONS[type][0][0] : '');
  document.getElementById('alert-decision-dialog')?.remove();
  const dialog = document.createElement('dialog');
  dialog.id = 'alert-decision-dialog';
  dialog.className = 'modal decision-dialog';
  dialog.setAttribute('aria-labelledby', 'alert-decision-title');

  const history = record ? [
    record.proposedBy && `${tr('Proposée par', 'Proposed by')} <strong data-i18n-ignore>${escape(record.proposedBy.name)}</strong> ${tr('le', 'on')} ${escape(fmtAt(record.proposedBy.at))} : <strong data-i18n-ignore>${escape(record.decisionLabel)}</strong>${record.comment && record.status !== 'validated' ? ` · « <span data-i18n-ignore>${escape(record.comment)}</span> »` : ''}`,
    record.status === 'rejected' && `${tr('Refusée par', 'Declined by')} <strong data-i18n-ignore>${escape(record.reviewedBy?.name || '')}</strong> ${tr('le', 'on')} ${escape(fmtAt(record.reviewedBy?.at))} · « <span data-i18n-ignore>${escape(record.reviewComment)}</span> »`,
    record.status === 'validated' && `${tr('Décision', 'Decision')} <strong data-i18n-ignore>${escape(record.decisionLabel)}</strong> ${tr('enregistrée par', 'recorded by')} <strong data-i18n-ignore>${escape(record.reviewedBy?.name || '')}</strong> ${tr('le', 'on')} ${escape(fmtAt(record.reviewedBy?.at || record.decidedAt))}${record.comment || record.reviewComment ? ` · « <span data-i18n-ignore>${escape(record.reviewComment || record.comment)}</span> »` : ''}`,
  ].filter(Boolean) : [];

  const canChoose = actions.some(action => ['propose', 'decide'].includes(action));
  const choices = DECISIONS[type].map(([id, label]) => `<label class="decision-choice"><input type="radio" name="decision" value="${id}" ${preselected === id ? 'checked' : ''} ${canChoose ? '' : 'disabled'}><span>${escape(label)}</span></label>`).join('');
  const buttons = [];
  if (actions.includes('reject')) buttons.push(`<button type="button" class="button-secondary" data-act="reject">${tr('Refuser la proposition', 'Decline the proposal')}</button>`);
  if (actions.includes('validate')) buttons.push(`<button type="button" class="button-primary" data-act="validate">${icon('check')}<span class="button-label">${tr('Valider la proposition', 'Approve the proposal')}</span></button>`);
  else if (actions.includes('decide')) buttons.push(`<button type="button" class="button-primary" data-act="decide">${icon('check')}<span class="button-label">${type === 'anciennete' ? tr('Marquer comme pris en compte', 'Mark as acknowledged') : state === 'done' ? tr('Modifier la décision', 'Change the decision') : tr('Enregistrer la décision', 'Record the decision')}</span></button>`);
  if (actions.includes('propose')) buttons.push(`<button type="button" class="button-primary" data-act="propose">${icon('send')}<span class="button-label">${state === 'proposed' ? tr('Modifier ma proposition', 'Update my proposal') : tr('Proposer à la RH', 'Propose to HR')}</span></button>`);

  dialog.innerHTML = `<form class="modal-box" novalidate>
    <header class="modal-header"><span class="modal-icon">${icon(type === 'anciennete' ? 'star' : type === 'periodeEssai' ? 'clock' : 'calendar')}</span>
      <div><h2 id="alert-decision-title">${escape(ALERT_TYPE_LABELS[type])} · <span data-i18n-ignore>${escape(name)}</span></h2>
      <p class="modal-subtitle">${tr('Échéance le', 'Due on')} ${escape(fmtDate(parsed.dateEcheance))}${days === null ? '' : ` · ${days === 0 ? tr('aujourd’hui', 'today') : `J-${days}`}`} · ${decisionBadge(record, late)}</p></div>
      <button type="button" class="modal-close" data-close aria-label="${tr('Fermer', 'Close')}">${icon('close')}</button></header>
    <div class="modal-body decision-body">
      ${state !== 'done' && deadline.decideBy && type !== 'anciennete' ? `<p class="decision-deadline ${late ? 'is-late' : ''}">${icon(late ? 'alertCircle' : 'clock')}<span><strong>${late ? tr('Décision en retard : elle était attendue avant le', 'Late decision: it was due before') : tr('À décider avant le', 'To decide before')} ${escape(fmtDate(deadline.decideBy))}</strong>${deadline.basis ? `<small>${escape(deadline.basis)}</small>` : ''}</span></p>` : ''}
      ${history.length ? `<ul class="decision-history">${history.map(item => `<li>${item}</li>`).join('')}</ul>` : ''}
      <fieldset class="decision-choices"><legend>${tr('Décision', 'Decision')}</legend>${choices}</fieldset>
      <div class="field decision-date" hidden><label for="alert-decision-date"></label><input type="date" id="alert-decision-date" ${canChoose || actions.includes('validate') ? '' : 'disabled'}></div>
      ${record?.applied?.label ? `<p class="decision-effect is-applied">${icon('checkCircle')}<span>${tr('Fiche mise à jour', 'File updated')} : <span data-i18n-ignore>${escape(record.applied.label)}</span></span></p>` : ''}
      ${role === 'RH_ADMIN' && type !== 'anciennete' && actions.length ? `<p class="decision-effect" data-effect hidden>${icon('edit')}<span></span></p>` : ''}
      <ul class="decision-warnings" data-warnings hidden></ul>
      ${actions.length ? `<div class="field"><label for="alert-decision-comment">${actions.includes('reject') ? tr('Commentaire (obligatoire pour refuser)', 'Comment (required to decline)') : tr('Commentaire (facultatif)', 'Comment (optional)')}</label><textarea id="alert-decision-comment" maxlength="${COMMENT_MAX}" rows="3" placeholder="${tr('Contexte utile : accord du salarié, nouvelle date envisagée…', 'Useful context: employee agreement, new date considered…')}"></textarea></div>`
        : `<p class="info-note">${icon('info')}<span>${state === 'done' ? tr('Cette échéance est traitée. Seule la RH peut revenir sur la décision.', 'This deadline is handled. Only HR can change the decision.') : tr('Aucune action possible pour votre profil.', 'No action available for your profile.')}</span></p>`}
      ${type === 'anciennete' || !actions.length ? '' : `<p class="info-note">${icon('info')}<span>${role === 'MANAGER' ? tr('Votre proposition est transmise à la RH : la fiche n’est mise à jour qu’après sa validation.', 'Your proposal goes to HR: the file is only updated once they approve it.') : tr('En enregistrant, la fiche du salarié est mise à jour comme indiqué ci-dessus ; la modification figure au journal.', 'When you save, the employee file is updated as shown above; the change is logged.')}</span></p>`}
      <p class="form-banner is-error" role="alert" hidden></p>
    </div>
    <footer class="modal-footer"><a class="button-tertiary" href="core-rh.html?view=collaborateurs&person=${encodeURIComponent(alert.person?.id || parsed.salarieId)}">${tr('Ouvrir le dossier', 'Open the file')}</a><span class="modal-footer-actions"><button type="button" class="button-tertiary" data-close>${tr('Fermer', 'Close')}</button>${buttons.join('')}</span></footer>
  </form>`;
  document.body.append(dialog);
  fillIcons(dialog);
  setupModal(dialog, { onClose: () => dialog.remove() });
  dialog.openModal(trigger);
  (dialog.querySelector('input[name="decision"]:checked:not(:disabled)') || dialog.querySelector('input[name="decision"]:not(:disabled)') || dialog.querySelector('[data-act]') || dialog.querySelector('.modal-close'))?.focus();

  const error = dialog.querySelector('.form-banner');
  // Date à saisir selon la décision (nouvelle fin, dernier jour) et effet annoncé sur la fiche (RH).
  const dateBox = dialog.querySelector('.decision-date'), dateInput = dialog.querySelector('#alert-decision-date');
  const effect = dialog.querySelector('[data-effect]');
  const today = new Date().toISOString().slice(0, 10);
  const refresh = () => {
    const decision = dialog.querySelector('input[name="decision"]:checked')?.value || '';
    const need = paramsFor(type, decision);
    dateBox.hidden = !need;
    if (need) {
      dateBox.querySelector('label').textContent = need.label;
      if (need.field === 'newEnd') { dateInput.min = parsed.dateEcheance; dateInput.removeAttribute('max'); }
      else { dateInput.min = today; dateInput.max = parsed.dateEcheance; }
      const proposedValue = record?.decision === decision ? record?.params?.[need.field] : '';
      if (proposedValue && !dateInput.dataset.touched) dateInput.value = proposedValue;
    }
    // Plafonds légaux du renouvellement : bloquants pour l'essai (le serveur refuse aussi), avertissements sinon.
    const warningsBox = dialog.querySelector('[data-warnings]');
    const checks = decision === 'renouveler' && dateInput.value ? renewalChecks(type, dateInput.value, followUp) : [];
    warningsBox.hidden = !checks.length;
    warningsBox.innerHTML = checks.map(item => `<li class="${item.blocking ? 'is-blocking' : ''}">${icon(item.blocking ? 'alertCircle' : 'info')}<span>${escape(item.text)}</span></li>`).join('');
    fillIcons(warningsBox);
    if (effect) {
      const label = decision ? effectLabel(type, decision, need ? { [need.field]: dateInput.value || '…' } : {}, { dateEcheance: parsed.dateEcheance }) : '';
      effect.hidden = !label;
      effect.querySelector('span').textContent = label ? `${tr('Effet sur la fiche', 'Effect on the file')} : ${label}` : '';
    }
  };
  dialog.addEventListener('change', event => { if (event.target === dateInput) dateInput.dataset.touched = '1'; refresh(); });
  dateInput.addEventListener('input', refresh);
  refresh();
  dialog.addEventListener('click', async event => {
    const button = event.target.closest('[data-act]');
    if (!button) return;
    const action = button.dataset.act;
    const decision = dialog.querySelector('input[name="decision"]:checked')?.value || '';
    const comment = dialog.querySelector('#alert-decision-comment')?.value.trim() || '';
    // La RH qui change la décision proposée décide directement (la proposition reste dans l'historique).
    const sent = action === 'validate' && record?.decision && decision && decision !== record.decision ? 'decide' : action;
    const need = paramsFor(type, decision);
    const dateValue = dialog.querySelector('#alert-decision-date')?.value || '';
    if (sent !== 'reject' && need && !dateValue) { error.hidden = false; error.textContent = `${need.label} : ${tr('date à indiquer.', 'date required.')}`; dialog.querySelector('#alert-decision-date')?.focus(); return; }
    const params = sent !== 'reject' && need ? { [need.field]: dateValue } : {};
    if (['propose', 'decide'].includes(sent) && !decision) { error.hidden = false; error.textContent = tr('Choisissez une décision.', 'Choose a decision.'); return; }
    if (sent === 'reject' && !comment) { error.hidden = false; error.textContent = tr('Indiquez le motif du refus : il est transmis au manager.', 'Give the reason for declining: it is sent to the manager.'); dialog.querySelector('#alert-decision-comment')?.focus(); return; }
    dialog.querySelectorAll('[data-act]').forEach(item => { item.disabled = true; });
    const res = await fetch('/api/core/alerts/decision', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: alert.key, action: sent, decision, comment, params }) }).catch(() => null);
    const data = await res?.json().catch(() => ({}));
    if (!res?.ok) {
      dialog.querySelectorAll('[data-act]').forEach(item => { item.disabled = false; });
      error.hidden = false; error.textContent = data?.error || tr('Enregistrement impossible pour le moment.', 'Unable to save right now.');
      return;
    }
    const messages = { propose: tr('Proposition transmise à la RH.', 'Proposal sent to HR.'), decide: tr('Décision enregistrée : l’échéance est traitée.', 'Decision recorded: the deadline is handled.'), validate: tr('Proposition validée : l’échéance est traitée.', 'Proposal approved: the deadline is handled.'), reject: tr('Proposition refusée : le motif est visible par le manager.', 'Proposal declined: the manager can see the reason.') };
    dialog.closeModal();
    toast([messages[sent], ...(data.warnings || []).filter(text => !/accord de branche étendu/.test(text))].join(' '), { tone: data.warnings?.length ? 'info' : 'success' });
    onDone?.(data.decision);
  });
}
