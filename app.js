// Accueil (maquettes L2-01 et L2-02) : carte d'accueil, alerte critique, raccourcis
// modifiables (ordre et visibilité mémorisés par utilisateur) et Vue RH.
// La connexion est dans login.js.
import { visibleNavigationItems, renderNavigation, navigationLabel } from './navigation.js';
import { buildHomeData } from './home-data.js';
import { alertUrgency } from './adp-rules.js';
import { icon, fillIcons } from './ui-icons.js';
import { escapeHtml as escape, tr, toast } from './ui-kit.js';
import { mountBoard } from './board.js';
import { avatarSvg, loadAvatar } from './avatar.js';
import { myRequestsWidget } from './me-extras.js';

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
  // Profils de démo COMEX et SIRH (menu Administration, Marie) : accueil réduit, sans données nominatives.
  if (['COMEX', 'SIRH_ADMIN'].includes(context.role)) { renderRestrictedHome(context); return; }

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
  const steer = context.role !== 'COLLABORATEUR';
  const loading = `<p class="field-help">${tr('Chargement…', 'Loading…')}</p>`;
  const cardShell = (id, iconName, title, body = loading) => `<article class="card home-life-card" id="${id}"><h3>${icon(iconName)}${title}</h3><div class="home-card-body">${body}</div></article>`;
  const items = [
    { id: 'arrivals', title: tr('Arrivées récentes', 'Recent arrivals'), size: 's', html: cardShell('home-w-arrivals', 'user', tr('Arrivées récentes', 'Recent arrivals')) },
    { id: 'milestones', title: tr('Anniversaires', 'Anniversaries'), size: 's', html: cardShell('home-w-milestones', 'star', tr('Anniversaires', 'Anniversaries')) },
    ...(context.role !== 'COLLABORATEUR' ? [{ id: 'absents', title: tr('Absents de l’équipe', 'Team absences'), size: 's', html: cardShell('home-w-absents', 'calendar', tr('Absents de l’équipe', 'Team absences')) }] : []),
    ...(steer ? [{ id: 'kpis', title: context.role === 'RH_ADMIN' ? tr('Indicateurs RH', 'HR metrics') : tr('Mon périmètre', 'My scope'), size: 'l', html: '<div id="kpis" class="home-kpis"></div>' }] : []),
    ...(steer ? [{ id: 'files', title: tr('Dernières arrivées', 'Latest arrivals'), size: 'l', html: `<section class="card home-files" id="collaborateurs"><div class="home-files-head"><span class="card-icon">${icon('document')}</span><h3 id="home-files-title">${tr('Dernières arrivées', 'Latest arrivals')}</h3><a class="link-button" href="core-rh.html?view=collaborateurs">${tr('Voir les collaborateurs', 'See employees')}${icon('arrowRight')}</a></div><div class="table-scroll"><table class="data-table home-table"><thead><tr><th scope="col">${tr('Collaborateur', 'Employee')}</th><th scope="col" class="col-job">${tr('Poste', 'Position')}</th><th scope="col">${tr('Service', 'Department')}</th></tr></thead><tbody id="employee-rows"></tbody></table></div></section>` }] : []),
    { id: 'my-leave', title: tr('Mes congés', 'My leave'), size: 's', optional: context.role !== 'COLLABORATEUR', html: cardShell('home-w-leave', 'calendar', tr('Mes congés', 'My leave')) },
    { id: 'my-requests', title: tr('Mes demandes RH', 'My HR requests'), size: 's', optional: true, html: '<div id="home-w-requests"></div>' },
  ];
  const board = mountBoard(document.querySelector('#home-board'), { key: `synapse-board-home-${context.demo ? 'demo' : 'accounts'}-${context.connectedUserId}`, title: tr('Mon tableau de bord', 'My dashboard'), items });
  renderTeamLife(context, board).catch(() => {});
  if (steer) renderTeamOverview(context);
  fillMyLeave(board).catch(() => {});
  myRequestsWidget().then(({ mineCard }) => { const el = document.querySelector('#home-w-requests'); if (el) el.innerHTML = mineCard || `<article class="card home-life-card"><h3>${icon('plus')}${tr('Mes demandes RH', 'My HR requests')}</h3><p class="field-help">${tr('Aucune demande en cours.', 'No request in progress.')} <a href="mon-espace.html">${tr('Faire une demande RH', 'Make an HR request')}</a></p></article>`; fillIcons(el); board.relayout(); }).catch(() => {});
  board.relayout();
}

