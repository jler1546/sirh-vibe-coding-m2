// Accueil (maquettes L2-01 et L2-02) : carte d'accueil, alerte critique, raccourcis
// modifiables (ordre et visibilité mémorisés par utilisateur) et Vue RH.
// La connexion est dans login.js.
import { visibleNavigationItems, renderNavigation, navigationLabel } from './navigation.js';
import { buildHomeData } from './home-data.js';
import { alertUrgency } from './adp-rules.js';
import { icon, fillIcons } from './ui-icons.js';
import { escapeHtml as escape, tr, toast } from './ui-kit.js';

fillIcons();
// Tuiles : rangée « quotidien » en ardoise, rangée « pilotage » en argile.
const FAMILY = { profile: 'daily', employees: 'daily', 'gta-collab': 'daily', 'gta-manager': 'daily', 'gta-rh': 'daily', adp: 'daily', dashboard: 'steer', organization: 'steer', performance: 'steer', 'performance-collab': 'steer', settings: 'steer' };
const DEFAULT_ORDER = ['profile', 'employees', 'gta-collab', 'gta-manager', 'gta-rh', 'adp', 'dashboard', 'organization', 'performance', 'performance-collab', 'settings'];
const TILE_ICONS = { profile: 'user', employees: 'users', 'gta-collab': 'calendar', 'gta-manager': 'calendar', 'gta-rh': 'calendar', adp: 'layers', dashboard: 'chart', organization: 'hierarchy', performance: 'clipboard', 'performance-collab': 'clipboard', settings: 'settings' };

