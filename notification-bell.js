// Cloche de notifications commune à toutes les pages et à tous les modules.
// Les notifications sont regroupées par thème (un par module, avec sa couleur) ; le module de la page
// ouverte passe en tête et reste déplié ; les autres tiennent sur une ligne résumée qu'un clic déplie.
// Dans chaque thème : tâches en retard, urgentes, à faire (priorités communes à l'Accueil, task-priority.js), puis informations.
// Badge = tâches + informations non lues (exemples fictifs exclus). Il se met à jour dès qu'une information est
// marquée comme lue, et se recalcule après chaque action enregistrée dans la page (tâche faite, validée, signée…),
// au retour sur l'onglet et toutes les minutes.
import { PRIORITY_LABELS, priorityRank, dueLabel } from './task-priority.js';
import { relanceKey, simulatedRelance, rememberSimulatedRelance } from './relance-demo.js';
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
const rank = item => item.kind === 'todo' ? priorityRank(item.priority) : (item.read ? 4 : 3);
// Tâche pressante = en retard ou urgente (badge rouge, compteurs).
const pressing = item => item.kind === 'todo' && ['late', 'urgent'].includes(item.priority);
const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const counts = list => { const real = list.filter(i => i.kind === 'todo'); return { late: real.filter(i => i.priority === 'late').length, urgent: real.filter(i => i.priority === 'urgent').length, todo: real.length }; };
const countText = ({ late, urgent }) => [late ? `${late} en retard` : '', urgent ? `${urgent} urgente${urgent > 1 ? 's' : ''}` : ''].filter(Boolean).join(', ');

const plural = (n, one, many) => `${n} ${n > 1 ? many : one}`;
let notice = '';
let state = null, filter = '', currentModule = '', expanded = null;
let cleanup = () => {};

function itemHtml(item) {
  const priority = item.kind === 'todo' ? item.priority || 'todo' : '';
  const status = priority ? `<span class="notif-pill ${priority}">${PRIORITY_LABELS[priority]}</span>` : '';
  const meta = [item.dueDate ? dueLabel(item.dueDate, todayIso()) : '', item.due, item.at ? ago(item.at) : ''].filter(Boolean).join(' · ');
  const text = `<span class="notif-text">
        <span class="notif-title">${status}${esc(item.title)}</span>
        ${item.detail && !(item.links?.length > 1) ? `<span class="notif-detail">${esc(item.detail)}</span>` : ''}
        ${meta || item.fictif ? `<span class="notif-meta">${esc(meta)}${item.fictif ? `${meta ? ' · ' : ''}<span class="notif-fictif">Exemple fictif</span>` : ''}</span>` : ''}
        ${item.relanceError ? `<span class="notif-error" role="alert">${esc(item.relanceError)}</span>` : ''}
      </span>`;
  // Relance : le bouton agit sur place (aucune navigation) ; le reste de la ligne ouvre l'écran concerné.
  const row = item.relance && !item.fictif
    ? `<div class="notif-row"><a href="${esc(item.href || '#')}" data-notif-id="${esc(item.id)}" data-notif-kind="${esc(item.kind)}">${text}</a>
      <button type="button" class="notif-action notif-relance" data-notif-relance="${esc(item.id)}" ${item.relancing ? 'disabled' : ''}>${item.relancing ? 'Envoi…' : esc(item.action || 'Relancer')}</button></div>`
    : `<a href="${esc(item.href || '#')}" data-notif-id="${esc(item.id)}" data-notif-kind="${esc(item.kind)}">${text}
      <span class="notif-action">${esc(item.action || 'Voir')} ${svg('arrow')}</span>
      ${item.kind === 'info' && !item.read ? '<span class="notif-dot" aria-label="Non lue"></span>' : ''}
    </a>`;
  return `<li class="notif-item${item.read ? ' is-read' : ''}${priority ? ` is-todo is-${priority}` : ''}${pressing(item) ? ' is-urgent' : ''}">
    ${row}${item.links?.length > 1 ? `<ul class="notif-links">${item.links.map(link => `<li><a href="${esc(link.href)}">${esc(link.label)}</a></li>`).join('')}</ul>` : ''}</li>`;
}