async function fillMyLeave(board) {
  const el = document.querySelector('#home-w-leave .home-card-body');
  if (!el) return;
  const res = await fetch('/api/leave/me', { cache: 'no-store' });
  if (!res.ok) { el.innerHTML = `<p class="field-help">${tr('Soldes indisponibles.', 'Balances unavailable.')}</p>`; return; }
  const data = await res.json();
  const b = data.balance || data.balances || {};
  const num = v => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 }).format(Number(v ?? 0));
  el.innerHTML = `<div class="home-leave"><div><small>${tr('Congés payés', 'Paid leave')}</small><strong>${num(b.cp?.remaining)} j</strong></div><div><small>RTT</small><strong>${num(b.rtt?.remaining)} j</strong></div></div><a class="button-primary button-block" href="views/collaborateur.html?demande=conge">${icon('plus')}<span class="button-label">${tr('Poser un congé', 'Request leave')}</span></a>`;
  fillIcons(el); board.relayout();
}

/* ---------- Profils COMEX et SIRH (Marie) ---------- */
function renderRestrictedHome(context) {
  const name = [context.user?.prenom, context.user?.nom].filter(Boolean).join(' ');
  document.querySelector('#home-greeting').textContent = context.user?.prenom ? `${tr('Bonjour', 'Hello')} ${context.user.prenom}` : tr('Bonjour', 'Hello');
  const shortcuts = visibleNavigationItems(context.role, context).filter(item => item.id !== 'home');
  const shortcutsSection = document.querySelector('#modules')?.closest('section');
  if (shortcutsSection) shortcutsSection.hidden = shortcuts.length === 0;
  if (shortcuts.length) document.querySelector('#modules').innerHTML = shortcuts.map(m => `<a class="home-tile" href="${m.href}"><span class="tile-pastille is-daily">${icon(m.icon)}</span><span class="tile-title">${escape(navigationLabel(m))}</span><span class="tile-text">${escape(m.description || '')}</span><span class="tile-chevron">${icon('chevronRight')}</span></a>`).join('');
  document.querySelector('#edit-shortcuts')?.setAttribute('hidden', '');
  const board = document.querySelector('#home-board');
  if (context.role !== 'COMEX') { board.hidden = true; return; }
  // Indicateurs fictifs agrégés : les groupes de moins de cinq personnes sont masqués.
  const figures = [[tr('Effectif fictif', 'Fictitious headcount'), 120, 'users'], [tr('Personnes en formation', 'People in training'), 36, 'graduation']];
  board.innerHTML = `<div class="home-section-head"><h2>${tr('Indicateurs COMEX', 'Executive committee metrics')}</h2></div>
    <p class="field-help">${tr('Données fictives agrégées. Les groupes de moins de cinq personnes sont masqués.', 'Aggregated fictitious data. Groups of fewer than five people are hidden.')}${name ? ` · ${escape(name)}` : ''}</p>
    <div class="home-kpis">${figures.filter(([, count]) => count >= 5).map(([label, count, name]) => `<article class="card home-kpi"><p>${escape(label)}</p><span class="kpi-pastille">${icon(name)}</span><strong class="num">${escape(String(count))}</strong></article>`).join('')}</div>`;
}

