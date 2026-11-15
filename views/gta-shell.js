// gta-shell.js — Socle commun des vues GTA (collaborateur, manager, RH).
// Les pages views/*.html déclarent <base href="../"> : tous les liens relatifs
// (navigation, styles, scripts, API) se résolvent depuis la racine du site.
import { renderNavigation } from '../navigation.js';
import { STATUS, formatPeriod } from '../leave-rules.js';

export async function initGtaShell(activeId) {
  try {
    const response = await fetch('/api/core/context');
    if (response.status === 401) { window.location.replace('index.html'); return null; }
    if (!response.ok) return null;
    const context = await response.json();
    const connected = context.collaborateurs?.find(person => person.id === context.connectedUserId);
    renderNavigation(activeId, connected?.role, context);
    return { context, connected };
  } catch {
    return null;
  }
}

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

// ---- Appels API : renvoie le JSON ou lève une erreur lisible ----
export async function api(path, payload) {
  const options = payload === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) };
  let response;
  try { response = await fetch(path, options); }
  catch { throw new Error('Serveur injoignable : lancez l\'application avec npm run dev.'); }
  if (response.status === 401) { window.location.replace('index.html'); throw new Error('Connexion requise.'); }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Action impossible.');
  return data;
}

// ---- Présentation ----
export const fmtDays = n => `${Number(n).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} j`;
export const fmtStamp = isoDate => isoDate ? new Date(isoDate).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : '';
export const period = r => formatPeriod(r.start_date, r.end_date)
  + (r.start_half === 'apres-midi' ? ' (après-midi)' : '') + (r.end_half === 'matin' && r.end_date !== r.start_date ? ' (matin)' : '');

const STATUS_CLASS = {
  [STATUS.VALIDATED]: '', [STATUS.PENDING_MANAGER]: 'pending', [STATUS.PENDING_RH]: 'pending',
  [STATUS.CANCEL_REQUESTED]: 'pending', [STATUS.REFUSED]: 'refused', [STATUS.CANCELLED]: 'cancelled'
};
export const statusChip = status => `<span class="status ${STATUS_CLASS[status] ?? 'info'}">${escapeHtml(status)}</span>`;

export function justifChip(r) {
  if (!r.has_justificatif) return '<span class="file-none">—</span>';
  return `<a class="file-chip" href="/api/leave/justificatif?id=${encodeURIComponent(r.id)}" target="_blank" rel="noopener" title="Ouvrir ${escapeHtml(r.justificatif_name)}">📎 ${escapeHtml(r.justificatif_name)}</a>`;
}

const EVENT_LABELS = {
  creation: 'Saisie de la demande', manager_approve: 'Validée par le manager', manager_refuse: 'Refusée par le manager',
  rh_approve: 'Validée par les RH', rh_refuse: 'Refusée par les RH', cancel: 'Annulée par le collaborateur avant décision',
  cancel_request: 'Demande d\'annulation', cancel_approved: 'Annulation acceptée', cancel_refused: 'Annulation refusée'
};

// ---- Fenêtre « journal d'audit » partagée ----
export async function openAudit(id) {
  const { request: r, events } = await api(`/api/leave/events?id=${encodeURIComponent(id)}`);
  const modal = document.getElementById('modal-detail');
  modal.querySelector('#det-who').textContent = `${r.employee_name}${r.employee_service ? ' · ' + r.employee_service : ''}`;
  modal.querySelector('#det-type').textContent = r.leave_label;
  modal.querySelector('#det-periode').textContent = `${period(r)} — ${fmtDays(r.days)} ouvrés`;
  modal.querySelector('#det-motif').textContent = r.comment || '—';
  modal.querySelector('#det-justif').innerHTML = justifChip(r);
  modal.querySelector('#det-timeline').innerHTML = events.map(e => `<div class="timeline-item"><strong>${escapeHtml(fmtStamp(e.created_at))}</strong> — ${escapeHtml(EVENT_LABELS[e.action] || e.action)} (${escapeHtml(e.actor_name)})${e.comment ? ` : « ${escapeHtml(e.comment)} »` : ''}</div>`).join('')
    + `<div class="timeline-item muted"><em>Statut actuel : ${escapeHtml(r.status)}</em></div>`;
  openModal('modal-detail');
}

