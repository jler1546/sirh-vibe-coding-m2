// gta-shell.js — Socle commun des vues GTA (collaborateur, manager, RH).
// Les pages views/*.html déclarent <base href="../"> : tous les liens relatifs
// (navigation, styles, scripts, API) se résolvent depuis la racine du site.
import { renderNavigation } from '../navigation.js';
import { STATUS, formatPeriod } from '../leave-rules.js';
import './gta-i18n.js';
import { icon, fillIcons } from '../ui-icons.js';
export { icon };

// Entrée « Temps et activités » propre à chaque rôle dans le menu commun.
const GTA_MENU_BY_ROLE = { COLLABORATEUR: 'gta-collab', MANAGER: 'gta-manager', RH_ADMIN: 'gta-rh' };

// Bouton « Retour » : destination selon la page ouverte et le profil connecté.
// - Page principale du profil → accueil de l'application.
// - Vue secondaire (ex. : un manager sur « Mes propres demandes », un RH sur le
//   planning des équipes) → page principale GTA du profil.
const GTA_HOME_BY_ROLE = {
  COLLABORATEUR: { href: 'views/collaborateur.html', label: 'Retour à mes demandes' },
  MANAGER: { href: 'views/manager.html', label: 'Retour à l\'espace manager' },
  RH_ADMIN: { href: 'views/rh.html', label: 'Retour à la supervision RH' }
};

// Barre d'onglets du module (même logique que Entretiens et performance) : à gauche la vue RH ou manager,
// à droite « Mes propres demandes ». Le collaborateur n'a qu'une vue : pas de barre.
const GTA_TABS = {
  RH_ADMIN: { label: 'Entreprise', tabs: [
    ['views/rh.html', 'Supervision des demandes'],
    ['views/manager.html', 'Planning des équipes'],
    ['core-rh.html?view=dashboard#absenteisme', 'Tableau de bord absentéisme']
  ] },
  MANAGER: { label: 'Mon équipe', tabs: [['views/manager.html', 'Planning et validation d’équipe']] }
};
const GTA_ME_TAB = ['views/collaborateur.html', 'Mes propres demandes'];

export function renderGtaTabs(role) {
  const config = GTA_TABS[role];
  const heading = document.querySelector('.page-heading');
  if (!config || !heading || document.querySelector('.gta-module-tabs')) return;
  const page = window.location.pathname.split('/').pop();
  const link = ([href, label], extra = '') => {
    const active = href.startsWith('views/') && href.endsWith(page);
    return `<a class="${extra}${active ? ' active' : ''}" href="${href}"${active ? ' aria-current="page"' : ''}>${escapeHtml(label)}</a>`;
  };
  const nav = document.createElement('nav');
  nav.className = 'gta-module-tabs';
  nav.setAttribute('aria-label', 'Rubriques temps et activités');
  nav.innerHTML = `<span class="visually-hidden">${escapeHtml(config.label)}</span>${config.tabs.map(tab => link(tab)).join('')}`
    + `<span class="visually-hidden">Moi</span>${link(GTA_ME_TAB, 'gta-me-tab')}`;
  heading.after(nav);
  // Les onglets remplacent le bouton « Retour » vers la vue principale du profil.
  document.querySelector('.gta-back')?.remove();
}

export function renderBackButton(role) {
  const heading = document.querySelector('.page-heading');
  if (!heading || document.querySelector('.gta-back')) return;
  const page = window.location.pathname.split('/').pop();
  const home = GTA_HOME_BY_ROLE[role];
  const target = home && !home.href.endsWith(page) ? home : { href: 'accueil.html', label: 'Retour à l\'accueil' };
  const link = document.createElement('a');
  link.className = 'gta-back';
  link.href = target.href;
  link.innerHTML = icon('arrowLeft');
  link.append(target.label);
  heading.before(link);
}