/* ---------- Mes raccourcis ---------- */
function renderShortcuts(context) {
  const modules = visibleNavigationItems(context.role, context).filter(item => item.id !== 'home');
  if (context.role === 'RH_ADMIN' && !context.proxy && (!context.demo || context.sandboxSource?.isolated)) {
    modules.push({ id: 'settings', label: 'Paramètres avancés', href: 'core-rh.html?view=parametrage', icon: 'settings', description: 'Référentiel, organisation, comptes et RGPD' });
  }
  // Raccourcis d'action proposés en plus des modules (masqués par défaut, à ajouter en mode modification).
  modules.push(
    { id: 'request', label: 'Faire une demande RH', href: 'mon-espace.html#demande', icon: 'plus', description: 'Question, attestation, dossier, RIB, formation…', optional: true },
    { id: 'cv', label: 'Mon CV', href: 'mon-espace.html#cv', icon: 'user', description: 'Généré depuis mon dossier', optional: true },
    { id: 'documents', label: 'Mes documents', href: 'mon-espace.html#ss-docs', icon: 'document', description: 'Bulletins, contrats, attestations', optional: true },
  );
  const optionalIds = modules.filter(m => m.optional).map(m => m.id);
  const byId = new Map(modules.map(m => [m.id, m]));
  const defaults = DEFAULT_ORDER.filter(id => byId.has(id)).concat(modules.map(m => m.id).filter(id => !DEFAULT_ORDER.includes(id)));
  const key = `synapse-shortcuts:${context.demo ? 'demo' : 'accounts'}:${context.connectedUserId}`;
  const load = () => {
    try {
      const stored = JSON.parse(localStorage.getItem(key) || 'null');
      const order = Array.isArray(stored) ? stored : Array.isArray(stored?.order) ? stored.order : [];
      const hidden = Array.isArray(stored?.hidden) ? stored.hidden.filter(id => byId.has(id)) : [];
      const known = order.filter(id => byId.has(id));
      optionalIds.filter(id => !known.includes(id) && !hidden.includes(id)).forEach(id => hidden.push(id));
      return { order: [...known, ...defaults.filter(id => !known.includes(id))], hidden };
    } catch { return { order: [...defaults], hidden: [...optionalIds] }; }
  };
  let saved = load(), draft = null, draggedId = null;
  const grid = document.querySelector('#modules'), status = document.querySelector('#shortcuts-status');
  const editButton = document.querySelector('#edit-shortcuts'), bar = document.querySelector('#shortcuts-edit-bar'), mode = document.querySelector('#shortcuts-mode');
  const label = m => m.id === 'settings' ? tr('Paramètres avancés', 'Advanced settings') : m.optional ? tr(m.label, m.label) : navigationLabel(m);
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
  document.querySelector('#shortcuts-reset').onclick = () => { draft = { order: [...defaults], hidden: [...optionalIds] }; render(); status.textContent = tr('Ordre initial rétabli', 'Default order restored'); };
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

async function renderTeamLife(context, board) {
  if (context.proxy) return;
  const me = context.connectedUserId;
  const people = context.organigramme || [];
  const directory = new Map((context.annuaire || []).map(person => [person.id, person]));
  const reports = people.filter(person => person.id_manager === me).map(person => person.id);
  const myManager = people.find(person => person.id === me)?.id_manager;
  const isManager = reports.length > 0;
  const teamIds = new Set(isManager ? reports : people.filter(person => myManager && person.id_manager === myManager && person.id !== me).map(person => person.id));
  const team = [...teamIds].map(id => directory.get(id)).filter(Boolean);
  const meEntry = directory.get(me);
  const link = person => `<a href="core-rh.html?view=collaborateurs&person=${encodeURIComponent(person.id)}">${escape(person.prenom)} ${escape(person.nom)}</a>`;
  const arrivals = team.filter(person => person.nouvel_arrivant);
  const milestones = [...team, ...(meEntry ? [meEntry] : [])].filter(person => person.jalon_anciennete)
    .sort((a, b) => a.jalon_anciennete.date.localeCompare(b.jalon_anciennete.date));
  const birthdays = team.filter(person => person.anniversaire).sort((a, b) => a.anniversaire.localeCompare(b.anniversaire));
  const years = n => n > 1 ? tr(`${n} ans`, `${n} years`) : tr('1 an', '1 year');
  const fill = (id, items, empty) => { const el = document.querySelector(`#${id} .home-card-body`); if (el) el.innerHTML = items.length ? `<ul>${items.join('')}</ul>` : `<p class="field-help">${empty}</p>`; };
  fill('home-w-arrivals', arrivals.map(person => `<li>${link(person)}<small>${escape(person.intitule_poste || '')}</small></li>`), tr('Aucune arrivée récente dans l’équipe.', 'No recent arrival in the team.'));
  fill('home-w-milestones', [
    ...birthdays.map(person => `<li>${link(person)}<small>${tr('anniversaire', 'birthday')} ${tr('le', 'on')} ${escape(frDay(person.anniversaire))}</small></li>`),
    ...milestones.map(person => `<li>${person.id === me ? `<strong>${tr('Vous', 'You')}</strong>` : link(person)}<small>${years(person.jalon_anciennete.annees)} ${tr('d’ancienneté le', 'of service on')} ${escape(frDay(person.jalon_anciennete.date))}</small></li>`),
  ], tr('Aucun anniversaire dans les prochains jours.', 'No anniversary in the coming days.'));
  if (isManager) {
    const monday = mondayOf(new Date()); const friday = new Date(monday); friday.setDate(monday.getDate() + 4);
    const res = await fetch(`/api/leave/team?planning=1&from=${isoDay(monday)}&to=${isoDay(friday)}`, { cache: 'no-store' }).catch(() => null);
    if (res?.ok) {
      const { rows = [] } = await res.json();
      const absent = rows.filter(row => row.direct && row.cells.some(cell => cell && !['ferie', 'off', 'TELETRAVAIL'].includes(cell.kind)));
      const nextWeek = [0, 6].includes(new Date().getDay());
      const head = document.querySelector('#home-w-absents h3'); if (head) head.innerHTML = `${icon('calendar')}${nextWeek ? tr('Absents la semaine prochaine', 'Away next week') : tr('Absents cette semaine', 'Away this week')}`;
      fill('home-w-absents', absent.map(row => {
        const cells = row.cells.filter(cell => cell && !['ferie', 'off', 'TELETRAVAIL'].includes(cell.kind));
        const pending = cells.some(cell => cell.pending);
        return `<li>${link(row)}<small>${cells.length} ${cells.length > 1 ? tr('jours', 'days') : tr('jour', 'day')}${pending ? ` · ${tr('en attente de validation', 'awaiting approval')}` : ''}</small></li>`;
      }), tr('Toute l’équipe est présente.', 'The whole team is in.'));
    }
  } else fill('home-w-absents', [], tr('Aucune équipe directe.', 'No direct team.'));
  board.relayout();
}

function renderTeamOverview(context) {
  const data = buildHomeData(context);
  const today = new Date().toISOString().slice(0, 10);
  const in60 = new Date(Date.now() + 60 * 86400000).toISOString().slice(0, 10);
  const scope = (context.collaborateurs || []).filter(p => p.statut_collaborateur !== 'Ancien collaborateur' && p.statut_collaborateur !== 'Anonymisé' && (context.role === 'RH_ADMIN' || p.id_manager === context.connectedUserId));
  const shortContracts = scope.filter(p => ['CDD', 'Stage', 'Alternance'].includes(p.type_contrat)).length;
  const endings = scope.filter(p => p.date_fin_contrat && p.date_fin_contrat >= today && p.date_fin_contrat <= in60).length;
  const arrivals = (context.annuaire || []).filter(p => p.nouvel_arrivant && scope.some(s => s.id === p.id)).length;
  const kpis = [
    [scope.length, context.role === 'RH_ADMIN' ? tr('Effectif actif', 'Active headcount') : tr('Personnes dans mon équipe', 'People in my team'), 'users'],
    [shortContracts, tr('Contrats courts (CDD, stage, alternance)', 'Short contracts'), 'clipboard'],
    [endings, tr('Fins de contrat sous 60 jours', 'Contracts ending within 60 days'), 'alert'],
    [arrivals, tr('Arrivées sur 3 mois', 'Arrivals over 3 months'), 'calendar'],
  ];
  document.querySelector('#kpis').innerHTML = kpis.map(([value, text, name]) => `<article class="card home-kpi"><p>${escape(text)}</p><span class="kpi-pastille">${icon(name)}</span><strong class="num">${escape(new Intl.NumberFormat(globalThis.SynapseI18n?.locale || 'fr-FR').format(value))}</strong></article>`).join('');
  const statusClass = { Actif: 'is-success', 'À venir': 'is-info', Sorti: 'is-archived', 'À vérifier': 'is-warning' };
  const statusIcon = { Actif: 'check', 'À venir': 'clock', Sorti: 'file', 'À vérifier': 'alert' };
  const rows = document.querySelector('#employee-rows');
  rows.innerHTML = data.preview.map((p, index) => `<tr class="is-clickable" data-href="core-rh.html?view=collaborateurs&person=${encodeURIComponent(p.id)}">
      <td><a class="person-cell" href="core-rh.html?view=collaborateurs&person=${encodeURIComponent(p.id)}"><span class="person-avatar has-art" aria-hidden="true">${avatarSvg(loadAvatar(p.id), { size: 36 })}</span><span>${escape(p.name)}</span></a></td>
      <td class="col-job">${escape(p.job)}</td><td>${escape(p.department)}</td></tr>`).join('')
    || `<tr><td colspan="3" class="empty-cell">${tr('Aucun collaborateur chargé.', 'No employees loaded.')}</td></tr>`;
  rows.querySelectorAll('tr[data-href]').forEach(row => row.addEventListener('click', event => { if (!event.target.closest('a')) window.location.assign(row.dataset.href); }));
}

if (document.querySelector('#modules')) {
  initHome().catch(error => { document.querySelector('#load-error').hidden = false; console.error(error); });
}
