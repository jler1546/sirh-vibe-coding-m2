// Cloche de notifications commune à toutes les pages (option A).
// Badge = nombre d'actions « à faire » + informations non lues ; panneau déroulant groupé « À faire » / « Pour information ».
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ICONS = {
  bell: '<path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  chart: '<path d="M3 3v18h18"/><path d="M7 15v2M12 10v7M17 6v11"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  document: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'
};
const svg = name => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ICONS.bell}</svg>`;
const ago = iso => {
  const t = Date.parse(iso || ''); if (!t) return '';
  const days = Math.floor((Date.now() - t) / 86400000);
  return days <= 0 ? 'aujourd’hui' : days === 1 ? 'hier' : days < 30 ? `il y a ${days} jours` : new Date(t).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });
};

let state = null;
let cleanup = () => {};

function itemHtml(item) {
  return `<li class="notif-item${item.read ? ' is-read' : ''}${item.kind === 'todo' ? ' is-todo' : ''}">
    <a href="${esc(item.href || '#')}" data-notif-id="${esc(item.id)}" data-notif-kind="${esc(item.kind)}">
      <span class="notif-icon">${svg(item.icon)}</span>
      <span class="notif-text"><span class="notif-title">${esc(item.title)}</span>
        ${item.detail ? `<span class="notif-detail">${esc(item.detail)}</span>` : ''}
        <span class="notif-meta">${esc(item.module)}${item.at ? ` · ${esc(ago(item.at))}` : ''}${item.fictif ? ' · <span class="notif-fictif">Exemple fictif</span>' : ''}</span></span>
      ${item.kind === 'info' && !item.read ? '<span class="notif-dot" aria-label="Non lue"></span>' : ''}
    </a></li>`;
}

function render(bell, panel) {
  const items = state?.items || [];
  const todo = items.filter(i => i.kind === 'todo'), info = items.filter(i => i.kind === 'info');
  const count = (state?.todo || 0) + (state?.unread || 0);
  bell.querySelector('.notification-badge').hidden = !count;
  bell.querySelector('.notification-badge').textContent = count > 99 ? '99+' : String(count);
  bell.setAttribute('aria-label', count ? `Notifications : ${state.todo} à faire, ${state.unread} non lue(s)` : 'Notifications : rien de nouveau');
  panel.innerHTML = `
    <div class="notif-head"><strong>Notifications</strong>${info.some(i => !i.read) ? '<button type="button" class="notif-read-all">Tout marquer comme lu</button>' : ''}</div>
    ${state?.fictif ? '<p class="notif-banner">Les lignes marquées <b>« Exemple fictif »</b> illustrent ce qui s’afficherait pour un module qui n’a aucune notification réelle en ce moment.</p>' : ''}
    ${!items.length ? '<p class="notif-empty">Rien de nouveau. Vous êtes à jour.</p>' : ''}
    ${todo.length ? `<h3 class="notif-group">À faire <span>${todo.length}</span></h3><ul class="notif-list">${todo.map(itemHtml).join('')}</ul>` : ''}
    ${info.length ? `<h3 class="notif-group">Pour information</h3><ul class="notif-list">${info.map(itemHtml).join('')}</ul>` : ''}
    <p class="notif-foot">Les éléments « À faire » disparaissent une fois l’action réalisée dans le module.</p>`;
}

async function load(bell, panel) {
  try {
    const res = await fetch('/api/notifications', { cache: 'no-store' });
    if (!res.ok) throw new Error();
    state = await res.json();
  } catch { state = { items: [], todo: 0, unread: 0, error: true }; }
  render(bell, panel);
  if (state.error) panel.querySelector('.notif-empty').textContent = 'Notifications indisponibles pour le moment.';
}

async function markRead(ids, bell, panel) {
  if (!state || !ids.length) return;
  for (const item of state.items) if (ids.includes(item.id)) item.read = true;
  state.unread = state.items.filter(i => i.kind === 'info' && !i.read).length;
  render(bell, panel);
  try { await fetch('/api/notifications/read', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids }) }); } catch {}
}

/** Installe (ou réinstalle) la cloche dans l'en-tête de la page. */
export function renderNotificationBell(context) {
  const actions = document.querySelector('.top-actions');
  if (!actions || !context?.role) return;
  cleanup();
  document.querySelectorAll('.top-actions [aria-label="Notifications"][data-demo], #notification-bell, #notif-wrap').forEach(el => el.remove());
  const wrap = document.createElement('div');
  wrap.id = 'notif-wrap';
  wrap.className = 'notif-wrap';
  wrap.innerHTML = `<button type="button" id="notification-bell" class="notification-bell" aria-haspopup="true" aria-expanded="false" aria-controls="notif-panel">${svg('bell')}<span class="notification-badge" hidden></span></button>
    <div id="notif-panel" class="notif-panel" role="dialog" aria-label="Notifications" hidden></div>`;
  const account = actions.querySelector('.account-menu');
  if (account) actions.insertBefore(wrap, account); else actions.prepend(wrap);
  const bell = wrap.querySelector('#notification-bell'), panel = wrap.querySelector('#notif-panel');
  const setOpen = open => { panel.hidden = !open; bell.setAttribute('aria-expanded', String(open)); if (open) load(bell, panel); };
  bell.addEventListener('click', () => setOpen(panel.hidden));
  panel.addEventListener('click', event => {
    if (event.target.closest('.notif-read-all')) { markRead(state.items.filter(i => i.kind === 'info' && !i.read).map(i => i.id), bell, panel); return; }
    const link = event.target.closest('[data-notif-id]');
    if (link?.dataset.notifKind === 'info') markRead([link.dataset.notifId], bell, panel);
  });
  const listeners = new AbortController();
  document.addEventListener('click', event => { if (!panel.hidden && !wrap.contains(event.target)) setOpen(false); }, { signal: listeners.signal });
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && !panel.hidden) { setOpen(false); bell.focus(); } }, { signal: listeners.signal });
  cleanup = () => listeners.abort();
  load(bell, panel);
}