export function auditModalHtml() {
  return `<div class="modal-overlay gta-modal" id="modal-detail" hidden>
    <div class="modal-box" role="dialog" aria-modal="true" aria-labelledby="modal-detail-title">
      <div class="modal-head"><h2 id="modal-detail-title">Journal d'audit & traçabilité</h2></div>
      <div class="modal-body">
        <dl><dt>Collaborateur</dt><dd id="det-who"></dd><dt>Type de demande</dt><dd id="det-type"></dd>
          <dt>Période</dt><dd id="det-periode"></dd><dt>Commentaire</dt><dd id="det-motif"></dd><dt>Justificatif</dt><dd id="det-justif"></dd></dl>
        <h3>Historique horodaté des actions</h3><div class="timeline" id="det-timeline"></div>
      </div>
      <div class="modal-foot"><button type="button" class="primary" data-close>Fermer</button></div>
    </div></div>`;
}

// ---- Fenêtre « saisie d'un motif » partagée (refus, demande d'annulation) ----
export function askReason({ title, label, confirm }) {
  return new Promise(resolve => {
    const modal = document.getElementById('modal-reason');
    modal.querySelector('h2').textContent = title;
    modal.querySelector('label').textContent = label;
    modal.querySelector('#reason-confirm').textContent = confirm;
    const field = modal.querySelector('textarea'), error = modal.querySelector('.file-error');
    field.value = ''; error.hidden = true;
    const done = value => { modal.hidden = true; modal.removeEventListener('gta-close', onClose); resolve(value); };
    const onClose = () => done(null);
    modal.addEventListener('gta-close', onClose);
    modal.querySelector('#reason-confirm').onclick = () => {
      const value = field.value.trim();
      if (!value) { error.hidden = false; field.focus(); return; }
      done(value);
    };
    openModal('modal-reason'); field.focus();
  });
}

export function reasonModalHtml() {
  return `<div class="modal-overlay gta-modal" id="modal-reason" hidden>
    <div class="modal-box" role="dialog" aria-modal="true" aria-labelledby="modal-reason-title">
      <div class="modal-head"><h2 id="modal-reason-title"></h2></div>
      <div class="modal-body"><label for="reason-text"></label><textarea id="reason-text"></textarea>
        <p class="file-error" role="alert" hidden>Merci de saisir un motif.</p></div>
      <div class="modal-foot"><button type="button" class="secondary" data-close>Retour</button><button type="button" class="primary" id="reason-confirm"></button></div>
    </div></div>`;
}

// ---- Fenêtres, notifications, messages ----
export function openModal(id) { document.getElementById(id).hidden = false; }
export function closeModals() {
  document.querySelectorAll('.gta-modal:not([hidden])').forEach(m => { m.hidden = true; m.dispatchEvent(new Event('gta-close')); });
}
export function installModals() {
  document.body.insertAdjacentHTML('beforeend', auditModalHtml() + reasonModalHtml());
  document.addEventListener('click', e => {
    if (e.target.closest('[data-close]') || e.target.classList?.contains('gta-modal')) closeModals();
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModals(); });
}

let toastTimer;
export function showToast(message) {
  const toast = document.getElementById('toast');
  toast.textContent = message; toast.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { toast.hidden = true; }, 4000);
}

export function renderNotifications(container, notifications) {
  if (!notifications?.length) { container.hidden = true; return; }
  container.hidden = false;
  container.innerHTML = `<span aria-hidden="true">🔔</span><div style="flex:1"><p><strong>${notifications.length} notification${notifications.length > 1 ? 's' : ''}</strong></p>
    <ul class="notif-list">${notifications.slice(0, 5).map(n => `<li>${escapeHtml(n.message)} <span class="muted small">— ${escapeHtml(fmtStamp(n.created_at))}</span></li>`).join('')}</ul></div>
    <button type="button" class="btn-sm" data-notif-read>Marquer comme lues</button>`;
  container.querySelector('[data-notif-read]').onclick = async () => {
    try { await api('/api/leave/notifications/read', {}); container.hidden = true; } catch (e) { showToast(e.message); }
  };
}