async function initHome() {
  const response = await fetch('/api/core/context', { cache: 'no-store' });
  if (response.status === 401) { window.location.replace('index.html'); return; }
  if (!response.ok) throw new Error('Données indisponibles');
  const context = await response.json();
  renderNavigation('home', context.role, context);

  const connected = context.collaborateurs.find(person => person.id === context.connectedUserId);
  document.querySelector('#home-greeting').textContent = connected?.prenom ? `${tr('Bonjour', 'Hello')} ${connected.prenom}` : tr('Bonjour', 'Hello');

  // Alerte prioritaire : seulement s'il existe au moins une alerte critique.
  if (context.role === 'RH_ADMIN' || context.role === 'MANAGER') {
    fetch('/api/core/alerts', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(data => {
      const critical = (data?.alerts || []).filter(alert => alertUrgency(alert.days) === 'red').length;
      if (!critical) return;
      document.querySelector('#home-alert-text').textContent = critical > 1
        ? tr(`${critical} alertes critiques à moins de 15 jours`, `${critical} critical alerts due within 15 days`)
        : tr('1 alerte critique à moins de 15 jours', '1 critical alert due within 15 days');
      document.querySelector('#home-alert-banner').hidden = false;
    }).catch(() => {});
  }

  renderShortcuts(context);
  renderTeamLife(context).catch(() => {});

  const team = document.querySelector('#home-team-overview');
  team.hidden = context.role === 'COLLABORATEUR';
  if (!team.hidden) renderTeamOverview(context);
}

/* ---------- Mes raccourcis ---------- */
function renderShortcuts(context) {
  const modules = visibleNavigationItems(context.role).filter(item => item.id !== 'home');
  if (context.role === 'RH_ADMIN' && !context.proxy && (!context.demo || context.sandboxSource?.isolated)) {
    modules.push({ id: 'settings', label: 'Paramètres avancés', href: 'core-rh.html?view=parametrage', icon: 'settings', description: 'Référentiel, organisation, comptes et RGPD' });
  }
  const byId = new Map(modules.map(m => [m.id, m]));
  const defaults = DEFAULT_ORDER.filter(id => byId.has(id)).concat(modules.map(m => m.id).filter(id => !DEFAULT_ORDER.includes(id)));
  const key = `synapse-shortcuts:${context.demo ? 'demo' : 'accounts'}:${context.connectedUserId}`;
  const load = () => {
    try {
      const stored = JSON.parse(localStorage.getItem(key) || 'null');
      const order = Array.isArray(stored) ? stored : Array.isArray(stored?.order) ? stored.order : [];
      const hidden = Array.isArray(stored?.hidden) ? stored.hidden.filter(id => byId.has(id)) : [];
      const known = order.filter(id => byId.has(id));
      return { order: [...known, ...defaults.filter(id => !known.includes(id))], hidden };
    } catch { return { order: [...defaults], hidden: [] }; }
  };
  let saved = load(), draft = null, draggedId = null;
  const grid = document.querySelector('#modules'), status = document.querySelector('#shortcuts-status');
  const editButton = document.querySelector('#edit-shortcuts'), bar = document.querySelector('#shortcuts-edit-bar'), mode = document.querySelector('#shortcuts-mode');
  const label = m => m.id === 'settings' ? tr('Paramètres avancés', 'Advanced settings') : navigationLabel(m);
  const descriptions = { profile: ['Mes informations et mes documents', 'My details and documents'], employees: ['Annuaire et fiches des collaborateurs', 'Employee directory and profiles'], adp: ['Documents, échéances et suivi administratif', 'Documents, deadlines and admin follow-up'], dashboard: ['Effectifs, répartitions et indicateurs RH', 'Headcount, breakdowns and HR metrics'], organization: ['Explorer les équipes et les liens hiérarchiques', 'Explore teams and reporting lines'], performance: ['Campagnes, entretiens et objectifs', 'Campaigns, reviews and goals'], 'performance-collab': ['Campagnes, entretiens et objectifs', 'Campaigns, reviews and goals'], settings: ['Import et gestion du référentiel', 'Import and manage master data'] };
  const description = m => descriptions[m.id] ? tr(...descriptions[m.id]) : (m.id.startsWith('gta') ? tr('Congés, absences, soldes et planning', 'Leave, absences, balances and schedule') : m.description);

  function render() {
    const state = draft || saved;
    const editing = Boolean(draft);
    grid.classList.toggle('is-editing', editing);
    const ids = editing ? state.order : state.order.filter(id => !state.hidden.includes(id));
    grid.innerHTML = ids.map((id, index) => {
      const m = byId.get(id), hidden = state.hidden.includes(id), family = FAMILY[id] || 'daily';
      const body = `<span class="tile-pastille is-${family}">${icon(TILE_ICONS[id] || m.icon)}</span><span class="tile-title">${escape(label(m))}</span><span class="tile-text">${escape(description(m))}</span>`;
      if (!editing) return `<a class="home-tile" href="${m.href}">${body}<span class="tile-chevron">${icon('chevronRight')}</span></a>`;
      return `<div class="home-tile is-editable${hidden ? ' is-hidden' : ''}" data-shortcut="${id}" draggable="true">${body}
        <span class="tile-tools"><button type="button" class="tile-tool" data-move aria-label="${tr('Déplacer', 'Move')} ${escape(label(m))} (${tr('flèches du clavier', 'arrow keys')})" title="${tr('Déplacer', 'Move')}">${icon('list')}</button><button type="button" class="tile-tool" data-toggle aria-pressed="${hidden}" aria-label="${hidden ? tr('Afficher', 'Show') : tr('Masquer', 'Hide')} ${escape(label(m))}" title="${hidden ? tr('Afficher', 'Show') : tr('Masquer', 'Hide')}">${icon(hidden ? 'eye' : 'eyeOff')}</button></span></div>`;
    }).join('');
    if (!editing) return;
    grid.querySelectorAll('[data-shortcut]').forEach(tile => {
      const id = tile.dataset.shortcut;
      tile.querySelector('[data-toggle]').onclick = () => {
        draft.hidden = draft.hidden.includes(id) ? draft.hidden.filter(x => x !== id) : [...draft.hidden, id];
        render(); grid.querySelector(`[data-shortcut="${id}"] [data-toggle]`)?.focus();
        status.textContent = draft.hidden.includes(id) ? tr('Tuile masquée', 'Tile hidden') : tr('Tuile affichée', 'Tile shown');
      };
      tile.querySelector('[data-move]').onkeydown = event => {
        const delta = { ArrowLeft: -1, ArrowUp: -4, ArrowRight: 1, ArrowDown: 4 }[event.key];
        if (!delta) return;
        event.preventDefault();
        move(id, draft.order.indexOf(id) + delta);
        grid.querySelector(`[data-shortcut="${id}"] [data-move]`)?.focus();
      };
      tile.ondragstart = event => { draggedId = id; event.dataTransfer.setData('text/plain', id); event.dataTransfer.effectAllowed = 'move'; tile.classList.add('is-dragging'); };
      tile.ondragend = () => { draggedId = null; tile.classList.remove('is-dragging'); };
      tile.ondragover = event => { if (draggedId) { event.preventDefault(); event.dataTransfer.dropEffect = 'move'; } };
      tile.ondrop = event => { event.preventDefault(); if (draggedId) move(draggedId, draft.order.indexOf(id)); draggedId = null; };
    });
  }
  function move(id, destination) {
    const index = draft.order.indexOf(id);
    destination = Math.max(0, Math.min(draft.order.length - 1, destination));
    if (index < 0 || index === destination) return;
    draft.order.splice(index, 1); draft.order.splice(destination, 0, id);
    render();
    status.textContent = tr(`Position ${destination + 1} sur ${draft.order.length}`, `Position ${destination + 1} of ${draft.order.length}`);
  }
  const setEditing = on => {
    draft = on ? { order: [...saved.order], hidden: [...saved.hidden] } : null;
    bar.hidden = !on; mode.hidden = !on; editButton.hidden = on;
    render();
    if (on) grid.querySelector('[data-move]')?.focus(); else editButton.focus();
  };
  editButton.onclick = () => setEditing(true);
  document.querySelector('#shortcuts-cancel').onclick = () => setEditing(false);
  document.querySelector('#shortcuts-reset').onclick = () => { draft = { order: [...defaults], hidden: [] }; render(); status.textContent = tr('Ordre initial rétabli', 'Default order restored'); };
  document.querySelector('#shortcuts-save').onclick = () => {
    saved = { order: [...draft.order], hidden: [...draft.hidden] };
    try { localStorage.setItem(key, JSON.stringify(saved)); toast(tr('Vos raccourcis sont enregistrés.', 'Your shortcuts are saved.')); }
    catch { toast(tr('Raccourcis modifiés pour cette visite seulement.', 'Shortcuts changed for this visit only.'), { tone: 'info' }); }
    setEditing(false);
  };
  render();
}

/* ---------- Vue RH ---------- */
/* ---------- F9 · La vie de l'équipe : arrivées, anniversaires d'ancienneté, absents de la semaine ---------- */
function mondayOf(date) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  // Le week-end, on regarde déjà la semaine qui vient.
  const weekend = d.getDay() === 6 || d.getDay() === 0;
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + (weekend ? 7 : 0));
  return d;
}
const isoDay = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const frDay = iso => new Date(`${iso}T00:00:00`).toLocaleDateString(globalThis.SynapseI18n?.locale || 'fr-FR', { day: 'numeric', month: 'long' }).replace(/^1 /, '1er ');