function groups(items) {
  const byTheme = new Map();
  for (const item of items) { const list = byTheme.get(item.module) || []; list.push(item); byTheme.set(item.module, list); }
  const score = list => { const real = list.filter(i => !i.fictif); const c = counts(real); return [c.late, c.urgent, c.todo, real.filter(i => i.kind === 'info' && !i.read).length]; };
  return [...byTheme.entries()].map(([module, list]) => ({ theme: themeOf(module), list: list.sort((a, b) => rank(a) - rank(b) || Number(Boolean(a.fictif)) - Number(Boolean(b.fictif)) || String(a.dueDate || '9999').localeCompare(String(b.dueDate || '9999'))) }))
    .sort((a, b) => {
      if (a.theme.module === currentModule) return -1;
      if (b.theme.module === currentModule) return 1;
      const sa = score(a.list), sb = score(b.list);
      return sb[0] - sa[0] || sb[1] - sa[1] || sb[2] - sa[2] || sb[3] - sa[3] || THEMES.indexOf(a.theme) - THEMES.indexOf(b.theme);
    });
}

function render(bell, panel) {
  const items = state?.items || [];
  // Le badge compte les tâches et les informations non lues : marquer comme lu le fait baisser aussitôt.
  const count = state?.todo || 0;
  const real = counts(items.filter(i => !i.fictif)), pressingText = countText(real);
  const badge = bell.querySelector('.notification-badge');
  const unread = state?.unread || 0, total = count + unread;
  badge.hidden = !total; badge.textContent = total > 99 ? '99+' : String(total); badge.classList.toggle('is-calm', !(real.late + real.urgent));
  bell.setAttribute('aria-label', count || unread
    ? `Notifications : ${count} tâche${count > 1 ? 's' : ''}${pressingText ? ` dont ${pressingText}` : ''}${unread ? `, ${unread} information${unread > 1 ? 's' : ''} non lue${unread > 1 ? 's' : ''}` : ''}`
    : 'Notifications : rien de nouveau');
  const all = groups(items);
  // Blocs repliables : le module de la page est déplié, les autres tiennent sur une ligne (clic pour déplier).
  if (!expanded) expanded = new Set(all.length ? [all.some(g => g.theme.module === currentModule) ? currentModule : all[0].theme.module] : []);
  const summary = list => {
    const c = counts(list), unread = list.filter(i => i.kind === 'info' && !i.read).length, rest = c.todo - c.late - c.urgent;
    if (list.length === 1 && list[0].title.length <= 32) return list[0].title;
    return [c.late ? `${c.late} en retard` : '', c.urgent ? `${c.urgent} urgent${c.urgent > 1 ? 's' : ''}` : '', rest ? `${rest} à faire` : '', unread ? `${unread} info${unread > 1 ? 's' : ''}` : ''].filter(Boolean).join(' · ') || `${list.length} lue${list.length > 1 ? 's' : ''}`;
  };
  panel.innerHTML = `
    <div class="notif-head"><div><strong>Notifications</strong><span class="notif-summary">${state?.todo ? `${state.todo} tâche${state.todo > 1 ? 's' : ''}` : 'Aucune tâche'}${pressingText ? ` · <b>${pressingText}</b>` : ''}${state?.unread ? ` · ${state.unread} non lue${state.unread > 1 ? 's' : ''}` : ''}</span></div>
      ${items.some(i => i.kind === 'info' && !i.read) ? '<button type="button" class="notif-read-all">Tout marquer comme lu</button>' : ''}</div>
    ${notice ? `<p class="notif-notice" role="status">${esc(notice)}</p>` : ''}
    ${state?.fictif ? '<p class="notif-banner">Les lignes « Exemple fictif » montrent ce qui s’afficherait pour un module sans notification réelle en ce moment.</p>' : ''}
    ${!items.length ? `<p class="notif-empty">${state?.error ? 'Notifications indisponibles pour le moment.' : 'Rien de nouveau. Vous êtes à jour.'}</p>` : ''}
    ${all.map(g => {
      const open = expanded.has(g.theme.module), here = g.theme.module === currentModule, hasUrgent = g.list.some(pressing);
      return `<section class="notif-theme tone-${g.theme.tone}${here ? ' is-current' : ''}${open ? ' is-open' : ' is-closed'}">
        <h3 class="notif-theme-head"><button type="button" class="notif-theme-toggle" data-notif-toggle="${esc(g.theme.module)}" aria-expanded="${open}">
          <span class="notif-theme-icon">${svg(g.theme.icon)}</span><span class="notif-theme-name">${esc(g.theme.module)}</span>
          ${here ? '<span class="notif-here">Ce module</span>' : ''}
          <span class="notif-theme-count${hasUrgent ? ' has-urgent' : ''}">${esc(open ? `${g.list.filter(i => i.kind === 'todo').length ? `${plural(g.list.filter(i => i.kind === 'todo').length, 'tâche', 'tâches')}` : `${g.list.length} info${g.list.length > 1 ? 's' : ''}`}` : summary(g.list))}</span>
          <span class="notif-chevron" aria-hidden="true">${open ? '▾' : '▸'}</span></button></h3>
        ${open ? `<ul class="notif-list">${g.list.map(itemHtml).join('')}</ul>` : ''}</section>`;
    }).join('')}
    <p class="notif-foot">Le module ouvert est déplié ; cliquez sur un autre thème pour le déplier.</p>`;
}