export async function initGtaShell() {
  try {
    const response = await fetch('/api/core/context?scope=session');
    if (response.status === 401) { window.location.replace('index.html'); return null; }
    if (!response.ok) { renderBackButton(null); return null; }
    const context = await response.json();
    // Taille maximale d'un justificatif (3 Mo sur Vercel, sinon la limite habituelle de la page).
    window.SYNAPSE_UPLOAD_LIMIT_MB = context.uploadLimitMb || null;
    const connected = context.collaborateurs?.find(person => person.id === context.connectedUserId);
    // Le menu met en évidence l'entrée GTA du rôle connecté, quelle que soit la vue
    // ouverte (ex. : un manager sur « Mes propres demandes »).
    renderNavigation(GTA_MENU_BY_ROLE[connected?.role] || 'gta-collab', connected?.role, context);
    renderBackButton(connected?.role);
    renderGtaTabs(connected?.role);
    fillIcons(document);
    return { context, connected };
  } catch {
    renderBackButton(null);
    fillIcons(document);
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
// Dates ISO (2026-11-25) d'un texte réécrites au format français (25/11/2026).
export const frDates = text => String(text ?? '').replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, '$3/$2/$1');
export const fmtStamp = isoDate => isoDate ? new Date(isoDate).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : '';
export const period = r => formatPeriod(r.start_date, r.end_date)
  + (r.start_half === 'apres-midi' ? ' (après-midi)' : '') + (r.end_half === 'matin' && r.end_date !== r.start_date ? ' (matin)' : '');

const STATUS_CLASS = {
  [STATUS.VALIDATED]: '', [STATUS.PENDING_MANAGER]: 'pending', [STATUS.PENDING_RH]: 'pending',
  [STATUS.CANCEL_REQUESTED]: 'pending', [STATUS.REFUSED]: 'refused', [STATUS.CANCELLED]: 'cancelled',
  [STATUS.RECORDED]: ''
};
// Charte : pastille de statut avec pictogramme (validée, en attente, refusée, annulée, enregistrée).
const STATUS_TONE = {
  [STATUS.VALIDATED]: ['success', 'checkCircle'], [STATUS.PENDING_MANAGER]: ['warning', 'clock'], [STATUS.PENDING_RH]: ['warning', 'clock'],
  [STATUS.CANCEL_REQUESTED]: ['warning', 'clock'], [STATUS.REFUSED]: ['error', 'close'], [STATUS.CANCELLED]: ['archived', 'folder'],
  [STATUS.RECORDED]: ['info', 'info']
};
export const statusChip = status => { const [tone, name] = STATUS_TONE[status] || ['info', 'info']; return `<span class="status ${STATUS_CLASS[status] ?? 'info'}" data-tone="${tone}">${icon(name, { size: 14 })}${escapeHtml(status)}</span>`; };
// Carré de couleur du type de demande, devant son libellé.
export const typeDot = r => `<i class="type-dot" data-type="${escapeHtml(r.leave_type || '')}" aria-hidden="true"></i>`;
// Bouton « Historique de la demande » : bouton icône 34 px, libellé accessible et info-bulle identiques.
export const auditButton = (id, visibleLabel = '') => visibleLabel
  ? `<button type="button" class="btn-sm" data-audit="${escapeHtml(id)}">${icon('eye', { size: 16 })}${escapeHtml(visibleLabel)}</button>`
  : `<button type="button" class="btn-sm btn-icon" data-audit="${escapeHtml(id)}" aria-label="Historique de la demande" title="Historique de la demande">${icon('clock', { size: 16 })}</button>`;

export function justifChip(r) {
  if (r.justificatif_missing) return `<span class="justif-missing" title="Avis d'arrêt de travail à transmettre sous 48 h">${icon('alert', { size: 14 })}Justificatif à fournir</span>`;
  if (!r.has_justificatif) return '<span class="file-none">—</span>';
  return `<a class="file-chip" href="/api/leave/justificatif?id=${encodeURIComponent(r.id)}" target="_blank" rel="noopener" title="Ouvrir ${escapeHtml(r.justificatif_name)}">${icon('file', { size: 14 })}${escapeHtml(r.justificatif_name)}</a>`;
}

// Pastille « manager absent » : la demande peut être validée directement par les RH.
export function absenceChip(r) {
  const a = r.manager_absence;
  if (!a) return '';
  return `<div><span class="status pending" title="Le manager est absent aujourd'hui : les RH peuvent valider à sa place (une seule validation).">Manager absent jusqu'au ${escapeHtml(frDates(a.end_date))}</span></div>`;
}

// Alerte de chevauchement sous la période d'une demande à valider (information, ne bloque rien).
export function overlapNote(r) {
  const o = r.overlap;
  if (!o) return '';
  const dd = d => escapeHtml(frDates(d).slice(0, 5));
  const low = o.total && o.present / o.total < 0.5;
  if (!o.othersCount && !low) return ''; // rien à signaler
  const SHORT = { 'Congés payés (CP)': 'CP', 'RTT': 'RTT' };
  const names = o.others.map(x => `${escapeHtml(x.name)} (${escapeHtml(SHORT[x.leave_label] || 'absence')}${x.pending ? ' en attente' : ''}, ${x.start_date === x.end_date ? dd(x.start_date) : `${dd(x.start_date)}→${dd(x.end_date)}`})`).join(', ');
  const more = o.othersCount > o.others.length ? ` et ${o.othersCount - o.others.length} autre(s)` : '';
  return `<div class="overlap-note warn" title="Information pour la décision : ne bloque pas la validation.">⚠️ ${o.othersCount ? `Chevauchement : ${names}${more}. ` : ''}<strong>${o.present} présent${o.present > 1 ? 's' : ''} sur ${o.total}</strong> le ${dd(o.day)}${low ? ' : moins de la moitié de l\'équipe' : ''}.</div>`;
}

const EVENT_LABELS = {
  creation: 'Saisie de la demande', manager_approve: 'Validée par le manager', manager_refuse: 'Refusée par le manager',
  rh_approve: 'Validée par les RH', rh_refuse: 'Refusée par les RH',
  rh_cancel: 'Annulée par les RH',
  rh_override_approve: 'Validée par les RH (manager absent)', rh_override_refuse: 'Refusée par les RH (manager absent)', cancel: 'Annulée par le collaborateur avant décision',
  cancel_request: 'Demande d\'annulation', cancel_approved: 'Annulation acceptée', cancel_refused: 'Annulation refusée',
  acknowledge: 'Arrêt pris en compte', recredit: 'Jours recrédités', justificatif_add: 'Justificatif ajouté'
};

// ---- Fenêtre « journal d'audit » partagée ----
export async function openAudit(id) {
  const { request: r, events } = await api(`/api/leave/events?id=${encodeURIComponent(id)}`);
  const modal = document.getElementById('modal-detail');
  modal.querySelector('#det-who').textContent = `${r.employee_name}${r.employee_service ? ' · ' + r.employee_service : ''}`;
  modal.querySelector('#det-type').textContent = r.leave_label;
  modal.querySelector('#det-periode').textContent = `${period(r)} — ${fmtDays(r.days)} ouvrés`
    + (Number(r.recredit_days) ? ` (dont ${fmtDays(r.recredit_days)} recrédités pour arrêt maladie)` : '');
  modal.querySelector('#det-motif').textContent = r.comment || '—';
  modal.querySelector('#det-justif').innerHTML = justifChip(r);
  modal.querySelector('#det-timeline').innerHTML = events.map(e => `<div class="timeline-item"><strong>${escapeHtml(fmtStamp(e.created_at))}</strong> — ${escapeHtml(EVENT_LABELS[e.action] || e.action)} (${escapeHtml(e.actor_name)})${e.comment ? ` : « ${escapeHtml(frDates(e.comment))} »` : ''}</div>`).join('')
    + `<div class="timeline-item muted"><em>Statut actuel : ${escapeHtml(r.status)}</em></div>`;
  openModal('modal-detail');
}

export function auditModalHtml() {
  return `<div class="modal-overlay gta-modal" data-i18n-ignore id="modal-detail" hidden>
    <div class="modal-box" role="dialog" aria-modal="true" aria-labelledby="modal-detail-title">
      <div class="modal-head"><h2 id="modal-detail-title">Historique de la demande</h2></div>
      <div class="modal-body">
        <dl><dt>Collaborateur</dt><dd id="det-who"></dd><dt>Type de demande</dt><dd id="det-type"></dd>
          <dt>Période</dt><dd id="det-periode"></dd><dt>Commentaire</dt><dd id="det-motif"></dd><dt>Justificatif</dt><dd id="det-justif"></dd></dl>
        <h3>Historique horodaté des actions</h3><div class="timeline" id="det-timeline"></div>
      </div>
      <div class="modal-foot"><button type="button" class="primary" data-close>Fermer</button></div>
    </div></div>`;
}

// ---- Historique individuel sur 12 mois (CDC § 4.3), pour le manager et les RH ----
export async function openHistory(employeeId) {
  const data = await api(`/api/leave/team?employee=${encodeURIComponent(employeeId)}`);
  const modal = document.getElementById('modal-history');
  modal.querySelector('h2').textContent = `Historique des absences — ${data.employee.prenom} ${data.employee.nom}`;
  modal.querySelector('#hist-balance').textContent = `Solde CP : ${fmtDays(data.balance.cp.remaining)} · Solde RTT : ${fmtDays(data.balance.rtt.remaining)} · ${data.employee.intitule_poste || ''} ${data.employee.code_service ? '(' + data.employee.code_service + ')' : ''}`;
  modal.querySelector('tbody').innerHTML = data.requests.map(r => `<tr><td>${escapeHtml(r.leave_label)}</td><td>${escapeHtml(period(r))}</td><td>${fmtDays(r.days)}</td>
    <td>${justifChip(r)}</td><td>${statusChip(r.status)}</td><td><button type="button" class="btn-sm" data-audit="${r.id}">Historique de la demande</button></td></tr>`).join('')
    || '<tr><td colspan="6" class="muted">Aucune absence sur les 12 derniers mois.</td></tr>';
  openModal('modal-history');
}

function historyModalHtml() {
  return `<div class="modal-overlay gta-modal" data-i18n-ignore id="modal-history" hidden>
    <div class="modal-box" role="dialog" aria-modal="true" aria-labelledby="modal-history-title" style="max-width:900px">
      <div class="modal-head"><h2 id="modal-history-title"></h2></div>
      <div class="modal-body"><p class="muted" id="hist-balance" style="margin:0 0 14px"></p>
        <p class="muted small" style="margin:-8px 0 12px">12 derniers mois et demandes en cours.</p>
        <div class="table-scroll"><table><thead><tr><th>Type</th><th>Période</th><th>Durée</th><th>Justificatif</th><th>Statut</th><th>Historique</th></tr></thead><tbody></tbody></table></div></div>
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
  return `<div class="modal-overlay gta-modal" data-i18n-ignore id="modal-reason" hidden>
    <div class="modal-box" role="dialog" aria-modal="true" aria-labelledby="modal-reason-title">
      <div class="modal-head"><h2 id="modal-reason-title"></h2></div>
      <div class="modal-body"><label for="reason-text"></label><textarea id="reason-text"></textarea>
        <p class="file-error" role="alert" hidden>Merci de saisir un motif.</p></div>
      <div class="modal-foot"><button type="button" class="secondary" data-close>Retour</button><button type="button" class="primary" id="reason-confirm"></button></div>
    </div></div>`;
}

// ---- Fenêtres, notifications, messages ----
export function openModal(id) { document.getElementById(id).hidden = false; }
function closeOne(modal) {
  if (!modal) return closeModals();
  modal.hidden = true; modal.dispatchEvent(new Event('gta-close'));
}
export function closeModals() {
  document.querySelectorAll('.gta-modal:not([hidden])').forEach(m => { m.hidden = true; m.dispatchEvent(new Event('gta-close')); });
}
export function installModals() {
  document.body.insertAdjacentHTML('beforeend', historyModalHtml() + auditModalHtml() + reasonModalHtml());
  document.addEventListener('click', e => {
    if (e.target.closest('[data-close]') || e.target.classList?.contains('gta-modal')) { closeOne(e.target.closest('.gta-modal')); return; }
    // Le journal d'audit s'ouvre aussi depuis la fenêtre d'historique.
    const audit = e.target.closest('#modal-history [data-audit]');
    if (audit) openAudit(audit.dataset.audit).catch(err => showToast(err.message));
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
  container.innerHTML = `${icon('bell')}<div style="flex:1"><p><strong>${notifications.length} notification${notifications.length > 1 ? 's' : ''}</strong></p>
    <ul class="notif-list">${notifications.slice(0, 5).map(n => `<li>${escapeHtml(frDates(n.message))} <span class="muted small">— ${escapeHtml(fmtStamp(n.created_at))}</span></li>`).join('')}</ul></div>
    <button type="button" class="btn-sm" data-notif-read>Marquer comme lues</button>`;
  container.querySelector('[data-notif-read]').onclick = async () => {
    try { await api('/api/leave/notifications/read', {}); container.hidden = true; } catch (e) { showToast(e.message); }
  };
}

// ---- Pagination partagée : n'apparaît que s'il y a plus de 10 lignes ----
// state = { page, size } ; renvoie la tranche [start, end) à afficher.
export function renderPager(container, total, state, onChange) {
  state.size = state.size || 10;
  if (total <= 10) { container.hidden = true; container.innerHTML = ''; state.page = 1; return { start: 0, end: total }; }
  const pages = Math.max(1, Math.ceil(total / state.size));
  state.page = Math.min(Math.max(1, state.page || 1), pages);
  const start = (state.page - 1) * state.size, end = Math.min(start + state.size, total);
  container.hidden = false;
  container.innerHTML = `<span class="muted small">Lignes ${start + 1} à ${end} sur ${total}</span>
    <span class="pager-controls"><label class="muted small">Lignes par page
      <select aria-label="Nombre de lignes par page">${[10, 20, 50, 100].map(n => `<option value="${n}"${n === state.size ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
    <button type="button" class="btn-sm btn-icon" data-step="-1" aria-label="Page précédente"${state.page <= 1 ? ' disabled' : ''}>${icon('chevronLeft', { size: 16 })}</button>
    <span class="muted small">Page ${state.page} / ${pages}</span>
    <button type="button" class="btn-sm btn-icon" data-step="1" aria-label="Page suivante"${state.page >= pages ? ' disabled' : ''}>${icon('chevronRight', { size: 16 })}</button></span>`;
  container.querySelector('select').onchange = e => { state.size = Number(e.target.value); state.page = 1; onChange(); };
  container.querySelectorAll('[data-step]').forEach(b => { b.onclick = () => { state.page += Number(b.dataset.step); onChange(); }; });
  return { start, end };
}
