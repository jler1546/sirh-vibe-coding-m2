// Cloche de notifications commune à toutes les pages et à tous les modules.
// Les notifications sont regroupées par thème (un par module, avec sa couleur) ; le module de la page
// ouverte passe en tête, les autres suivent selon l'urgence. Dans chaque thème : urgences, actions à faire,
// puis informations. Des filtres par thème permettent de n'en afficher qu'un.
// Badge = actions à faire + informations non lues (exemples fictifs exclus).
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ICONS = {
  bell: '<path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  chart: '<path d="M3 3v18h18"/><path d="M7 15v2M12 10v7M17 6v11"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  document: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>'
};
const svg = name => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ICONS.bell}</svg>`;

// Thèmes : un par module, chacun avec son icône et sa teinte (reprise des tuiles de l'accueil).
const THEMES = [
  { module: 'Temps & activités', short: 'Temps', icon: 'calendar', tone: 'mist', nav: ['gta-collab', 'gta-manager', 'gta-rh'] },
  { module: 'Entretiens & performance', short: 'Entretiens', icon: 'chart', tone: 'peach', nav: ['performance', 'performance-collab'] },
  { module: 'Administration du personnel', short: 'Administration', icon: 'clock', tone: 'sage', nav: ['adp', 'dashboard', 'organization', 'administration'] },
  { module: 'Dossier collaborateur', short: 'Dossier', icon: 'user', tone: 'sand', nav: ['employees', 'profile'] }
];
const themeOf = module => THEMES.find(t => t.module === module) || { module, short: module, icon: 'bell', tone: 'mist', nav: [] };
const ago = iso => {
  const t = Date.parse(iso || ''); if (!t) return '';
  const days = Math.floor((Date.now() - t) / 86400000);
  return days <= 0 ? 'aujourd’hui' : days === 1 ? 'hier' : days < 30 ? `il y a ${days} jours` : new Date(t).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });
};
const rank = item => item.kind === 'todo' ? (item.urgent ? 0 : 1) : (item.read ? 3 : 2);

let state = null, filter = '', currentModule = '';
let cleanup = () => {};

function itemHtml(item) {
  const status = item.kind === 'todo' ? (item.urgent ? '<span class="notif-pill urgent">Urgent</span>' : '<span class="notif-pill todo">À faire</span>') : '';
  const meta = [item.due, item.at ? ago(item.at) : ''].filter(Boolean).join(' · ');
  return `<li class="notif-item${item.read ? ' is-read' : ''}${item.kind === 'todo' ? ' is-todo' : ''}${item.urgent ? ' is-urgent' : ''}">
    <a href="${esc(item.href || '#')}" data-notif-id="${esc(item.id)}" data-notif-kind="${esc(item.kind)}">
      <span class="notif-text">
        <span class="notif-title">${status}${esc(item.title)}</span>
        ${item.detail ? `<span class="notif-detail">${esc(item.detail)}</span>` : ''}
        ${meta || item.fictif ? `<span class="notif-meta">${esc(meta)}${item.fictif ? `${meta ? ' · ' : ''}<span class="notif-fictif">Exemple fictif</span>` : ''}</span>` : ''}
      </span>
      <span class="notif-action">${esc(item.action || 'Voir')} ${svg('arrow')}</span>
      ${item.kind === 'info' && !item.read ? '<span class="notif-dot" aria-label="Non lue"></span>' : ''}
    </a></li>`;
}

function groups(items) {
  const byTheme = new Map();
  for (const item of items) { const list = byTheme.get(item.module) || []; list.push(item); byTheme.set(item.module, list); }
  const score = list => [list.filter(i => i.kind === 'todo' && i.urgent && !i.fictif).length, list.filter(i => i.kind === 'todo' && !i.fictif).length, list.filter(i => i.kind === 'info' && !i.read).length];
  return [...byTheme.entries()].map(([module, list]) => ({ theme: themeOf(module), list: list.sort((a, b) => rank(a) - rank(b) || Number(Boolean(a.fictif)) - Number(Boolean(b.fictif))) }))
    .sort((a, b) => {
      if (a.theme.module === currentModule) return -1;
      if (b.theme.module === currentModule) return 1;
      const [ua, ta, ia] = score(a.list), [ub, tb, ib] = score(b.list);
      return ub - ua || tb - ta || ib - ia || THEMES.indexOf(a.theme) - THEMES.indexOf(b.theme);
    });
}

function render(bell, panel) {
  const items = state?.items || [];
  const count = (state?.todo || 0) + (state?.unread || 0);
  const urgent = items.filter(i => i.urgent && !i.fictif).length;
  const badge = bell.querySelector('.notification-badge');
  badge.hidden = !count; badge.textContent = count > 99 ? '99+' : String(count); badge.classList.toggle('is-calm', !urgent);
  bell.setAttribute('aria-label', count ? `Notifications : ${state.todo} à faire${urgent ? ` dont ${urgent} urgente(s)` : ''}, ${state.unread} non lue(s)` : 'Notifications : rien de nouveau');
  const all = groups(items), shown = filter ? all.filter(g => g.theme.module === filter) : all;
  const pending = list => list.filter(i => (i.kind === 'todo' || !i.read)).length;
  panel.innerHTML = `
    <div class="notif-head"><div><strong>Notifications</strong><span class="notif-summary">${state?.todo ? `${state.todo} à faire` : 'Rien à faire'}${urgent ? ` · <b>${urgent} urgente${urgent > 1 ? 's' : ''}</b>` : ''}${state?.unread ? ` · ${state.unread} non lue${state.unread > 1 ? 's' : ''}` : ''}</span></div>
      ${items.some(i => i.kind === 'info' && !i.read) ? '<button type="button" class="notif-read-all">Tout marquer comme lu</button>' : ''}</div>
    ${all.length > 1 ? `<div class="notif-filters" role="group" aria-label="Filtrer par thème">
      <button type="button" data-notif-filter="" aria-pressed="${!filter}">Tout</button>
      ${all.map(g => `<button type="button" data-notif-filter="${esc(g.theme.module)}" aria-pressed="${filter === g.theme.module}" class="tone-${g.theme.tone}">${esc(g.theme.short)}${pending(g.list) ? ` <span>${pending(g.list)}</span>` : ''}</button>`).join('')}
    </div>` : ''}
    ${state?.fictif ? '<p class="notif-banner">Les lignes « Exemple fictif » montrent ce qui s’afficherait pour un module sans notification réelle en ce moment.</p>' : ''}
    ${!items.length ? `<p class="notif-empty">${state?.error ? 'Notifications indisponibles pour le moment.' : 'Rien de nouveau. Vous êtes à jour.'}</p>` : ''}
    ${shown.map(g => `<section class="notif-theme tone-${g.theme.tone}${g.theme.module === currentModule ? ' is-current' : ''}">
      <h3 class="notif-theme-head"><span class="notif-theme-icon">${svg(g.theme.icon)}</span><span class="notif-theme-name">${esc(g.theme.module)}</span>
        ${g.theme.module === currentModule ? '<span class="notif-here">Ce module</span>' : ''}<span class="notif-theme-count">${g.list.filter(i => i.kind === 'todo').length ? `${g.list.filter(i => i.kind === 'todo').length} à faire` : `${g.list.length} info${g.list.length > 1 ? 's' : ''}`}</span></h3>
      <ul class="notif-list">${g.list.map(itemHtml).join('')}</ul></section>`).join('')}
    <p class="notif-foot">Le module ouvert passe en premier. Les actions « À faire » disparaissent une fois réalisées.</p>`;
}

async function load(bell, panel) {
  try {
    const res = await fetch('/api/notifications', { cache: 'no-store' });
    if (!res.ok) throw new Error();
    state = await res.json();
  } catch { state = { items: [], todo: 0, unread: 0, error: true }; }
  render(bell, panel);
}

async function markRead(ids, bell, panel) {
  if (!state || !ids.length) return;
  for (const item of state.items) if (ids.includes(item.id)) item.read = true;
  state.unread = state.items.filter(i => i.kind === 'info' && !i.read && !i.fictif).length;
  render(bell, panel);
  try { await fetch('/api/notifications/read', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids }) }); } catch {}
}

/** Installe (ou réinstalle) la cloche dans l'en-tête ; activeId = module de la page (menu de navigation). */
export function renderNotificationBell(context, activeId = '') {
  const actions = document.querySelector('.top-actions');
  if (!actions || !context?.role) return;
  cleanup();
  currentModule = THEMES.find(t => t.nav.includes(activeId))?.module || '';
  filter = '';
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
    const chip = event.target.closest('[data-notif-filter]');
    if (chip) { filter = chip.dataset.notifFilter; render(bell, panel); panel.querySelector(`[data-notif-filter="${CSS.escape(filter)}"]`)?.focus(); return; }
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
