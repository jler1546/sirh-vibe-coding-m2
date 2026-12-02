// Bandeau commun de Synapse 360 (maquettes L1-10 à L1-18) : logo, sélecteur de module,
// raccourci démo, notifications, menu personnel (mode nuit, langue, Mon espace, Proxy,
// déconnexion) et fenêtre Proxy. Catalogue de référence des modules.
import { enterDemo, getDemoPreference, pauseDemoAutoResume, DEMO_ROLES, DEMO_LABELS } from './demo-session.js';
import { icon, fillIcons } from './ui-icons.js';
import { setupModal, escapeHtml as escape } from './ui-kit.js';
import { setupCommandPalette } from './command-palette.js';
import { avatarSvg, loadAvatar, rememberSharedAvatars } from './avatar.js';
import { renderNotificationBell } from './notification-bell.js';
import { displayChoice } from './display-options.js';

const menuEnglish = { home: 'Home', profile: 'My space', dashboard: 'Dashboard', employees: 'Directory', organization: 'Org chart', 'gta-collab': 'Time and activities', 'gta-manager': 'Time and activities', 'gta-rh': 'Time and activities', 'performance-collab': 'Reviews and performance', performance: 'Reviews and performance', adp: 'Personnel administration', settings: 'Admin settings' };
export function menuLanguage() { try { return localStorage.getItem('synapse-menu-language') === 'en' ? 'en' : 'fr'; } catch { return 'fr'; } }
const en = () => menuLanguage() === 'en';
const t = (fr, english) => en() ? english : fr;
export function navigationLabel(item) { return en() ? (menuEnglish[item.id] || item.label) : item.label; }

// Catalogue commun aux menus et aux accès rapides de Synapse 360.
export const NAV_ITEMS = Object.freeze([
  { id: 'home', label: 'Accueil', href: 'accueil.html', icon: 'home', description: 'Vos priorités et vos accès rapides', tone: 'sand' },
  { id: 'profile', label: 'Mon espace', href: 'mon-espace.html', icon: 'user', description: 'Mes informations et mes documents', tone: 'sage' },
  { id: 'dashboard', label: 'Tableau de bord', href: 'core-rh.html?view=dashboard', icon: 'chart', description: 'Effectifs, répartitions et indicateurs RH', tone: 'sand', roles: ['RH_ADMIN'] },
  { id: 'employees', label: 'Annuaire', href: 'core-rh.html?view=collaborateurs', icon: 'users', description: 'Annuaire et fiches des collaborateurs', tone: 'sage' },
  { id: 'organization', label: 'Organigramme', href: 'core-rh.html?view=organigramme', icon: 'hierarchy', description: 'Explorer les équipes et les liens hiérarchiques', tone: 'mist' },
  { id: 'gta-collab', label: 'Temps et activités', href: 'views/collaborateur.html', icon: 'calendar', description: 'Congés, absences, soldes et planning', tone: 'peach', roles: ['COLLABORATEUR'] },
  { id: 'gta-manager', label: 'Temps et activités', href: 'views/manager.html', icon: 'calendar', description: 'Congés, absences, soldes et planning', tone: 'peach', roles: ['MANAGER'] },
  { id: 'gta-rh', label: 'Temps et activités', href: 'views/rh.html', icon: 'calendar', description: 'Congés, absences, soldes et planning', tone: 'peach', roles: ['RH_ADMIN'] },
  { id: 'performance', label: 'Entretiens et performance', href: 'modules.html?module=performance', icon: 'clipboard', description: 'Campagnes, entretiens et objectifs', tone: 'peach', roles: ['RH_ADMIN', 'MANAGER'] },
  { id: 'performance-collab', label: 'Entretiens et performance', href: 'entretiens.html', icon: 'clipboard', description: 'Campagnes, entretiens et objectifs', tone: 'peach', roles: ['COLLABORATEUR'] },
  { id: 'adp', label: 'Administration du personnel', href: 'core-rh.html?view=adp', icon: 'layers', description: 'Documents, échéances et suivi administratif', tone: 'sage', roles: ['RH_ADMIN', 'MANAGER'] }
]);

// Administration : page unique (import, export, référentiels, rôles et droits, RGPD), RH uniquement.
const SETTINGS_ITEM = Object.freeze({ id: 'settings', label: 'Paramètres administrateur', href: 'core-rh.html?view=parametrage', icon: 'settings', description: 'Import, export, référentiels, rôles et RGPD', separator: true });
export const navigationIcon = name => icon(name);
export function visibleNavigationItems(role, context) {
  return NAV_ITEMS.filter(item => (!item.roles || item.roles.includes(role))).map(item => ({ ...item, href: hrefFor(item, role) }));
}