// Informations marquées comme lues pendant la session : gardées lues au rechargement et d'une page à l'autre
// (en démo hors bac à sable, rien n'est enregistré côté serveur).
const READ_KEY = 'synapse-notifications-lues';
const readHere = new Set((() => { try { return JSON.parse(sessionStorage.getItem(READ_KEY) || '[]'); } catch { return []; } })());
const saveReadHere = () => { try { sessionStorage.setItem(READ_KEY, JSON.stringify([...readHere].slice(-300))); } catch {} };
async function load(bell, panel) {
  try {
    const res = await fetch('/api/notifications', { cache: 'no-store' });
    if (!res.ok) throw new Error();
    state = await res.json();
    for (const item of state.items) if (readHere.has(item.id)) item.read = true;
    // Démo : une relance simulée pendant la session retire la tâche « Relancer » correspondante.
    state.items = state.items.filter(item => !(item.relance && simulatedRelance(relanceKey(item.relance.payload))));
    state.todo = state.items.filter(i => i.kind === 'todo' && !i.fictif).length;
    state.unread = state.items.filter(i => i.kind === 'info' && !i.read && !i.fictif).length;
  } catch { if (!state || state.error) state = { items: [], todo: 0, unread: 0, error: true }; }
  // Panneau fermé : seul le badge est mis à jour (le contenu sera redessiné à l'ouverture).
  render(bell, panel);
}

// Toute action enregistrée par la page (requête autre que GET vers /api/) peut faire ou défaire une tâche :
// la cloche se recharge peu après. Installé une seule fois, quel que soit le nombre de réaffichages de la cloche.
const REFRESH_EVENT = 'synapse:notifications-refresh';
if (typeof window !== 'undefined' && !window.__synapseBellFetch) {
  window.__synapseBellFetch = true;
  const original = window.fetch.bind(window);
  window.fetch = async (input, init = {}) => {
    const response = await original(input, init);
    try {
      const url = new URL(typeof input === 'string' || input instanceof URL ? String(input) : input.url, location.href);
      const method = String(init.method || (input instanceof Request ? input.method : 'GET')).toUpperCase();
      if (method !== 'GET' && url.origin === location.origin && url.pathname.startsWith('/api/') && !url.pathname.startsWith('/api/notifications') && response.ok)
        window.dispatchEvent(new Event(REFRESH_EVENT));
    } catch {}
    return response;
  };
}