async function renderTeamLife(context) {
  const section = document.querySelector('#home-team-life');
  if (!section || context.proxy) return;
  const me = context.connectedUserId;
  const people = context.organigramme || [];
  const directory = new Map((context.annuaire || []).map(person => [person.id, person]));
  const reports = people.filter(person => person.id_manager === me).map(person => person.id);
  const myManager = people.find(person => person.id === me)?.id_manager;
  const isManager = reports.length > 0;
  const teamIds = new Set(isManager ? reports : people.filter(person => myManager && person.id_manager === myManager && person.id !== me).map(person => person.id));
  if (!teamIds.size) return;
  const team = [...teamIds].map(id => directory.get(id)).filter(Boolean);
  const meEntry = directory.get(me);
  const link = person => `<a href="core-rh.html?view=collaborateurs&person=${encodeURIComponent(person.id)}">${escape(person.prenom)} ${escape(person.nom)}</a>`;
  const arrivals = team.filter(person => person.nouvel_arrivant);
  const milestones = [...team, ...(meEntry ? [meEntry] : [])].filter(person => person.jalon_anciennete)
    .sort((a, b) => a.jalon_anciennete.date.localeCompare(b.jalon_anciennete.date));
  const years = n => n > 1 ? tr(`${n} ans`, `${n} years`) : tr('1 an', '1 year');
  const column = (iconName, title, items, empty) => `<article class="card home-life-card"><h3>${icon(iconName)}${title}</h3>${items.length ? `<ul>${items.join('')}</ul>` : `<p class="field-help">${empty}</p>`}</article>`;
  const columns = [
    column('user', tr('Arrivées récentes', 'Recent arrivals'), arrivals.map(person => `<li>${link(person)}<small>${escape(person.intitule_poste || '')}</small></li>`), tr('Aucune arrivée depuis 3 mois.', 'No arrivals in the last 3 months.')),
    column('star', tr('Anniversaires d’ancienneté', 'Work anniversaries'), milestones.map(person => `<li>${person.id === me ? `<strong>${tr('Vous', 'You')}</strong>` : link(person)}<small>${years(person.jalon_anciennete.annees)} ${tr('le', 'on')} ${escape(frDay(person.jalon_anciennete.date))}</small></li>`), tr('Aucun anniversaire dans les 30 prochains jours.', 'No anniversary in the next 30 days.')),
  ];
  if (isManager) {
    const monday = mondayOf(new Date()); const friday = new Date(monday); friday.setDate(monday.getDate() + 4);
    const res = await fetch(`/api/leave/team?planning=1&from=${isoDay(monday)}&to=${isoDay(friday)}`, { cache: 'no-store' }).catch(() => null);
    if (res?.ok) {
      const { rows = [] } = await res.json();
      const absent = rows.filter(row => row.direct && row.cells.some(cell => cell && cell.kind !== 'ferie' && cell.kind !== 'TELETRAVAIL'));
      const nextWeek = [0, 6].includes(new Date().getDay());
      columns.push(column('calendar', nextWeek ? tr('Absents la semaine prochaine', 'Away next week') : tr('Absents cette semaine', 'Away this week'), absent.map(row => {
        const cells = row.cells.filter(cell => cell && cell.kind !== 'ferie' && cell.kind !== 'TELETRAVAIL');
        const pending = cells.some(cell => cell.pending);
        return `<li>${link(row)}<small>${cells.length} ${cells.length > 1 ? tr('jours', 'days') : tr('jour', 'day')}${pending ? ` · ${tr('en attente de validation', 'awaiting approval')}` : ''}</small></li>`;
      }), tr('Toute l’équipe est présente.', 'The whole team is in.')));
    }
  }
  document.querySelector('#home-life').innerHTML = columns.join('');
  document.querySelector('#home-life-scope').textContent = isManager ? tr(`Mon équipe · ${team.length} personnes`, `My team · ${team.length} people`) : tr(`Mes collègues d’équipe · ${team.length}`, `My teammates · ${team.length}`);
  section.hidden = false;
}