const ROLE_LABELS = { RH_ADMIN: ['Administrateur RH', 'HR Administrator'], MANAGER: ['Manager', 'Manager'], COLLABORATEUR: ['Collaborateur', 'Employee'], COMEX: ['COMEX', 'Executive committee'], SIRH_ADMIN: ['Administrateur SIRH', 'HRIS administrator'] };
const ROLE_ICONS = { RH_ADMIN: 'shield', MANAGER: 'manager', COLLABORATEUR: 'user', COMEX: 'chart', SIRH_ADMIN: 'settings' };
const ROLE_TONES = { RH_ADMIN: 'is-admin', MANAGER: 'is-manager', COLLABORATEUR: 'is-collab', COMEX: 'is-manager', SIRH_ADMIN: 'is-admin' };
export const roleLabel = role => (ROLE_LABELS[role] ? t(...ROLE_LABELS[role]) : role || '');
const roleScope = role => role === 'RH_ADMIN' ? t('toutes les équipes', 'all teams') : role === 'MANAGER' ? t('équipe directe', 'direct team') : '';
const initialsOf = person => [person?.prenom, person?.nom].map(v => (v || '').trim().slice(0, 1)).join('').toLocaleUpperCase('fr') || '?';
/** Page d'arrivée du module Entretiens et performance selon le profil (branche d'Anaïs) : directement la page avec les rubriques en onglets. */
export const PERFORMANCE_HOME = Object.freeze({ RH_ADMIN: 'rh-entretiens.html#campagnes', MANAGER: 'entretiens-equipe.html', COLLABORATEUR: 'entretiens.html' });
const hrefFor = (item, role) => item.id === 'performance' && PERFORMANCE_HOME[role] ? PERFORMANCE_HOME[role] : item.href;