// Relance envoyée depuis la cloche : la tâche disparaît (elle revient dans 7 jours si rien n'a bougé).
async function relance(id, bell, panel) {
  const item = state?.items.find(i => i.id === id);
  if (!item?.relance || item.relancing) return;
  item.relancing = true; item.relanceError = ''; notice = '';
  render(bell, panel);
  try {
    const res = await fetch(item.relance.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(item.relance.payload) });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || 'Relance impossible pour le moment.');
    if (body.simulated) rememberSimulatedRelance(relanceKey(item.relance.payload));
    state.items = state.items.filter(i => i !== item);
    state.todo = state.items.filter(i => i.kind === 'todo' && !i.fictif).length;
    notice = body.simulated ? `Relance simulée (démonstration : rien n’est envoyé) : ${item.relance.done}` : `Relance envoyée : ${item.relance.done}`;
  } catch (error) { item.relancing = false; item.relanceError = error.message; }
  render(bell, panel);
  panel.querySelector('.notif-notice, .notif-error')?.focus?.();
}

async function markRead(ids, bell, panel) {
  if (!state || !ids.length) return;
  for (const id of ids) readHere.add(id);
  saveReadHere();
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
  notice = '';
  currentModule = THEMES.find(t => t.nav.includes(activeId))?.module || '';
  filter = '';
  expanded = null;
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
    const toggle = event.target.closest('[data-notif-toggle]');
    if (toggle) { const module = toggle.dataset.notifToggle; expanded.has(module) ? expanded.delete(module) : expanded.add(module); render(bell, panel); panel.querySelector(`[data-notif-toggle="${CSS.escape(module)}"]`)?.focus(); return; }
    const relanceButton = event.target.closest('[data-notif-relance]');
    if (relanceButton) { relance(relanceButton.dataset.notifRelance, bell, panel); return; }
    if (event.target.closest('.notif-read-all')) { markRead(state.items.filter(i => i.kind === 'info' && !i.read).map(i => i.id), bell, panel); return; }
    const link = event.target.closest('[data-notif-id]');
    if (link?.dataset.notifKind === 'info') markRead([link.dataset.notifId], bell, panel);
  });
  const listeners = new AbortController();
  // composedPath : chemin du clic au moment où il a eu lieu. Le panneau se redessine au clic (déplier, marquer comme lu) ;
  // l'élément cliqué n'est alors plus dans la page et « wrap.contains » croirait à tort à un clic en dehors.
  document.addEventListener('click', event => { if (!panel.hidden && !event.composedPath().includes(wrap)) setOpen(false); }, { signal: listeners.signal });
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && !panel.hidden) { setOpen(false); bell.focus(); } }, { signal: listeners.signal });
  // Actualisation du badge : après une action enregistrée, au retour sur l'onglet, et toutes les minutes.
  let timer = 0;
  const refresh = (delay = 600) => { clearTimeout(timer); timer = setTimeout(() => load(bell, panel), delay); };
  window.addEventListener(REFRESH_EVENT, () => refresh(), { signal: listeners.signal });
  window.addEventListener('focus', () => refresh(0), { signal: listeners.signal });
  window.addEventListener('pageshow', event => { if (event.persisted) refresh(0); }, { signal: listeners.signal });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refresh(0); }, { signal: listeners.signal });
  const poll = setInterval(() => { if (document.visibilityState === 'visible') load(bell, panel); }, 60000);
  cleanup = () => { listeners.abort(); clearTimeout(timer); clearInterval(poll); };
  load(bell, panel);
}