function renderTeamOverview(context) {
  document.querySelector('#home-team-title').textContent = context.role === 'RH_ADMIN' ? tr('Vue RH', 'HR view') : tr('Mon équipe et mon périmètre', 'My team and scope');
  document.querySelector('#home-team-scope').textContent = context.role === 'RH_ADMIN' ? tr('Périmètre : toutes les équipes', 'Scope: all teams') : tr('Périmètre : équipe directe', 'Scope: direct team');
  const data = buildHomeData(context);
  const kpis = [
    [data.loaded, tr('Personnes du périmètre', 'People in scope'), 'users'],
    [data.activeEmployees, tr('Salariés et formation actifs', 'Active employees and trainees'), 'users'],
    [data.activeProviders, tr('Prestataires actifs', 'Active contractors'), 'users'],
    [data.joiners, tr('Entrées du mois à ce jour', 'New hires this month'), 'calendar'],
  ];
  document.querySelector('#kpis').innerHTML = kpis.map(([value, text, name]) => `<article class="card home-kpi"><p>${escape(text)}</p><span class="kpi-pastille">${icon(name)}</span><strong class="num">${escape(new Intl.NumberFormat(globalThis.SynapseI18n?.locale || 'fr-FR').format(value))}</strong></article>`).join('');
  const statusClass = { Actif: 'is-success', 'À venir': 'is-info', Sorti: 'is-archived', 'À vérifier': 'is-warning' };
  const statusIcon = { Actif: 'check', 'À venir': 'clock', Sorti: 'file', 'À vérifier': 'alert' };
  const rows = document.querySelector('#employee-rows');
  rows.innerHTML = data.preview.map((p, index) => `<tr class="is-clickable" data-href="core-rh.html?view=collaborateurs&person=${encodeURIComponent(p.id)}">
      <td><a class="person-cell" href="core-rh.html?view=collaborateurs&person=${encodeURIComponent(p.id)}"><span class="person-avatar ${index % 2 ? 'is-clay' : ''}">${escape(p.initials)}</span><span>${escape(p.name)}</span></a></td>
      <td class="col-job">${escape(p.job)}</td><td>${escape(p.department)}</td>
      <td><span class="status-pill ${statusClass[p.status] || ''}">${icon(statusIcon[p.status] || 'info')}${escape(p.status)}</span></td></tr>`).join('')
    || `<tr><td colspan="4" class="empty-cell">${tr('Aucun collaborateur chargé.', 'No employees loaded.')}</td></tr>`;
  rows.querySelectorAll('tr[data-href]').forEach(row => row.addEventListener('click', event => { if (!event.target.closest('a')) window.location.assign(row.dataset.href); }));
}

if (document.querySelector('#modules')) {
  initHome().catch(error => { document.querySelector('#load-error').hidden = false; console.error(error); });
}