let cleanups = [];
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Menu déroulant du bandeau : un seul ouvert à la fois ; Entrée/espace ouvrent,
// flèches parcourent, Échap ferme et rend le focus au déclencheur.
const menus = new Set();
function dropdown(root, { trigger, panel, items = () => [...panel.querySelectorAll('[role="menuitem"],[role="menuitemradio"],[role="option"],a,button:not([disabled])')] }) {
  const api = {
    open: false,
    set(open, { focusFirst = false } = {}) {
      if (open === api.open) return;
      if (open) menus.forEach(other => other !== api && other.set(false));
      api.open = open;
      trigger.setAttribute('aria-expanded', String(open));
      root.classList.toggle('is-open', open);
      if (open) {
        panel.hidden = false;
        if (!reducedMotion()) panel.animate([{ opacity: 0, transform: 'translateY(-4px)' }, { opacity: 1, transform: 'none' }], { duration: 200, easing: 'cubic-bezier(0.05, 0.7, 0.1, 1)' });
        if (focusFirst) (panel.querySelector('[aria-checked="true"],[aria-current="page"]') || items()[0])?.focus();
      } else if (reducedMotion()) panel.hidden = true;
      else panel.animate([{ opacity: 1 }, { opacity: 0, transform: 'translateY(-4px)' }], { duration: 150, easing: 'cubic-bezier(0.3, 0, 0.8, 0.15)' }).onfinish = () => { if (!api.open) panel.hidden = true; };
    },
  };
  menus.add(api);
  panel.hidden = true;
  trigger.setAttribute('aria-expanded', 'false');
  trigger.addEventListener('click', () => api.set(!api.open));
  trigger.addEventListener('keydown', event => {
    if (['ArrowDown', 'Enter', ' '].includes(event.key) && !api.open) { event.preventDefault(); api.set(true, { focusFirst: true }); }
  });
  root.addEventListener('keydown', event => {
    if (event.key === 'Escape' && api.open) { event.preventDefault(); event.stopPropagation(); api.set(false); trigger.focus(); return; }
    if (!api.open || !['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key) || !panel.contains(document.activeElement)) return;
    event.preventDefault();
    const list = items(), index = list.indexOf(document.activeElement);
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? list.length - 1 : event.key === 'ArrowDown' ? (index + 1) % list.length : (index <= 0 ? list.length : index) - 1;
    list[next]?.focus();
  });
  const outside = event => { if (api.open && !root.contains(event.target)) api.set(false); };
  document.addEventListener('click', outside);
  root.addEventListener('focusout', () => setTimeout(() => { if (api.open && !root.contains(document.activeElement) && !document.querySelector('dialog[open]')) api.set(false); }, 0));
  cleanups.push(() => { document.removeEventListener('click', outside); menus.delete(api); });
  return api;
}

function renderBrand(topbar) {
  const brand = topbar.querySelector('.brand');
  if (!brand || brand.dataset.charte) return;
  brand.dataset.charte = 'ardoise-argile';
  brand.classList.add('header-brand');
  brand.setAttribute('href', 'accueil.html');
  brand.setAttribute('aria-label', t('Synapse 360, retour à l’accueil', 'Synapse 360, back to home'));
  brand.innerHTML = `<img class="logo-clair" src="assets/logos/synapse360-logo-horizontal-clair.svg" alt="" width="150" height="30"><img class="logo-sombre" src="assets/logos/synapse360-logo-horizontal-sombre.svg" alt="" width="150" height="30"><span class="header-byline">by Synapse</span>`;
}

function renderModuleMenu(nav, items, activeId) {
  const active = items.find(item => item.id === activeId);
  nav.lang = menuLanguage();
  nav.innerHTML = `<div class="module-menu">
    <button type="button" class="module-trigger" aria-haspopup="true" aria-controls="module-dropdown"><span class="module-trigger-icon">${icon(active?.icon || 'grid')}</span><span class="module-current-label">${escape(active ? navigationLabel(active) : t('Modules', 'Modules'))}</span>${icon('chevronDown')}</button>
    <div class="header-dropdown module-dropdown" id="module-dropdown" role="menu" aria-label="${t('Modules', 'Modules')}">
      <p class="menu-group-title" aria-hidden="true">${t('Modules', 'Modules')}</p>
      ${items.map(item => `${item.separator ? '<hr class="module-divider">' : ''}<a role="menuitem" href="${item.href}" class="menu-row${item.id === activeId ? ' is-current' : ''}"${item.id === activeId ? ' aria-current="page"' : ''}>${icon(item.icon)}<span>${escape(navigationLabel(item))}</span>${item.badge ? `<span class="nav-new-badge">${escape(item.badge)}</span>` : ''}${item.id === activeId ? `<span class="menu-check">${icon('check')}</span>` : ''}</a>`).join('')}
    </div></div>`;
  const root = nav.querySelector('.module-menu');
  dropdown(root, { trigger: root.querySelector('.module-trigger'), panel: root.querySelector('.module-dropdown'), items: () => [...root.querySelectorAll('[role="menuitem"]')] });
}

// Changement de profil démo : rester sur la même page quand le nouveau profil y a accès,
// sinon ouvrir le même module dans sa version pour ce profil (ex. Temps et activités), sinon l'Accueil.
export function demoDestination(activeId, targetRole, here = window.location) {
  const current = NAV_ITEMS.find(item => item.id === activeId);
  if (!current) return 'accueil.html';
  const targetItems = visibleNavigationItems(targetRole);
  const key = href => { const url = new URL(href, here.href); return url.pathname + '|' + (url.searchParams.get('view') || ''); };
  const same = targetItems.find(item => item.id === activeId);
  if (same) return key(same.href) === key(here.href) ? here.pathname.replace(/^\//, '') + here.search : same.href;
  const sibling = targetItems.find(item => item.label === current.label);
  return sibling ? sibling.href : 'accueil.html';
}

function renderDemoShortcut(topbar, actions, context, activeId) {
  document.getElementById('demo-switcher')?.remove();
  if (!context.demo) return;
  const holder = document.createElement('div');
  holder.id = 'demo-switcher';
  holder.className = 'demo-shortcut';
  holder.dataset.role = context.role;
  holder.innerHTML = `<span class="demo-shortcut-label">${icon('userSwitch')}${t('Démo', 'Demo')}</span>
    <div class="demo-shortcut-menu">
      <button type="button" class="demo-shortcut-trigger" aria-haspopup="true" aria-controls="demo-role-menu" aria-label="${t('Profil de démonstration', 'Demo profile')} : ${escape(roleLabel(context.role))}">${icon(ROLE_ICONS[context.role] || 'user')}<span>${escape(roleLabel(context.role))}</span>${icon('chevronDown')}</button>
      <div class="header-dropdown demo-role-menu" id="demo-role-menu" role="menu" aria-label="${t('Profil de démonstration', 'Demo profile')}">
        <p class="menu-group-title" aria-hidden="true">${t('Profil de démonstration', 'Demo profile')}</p>
        ${DEMO_ROLES.map(role => `<button type="button" role="menuitemradio" aria-checked="${role === context.role}" class="menu-row${role === context.role ? ' is-current' : ''}" data-demo-target="${role}"><span class="role-pastille ${ROLE_TONES[role]}">${icon(ROLE_ICONS[role])}</span><span>${escape(roleLabel(role))}</span>${role === context.role ? `<span class="menu-check">${icon('check')}</span>` : ''}</button>`).join('')}
        <p class="menu-status" role="status" hidden></p>
      </div>
    </div>`;
  topbar.insertBefore(holder, actions);
  const menu = holder.querySelector('.demo-shortcut-menu');
  const control = dropdown(menu, { trigger: menu.querySelector('.demo-shortcut-trigger'), panel: menu.querySelector('.demo-role-menu'), items: () => [...menu.querySelectorAll('[role="menuitemradio"]')] });
  menu.querySelectorAll('[data-demo-target]').forEach(button => button.addEventListener('click', async () => {
    const target = button.dataset.demoTarget;
    if (target === context.role) { control.set(false); return; }
    const status = menu.querySelector('.menu-status');
    status.hidden = false; status.textContent = t('Changement de profil…', 'Switching profile…');
    menu.querySelectorAll('[data-demo-target]').forEach(b => { b.disabled = true; });
    let storage = null;
    try { storage = window.localStorage; } catch {}
    try {
      const saved = getDemoPreference(storage);
      await enterDemo(target, { fetcher: fetch, storage, autoResume: saved.autoResume });
      window.location.assign(demoDestination(activeId, target));
    } catch (error) {
      status.textContent = error.message || t('Impossible de changer de profil.', 'Unable to switch profile.');
      menu.querySelectorAll('[data-demo-target]').forEach(b => { b.disabled = false; });
    }
  }));
}

async function renderNotifications(actions, context) {
  document.getElementById('notification-bell')?.remove();
  if (!['RH_ADMIN', 'MANAGER'].includes(context.role)) return;
  const bell = document.createElement('button');
  bell.type = 'button'; bell.id = 'notification-bell'; bell.className = 'header-icon-button notification-button';
  bell.innerHTML = icon('bell') + '<span class="notification-count" hidden></span>';
  bell.setAttribute('aria-label', t('Notifications : alertes RH', 'Notifications: HR alerts'));
  bell.title = t('Alertes RH', 'HR alerts');
  actions.prepend(bell);
  // La cloche ouvre un panneau par-dessus la page : on ne quitte plus l'écran en cours.
  bell.setAttribute('aria-haspopup', 'dialog');
  bell.addEventListener('click', () => openAlertDrawer(bell));
  try {
    const response = await fetch('/api/alertes?etat=a-traiter', { cache: 'no-store' });
    if (!response.ok) return;
    const data = await response.json();
    const count = Number(data.alertesRougesVisibles) || 0;
    const badge = bell.querySelector('.notification-count');
    badge.textContent = count > 99 ? '99+' : String(count);
    badge.hidden = count === 0;
    bell.setAttribute('aria-label', count
      ? t(`Notifications : ${count} alerte${count > 1 ? 's' : ''} rouge${count > 1 ? 's' : ''}`, `Notifications: ${count} red alert${count > 1 ? 's' : ''}`)
      : t('Notifications : aucune alerte rouge', 'Notifications: no red alerts'));
  } catch {}
}

const ALERT_TYPES = {
  finContrat: () => t('Fin de CDD ou de stage', 'End of fixed-term contract or internship'),
  periodeEssai: () => t('Fin de période d’essai', 'End of probation'),
  anciennete: () => t('Anniversaire d’ancienneté', 'Work anniversary'),
};
const URGENCY_ORDER = { rouge: 0, orange: 1, vert: 2 };
const URGENCY_LABEL = { rouge: () => t('Urgent', 'Urgent'), orange: () => t('Bientôt', 'Soon'), vert: () => t('À anticiper', 'Upcoming') };
const dueLabel = days => days <= 0 ? t('Aujourd’hui', 'Today') : days === 1 ? t('Demain', 'Tomorrow') : t(`Dans ${days} jours`, `In ${days} days`);

async function openAlertDrawer(trigger) {
  document.getElementById('alert-drawer')?.remove();
  const root = document.createElement('div');
  root.id = 'alert-drawer';
  root.className = 'alert-drawer-backdrop';
  root.innerHTML = `<aside class="alert-drawer" role="dialog" aria-modal="true" aria-labelledby="alert-drawer-title">
    <header class="alert-drawer-head"><span class="card-icon">${icon('bell')}</span><h2 id="alert-drawer-title">${t('Alertes RH', 'HR alerts')}</h2>
      <button type="button" class="icon-button alert-drawer-close" aria-label="${t('Fermer', 'Close')}">${icon('close')}</button></header>
    <div class="alert-drawer-body"><p class="muted small">${t('Chargement…', 'Loading…')}</p></div>
    <footer class="alert-drawer-foot"><a class="secondary" href="core-rh.html?view=adp#alertes">${t('Voir toutes les alertes', 'See all alerts')} ${icon('arrowRight')}</a></footer>
  </aside>`;
  document.body.append(root);
  const close = () => { root.remove(); document.removeEventListener('keydown', onKey); trigger.focus(); };
  const onKey = event => { if (event.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  root.addEventListener('mousedown', event => { if (event.target === root) close(); });
  root.querySelector('.alert-drawer-close').addEventListener('click', close);
  root.querySelector('.alert-drawer-close').focus();
  const body = root.querySelector('.alert-drawer-body');
  try {
    // Suivi des échéances : seules les échéances à traiter (les traitées ne sont plus signalées).
    const response = await fetch('/api/alertes?etat=a-traiter', { cache: 'no-store' });
    if (!response.ok) throw new Error();
    const data = await response.json();
    const alerts = Object.keys(ALERT_TYPES).flatMap(type => (data[type] || []).map(alert => ({ ...alert, type })))
      .sort((a, b) => (URGENCY_ORDER[a.urgence] ?? 3) - (URGENCY_ORDER[b.urgence] ?? 3) || a.joursRestants - b.joursRestants);
    if (!alerts.length) { body.innerHTML = `<div class="alert-drawer-empty">${icon('checkCircle')}<p>${t('Aucune alerte à traiter. Tout est à jour.', 'No alerts to handle. Everything is up to date.')}</p></div>`; return; }
    const groups = ['rouge', 'orange', 'vert'].map(level => [level, alerts.filter(alert => alert.urgence === level)]).filter(([, list]) => list.length);
    body.innerHTML = groups.map(([level, list]) => `<section class="alert-drawer-group" data-urgence="${level}">
      <h3><span class="alert-dot"></span>${URGENCY_LABEL[level]()} <span class="alert-drawer-count">${list.length}</span></h3>
      <ul>${list.slice(0, 12).map(alert => `<li><a href="core-rh.html?view=adp&employee=${encodeURIComponent(alert.salarieId)}&section=contract#dossiers">
        <span class="alert-drawer-name">${escape(alert.prenom)} ${escape(alert.nom)}</span>
        <span class="alert-drawer-meta">${ALERT_TYPES[alert.type]()} · ${escape(alert.equipe || alert.poste || '')}</span>
        <span class="alert-drawer-due">${alert.retard ? `${t('En retard', 'Late')} · ` : ''}${dueLabel(Number(alert.joursRestants))}</span></a></li>`).join('')}</ul>
      ${list.length > 12 ? `<p class="muted small">${t(`Et ${list.length - 12} autres`, `And ${list.length - 12} more`)}</p>` : ''}
    </section>`).join('');
  } catch {
    body.innerHTML = `<p class="muted small">${t('Les alertes ne sont pas disponibles pour le moment.', 'Alerts are not available right now.')}</p>`;
  }
}

function themeIsDark() { return document.documentElement.dataset.theme === 'sombre-vif'; }

function renderAccountMenu(actions, context) {
  document.querySelectorAll('.top-actions > .account-menu, .top-actions > [data-logout], .top-actions > .logout-button, .top-actions > .icon-button[data-demo], #notification-identity, .top-actions > .role-pill').forEach(el => el.remove());
  const connected = context.collaborateurs?.find(person => person.id === context.connectedUserId);
  const name = [connected?.prenom, connected?.nom].filter(Boolean).join(' ') || t('Mon compte', 'My account');
  const initials = initialsOf(connected);
  const scope = roleScope(context.role);
  const canProxy = Boolean(context.proxy || context.role === 'RH_ADMIN');
  const menu = document.createElement('div');
  menu.className = 'account-menu';
  menu.lang = menuLanguage();
  menu.innerHTML = `<button type="button" class="account-trigger" aria-haspopup="true" aria-controls="account-dropdown" aria-label="${t('Menu personnel', 'Personal menu')} : ${escape(name)}">
      <span class="account-text"><strong>${escape(name)}</strong><small>${escape(roleLabel(context.role))}${scope ? ' · ' + escape(scope) : ''}</small></span>
      <span class="account-avatar"><span class="account-avatar-art" aria-hidden="true">${connected ? avatarSvg(loadAvatar(connected.id), { size: 40 }) : escape(initials)}</span></span>${icon('chevronDown')}
    </button>
    <div class="header-dropdown account-dropdown" id="account-dropdown" role="menu" aria-label="${t('Menu personnel', 'Personal menu')}">
      <div class="account-identity">
        <span class="account-avatar is-large"><span class="account-avatar-art" aria-hidden="true">${connected ? avatarSvg(loadAvatar(connected.id), { size: 56 }) : escape(initials)}</span></span>
        <div><strong>${escape(name)}</strong>${connected?.email ? `<small>${escape(connected.email)}</small>` : ''}<span class="role-badge ${ROLE_TONES[context.role] || ''}">${icon(ROLE_ICONS[context.role] || 'user')}${escape(roleLabel(context.role))}</span></div>
      </div>
      ${context.proxy ? `<p class="account-proxy-note">${icon('eye')}<span>${t('Vous agissez en tant que', 'Acting as')} <strong>${escape(context.proxy.name || '')}</strong></span></p>` : ''}
      <p class="menu-group-title" aria-hidden="true">${t('Paramètres', 'Settings')}</p>
      <div class="menu-row menu-setting">${icon('moon')}<span id="theme-switch-label">${t('Mode nuit', 'Dark mode')}</span><button type="button" role="menuitemcheckbox" class="switch" id="account-dark-mode" aria-labelledby="theme-switch-label" aria-checked="${themeIsDark()}"><span class="switch-thumb"></span></button></div>
      <div class="menu-row menu-setting">${icon('globe')}<span id="language-label">${t('Langue', 'Language')}</span>
        <div class="language-select"><button type="button" role="menuitem" class="language-trigger" aria-haspopup="listbox" aria-expanded="false" aria-controls="language-list" aria-labelledby="language-label language-value"><span id="language-value">${en() ? 'English' : 'Français'}</span>${icon('chevronDown')}</button>
          <ul class="header-dropdown language-list" id="language-list" role="listbox" aria-labelledby="language-label" hidden>
            ${[['fr', 'Français'], ['en', 'English']].map(([code, label]) => `<li role="option" tabindex="-1" data-language="${code}" aria-selected="${menuLanguage() === code}" lang="${code}">${label}${menuLanguage() === code ? icon('check') : ''}</li>`).join('')}
          </ul></div>
      </div>
      <hr>
      ${visibleNavigationItems(context.role, context).some(item => item.id === 'profile') ? `<a role="menuitem" class="menu-row" href="mon-espace.html">${icon('user')}<span>${t('Mon espace', 'My space')}</span></a>` : ''}
      ${canProxy ? `<button type="button" role="menuitem" class="menu-row account-proxy">${icon('userSwitch')}<span>${context.proxy ? t('Revenir à mon compte RH', 'Back to my HR account') : 'Proxy'}</span><small>${t('Agir en tant que', 'Act as')}</small></button>` : ''}
      <hr>
      <button type="button" role="menuitem" class="menu-row" data-logout>${icon('logout')}<span>${t('Déconnexion', 'Sign out')}</span></button>
    </div>`;
  actions.append(menu);
  const control = dropdown(menu, { trigger: menu.querySelector('.account-trigger'), panel: menu.querySelector('.account-dropdown'), items: () => [...menu.querySelectorAll('.account-dropdown > [role="menuitem"], .menu-setting [role="menuitemcheckbox"], .menu-setting .language-trigger')] });

  // Mode nuit : bascule immédiate, mémorisée sur l'appareil (theme.js).
  const themeSwitch = menu.querySelector('#account-dark-mode');
  const syncTheme = () => themeSwitch.setAttribute('aria-checked', String(themeIsDark()));
  themeSwitch.addEventListener('click', () => { window.SynapseTheme?.toggle(); syncTheme(); });
  window.addEventListener('synapse-theme-change', syncTheme);
  cleanups.push(() => window.removeEventListener('synapse-theme-change', syncTheme));

  // Langue : liste Français / English, changement immédiat, retenu sur l'appareil.
  const langTrigger = menu.querySelector('.language-trigger'), langList = menu.querySelector('.language-list');
  const setLangOpen = open => { langList.hidden = !open; langTrigger.setAttribute('aria-expanded', String(open)); if (open) (langList.querySelector('[aria-selected="true"]') || langList.firstElementChild).focus(); };
  langTrigger.addEventListener('click', event => { event.stopPropagation(); setLangOpen(langList.hidden); });
  const chooseLanguage = code => { try { localStorage.setItem('synapse-menu-language', code); } catch {} location.reload(); };
  langList.addEventListener('click', event => { const item = event.target.closest('[data-language]'); if (item) chooseLanguage(item.dataset.language); });
  langList.addEventListener('keydown', event => {
    const items = [...langList.querySelectorAll('[role="option"]')], index = items.indexOf(document.activeElement);
    if (['ArrowDown', 'ArrowUp'].includes(event.key)) { event.preventDefault(); event.stopPropagation(); items[(index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus(); }
    else if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); chooseLanguage(document.activeElement.dataset.language); }
    else if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setLangOpen(false); langTrigger.focus(); }
  });

  if (canProxy) {
    const dialog = buildProxyDialog(context);
    menu.querySelector('.account-proxy').addEventListener('click', event => { control.set(false); dialog.openProxy(menu.querySelector('.account-trigger')); });
  }
}

// Fenêtre Proxy (L1-15 à L1-18) : filtres de rôle, recherche instantanée insensible
// aux accents et à la casse, correspondance surlignée, flèches et Entrée, quatre états.
function buildProxyDialog(context) {
  document.getElementById('proxy-dialog')?.remove();
  const dialog = document.createElement('dialog');
  dialog.id = 'proxy-dialog'; dialog.className = 'modal proxy-dialog'; dialog.setAttribute('aria-labelledby', 'proxy-title');
  const header = `<header class="modal-header"><span class="modal-icon">${icon('userSwitch')}</span><div><h2 id="proxy-title">Proxy</h2><p class="modal-subtitle">${t('Utiliser l’application en tant qu’une autre personne, avec ses droits. Vos actions sont tracées à votre nom.', 'Use the app as another person, with their rights. Your actions are logged under your name.')}</p></div><button type="button" class="modal-close" data-close aria-label="${t('Fermer', 'Close')}">${icon('close')}</button></header>`;
  if (context.proxy) {
    dialog.innerHTML = `<div class="modal-box">${header}<div class="modal-body"><p class="proxy-current">${icon('eye')}<span>${t('Vous utilisez l’application en tant que', 'You are using the app as')} <strong>${escape(context.proxy.name || '')}</strong>, ${t('avec ses droits.', 'with their rights.')}</span></p><p class="field-error" role="alert" hidden></p></div>
      <footer class="modal-footer"><span></span><span class="modal-footer-actions"><button type="button" class="button-tertiary" data-close>${t('Annuler', 'Cancel')}</button><button type="button" class="button-primary proxy-stop">${icon('arrowLeft')}<span class="button-label">${t('Revenir à mon compte RH', 'Back to my HR account')}</span></button></span></footer></div>`;
  } else {
    dialog.innerHTML = `<form class="modal-box" novalidate>${header}<div class="modal-body">
      <div class="chip-group" role="group" aria-label="${t('Filtrer par rôle', 'Filter by role')}">
        <button type="button" class="chip" data-role-filter="" aria-pressed="true">${t('Tous les rôles', 'All roles')}</button>
        ${DEMO_ROLES.map(role => `<button type="button" class="chip" data-role-filter="${role}" aria-pressed="false">${escape(roleLabel(role))}</button>`).join('')}
      </div>
      <div class="field">
        <div class="field-label-row"><label for="proxy-search">${t('Choisir une personne', 'Choose a person')}</label><span class="field-counter" id="proxy-count" aria-live="polite"></span></div>
        <div class="input-wrap search-wrap">${icon('search')}<input id="proxy-search" type="search" autocomplete="off" placeholder="${t('Rechercher par nom, prénom, service ou rôle', 'Search by name, department or role')}" aria-controls="proxy-list" aria-describedby="proxy-error"><button type="button" class="input-clear" aria-label="${t('Effacer la recherche', 'Clear search')}" hidden>${icon('close')}</button></div>
        <p class="field-error" id="proxy-error" role="alert" hidden>${icon('alertCircle')}<span>${t('Veuillez sélectionner un élément dans la liste.', 'Please select an item in the list.')}</span></p>
      </div>
      <div class="proxy-list-box"><ul class="proxy-list" id="proxy-list" role="listbox" aria-label="${t('Personnes', 'People')}" tabindex="0"><li class="proxy-loading">${t('Chargement des profils…', 'Loading profiles…')}</li></ul></div>
      <p class="info-note">${icon('eye')}<span>${t('Vous utiliserez l’application comme cette personne, avec ses droits : vous pourrez agir et modifier. Chaque action est tracée à votre nom.', 'You will use the app as this person, with their rights: you can act and make changes. Every action is logged under your name.')}</span></p>
      <p class="field-error proxy-server-error" role="alert" hidden></p>
    </div>
    <footer class="modal-footer"><span></span><span class="modal-footer-actions"><button type="button" class="button-tertiary" data-close>${t('Annuler', 'Cancel')}</button><button type="submit" class="button-primary proxy-submit">${icon('userSwitch')}<span class="button-label">${t('Utiliser ce profil', 'Use this profile')}</span></button></span></footer></form>`;
  }
  document.body.append(dialog);
  setupModal(dialog);

  const switchContext = async (button, targetId, errorEl) => {
    button.disabled = true;
    try {
      const response = await fetch(`/api/auth/proxy/${context.proxy ? 'stop' : 'start'}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ targetId }) });
      if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error);
      if ('BroadcastChannel' in window) { const channel = new BroadcastChannel('synapse-session'); channel.postMessage('proxy-changed'); channel.close(); }
      window.location.assign('accueil.html');
    } catch (error) {
      errorEl.textContent = error.message || t('Impossible de changer de profil.', 'Unable to switch profile.'); errorEl.hidden = false; button.disabled = false;
    }
  };
  if (context.proxy) {
    dialog.openProxy = trigger => dialog.openModal(trigger);
    dialog.querySelector('.proxy-stop').addEventListener('click', event => switchContext(event.currentTarget, null, dialog.querySelector('.field-error')));
    return dialog;
  }

  const list = dialog.querySelector('.proxy-list'), search = dialog.querySelector('#proxy-search'), clear = dialog.querySelector('.input-clear');
  const count = dialog.querySelector('#proxy-count'), error = dialog.querySelector('#proxy-error'), box = dialog.querySelector('.proxy-list-box');
  const fold = value => String(value || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  let people = [], visible = [], selectedId = null, activeIndex = -1, roleFilter = '', loaded = false;
  const highlight = (text, query) => {
    if (!query) return escape(text);
    const index = fold(text).indexOf(fold(query));
    if (index < 0) return escape(text);
    return escape(text.slice(0, index)) + '<mark>' + escape(text.slice(index, index + query.length)) + '</mark>' + escape(text.slice(index + query.length));
  };
  function render() {
    const query = search.value.trim();
    clear.hidden = !query;
    visible = people.filter(p => (!roleFilter || p.role === roleFilter) && (!query || fold(`${p.prenom} ${p.nom} ${p.nom} ${p.prenom} ${p.service} ${p.poste} ${roleLabel(p.role)}`).includes(fold(query))));
    count.textContent = !loaded ? '' : query || roleFilter
      ? (visible.length > 1 ? t(`${visible.length} résultats`, `${visible.length} results`) : t(`${visible.length} résultat`, `${visible.length} result`))
      : t(`${visible.length} personnes`, `${visible.length} people`);
    if (activeIndex >= visible.length) activeIndex = visible.length - 1;
    if (!visible.length && loaded) {
      list.innerHTML = `<li class="proxy-empty">${icon('search')}<strong>${query ? t(`Aucune personne ne correspond à « ${escape(query)} »`, `No one matches “${escape(query)}”`) : t('Aucune personne pour ce rôle', 'No one for this role')}</strong><span>${t('Vérifiez l’orthographe, ou cherchez par service (« Finance ») ou par rôle (« Manager »).', 'Check the spelling, or search by department (“Finance”) or role (“Manager”).')}</span><button type="button" class="button-secondary button-block proxy-reset">${t('Effacer la recherche', 'Clear search')}</button></li>`;
      list.querySelector('.proxy-reset').onclick = () => { search.value = ''; roleFilter = ''; dialog.querySelectorAll('[data-role-filter]').forEach(c => c.setAttribute('aria-pressed', String(c.dataset.roleFilter === ''))); render(); search.focus(); };
      list.removeAttribute('aria-activedescendant');
      return;
    }
    list.innerHTML = visible.slice(0, 300).map((p, i) => `<li role="option" id="proxy-opt-${escape(p.id)}" data-id="${escape(p.id)}" aria-selected="${p.id === selectedId}" class="proxy-row${i === activeIndex ? ' is-active' : ''}">
      <span class="proxy-avatar ${ROLE_TONES[p.role] || ''}">${escape(initialsOf(p))}</span>
      <span class="proxy-person"><strong>${highlight(`${p.prenom} ${p.nom}`, query)}</strong><small>${highlight([p.poste, p.service].filter(Boolean).join(' · '), query)}</small></span>
      <span class="role-badge ${ROLE_TONES[p.role] || ''}">${icon(ROLE_ICONS[p.role] || 'user')}${escape(roleLabel(p.role))}</span>
      ${p.id === selectedId ? `<span class="menu-check">${icon('check')}</span>` : ''}</li>`).join('');
    if (activeIndex >= 0 && visible[activeIndex]) list.setAttribute('aria-activedescendant', 'proxy-opt-' + visible[activeIndex].id); else list.removeAttribute('aria-activedescendant');
  }
  const select = id => { selectedId = id; error.hidden = true; box.classList.remove('is-invalid'); render(); };
  list.addEventListener('click', event => { const row = event.target.closest('[role="option"]'); if (row) { activeIndex = visible.findIndex(p => p.id === row.dataset.id); select(row.dataset.id); } });
  const keyNav = event => {
    if (!['ArrowDown', 'ArrowUp', 'Enter'].includes(event.key) || !visible.length) return;
    if (event.key === 'Enter') { if (activeIndex >= 0) { event.preventDefault(); select(visible[activeIndex].id); } return; }
    event.preventDefault();
    activeIndex = event.key === 'ArrowDown' ? Math.min(visible.length - 1, activeIndex + 1) : Math.max(0, activeIndex - 1);
    render();
    list.querySelector('.is-active')?.scrollIntoView({ block: 'nearest' });
  };
  search.addEventListener('keydown', keyNav);
  list.addEventListener('keydown', keyNav);
  search.addEventListener('input', () => { activeIndex = -1; render(); });
  clear.addEventListener('click', () => { search.value = ''; render(); search.focus(); });
  dialog.querySelectorAll('[data-role-filter]').forEach(chip => chip.addEventListener('click', () => {
    roleFilter = chip.dataset.roleFilter;
    dialog.querySelectorAll('[data-role-filter]').forEach(c => c.setAttribute('aria-pressed', String(c === chip)));
    activeIndex = -1; render();
  }));
  dialog.querySelector('form').addEventListener('submit', event => {
    event.preventDefault();
    if (!selectedId) { error.hidden = false; box.classList.add('is-invalid'); search.focus(); return; }
    switchContext(dialog.querySelector('.proxy-submit'), selectedId, dialog.querySelector('.proxy-server-error'));
  });
  dialog.openProxy = async trigger => {
    dialog.openModal(trigger);
    search.focus();
    if (loaded) return;
    try {
      const response = await fetch('/api/auth/proxy/targets', { cache: 'no-store' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !Array.isArray(data.targets)) throw new Error(data.error || t('Profils indisponibles.', 'Profiles unavailable.'));
      people = data.targets; loaded = true; render();
    } catch (failure) {
      list.innerHTML = `<li class="proxy-loading">${escape(failure.message)}</li>`;
    }
  };
  return dialog;
}

// Bandeau permanent pendant une consultation Proxy, avec retour au compte RH.
function renderProxyBanner(topbar, context) {
  document.getElementById('proxy-banner')?.remove();
  if (!context.proxy) return;
  const banner = document.createElement('div');
  banner.id = 'proxy-banner'; banner.className = 'proxy-banner'; banner.setAttribute('role', 'status');
  banner.innerHTML = `${icon('eye')}<span><strong>${t('Mode « en tant que »', 'Acting as')}</strong> · ${t('Vous utilisez l’application avec les droits de', 'You are using the app with the rights of')} ${escape(context.proxy.name || '')}.</span><button type="button" class="link-button">${t('Revenir à mon compte RH', 'Back to my HR account')}</button>`;
  topbar.after(banner);
  banner.querySelector('button').onclick = () => document.querySelector('.account-proxy')?.click();
}

export function renderNavigation(activeId, role, context) {
  rememberSharedAvatars(context?.avatars);
  const nav = document.querySelector('#navigation');
  if (!nav) return;
  cleanups.forEach(fn => fn()); cleanups = [];
  const topbar = nav.closest('.topbar') || document.querySelector('.topbar');
  const actions = topbar?.querySelector('.top-actions');
  if (topbar) { topbar.classList.add('app-header'); renderBrand(topbar); }
  // Administration : dernière entrée du menu, pour les RH uniquement, mêmes conditions que la tuile
  // de l'accueil (pas en Proxy ; en démonstration, seulement dans un bac à sable isolé).
  const items = visibleNavigationItems(role, context);
  // Badge « Nouveau » tant qu'une nouveauté à tester n'a pas été vue dans l'Administration.
  if (role === 'RH_ADMIN' && context && (!context.demo || context.sandboxSource?.isolated)) items.push(context.previewUnseen ? { ...SETTINGS_ITEM, badge: t('Nouveau', 'New') } : SETTINGS_ITEM);
  renderModuleMenu(nav, items, activeId);
  if (!topbar || !actions || !context) return;
  renderDemoShortcut(topbar, actions, context, activeId);
  renderAccountMenu(actions, context);
  // Deux cloches ont été conçues en parallèle (branche OTP et branche d'Anaïs) : une seule s'affiche, au choix (display-options.js).
  // Le collaborateur n'a pas d'alertes RH : il reçoit toujours la cloche « À faire / Pour information » (lot 4).
  if (context && (displayChoice('cloche') === 'notifications' || context.role === 'COLLABORATEUR')) renderNotificationBell(context, activeId);
  else renderNotifications(actions, context);
  renderProxyBanner(topbar, context);
  setupCommandPalette({ role, pages: items, context, actions });
  fillIcons(topbar);
}

if (typeof window !== 'undefined' && 'BroadcastChannel' in window && !document.body.classList.contains('login-page')) {
  const channel = new BroadcastChannel('synapse-session');
  channel.addEventListener('message', event => {
    if (event.data === 'proxy-changed') window.location.assign('accueil.html');
  });
}

if (typeof document !== 'undefined') document.addEventListener('click', async event => {
  const link = event.target.closest('[data-logout], a[href="index.html"]');
  if (!link || document.body.classList.contains('login-page')) return;
  event.preventDefault();
  try {
    const response = await fetch('/api/auth/logout', { method: 'POST' });
    if (!response.ok) throw new Error('Déconnexion refusée');
    // Quitter explicitement la session arrête l'autoreprise ; « Reprendre ma démo » reste proposé.
    try { pauseDemoAutoResume(window.localStorage); } catch {}
    window.location.assign('index.html');
  } catch { alert(t('La déconnexion a échoué. Réessayez.', 'Sign-out failed. Try again.')); }
});
