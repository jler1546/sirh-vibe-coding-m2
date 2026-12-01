// Accueil en tuiles (proposition D, nouveauté à tester) : l'Accueil et Mon espace réunis en une grille.
// Chaque tuile suit la même structure (titre court + icône, bouton agrandir, chiffre clé, une action) et
// s'agrandit sur place. Rien n'est réécrit côté métier :
//   - grille, ordre, masquage et taille : board.js (personnalisation des widgets existante) ;
//   - tuile « Moi » : résumé du dossier ; « Ouvrir mon dossier » mène à Mon espace (mon-espace.js reste monté,
//     caché, pour alimenter les autres tuiles) ;
//   - Mes tâches, Congés, Objectifs, Demandes : données calculées par mon-espace.js (événements « mon-espace:* ») ;
//   - Équipe, Accès rapides : me-extras.js (teamLifeWidget, shortcutCatalog) ; congés : leave-rules.js.
// Les chiffres viennent des API existantes (droits vérifiés côté serveur) ; aucun chiffre codé en dur.
import { renderNavigation } from './navigation.js';
import { icon, fillIcons } from './ui-icons.js';
import { escapeHtml as escape, tr, toast } from './ui-kit.js';
import { mountBoard } from './board.js';
import { avatarSvg, loadAvatar } from './avatar.js';
import { shortcutCatalog, teamLifeWidget, setupTeamLife } from './me-extras.js';
import { alertUrgency } from './adp-rules.js';
import { publicHolidays, countWorkingDays, validateLeaveRequest, isWorkingDay } from './leave-rules.js';
import { openDecisionPanel, decisionBadge } from './alert-decision-panel.js';
import { stateOf } from './alert-decision-rules.js';
import { withPriority, compareTasks, standardDue, addDaysIso, earliest, dueLabel, PRIORITY_LABELS, PRIORITY_LABELS_EN } from './task-priority.js';

const S = {
  context: null, me: null, role: '', board: null, expanded: null,
  ready: null, dash: null, requests: null, documents: [], alerts: null, visits: null, presence: null, planning: null,
  rubrique: 'coordonnees', leave: { type: 'CP', start: null, end: null, month: null, busy: false, error: '' },
};
const locale = () => globalThis.SynapseI18n?.locale || 'fr-FR';
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dateOf = value => new Date(`${String(value).slice(0, 10)}T00:00:00`);
const addDays = (value, n) => { const d = dateOf(value); d.setDate(d.getDate() + n); return iso(d); };
const fmt = (value, options = { day: 'numeric', month: 'short' }) => value ? dateOf(value).toLocaleDateString(locale(), options).replace(/\.$/, '') : '';
const num = value => new Intl.NumberFormat(locale(), { maximumFractionDigits: 1 }).format(Number(value ?? 0));
const plural = (n, one, many) => `${n} ${n > 1 ? many : one}`;
const today = () => S.dash?.leave?.today || iso(new Date());
const json = url => fetch(url, { cache: 'no-store' }).then(res => res.ok ? res.json() : null).catch(() => null);
const capitalize = text => text.charAt(0).toLocaleUpperCase(locale()) + text.slice(1);
const fullName = person => [person?.prenom, person?.nom].filter(Boolean).join(' ');
const avatar = (id, size = 36) => `<span class="tile-avatar" style="--avatar-size:${size}px" aria-hidden="true">${avatarSvg(loadAvatar(id), { size })}</span>`;
const loading = `<p class="tile-line">${tr('Chargement…', 'Loading…')}</p>`;
// Personnes encore présentes (les anciens et les fiches anonymisées sont exclus des compteurs).
const isCurrent = person => !['Ancien collaborateur', 'Anonymisé'].includes(person.statut_collaborateur);
function relativeDay(value) {
  const days = Math.round((dateOf(today()) - dateOf(value)) / 86400000);
  if (days <= 0) return tr('aujourd’hui', 'today');
  if (days === 1) return tr('hier', 'yesterday');
  if (days < 7) return dateOf(value).toLocaleDateString(locale(), { weekday: 'long' });
  return fmt(value);
}

/* ---------- Catalogue des tuiles par rôle ---------- */
const TILES = {
  todo: { icon: 'check', title: () => tr('Mes tâches', 'My tasks') },
  moi: { icon: 'folder', title: () => tr('Moi', 'Me') },
  conges: { icon: 'calendar', title: () => tr('Congés', 'Leave') },
  demandes: { icon: 'mail', title: () => tr('Mes demandes', 'My requests') },
  semaine: { icon: 'calendar', title: () => tr('Ma semaine', 'My week') },
  objectifs: { icon: 'star', title: () => tr('Objectifs', 'Goals') },
  acces: { icon: 'grid', title: () => tr('Accès rapides', 'Quick access') },
  equipe: { icon: 'users', title: () => S.planning ? tr('Mon équipe aujourd’hui', 'My team today') : tr('Mon équipe', 'My team') },
  essais: { icon: 'alert', title: () => tr('Fins d’essai', 'Probation ends') },
  entretiens: { icon: 'clipboard', title: () => tr('Entretiens', 'Reviews') },
  validations: { icon: 'checkCircle', title: () => tr('Demandes à valider', 'Requests to approve') },
  alertes: { icon: 'alert', title: () => tr('Alertes', 'Alerts') },
  effectif: { icon: 'users', title: () => tr('Effectif actif', 'Active headcount') },
  'rh-demandes': { icon: 'mail', title: () => tr('Demandes', 'Requests') },
  visites: { icon: 'medical', title: () => tr('Visites médicales', 'Medical visits') },
  mouvements: { icon: 'users', title: () => tr('Arrivées et départs', 'Arrivals and departures') },
};
// [id, taille, options] : s = 1 colonne sur 4, m = 2 colonnes. essential : toujours affichée ; optional : à ajouter.
const LAYOUTS = {
  COLLABORATEUR: [['todo', 'm', { essential: true }], ['moi', 's', { essential: true }], ['conges', 's'], ['demandes', 's'], ['semaine', 'm'], ['objectifs', 's'], ['acces', 's'], ['equipe', 's', { optional: true }]],
  MANAGER: [['todo', 'm', { essential: true }], ['moi', 's', { essential: true }], ['essais', 's'], ['conges', 's'], ['equipe', 'm'], ['entretiens', 's'], ['acces', 's'], ['semaine', 'm'], ['validations', 's'], ['demandes', 's', { optional: true }], ['objectifs', 's', { optional: true }]],
  RH_ADMIN: [['todo', 'm', { essential: true }], ['alertes', 's'], ['effectif', 's'], ['rh-demandes', 's'], ['visites', 's'], ['mouvements', 'm'], ['moi', 's', { essential: true }], ['acces', 's'], ['conges', 's', { optional: true }], ['semaine', 'm', { optional: true }], ['demandes', 's', { optional: true }], ['objectifs', 's', { optional: true }]],
};

/* ---------- Montage ---------- */
export async function mountHomeTiles(context) {
  S.context = context;
  S.role = context.role;
  S.me = context.collaborateurs.find(person => person.id === context.connectedUserId) || {};
  renderNavigation('home', context.role, context);
  document.body.classList.add('home-tiles-page');
  const main = document.querySelector('main.dashboard-content');
  main.classList.add('tiles-content');
  main.innerHTML = `
    <section class="tiles-head" aria-labelledby="tiles-greeting">
      <svg class="home-orbit" viewBox="0 0 48 48" aria-hidden="true" focusable="false"><path d="M 38.77 21.40 A 15 15 0 1 1 26.60 9.23" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round"/><circle class="home-orbit-dot" cx="34.61" cy="13.39" r="4.5"/></svg>
      <div><h1 id="tiles-greeting">${new Date().getHours() < 18 ? tr('Bonjour', 'Hello') : tr('Bonsoir', 'Good evening')}, ${escape(S.me.prenom || '')}</h1><p class="tiles-meta" id="tiles-meta">${escape(capitalize(new Date().toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' })))}</p></div>
      <div class="tiles-head-actions"></div>
    </section>
    <section id="tiles-board" aria-label="${tr('Mes tuiles', 'My tiles')}"></section>
    <p class="visually-hidden" role="status" id="tiles-status"></p>
    <div id="toast" class="toast" role="status" hidden></div>`;

  const layout = LAYOUTS[S.role] || LAYOUTS.COLLABORATEUR;
  const items = layout.map(([id, size, options = {}]) => ({ id, size, title: TILES[id].title(), html: tileShell(id), ...options }));
  S.board = mountBoard(main.querySelector('#tiles-board'), {
    key: `synapse-board-tiles-${context.demo ? 'demo' : 'accounts'}-${context.connectedUserId}`,
    title: tr('Mes tuiles', 'My tiles'), items,
    help: tr('Glissez les tuiles pour les déplacer, choisissez leur taille (S, M ou L), masquez celles dont vous n’avez pas besoin et rajoutez-les depuis la liste. L’ordre est mémorisé.', 'Drag tiles to move them, pick their size (S, M or L), hide the ones you don’t need and add them back from the list. The order is saved.'),
  });
  // « Personnaliser » à droite de l'en-tête, comme sur la maquette.
  // Même style que le bouton « Mon CV » du bandeau de Mon espace (bouton secondaire encadré).
  const customize = main.querySelector('#tiles-board .board-customize');
  customize.classList.replace('button-tertiary', 'button-secondary');
  main.querySelector('.tiles-head-actions').append(customize);
  main.querySelector('#tiles-board .board-head')?.classList.add('visually-hidden');

  setupInteractions(main);
  layout.forEach(([id]) => refresh(id));
  listenMonEspace();
  mountDossier();
  loadExtras();
  applyHash();
  window.addEventListener('hashchange', applyHash);
}

const tileShell = id => `<article class="tile" id="tile-${id}" data-tile="${id}" aria-labelledby="tile-${id}-title">
  <header class="tile-head">
    <span class="tile-icon">${icon(TILES[id].icon)}</span>
    <h2 class="tile-title" id="tile-${id}-title" tabindex="-1">${escape(TILES[id].title())}</h2>
    <span class="tile-expanded-note" hidden>${tr('La tuile s’est agrandie : vous restez sur l’accueil', 'The tile is enlarged: you stay on the home page')}</span>
 ${id === 'moi' ? '' : `<button type="button" class="tile-expand" data-expand="${id}" aria-expanded="false" aria-controls="tile-${id}-detail" aria-label="${tr('Agrandir la tuile', 'Enlarge the tile')} ${escape(TILES[id].title())}" title="${tr('Agrandir', 'Enlarge')}"><span>${icon('expand')}</span></button>`}
  </header>
  <div class="tile-summary">${loading}</div>
  <div class="tile-detail" id="tile-${id}-detail" hidden></div>
</article>`;

/* ---------- Agrandir / refermer ---------- */
function expand(id, { focus = true } = {}) {
  if (id === 'moi') { openMoi(); return false; }
  if (S.expanded && S.expanded !== id) collapse({ focus: false });
  const tile = document.getElementById(`tile-${id}`);
  const item = tile?.closest('.board-item');
  if (!tile || !item || item.hidden) return false;
  S.expanded = id;
  item.dataset.expanded = 'true';
  tile.classList.add('is-expanded');
  tile.querySelector('.tile-summary').hidden = true;
  tile.querySelector('.tile-detail').hidden = false;
  tile.querySelector('.tile-expanded-note').hidden = false;
  const button = tile.querySelector('.tile-expand');
  button.setAttribute('aria-expanded', 'true');
  button.setAttribute('aria-label', `${tr('Refermer la tuile', 'Close the tile')} ${TILES[id].title()}`);
  button.title = tr('Refermer (Échap)', 'Close (Esc)');
  button.innerHTML = `<span>${icon('close')}</span>`;
  refresh(id);
  if (id === 'moi') applyRubrique(S.rubrique);
  history.replaceState(null, '', `#${id}`);
  S.board.relayout();
  if (focus) {
    tile.querySelector('.tile-title').focus({ preventScroll: true });
    requestAnimationFrame(() => tile.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }));
  }
  document.querySelector('#tiles-status').textContent = `${TILES[id].title()} : ${tr('tuile agrandie', 'tile enlarged')}`;
  return true;
}

function collapse({ focus = true } = {}) {
  const id = S.expanded;
  if (!id) return;
  const tile = document.getElementById(`tile-${id}`);
  S.expanded = null;
  delete tile.closest('.board-item').dataset.expanded;
  tile.classList.remove('is-expanded');
  tile.querySelector('.tile-summary').hidden = false;
  tile.querySelector('.tile-detail').hidden = true;
  tile.querySelector('.tile-expanded-note').hidden = true;
  const button = tile.querySelector('.tile-expand');
  button.setAttribute('aria-expanded', 'false');
  button.setAttribute('aria-label', `${tr('Agrandir la tuile', 'Enlarge the tile')} ${TILES[id].title()}`);
  button.title = tr('Agrandir', 'Enlarge');
  button.innerHTML = `<span>${icon('expand')}</span>`;
  history.replaceState(null, '', location.pathname + location.search);
  S.board.relayout();
  if (focus) button.focus();
  document.querySelector('#tiles-status').textContent = `${TILES[id].title()} : ${tr('tuile refermée', 'tile closed')}`;
}

// Adresses : #conges ouvre la tuile ; #moi:ss-docs (ancienne adresse de Mon espace) ouvre la bonne rubrique.
function applyHash() {
  const [id, target] = decodeURIComponent(location.hash.slice(1)).split(':');
  if (!id || !TILES[id] || S.expanded === id && !target) return;
  if (id !== 'moi') { expand(id); return; }
  openMoi(target);
}

function setupInteractions(main) {
  main.addEventListener('click', event => {
    const toggle = event.target.closest('[data-expand]');
    if (toggle) { S.expanded === toggle.dataset.expand ? collapse() : expand(toggle.dataset.expand); return; }
    const open = event.target.closest('[data-open]');
    if (open) { event.preventDefault(); expand(open.dataset.open); return; }
    const moi = event.target.closest('[data-open-moi]');
    if (moi) { event.preventDefault(); openMoi(moi.dataset.openMoi); return; }
    const decide = event.target.closest('[data-decide]');
    if (decide) { event.preventDefault(); openAlertDecision(decide.dataset.decide, decide); return; }
    const access = event.target.closest('[data-access]');
    if (access) { event.preventDefault(); runAccess(access.dataset.access); return; }
    const pill = event.target.closest('[data-rubrique]');
    if (pill) { applyRubrique(pill.dataset.rubrique); return; }
    const day = event.target.closest('[data-leave-day]');
    if (day) { pickLeaveDay(day.dataset.leaveDay); return; }
    const month = event.target.closest('[data-leave-month]');
    if (month) { S.leave.month = month.dataset.leaveMonth; refresh('conges'); document.querySelector(`#tile-conges [data-leave-month="${month.dataset.leaveMonth}"]`)?.focus(); return; }
    if (event.target.closest('[data-leave-send]')) { sendLeave(); return; }
    if (event.target.closest('[data-leave-reset]')) { Object.assign(S.leave, { start: null, end: null, error: '' }); refresh('conges'); return; }
    if (event.target.closest('[data-request]')) { openRequest(); return; }
  });
  main.addEventListener('change', event => {
    if (event.target.matches('[data-leave-type]')) { S.leave.type = event.target.value; S.leave.error = ''; refresh('conges'); document.querySelector('#tile-conges [data-leave-type]')?.focus(); }
    if (event.target.matches('[data-access-pick]')) pickAccess(event.target);
  });
  main.addEventListener('submit', event => {
    if (!event.target.matches('[data-dossier-search]')) return;
    event.preventDefault();
    searchDossier(event.target.elements.q.value);
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !S.expanded || document.querySelector('dialog[open]')) return;
    event.preventDefault();
    collapse();
  });
  setupTeamLife(main);
}

/* ---------- Rendu d'une tuile ---------- */
const TONE_CLASSES = ['todo', 'info', 'wait', 'ok'];
function refresh(id) {
  const tile = document.getElementById(`tile-${id}`);
  if (!tile || !RENDER[id]) return;
  const { summary, detail, tone = '' } = RENDER[id]();
  tile.dataset.tone = TONE_CLASSES.includes(tone) ? tone : '';
  // Tuile vide (ex. « Fins d'essai » sans décision attendue) : board.js la retire de la grille.
  if (summary === null) { tile.closest('.board-body').dataset.blank = 'true'; tile.hidden = true; }
  else { delete tile.closest('.board-body')?.dataset.blank; tile.hidden = false; }
  tile.querySelector('.tile-title').textContent = TILES[id].title();
  if (summary !== null) tile.querySelector('.tile-summary').innerHTML = summary;
  if (id !== 'moi' && detail !== undefined) tile.querySelector('.tile-detail').innerHTML = detail ?? summary ?? '';
  if (id === 'moi') refreshDossierHead();
  fillIcons(tile);
  S.board?.relayout();
}
const refreshAll = (...ids) => ids.forEach(refresh);

const key = (value, unit = '', tone = '') => `<p class="tile-key ${tone}"><strong>${value}</strong>${unit ? `<span>${unit}</span>` : ''}</p>`;
const line = text => text ? `<p class="tile-line">${text}</p>` : '';
const action = (html, cls = 'button-primary') => `<div class="tile-actions">${html.replace(/^<(a|button)/, `<$1 class="${cls}"`)}</div>`;
const bar = pct => `<div class="tile-progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><span style="width:${Math.max(0, Math.min(100, pct))}%"></span></div>`;
const rowsList = (rows, empty) => rows.length ? `<ul class="tile-rows">${rows.join('')}</ul>` : `<p class="tile-line">${empty}</p>`;
// Une ligne d'action : point de couleur, titre, détail, bouton sur la ligne (cible large).
function actionRow(item) {
  const target = item.href?.startsWith('#ss-') || item.href?.startsWith('#me-') ? `data-open-moi="${escape(item.href.slice(1))}" href="#moi"` : item.href?.startsWith('#moi:') ? `data-open-moi="${escape(item.href.slice(5))}" href="#moi"` : `href="${escape(item.href || '#')}"`;
  const lead = item.person ? avatar(item.person, 32) : `<span class="tile-dot ${escape(item.tone || '')}" aria-hidden="true"></span>`;
  const pill = item.priority ? `<span class="task-pill ${escape(item.priority)}">${tr(PRIORITY_LABELS[item.priority], PRIORITY_LABELS_EN[item.priority])}</span>` : '';
  const due = item.dueDate ? dueLabel(item.dueDate, today(), locale().startsWith('en')) : '';
  // Échéance : le bouton ouvre le panneau de décision sur place (suivi des échéances).
  const button = item.decide
    ? `<button type="button" class="${item.verb === tr('Voir', 'View') ? 'button-secondary' : 'button-primary'} is-small" data-decide="${escape(item.decide)}">${escape(item.verb || tr('Décider', 'Decide'))}</button>`
    : `<a class="button-primary is-small" ${target}>${escape(item.verb || tr('Ouvrir', 'Open'))}</a>`;
  return `<li class="tile-row ${escape(item.tone || '')}">${lead}<span class="tile-row-text"><strong>${pill}<span data-i18n-ignore>${escape(item.title)}</span></strong><small>${escape([due && !/^(En retard|Late)/.test(item.detail || '') ? due : '', item.detail].filter(Boolean).join(' · '))}${item.badge ? ` ${item.badge}` : ''}</small></span>${button}</li>`;
}

/* ---------- Mes tâches : une seule tuile (actions de Mon espace, demandes RH à traiter, alertes) ----------
   Priorités communes à la cloche (task-priority.js) : en retard, urgent (moins de 5 jours), à faire. */
function todoItems() {
  if (!S.dash) return null;
  const items = (S.dash.todo || []).map(item => ({ ...item }));
  const upcoming = S.dash.review?.upcoming;
  if (upcoming && !upcoming.prepare && !S.dash.review?.current) items.push({ title: tr(`Préparer votre ${String(upcoming.campagne || 'entretien').toLocaleLowerCase('fr-FR')}`, `Prepare your ${upcoming.campagne || 'review'}`), detail: `${tr('Prévu le', 'Planned on')} ${fmt(upcoming.date_prevue, { day: 'numeric', month: 'long' })}${upcoming.manager ? ` ${tr('avec', 'with')} ${upcoming.manager}` : ''}`, href: `entretien.html?id=${encodeURIComponent(upcoming.id)}`, verb: tr('Commencer', 'Start'), dueDate: upcoming.date_prevue });
  // Pièces demandées : 2 semaines à partir de la demande ; une relance la rend urgente (même règle que la cloche).
  const collecte = S.ready?.collecte, relance = collecte?.relances?.at(-1);
  const piecesDue = relance ? earliest([standardDue(collecte.openedDate), addDaysIso(relance.at, 4)]) : standardDue(collecte?.openedDate);
  for (const piece of collecte?.piecesDemandees || []) items.push({ title: tr(`Fournir : ${piece}`, `Provide: ${piece}`), detail: tr('Demandé par le service RH', 'Requested by HR'), href: '#moi:ss-docs', verb: tr('Voir', 'View'), dueDate: piecesDue });
  const queue = S.requests?.queue || [];
  if (queue.length) items.push({ title: tr(`${plural(queue.length, 'demande RH', 'demandes RH')} à traiter`, `${queue.length} HR request(s) to handle`), detail: queue.slice(0, 3).map(item => item.label).join(', '), href: '#moi:me-w-hr-queue', verb: tr('Traiter', 'Handle'), dueDate: earliest(queue.map(item => standardDue(item.submittedDate || item.date))) });
  // Échéances : la RH valide les propositions des managers (toutes urgences) ; chacun décide les échéances
  // critiques (moins de 15 jours) encore sans décision. Les échéances traitées ne sont plus « à faire ».
  for (const alert of (S.alerts || []).filter(item => {
    const state = stateOf(item.decision);
    if (state === 'done' || /^Ancienneté/.test(item.type)) return false;
    if (state === 'proposed') return S.role === 'RH_ADMIN';
    return alertUrgency(item.days) === 'red' || item.retard;
  }).sort((a, b) => Number(b.retard) - Number(a.retard) || a.days - b.days).slice(0, 10)) {
    const proposed = stateOf(alert.decision) === 'proposed';
    items.push({ title: proposed ? `${tr('À valider', 'To approve')} : ${alert.decision.decisionLabel} · ${fullName(alert.emp)}` : `${alert.type} : ${fullName(alert.emp)}`,
      detail: proposed ? `${tr('Proposée par', 'Proposed by')} ${alert.decision.proposedBy?.name || ''} · ${alert.type} ${tr('le', 'on')} ${fmt(alert.date, { day: 'numeric', month: 'long' })}` : `${alert.retard ? `${tr('En retard : à décider avant le', 'Late: to decide before')} ${fmt(alert.echeance?.decideBy, { day: 'numeric', month: 'long' })} · ` : ''}${tr('Le', 'On')} ${fmt(alert.date, { day: 'numeric', month: 'long' })}${alert.days < 0 ? ` · ${tr('échéance dépassée', 'overdue')}` : ` · ${tr('dans', 'in')} ${plural(alert.days, tr('jour', 'day'), tr('jours', 'days'))}`}${alert.decision?.status === 'rejected' ? ` · ${tr('proposition refusée', 'proposal declined')}` : ''}`,
      decide: alert.key, verb: proposed ? tr('Valider', 'Approve') : tr('Décider', 'Decide'), person: alert.emp?.id,
      dueDate: alert.echeance?.decideBy || alert.date, priority: alert.retard ? 'late' : undefined });
  }
  return items.map(item => { const task = withPriority(item, today()); return { ...task, tone: task.priority === 'todo' ? '' : `is-${task.priority}` }; }).sort(compareTasks);
}
function recentItems() {
  const done = (S.requests?.mine || []).filter(item => item.status !== 'pending').map(item => ({ label: `${item.label} ${item.status === 'done' ? tr('traitée', 'handled') : tr('refusée', 'declined')}`, at: item.reviewedDate || item.submittedDate }));
  const history = (S.ready?.history || []).map(entry => ({ label: entry.label, at: entry.at }));
  return [...history, ...done].filter(item => item.at).sort((a, b) => String(b.at).localeCompare(String(a.at)));
}
const recentList = items => items.length ? `<ul class="tile-recent">${items.map(item => `<li>${icon('check')}<s data-i18n-ignore>${escape(item.label)}</s><time datetime="${escape(String(item.at).slice(0, 10))}">${escape(relativeDay(item.at))}</time></li>`).join('')}</ul>` : `<p class="tile-line">${tr('Rien de récent.', 'Nothing recent.')}</p>`;

const RENDER = {
  todo() {
    const items = todoItems();
    if (!items) return { summary: loading, detail: loading };
    updateMeta(items.length);
    const recent = recentItems();
    const head = items.length ? key(String(items.length), items.length > 1 ? tr('tâches, les plus en retard en premier', 'tasks, most overdue first') : tr('tâche', 'task'), 'is-todo') : key(icon('checkCircle'), tr('Tout est à jour : rien ne vous attend.', 'All clear: nothing is waiting for you.'));
    const recentBlock = list => `<h3 class="tile-subtitle">${tr('Fait récemment', 'Done recently')}</h3>${recentList(list)}`;
    return {
      tone: items.length ? 'todo' : 'ok',
      summary: `${head}${items.length ? rowsList(items.slice(0, 3).map(actionRow), '') : ''}${items.length > 3 ? `<button type="button" class="link-button" data-open="todo">+ ${plural(items.length - 3, tr('autre tâche', 'other task'), tr('autres tâches', 'other tasks'))}, ${tr('classées par priorité', 'sorted by priority')}</button>` : ''}${recentBlock(recent.slice(0, 3))}`,
      detail: `${head}${rowsList(items.map(actionRow), '')}${recentBlock(recent.slice(0, 10))}`,
    };
  },

  moi() {
    if (!S.ready) return { summary: loading };
    const { complete, missing } = dossierState();
    const missingText = missing.length ? `<p class="tile-alert">${icon('alertCircle')}<span data-i18n-ignore>${escape(missing[0])}${missing.length > 1 ? ` (+${missing.length - 1})` : ''}</span></p>` : `<p class="tile-ok">${icon('checkCircle')}${tr('Dossier complet', 'File complete')}</p>`;
    return {
      tone: missing.length ? 'todo' : '',
      summary: `<div class="tile-person">${avatar(S.me.id, 64)}<strong data-i18n-ignore>${escape(fullName(S.ready.info || S.me))}</strong><small>${escape(S.me.intitule_poste || '')}</small></div>
        ${moiFacts()}
        <div class="tile-gauge"><span>${tr('Mon dossier', 'My file')}</span><strong>${complete} %</strong></div>${bar(complete)}${missingText}
        ${action(`<a href="mon-espace.html">${icon('folder')}<span class="button-label">${tr('Ouvrir mon dossier', 'Open my file')}</span></a>`, 'button-secondary')}`,
    };
  },

  conges() {
    const leave = S.dash?.leave;
    if (!S.dash) return { summary: loading, detail: loading };
    if (!leave) return { summary: line(tr('Soldes indisponibles.', 'Balances unavailable.')), detail: line(tr('Soldes indisponibles.', 'Balances unavailable.')) };
    const balance = leave.balance || {};
    const next = nextAbsence(leave);
    const rtt = leave.user?.eligible_rtt ? `+ ${num(balance.rtt?.available)} ${tr('j de RTT', 'days of RTT')}` : '';
    const nextText = next ? `${tr('prochaine absence le', 'next absence on')} ${fmt(next.start_date)}` : tr('aucune absence prévue', 'no absence planned');
    const summary = `${key(num(balance.cp?.available), tr('jours', 'days'))}${line([rtt, nextText].filter(Boolean).join(' · '))}
      ${action(`<button type="button" data-open="conges">${icon('calendar')}<span class="button-label">${tr('Poser un congé', 'Request leave')}</span></button>`)}`;
    return { summary, detail: leaveDetail(leave) };
  },

  demandes() {
    if (!S.requests) return { summary: loading, detail: loading };
    const mine = S.requests.mine || [];
    const pending = mine.filter(item => item.status === 'pending');
    const last = pending[0] || mine[0];
    const steps = last ? (last.status === 'pending' ? 1 : 3) : 0;
    const progress = last ? `<div class="tile-steps ${last.status === 'rejected' ? 'is-rejected' : ''}" aria-label="${tr('Avancement', 'Progress')}">${[0, 1, 2].map(i => `<span class="${i < steps ? 'is-done' : ''}"></span>`).join('')}</div>` : '';
    const requestButton = action(`<button type="button" data-request>${icon('plus')}<span class="button-label">${tr('Faire une demande', 'Make a request')}</span></button>`, 'button-secondary');
    return {
      tone: pending.length ? 'info' : '',
      summary: `${key(String(pending.length), tr('en cours', 'in progress'))}${line(last ? `<span data-i18n-ignore>${escape(last.label)}</span> · ${last.status === 'pending' ? tr('envoyée le', 'sent on') : last.status === 'done' ? tr('traitée', 'handled') : tr('refusée', 'declined')} ${fmt(last.submittedDate)}` : tr('Aucune demande en cours.', 'No request in progress.'))}${progress}${requestButton}`,
      detail: `${S.requests.mineCard || line(tr('Aucune demande RH pour le moment.', 'No HR request yet.'))}${requestButton}`,
    };
  },

  objectifs() {
    if (!S.dash) return { summary: loading, detail: loading };
    const goals = S.dash.review?.objectifs?.objectifs || [];
    if (!goals.length) return { summary: `${key('—')}${line(tr('Vos objectifs apparaîtront une fois fixés lors de votre entretien.', 'Your goals will appear once set in your review.'))}`, detail: S.dash.goalsCard };
    const weight = goal => Number(goal.poids) || 1;
    const total = goals.reduce((sum, goal) => sum + weight(goal), 0);
    const reached = goals.filter(goal => goal.statut_suivi === 'Atteint');
    const ongoing = goals.filter(goal => goal.statut_suivi === 'En cours').length;
    const pct = Math.round(100 * reached.reduce((sum, goal) => sum + weight(goal), 0) / total);
    return {
      summary: `${key(String(pct), '%')}${line(`${plural(reached.length, tr('atteint', 'reached'), tr('atteints', 'reached'))} ${tr('sur', 'of')} ${goals.length}${ongoing ? ` · ${ongoing} ${tr('en cours', 'in progress')}` : ''}`)}${bar(pct)}`,
      detail: S.dash.goalsCard,
    };
  },

  semaine() {
    if (!S.dash) return { summary: loading, detail: loading };
    const days = weekDays();
    const events = weekEvents(days);
    const labels = { leave: tr('Absence validée', 'Approved absence'), pending: tr('Absence en attente', 'Pending absence'), remote: tr('Télétravail', 'Remote work'), review: tr('Entretien', 'Review'), holiday: tr('Jour férié', 'Public holiday'), team: tr('Absences dans l’équipe', 'Team absences') };
    const column = day => `<li class="week-day ${day === today() ? 'is-today' : ''}"><span>${escape(dateOf(day).toLocaleDateString(locale(), { weekday: 'short' }))}</span><strong>${dateOf(day).getDate()}</strong><span class="week-dots">${events[day].map(event => `<i class="week-dot is-${event.kind}" title="${escape(event.label)}"></i>`).join('')}</span><span class="visually-hidden">${events[day].map(event => event.label).join(', ') || tr('Rien de prévu', 'Nothing planned')}</span></li>`;
    const summary = `<ol class="week-strip">${days.map(column).join('')}</ol>`;
    const used = [...new Set(days.flatMap(day => events[day].map(event => event.kind)))];
    const detail = `${summary}<ul class="week-list">${days.map(day => `<li><strong>${escape(capitalize(dateOf(day).toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' })))}</strong>${events[day].length ? events[day].map(event => `<span><i class="week-dot is-${event.kind}" aria-hidden="true"></i><span data-i18n-ignore>${escape(event.label)}</span></span>`).join('') : `<span class="tile-line">${tr('Rien de prévu', 'Nothing planned')}</span>`}</li>`).join('')}</ul>
      ${used.length ? `<p class="week-legend">${used.map(kind => `<span><i class="week-dot is-${kind}" aria-hidden="true"></i>${labels[kind]}</span>`).join('')}</p>` : ''}`;
    return { summary, detail };
  },

  acces() {
    const items = accessItems();
    const chosen = accessChoice(items);
    const chip = item => item.href ? `<a class="access-chip" href="${escape(item.href)}">${icon(item.icon)}<span>${escape(item.short)}</span></a>` : `<button type="button" class="access-chip" data-access="${item.id}">${icon(item.icon)}<span>${escape(item.short)}</span></button>`;
    const summary = `<div class="access-grid">${chosen.map(id => items.find(item => item.id === id)).filter(Boolean).map(chip).join('')}</div>`;
    const detail = `${summary}<fieldset class="access-pick"><legend>${tr('Choisir mes 4 accès', 'Choose my 4 shortcuts')}</legend>${items.map(item => `<label><input type="checkbox" data-access-pick value="${item.id}" ${chosen.includes(item.id) ? 'checked' : ''} ${!chosen.includes(item.id) && chosen.length >= 4 ? 'disabled' : ''}>${icon(item.icon)}<span>${escape(item.label)}</span></label>`).join('')}</fieldset>`;
    return { summary, detail };
  },

  equipe() {
    const rows = presenceRows();
    if (!rows) return { summary: loading, detail: loading };
    const life = teamLifeWidget(S.context);
    if (!rows.length) return { summary: line(tr('Aucune équipe à afficher.', 'No team to show.')), detail: life };
    const here = rows.filter(row => row.state === 'present').length;
    const person = row => `<li>${avatar(row.id, 44)}<strong data-i18n-ignore>${escape(row.prenom)}</strong><span class="status-pill ${row.tone}">${escape(row.label)}</span></li>`;
    return {
      summary: `${line(`${here} ${tr('sur', 'of')} ${rows.length} ${tr('présents', 'present')}`)}<ul class="team-faces">${rows.slice(0, 6).map(person).join('')}</ul>`,
      detail: `${line(`${here} ${tr('sur', 'of')} ${rows.length} ${tr('présents', 'present')}`)}<ul class="team-faces">${rows.map(person).join('')}</ul>${life}${S.planning ? `<a class="link-button" href="views/manager.html">${tr('Voir le planning de l’équipe', 'See team planning')}${icon('arrowRight')}</a>` : ''}`,
    };
  },

  essais() {
    if (!S.alerts) return { summary: loading, detail: loading };
    // Seulement tant qu'une décision est attendue : les fins d'essai traitées disparaissent de la tuile.
    const ends = S.alerts.filter(alert => /essai/i.test(alert.type) && alert.days >= 0 && alert.days <= 45 && stateOf(alert.decision) !== 'done').sort((a, b) => a.days - b.days);
    if (!ends.length) return { summary: null };
    const rows = ends.map(alert => actionRow(alertRow(alert, `${tr('Fin d’essai le', 'Probation ends on')} ${fmt(alert.date, { day: 'numeric', month: 'long' })}`, fullName(alert.emp))));
    return { tone: 'todo', summary: `${key(String(ends.length), tr('à décider', 'to decide'), 'is-todo')}${line(`${tr('avant le', 'before')} ${fmt(ends[0].date, { day: 'numeric', month: 'long' })}`)}`, detail: `${key(String(ends.length), tr('à décider', 'to decide'), 'is-todo')}${rowsList(rows, '')}` };
  },

  entretiens() {
    if (!S.dash) return { summary: loading, detail: loading };
    const board = S.dash.epBoard;
    const open = (board?.campagnes || []).filter(campaign => campaign.statut === 'En cours');
    const list = (board?.entretiens || []).filter(item => open.some(campaign => campaign.id === item.campagne_id) && !item.collaborateur?.sorti);
    if (!list.length) return { summary: `${key('—')}${line(tr('Aucune campagne en cours.', 'No campaign in progress.'))}`, detail: line(tr('Aucune campagne en cours.', 'No campaign in progress.')) };
    const isDone = item => item.finalise || item.statut === 'Signé';
    const done = list.filter(isDone).length;
    const closing = open.map(campaign => campaign.date_cloture).sort()[0];
    const left = list.filter(item => !isDone(item));
    return {
      tone: left.length ? 'wait' : 'ok',
      summary: `${key(`${done}<span class="tile-key-total"> / ${list.length}</span>`)}${line(left.length ? `${left.length} ${tr('à faire avant le', 'to do before')} ${fmt(closing, { day: 'numeric', month: 'short' })}` : tr('Tous les entretiens sont faits.', 'All reviews are done.'))}`,
      detail: `${key(`${done}<span class="tile-key-total"> / ${list.length}</span>`)}${rowsList(left.map(item => actionRow({ title: `${item.collaborateur?.prenom || ''} ${item.collaborateur?.nom || ''}`, detail: `${item.type} · ${item.statut}${item.date_prevue ? ` · ${tr('prévu le', 'planned on')} ${fmt(item.date_prevue)}` : ''}`, href: `entretien-manager.html?id=${encodeURIComponent(item.id)}`, verb: tr('Ouvrir', 'Open'), tone: item.retard ? 'is-late' : '', person: item.collaborateur_id })), tr('Tous les entretiens sont faits.', 'All reviews are done.'))}<a class="link-button" href="entretiens.html">${tr('Tous les entretiens', 'All reviews')}${icon('arrowRight')}</a>`,
    };
  },

  validations() {
    if (!S.dash || !S.ready) return { summary: loading, detail: loading };
    const me = S.context.connectedUserId;
    const leaves = (S.dash.team?.pending || []).filter(item => item.manager_id === me && item.status === 'En attente manager');
    const skills = S.ready.skills?.toReview || [];
    const late = (S.dash.epBoard?.entretiens || []).filter(item => item.statut === 'Soumis' && !item.approuve).length;
    const total = leaves.length + skills.length;
    const parts = [leaves.length && `${tr('congés', 'leave')} (${leaves.length})`, skills.length && `${tr('compétences', 'skills')} (${skills.length})`, late && `${tr('entretien', 'review')} (${late})`].filter(Boolean);
    const rows = [
      ...leaves.map(item => actionRow({ title: `${item.leave_label || item.leave_type} · ${item.employee_name}`, detail: `${fmt(item.start_date)}${item.end_date !== item.start_date ? ` → ${fmt(item.end_date)}` : ''} · ${plural(item.days, tr('jour', 'day'), tr('jours', 'days'))}`, href: 'views/manager.html', verb: tr('Valider', 'Approve'), person: item.employee_id })),
      ...skills.map(item => actionRow({ title: `${item.empName} · ${item.skill}`, detail: tr('Compétence proposée', 'Proposed skill'), href: '#ss-review-skills', verb: tr('Traiter', 'Handle') })),
    ];
    return {
      tone: total ? 'wait' : '',
      summary: `${key(String(total), tr('en attente', 'pending'))}${line(parts.join(', ') || tr('Rien à valider.', 'Nothing to approve.'))}`,
      detail: `${key(String(total), tr('en attente', 'pending'))}${rowsList(rows, tr('Rien à valider.', 'Nothing to approve.'))}`,
    };
  },

  alertes() {
    if (!S.alerts) return { summary: loading, detail: loading };
    // Échéances à traiter : sans décision ou en attente de la RH (les traitées sont comptées à part).
    const done = S.alerts.filter(alert => stateOf(alert.decision) === 'done').length;
    const alerts = S.alerts.filter(alert => stateOf(alert.decision) !== 'done').sort((a, b) => a.days - b.days);
    const red = alerts.filter(alert => alertUrgency(alert.days) === 'red').length;
    const groups = [['CDD', alerts.filter(a => /^Fin de (CDD|Stage|Alternance)/.test(a.type)).length], [tr('essais', 'probation'), alerts.filter(a => /essai/i.test(a.type)).length], [tr('ancienneté', 'seniority'), alerts.filter(a => /^Ancienneté/.test(a.type)).length]].filter(([, n]) => n).map(([label, n]) => `${label} (${n})`);
    const rows = alerts.slice(0, 10).map(alert => actionRow(alertRow(alert, `${fmt(alert.date, { day: 'numeric', month: 'long' })} · ${alert.days < 0 ? tr('dépassée', 'overdue') : `${tr('dans', 'in')} ${plural(alert.days, tr('jour', 'day'), tr('jours', 'days'))}`}`)));
    return {
      tone: red ? 'todo' : alerts.length ? 'wait' : 'ok',
      summary: `${key(String(alerts.length), tr('échéances à traiter', 'deadlines to handle'), red ? 'is-todo' : '')}${line(groups.join(', ') || tr('Aucune échéance à traiter.', 'No deadline to handle.'))}${done ? line(`${done} ${tr('déjà traitée(s)', 'already handled')}`) : ''}`,
      detail: `${key(String(alerts.length), tr('échéances à traiter', 'deadlines to handle'), red ? 'is-todo' : '')}${rowsList(rows, tr('Aucune échéance à traiter.', 'No deadline to handle.'))}${done ? line(`${done} ${tr('déjà traitée(s) : voir le filtre « Traitées » de l’onglet Alertes.', 'already handled: see the “Handled” filter of the Alerts tab.')}`) : ''}<a class="link-button" href="core-rh.html?view=adp#alertes">${tr('Toutes les alertes', 'All alerts')}${icon('arrowRight')}</a>`,
    };
  },

  effectif() {
    const people = S.context.collaborateurs || [];
    const active = people.filter(isCurrent);
    const series = headcountSeries(people);
    const previous = series.at(-2), delta = series.at(-1).value - previous.value;
    const byContract = Object.entries(active.reduce((acc, person) => ({ ...acc, [person.type_contrat || '—']: (acc[person.type_contrat || '—'] || 0) + 1 }), {})).sort((a, b) => b[1] - a[1]);
    const trend = `${delta >= 0 ? '+' : ''}${delta} ${tr('depuis', 'since')} ${escape(previous.label)}`;
    return {
      tone: 'ok',
      summary: `${key(String(active.length))}${line(trend)}${sparkline(series, 220, 48)}`,
      detail: `${key(String(active.length))}${line(trend)}${sparkline(series, 1100, 200, true)}<ul class="tile-bars">${byContract.map(([label, n]) => `<li><span data-i18n-ignore>${escape(label)}</span><span class="tile-bar"><i style="width:${Math.round(100 * n / active.length)}%"></i></span><strong>${n}</strong></li>`).join('')}</ul><a class="link-button" href="core-rh.html?view=dashboard">${tr('Tableau de bord RH', 'HR dashboard')}${icon('arrowRight')}</a>`,
    };
  },

  'rh-demandes'() {
    if (!S.ready || !S.requests) return { summary: loading, detail: loading };
    const queue = S.requests.queue || [];
    const corrections = S.ready.canEdit ? S.ready.corrections : 0;
    const attestations = (S.ready.attestations || []).filter(item => item.status === 'pending').length;
    const skills = (S.ready.skills?.toReview || []).length;
    const total = queue.length + corrections + attestations + skills;
    const dossierDetail = tr('Dans votre dossier, rubrique « Demandes à traiter »', 'In your file, “Requests to handle” section');
    const parts = [
      [tr('demandes RH', 'HR requests'), queue.length, '#moi:me-w-hr-queue', dossierDetail],
      [tr('corrections', 'corrections'), corrections, 'core-rh.html?view=adp#dossiers', tr('Dans le poste de travail RH, rubrique « À traiter »', 'In the HR workspace, “To handle” section')],
      [tr('attestations', 'certificates'), attestations, '#moi:ss-review-attestations', dossierDetail],
      [tr('compétences', 'skills'), skills, '#moi:ss-review-skills', dossierDetail],
    ].filter(([, n]) => n);
    return {
      tone: total ? 'wait' : 'ok',
      summary: `${key(String(total), tr('à traiter', 'to handle'))}${line(parts.map(([label, n]) => `${label} (${n})`).join(', ') || tr('Rien à traiter.', 'Nothing to handle.'))}`,
      detail: `${key(String(total), tr('à traiter', 'to handle'))}${rowsList(parts.map(([label, n, href, detail]) => actionRow({ title: `${n} ${label}`, detail, href, verb: tr('Traiter', 'Handle') })), tr('Rien à traiter.', 'Nothing to handle.'))}`,
    };
  },

  visites() {
    if (!S.visits) return { summary: loading, detail: loading };
    const overdue = S.visits.filter(row => row.status === 'overdue');
    const upcoming = S.visits.filter(row => row.status === 'upcoming');
    const byId = new Map((S.context.collaborateurs || []).map(person => [person.id, person]));
    const service = row => S.context.services?.[byId.get(row.empId)?.code_service] || byId.get(row.empId)?.code_service || '—';
    const groups = Object.entries(overdue.reduce((acc, row) => ({ ...acc, [service(row)]: (acc[service(row)] || 0) + 1 }), {})).sort((a, b) => b[1] - a[1]).slice(0, 2);
    const row = item => actionRow({ title: `${item.prenom} ${item.nom}`, detail: `${service(item)} · ${item.nextDate ? `${tr('échéance', 'due')} ${fmt(item.nextDate, { day: 'numeric', month: 'long', year: 'numeric' })}` : tr('échéance à renseigner', 'due date to set')}`, href: 'core-rh.html?view=adp#medicales', verb: tr('Planifier', 'Plan'), tone: item.status === 'overdue' ? 'is-late' : '', person: item.empId });
    return {
      tone: overdue.length ? 'todo' : upcoming.length ? 'wait' : 'ok',
      summary: `${key(String(overdue.length), tr('en retard', 'overdue'), overdue.length ? 'is-todo' : '')}${line(groups.map(([label, n]) => `<span data-i18n-ignore>${escape(label)}</span> (${n})`).join(', ') || `${upcoming.length} ${tr('à planifier sous 90 jours', 'to plan within 90 days')}`)}`,
      detail: `${key(String(overdue.length), tr('en retard', 'overdue'), overdue.length ? 'is-todo' : '')}${rowsList([...overdue, ...upcoming].slice(0, 12).map(row), tr('Toutes les visites sont à jour.', 'All visits are up to date.'))}<a class="link-button" href="core-rh.html?view=adp#medicales">${tr('Suivi des visites médicales', 'Medical visit follow-up')}${icon('arrowRight')}</a>`,
    };
  },

  mouvements() {
    const { arrivals, departures } = movements();
    const person = (item, verb) => `<li>${avatar(item.person.id, 44)}<span><strong data-i18n-ignore>${escape(fullName(item.person))}</strong><small>${verb} ${escape(fmt(item.date, { day: 'numeric', month: 'short' }))}</small></span></li>`;
    const arrive = item => person(item, item.date > today() ? tr('Arrive le', 'Arrives on') : tr('Arrivé·e le', 'Arrived on'));
    const leave = item => person(item, tr('Part le', 'Leaves on'));
    const mixed = [...arrivals.filter(item => item.date >= today()).map(arrive), ...departures.map(leave)];
    return {
      summary: mixed.length ? `<ul class="tile-people">${mixed.slice(0, 3).join('')}</ul>` : line(tr('Aucun mouvement dans les 60 prochains jours.', 'No movement in the next 60 days.')),
      detail: `<div class="tile-columns"><section><h3 class="tile-subtitle">${tr('Arrivées', 'Arrivals')} (${arrivals.length})</h3>${arrivals.length ? `<ul class="tile-people">${arrivals.map(arrive).join('')}</ul>` : line(tr('Aucune arrivée.', 'No arrival.'))}</section><section><h3 class="tile-subtitle">${tr('Départs', 'Departures')} (${departures.length})</h3>${departures.length ? `<ul class="tile-people">${departures.map(leave).join('')}</ul>` : line(tr('Aucun départ prévu.', 'No departure planned.'))}</section></div>`,
    };
  },
};

// Ligne d'échéance : état du suivi et bouton du panneau de décision (Décider, Valider ou Voir selon le rôle).
function alertRow(alert, detail, title = `${alert.type} · ${fullName(alert.emp)}`) {
  // Ancienneté : information, sans décision ; le bouton ouvre la fiche.
  if (/^Ancienneté/.test(alert.type)) return { title, detail, href: `core-rh.html?view=collaborateurs&person=${encodeURIComponent(alert.emp?.id || '')}`, verb: tr('Voir', 'View'), person: alert.emp?.id };
  const state = stateOf(alert.decision);
  const verb = state === 'proposed' ? (S.role === 'RH_ADMIN' ? tr('Valider', 'Approve') : tr('Voir', 'View')) : tr('Décider', 'Decide');
  const limit = state !== 'done' && alert.echeance?.decideBy && !/^Ancienneté/.test(alert.type) ? ` · ${alert.retard ? tr('en retard, à décider avant le', 'late, to decide before') : tr('à décider avant le', 'to decide before')} ${fmt(alert.echeance.decideBy, { day: 'numeric', month: 'long' })}` : '';
  return { title, detail: detail + limit, decide: alert.key, verb, tone: (alertUrgency(alert.days) === 'red' || alert.retard) && state === 'todo' ? 'is-late' : '', person: alert.emp?.id, badge: alert.decision || alert.retard ? decisionBadge(alert.decision, alert.retard) : '' };
}
function openAlertDecision(key, trigger) {
  const alert = (S.alerts || []).find(item => item.key === key);
  if (!alert) return;
  openDecisionPanel({ alert: { key, person: alert.emp, joursRestants: alert.days, decision: alert.decision, echeance: alert.echeance, retard: alert.retard }, role: S.role, trigger, onDone: async () => {
    const data = await json('/api/core/alerts');
    if (data?.alerts) S.alerts = data.alerts;
    refreshAll('todo', 'essais', 'alertes');
    document.querySelector(`#tiles-board [data-decide="${CSS.escape(key)}"]`)?.focus();
  } });
}

function updateMeta(count) {
  const parts = [capitalize(new Date().toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' })), count ? `${plural(count, tr('tâche', 'task'), tr('tâches', 'tasks'))}` : tr('aucune tâche', 'no task')];
  const rows = presenceRows();
  if (S.planning && rows?.length) parts.push(`${rows.filter(row => row.state === 'present').length} ${tr('personnes sur', 'people out of')} ${rows.length} ${tr('présentes', 'present')}`);
  if (S.role === 'RH_ADMIN') parts.push(`${(S.context.collaborateurs || []).filter(isCurrent).length} ${tr('collaborateurs', 'employees')}`);
  document.querySelector('#tiles-meta').textContent = parts.join(' · ');
}

/* ---------- Données complémentaires (alertes, visites, présence) ---------- */
async function loadExtras() {
  const monday = weekDays()[0], friday = weekDays()[4];
  const isManager = (S.context.organigramme || []).some(person => person.id_manager === S.context.connectedUserId);
  const [alerts, visits, planning, presence] = await Promise.all([
    ['RH_ADMIN', 'MANAGER'].includes(S.role) ? json('/api/core/alerts') : null,
    S.role === 'RH_ADMIN' ? json('/api/adp/visites') : null,
    isManager ? json(`/api/leave/team?planning=1&from=${monday}&to=${friday}`) : null,
    isManager ? null : json(`/api/leave/me?calendar=1&from=${monday}&to=${friday}`),
  ]);
  S.alerts = alerts?.alerts || [];
  S.visits = visits?.rows || [];
  S.planning = planning?.rows ? { days: planning.days, rows: planning.rows.filter(row => row.direct) } : null;
  S.presence = presence?.rows ? { days: presence.days, rows: presence.rows.filter(row => !row.self) } : null;
  if (!S.planning && !S.presence) S.presence = { days: [], rows: [] };
  refreshAll('todo', 'essais', 'alertes', 'visites', 'equipe', 'semaine');
}

function presenceRows() {
  const index = source => Math.max(0, source.days.indexOf(today()));
  if (S.planning) {
    const i = index(S.planning);
    return S.planning.rows.map(row => {
      const cell = row.cells[i];
      if (!cell || cell.kind === 'ferie') return { ...row, state: 'present', label: tr('Présent·e', 'In'), tone: 'is-success' };
      if (cell.kind === 'TELETRAVAIL') return { ...row, state: 'remote', label: tr('Télétravail', 'Remote'), tone: 'is-info' };
      const back = row.cells.findIndex((c, k) => k > i && !c);
      // Le motif d'une absence n'est pas affiché (arrêt maladie compris) : « Congés » pour CP et RTT, « Absent·e » sinon.
      const label = ['CP', 'RTT', 'CONGE_EXCEP'].includes(cell.kind) ? tr('Congés', 'On leave') : back > 0 ? `${tr('Retour le', 'Back on')} ${fmt(S.planning.days[back], { day: 'numeric' })}` : tr('Absent·e', 'Away');
      return { ...row, state: 'absent', label: cell.pending ? `${label} (${tr('en attente', 'pending')})` : label, tone: 'is-warning' };
    });
  }
  if (!S.presence) return null;
  const i = index(S.presence);
  return S.presence.rows.map(row => {
    const state = row.cells[i]?.state;
    return state === 'absent' ? { ...row, state: 'absent', label: tr('Absent·e', 'Away'), tone: 'is-warning' } : state === 'remote' || state === 'distanciel' ? { ...row, state: 'remote', label: tr('Télétravail', 'Remote'), tone: 'is-info' } : { ...row, state: 'present', label: tr('Présent·e', 'In'), tone: 'is-success' };
  });
}

/* ---------- Ma semaine ---------- */
function weekDays() {
  const d = dateOf(today());
  const weekend = d.getDay() === 6 || d.getDay() === 0;
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + (weekend ? 7 : 0));
  return Array.from({ length: 5 }, (_, i) => addDays(iso(d), i));
}
function weekEvents(days) {
  const events = Object.fromEntries(days.map(day => [day, []]));
  const holidays = new Set([...publicHolidays(Number(days[0].slice(0, 4))), ...publicHolidays(Number(days[4].slice(0, 4)))]);
  for (const day of days) if (holidays.has(day)) events[day].push({ kind: 'holiday', label: tr('Jour férié', 'Public holiday') });
  for (const request of (S.dash?.leave?.requests || []).filter(item => !['Refusée', 'Annulée'].includes(item.status))) {
    for (const day of days) if (request.start_date <= day && request.end_date >= day && !holidays.has(day)) {
      const kind = request.leave_type === 'TELETRAVAIL' ? 'remote' : request.status === 'Validée' ? 'leave' : 'pending';
      events[day].push({ kind, label: `${request.leave_label || request.leave_type}${kind === 'pending' ? ` (${tr('en attente', 'pending')})` : ''}` });
    }
  }
  const review = S.dash?.review?.current || S.dash?.review?.upcoming;
  if (review?.date_prevue && events[review.date_prevue]) events[review.date_prevue].push({ kind: 'review', label: `${review.campagne || tr('Entretien', 'Review')}${review.manager ? ` ${tr('avec', 'with')} ${review.manager}` : ''}` });
  if (S.planning) S.planning.days.forEach((day, i) => {
    const away = S.planning.rows.filter(row => row.cells[i] && !['ferie', 'TELETRAVAIL'].includes(row.cells[i].kind)).length;
    if (away && events[day]) events[day].push({ kind: 'team', label: `${plural(away, tr('absence', 'absence'), tr('absences', 'absences'))} ${tr('dans l’équipe', 'in the team')}` });
  });
  return events;
}

/* ---------- Congés : calendrier, récapitulatif, envoi ---------- */
function nextAbsence(leave) {
  return (leave.requests || []).filter(item => item.end_date >= leave.today && ['Validée', 'En attente manager', 'En attente RH'].includes(item.status) && item.leave_type !== 'TELETRAVAIL').sort((a, b) => a.start_date.localeCompare(b.start_date))[0];
}
function pickLeaveDay(day) {
  const sel = S.leave;
  sel.error = '';
  if (!sel.start || sel.end || day < sel.start) { sel.start = day; sel.end = null; }
  else sel.end = day;
  refresh('conges');
  document.querySelector(`#tile-conges [data-leave-day="${day}"]`)?.focus();
}
function leaveDetail(leave) {
  const sel = S.leave;
  const balance = leave.balance || {};
  const month = sel.month || today().slice(0, 7);
  const [year, monthIndex] = month.split('-').map(Number);
  const first = new Date(year, monthIndex - 1, 1);
  const startPad = (first.getDay() + 6) % 7;
  const length = new Date(year, monthIndex, 0).getDate();
  const holidays = publicHolidays(year);
  const end = sel.end || sel.start;
  const taken = new Map();
  (leave.requests || []).filter(item => !['Refusée', 'Annulée'].includes(item.status)).forEach(item => { for (let d = item.start_date; d <= item.end_date; d = addDays(d, 1)) taken.set(d, item); });
  const cells = [];
  for (let i = 0; i < startPad; i++) cells.push('<span aria-hidden="true"></span>');
  for (let n = 1; n <= length; n++) {
    const day = `${month}-${String(n).padStart(2, '0')}`;
    const weekend = [0, 6].includes(dateOf(day).getDay());
    const holiday = holidays.has(day);
    const past = day < today();
    const selected = sel.start && day >= sel.start && day <= end;
    const existing = taken.get(day);
    const label = `${capitalize(dateOf(day).toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' }))}${holiday ? ` · ${tr('férié', 'public holiday')}` : ''}${existing ? ` · ${existing.leave_label || existing.leave_type}` : ''}`;
    const cls = ['cal-day', weekend && 'is-weekend', holiday && 'is-holiday', selected && isWorkingDay(day) && 'is-selected', existing && 'is-taken', day === today() && 'is-today'].filter(Boolean).join(' ');
    cells.push(`<button type="button" class="${cls}" data-leave-day="${day}" aria-pressed="${Boolean(selected)}" aria-label="${escape(label)}" ${past ? 'disabled' : ''} title="${escape(label)}">${n}</button>`);
  }
  const shift = delta => { const d = new Date(year, monthIndex - 1 + delta, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
  const canGoBack = shift(-1) >= today().slice(0, 7);
  const monthLabel = capitalize(first.toLocaleDateString(locale(), { month: 'long', year: 'numeric' }));
  const weekdays = Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 1 + i).toLocaleDateString(locale(), { weekday: 'narrow' }));
  const history = [...(leave.requests || [])].filter(item => item.leave_type !== 'TELETRAVAIL').sort((a, b) => b.start_date.localeCompare(a.start_date)).slice(0, 4);
  const status = item => item.status === 'Validée' ? (item.end_date < today() ? tr('Prise', 'Taken') : tr('Validée', 'Approved')) : item.status;
  const eligibleRtt = leave.user?.eligible_rtt;
  const available = sel.type === 'RTT' ? balance.rtt?.available : balance.cp?.available;
  let recap = `<p class="tile-line">${tr('Cliquez sur le premier puis sur le dernier jour à poser.', 'Click the first then the last day to request.')}</p>`;
  let valid = false;
  if (sel.start) {
    const check = validateLeaveRequest({ leaveType: sel.type, startDate: sel.start, endDate: end, startHalf: 'matin', endHalf: 'apres-midi', comment: '', existingRequests: leave.requests || [], today: today() });
    const days = check.days || countWorkingDays(sel.start, end);
    const after = Number(available ?? 0) - days;
    const errors = [...check.errors, ...(after < 0 ? [tr('Solde insuffisant pour cette période.', 'Not enough balance for this period.')] : [])];
    valid = check.valid && after >= 0;
    const range = `${capitalize(dateOf(sel.start).toLocaleDateString(locale(), { weekday: 'long', day: 'numeric' }))}${end !== sel.start ? ` → ${dateOf(end).toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'short' })}` : ` ${dateOf(sel.start).toLocaleDateString(locale(), { month: 'short' })}`}`;
    recap = `<p class="leave-range">${escape(range)}</p>
      <p class="tile-line">${plural(num(days), tr('jour ouvré', 'working day'), tr('jours ouvrés', 'working days'))} · ${tr('solde après', 'balance after')} : ${num(after)} j</p>
      ${leave.manager?.prenom ? `<p class="tile-line">${tr('À valider par', 'To be approved by')} <span data-i18n-ignore>${escape(fullName(leave.manager))}</span></p>` : ''}
      ${errors.length ? `<p class="tile-alert" role="alert">${icon('alertCircle')}<span>${escape(errors.join(' '))}</span></p>` : ''}`;
  }
  return `<div class="leave-layout">
    <section class="leave-side">${key(num(balance.cp?.available), tr('jours', 'days'))}${line([eligibleRtt ? `+ ${num(balance.rtt?.available)} ${tr('j de RTT', 'days of RTT')}` : '', leave.user?.fin_periode_cp ? `${tr('à poser avant le', 'to take before')} ${fmt(leave.user.fin_periode_cp, { day: 'numeric', month: 'short' })}` : ''].filter(Boolean).join(' · '))}
      ${history.length ? `<ul class="leave-history">${history.map(item => `<li><span>${escape(fmt(item.start_date))}${item.end_date !== item.start_date ? ` → ${escape(fmt(item.end_date))}` : ''}</span><strong class="${item.status === 'Validée' ? 'is-ok' : 'is-wait'}">${escape(status(item))}</strong></li>`).join('')}</ul>` : ''}
    </section>
    <section class="leave-calendar" aria-label="${tr('Calendrier des congés', 'Leave calendar')}">
      <header><button type="button" class="tile-tool" data-leave-month="${shift(-1)}" aria-label="${tr('Mois précédent', 'Previous month')}" ${canGoBack ? '' : 'disabled'}>${icon('chevronLeft')}</button><strong>${escape(monthLabel)}</strong><button type="button" class="tile-tool" data-leave-month="${shift(1)}" aria-label="${tr('Mois suivant', 'Next month')}">${icon('chevronRight')}</button></header>
      <div class="cal-grid" role="group" aria-label="${escape(monthLabel)}">${weekdays.map(d => `<span class="cal-head" aria-hidden="true">${escape(d)}</span>`).join('')}${cells.join('')}</div>
      <p class="cal-legend"><span><i class="cal-key is-selected"></i>${tr('Votre sélection', 'Your selection')}</span><span><i class="cal-key is-holiday"></i>${tr('Férié', 'Public holiday')}</span><span><i class="cal-key is-taken"></i>${tr('Déjà posé', 'Already requested')}</span></p>
    </section>
    <section class="leave-recap" aria-live="polite">
      <h3 class="tile-subtitle">${tr('Votre demande', 'Your request')}</h3>
      <label class="leave-type">${tr('Type', 'Type')}<select data-leave-type>${[['CP', tr('Congés payés', 'Paid leave')], ...(eligibleRtt ? [['RTT', 'RTT']] : [])].map(([value, label]) => `<option value="${value}" ${sel.type === value ? 'selected' : ''}>${label}</option>`).join('')}</select></label>
      ${recap}
      ${S.leave.error ? `<p class="tile-alert" role="alert">${icon('alertCircle')}<span>${escape(S.leave.error)}</span></p>` : ''}
      <div class="tile-actions"><button type="button" class="button-primary" data-leave-send ${valid && !S.leave.busy ? '' : 'disabled'}>${icon('check')}<span class="button-label">${tr('Envoyer la demande', 'Send the request')}</span></button>${sel.start ? `<button type="button" class="button-tertiary" data-leave-reset>${tr('Effacer', 'Clear')}</button>` : ''}</div>
      <a class="link-button" href="views/collaborateur.html?demande=conge">${tr('Autre absence, demi-journée ou justificatif', 'Other absence, half day or document')}${icon('arrowRight')}</a>
    </section>
  </div>`;
}
async function sendLeave() {
  const sel = S.leave;
  if (!sel.start || sel.busy) return;
  sel.busy = true; sel.error = ''; refresh('conges');
  const body = { leaveType: sel.type, startDate: sel.start, endDate: sel.end || sel.start, startHalf: 'matin', endHalf: 'apres-midi', comment: '' };
  const res = await fetch('/api/leave/requests', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null);
  const data = await res?.json().catch(() => ({}));
  sel.busy = false;
  if (!res?.ok) { sel.error = data?.error || tr('Envoi impossible pour le moment.', 'Unable to send right now.'); refresh('conges'); return; }
  Object.assign(sel, { start: null, end: null });
  toast(tr('Votre demande de congé est envoyée à votre manager.', 'Your leave request was sent to your manager.'), { tone: 'success' });
  const leave = await json('/api/leave/me');
  if (leave && S.dash) S.dash.leave = leave;
  refreshAll('conges', 'semaine');
}

/* ---------- Accès rapides ---------- */
const SHORT = { demande: ['Demande RH', 'HR request'], conge: ['Congé', 'Leave'], documents: ['Mes documents', 'My documents'], entretiens: ['Entretiens', 'Reviews'], cv: ['Mon CV', 'My CV'], equipe: ['Organigramme', 'Org chart'], annuaire: ['Annuaire', 'Directory'], valider: ['À valider', 'To approve'], planning: ['Planning', 'Planning'], dossiers: ['Dossiers', 'Files'], alertes: ['Alertes', 'Alerts'], modeles: ['Documents', 'Documents'], organigramme: ['Organigramme', 'Org chart'], tableau: ['Tableau de bord', 'Dashboard'], supervision: ['Absences', 'Absences'], parametres: ['Paramètres administrateur', 'Admin settings'], attestation: ['Attestation', 'Certificate'], bulletins: ['Bulletins', 'Payslips'] };
const ACCESS_DEFAULTS = { COLLABORATEUR: ['attestation', 'bulletins', 'annuaire', 'demande'], MANAGER: ['valider', 'planning', 'equipe', 'conge'], RH_ADMIN: ['dossiers', 'modeles', 'tableau', 'parametres'] };
const accessKey = () => `synapse-home-tiles-access:${S.context.demo ? 'demo' : 'accounts'}:${S.context.connectedUserId}`;
function accessItems() {
  const catalog = shortcutCatalog(S.role, { proxy: false }).map(item => ({ ...item, action: item.id === 'conge' ? 'leave' : item.action, href: item.id === 'conge' ? '' : item.href }));
  const extra = [
    { id: 'attestation', icon: 'document', label: tr('Demander une attestation', 'Request a certificate'), action: 'request' },
    { id: 'bulletins', icon: 'download', label: tr('Mes bulletins de paie', 'My payslips'), action: 'payslips' },
  ];
  return [...extra, ...catalog].map(item => ({ ...item, short: SHORT[item.id] ? tr(...SHORT[item.id]) : item.label }));
}
function accessChoice(items) {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(accessKey())); } catch {}
  const ids = new Set(items.map(item => item.id));
  const chosen = (Array.isArray(saved) ? saved : ACCESS_DEFAULTS[S.role] || []).filter(id => ids.has(id));
  for (const item of items) if (chosen.length < 4 && !chosen.includes(item.id) && !Array.isArray(saved)) chosen.push(item.id);
  return chosen.slice(0, 4);
}
function pickAccess(input) {
  const chosen = [...document.querySelectorAll('#tile-acces [data-access-pick]:checked')].map(box => box.value).slice(0, 4);
  try { localStorage.setItem(accessKey(), JSON.stringify(chosen)); } catch {}
  refresh('acces');
  document.querySelector(`#tile-acces [data-access-pick][value="${input.value}"]`)?.focus();
  document.querySelector('#tiles-status').textContent = `${chosen.length} / 4 ${tr('accès choisis', 'shortcuts chosen')}`;
}
function runAccess(id) {
  const item = accessItems().find(entry => entry.id === id);
  if (!item) return;
  if (item.action === 'leave') expand('conges');
  else if (item.action === 'request') openRequest();
  else if (item.action === 'documents') openMoi('documents');
  else if (item.action === 'payslips') openMoi('documents');
  else if (item.action === 'cv') whenDossier(() => document.querySelector('#ss-content [data-cv]')?.click());
}

/* ---------- Effectif et mouvements ---------- */
function headcountSeries(people) {
  const now = dateOf(today());
  return Array.from({ length: 8 }, (_, i) => {
    const monthEnd = i === 7 ? today() : iso(new Date(now.getFullYear(), now.getMonth() - 7 + i + 1, 0));
    const value = people.filter(person => person.statut_collaborateur !== 'Anonymisé' && (person.date_embauche || person.date_entree || '0000') <= monthEnd && !(person.date_sortie && person.date_sortie <= monthEnd)).length;
    return { date: monthEnd, value, label: dateOf(monthEnd).toLocaleDateString(locale(), { month: 'long' }) };
  });
}
function sparkline(series, width, height, labels = false) {
  const values = series.map(point => point.value);
  const min = Math.min(...values), max = Math.max(...values), span = max - min || 1;
  const pad = labels ? 22 : 4;
  const x = i => 4 + i * (width - 8) / (series.length - 1);
  const y = value => 4 + (height - pad - 8) * (1 - (value - min) / span);
  const path = series.map((point, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(point.value).toFixed(1)}`).join(' ');
  return `<svg class="tile-spark" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escape(`${tr('Effectif sur huit mois', 'Headcount over eight months')} : ${series.map(point => `${point.label} ${point.value}`).join(', ')}`)}">
    <path d="${path}" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
    ${labels ? series.map((point, i) => `<circle cx="${x(i)}" cy="${y(point.value)}" r="3.5" fill="currentColor"/><text x="${x(i)}" y="${height - 4}" text-anchor="${i === 0 ? 'start' : i === series.length - 1 ? 'end' : 'middle'}">${escape(point.label.slice(0, 4))}.</text>`).join('') : ''}
  </svg>`;
}
function movements() {
  const people = (S.context.collaborateurs || []).filter(person => person.statut_collaborateur !== 'Anonymisé');
  const from = addDays(today(), -30), to = addDays(today(), 60);
  const arrivals = people.map(person => ({ person, date: person.date_embauche || person.date_entree })).filter(item => item.date && item.date >= from && item.date <= to).sort((a, b) => a.date.localeCompare(b.date));
  const departures = people.map(person => ({ person, date: person.date_sortie || person.date_fin_contrat })).filter(item => item.date && item.date >= today() && item.date <= to).sort((a, b) => a.date.localeCompare(b.date));
  return { arrivals, departures };
}

/* ---------- Tuile « Moi » : Mon espace complet, rubriques en pastilles ---------- */
// Les 11 rubriques de Mon espace (contenu inchangé) ; « À traiter » s'ajoute quand des demandes attendent.
const RUBRIQUES = [
  ['coordonnees', () => tr('Coordonnées', 'Contact details'), ['ss-info'], ['adresse', 'telephone', 'portable', 'mail', 'email', 'ville', 'code postal', 'pays', 'coordonnees']],
  ['organisation', () => tr('Situation et organisation', 'Position and organisation'), ['ss-organization', 'ss-reporting'], ['service', 'direction', 'equipe', 'manager', 'responsable', 'hierarchi', 'organigramme', 'entite']],
  ['lieu', () => tr('Lieu de travail', 'Workplace'), ['ss-workplace'], ['etablissement', 'site', 'bureau', 'lieu']],
  ['contrat', () => tr('Mon contrat', 'My contract'), ['ss-contract'], ['contrat', 'salaire', 'remuneration', 'matricule', 'poste', 'classification', 'anciennete', 'temps de travail', 'cdi', 'cdd', 'embauche']],
  ['documents', () => tr('Documents', 'Documents'), ['ss-docs'], ['document', 'bulletin', 'paie', 'attestation', 'iban', 'rib', 'banque', 'mutuelle', 'contrat signe', 'piece']],
  ['competences', () => tr('Compétences et CV', 'Skills and CV'), ['ss-skills'], ['competence', 'cv', 'savoir']],
  ['entretiens', () => tr('Entretiens et objectifs', 'Reviews and goals'), ['ss-performance', 'me-w-goals'], ['entretien', 'objectif', 'evaluation', 'performance']],
  ['parcours', () => tr('Parcours d’arrivée', 'Onboarding'), ['ss-onboarding'], ['parcours', 'arrivee', 'integration', 'onboarding', 'essai']],
  ['avatar', () => tr('Avatar', 'Avatar'), ['ss-greeting'], ['avatar', 'photo', 'image']],
  ['securite', () => tr('Sécurité et données', 'Security and data'), ['ss-security', 'ss-my-data'], ['securite', 'mot de passe', 'authentification', 'code', 'rgpd', 'donnees', 'telecharger']],
  ['a-traiter', () => tr('Demandes à traiter', 'Requests to handle'), ['me-w-hr-queue', 'ss-review-attestations', 'ss-review-skills'], ['traiter', 'valider', 'demande']],
];
const normalize = text => String(text || '').normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('fr');
const dossier = () => document.querySelector('#tile-moi .tiles-dossier');

function mountDossier() {
  const detail = document.querySelector('#tile-moi .tile-detail');
  detail.innerHTML = `<div class="moi-head"></div>
    <nav class="moi-pills" aria-label="${tr('Rubriques de mon dossier', 'Sections of my file')}"></nav>
    <p class="visually-hidden" role="status" data-dossier-status></p>
    <div class="tiles-dossier">
      <div id="ss-error" class="form-banner is-error" role="alert" hidden></div>
      <div id="ss-loading" class="field-help" role="status">${tr('Chargement de vos informations…', 'Loading your information…')}</div>
      <p class="tile-line moi-empty" hidden></p>
      <div id="ss-content" class="me-layout" hidden></div>
    </div>
    <p class="moi-foot">${tr('Les rubriques de Mon espace, reprises sans changement : une pastille ouvre la rubrique, ici, sans quitter l’accueil.', 'The My space sections, unchanged: a pill opens the section, right here on the home page.')}</p>`;
  document.body.dataset.embedMonEspace = '1';
  import('./mon-espace.js').then(module => module.mountMonEspace()).catch(error => {
    console.error(error);
    const banner = detail.querySelector('#ss-error');
    banner.hidden = false; banner.textContent = tr('Impossible de charger votre dossier.', 'Unable to load your file.');
  });
}
let dossierWaiters = [];
function whenDossier(callback) {
  if (S.ready) { setTimeout(callback, 0); return; }
  dossierWaiters.push(callback);
  toast(tr('Votre dossier se charge…', 'Your file is loading…'), { tone: 'info', duration: 2500 });
}
// La tuile « Moi » ne s'agrandit pas : « Ouvrir mon dossier » et les liens vers une rubrique ouvrent Mon espace.
function moiHref(target) {
  if (!target) return 'mon-espace.html';
  if (target === 'demande' || target === 'cv') return `mon-espace.html#${target}`;
  const anchor = /^(ss|me)-/.test(target) ? target : RUBRIQUES.find(([id]) => id === target)?.[2][0];
  return anchor ? `mon-espace.html#${anchor}` : 'mon-espace.html';
}
function openMoi(target) {
  location.href = moiHref(target);
}
function openRequest() {
  whenDossier(() => document.querySelector('#ss-content [data-request-open]')?.click());
}

function listenMonEspace() {
  document.addEventListener('mon-espace:ready', event => {
    S.ready = event.detail;
    dossierWaiters.splice(0).forEach(callback => callback());
    refreshAll('moi', 'todo', 'validations', 'rh-demandes');
    applyRubrique(S.rubrique, { silent: true });
  });
  document.addEventListener('mon-espace:dashboard', event => { S.dash = event.detail; refreshAll('todo', 'conges', 'objectifs', 'semaine', 'entretiens', 'validations'); });
  document.addEventListener('mon-espace:requests', event => { S.requests = event.detail; refreshAll('todo', 'demandes', 'rh-demandes'); });
  document.addEventListener('mon-espace:documents', event => { S.documents = event.detail.documents || []; refreshAll('moi'); });
}

// Service et manager direct, visibles sans ouvrir le dossier (mêmes données que « Ma place dans l'organisation »).
function moiFacts() {
  const people = [...(S.context.collaborateurs || []), ...(S.context.annuaire || [])];
  const manager = S.me.id_manager ? people.find(person => person.id === S.me.id_manager) : null;
  const service = S.context.services?.[S.me.code_service] || S.me.libelle_service || S.me.code_service || '';
  const managerHtml = manager
    ? `<a href="core-rh.html?view=collaborateurs&person=${encodeURIComponent(manager.id)}" title="${tr('Voir la fiche de', 'See the profile of')} ${escape(fullName(manager))}">${avatar(manager.id, 22)}<b data-i18n-ignore>${escape(fullName(manager))}</b></a>`
    : `<b>${tr('Aucun', 'None')}</b>`;
  return `<dl class="moi-facts">
    <div class="moi-fact"><dt>${icon('briefcase')}${tr('Service', 'Department')}</dt><dd><b data-i18n-ignore>${escape(service || '—')}</b></dd></div>
    <div class="moi-fact"><dt>${icon('user')}${tr('Manager', 'Manager')}</dt><dd>${managerHtml}</dd></div>
  </dl>`;
}

// Taux du dossier : part des champs renseignés dans les rubriques Coordonnées, Organisation, Lieu et Contrat.
function dossierState() {
  const root = document.querySelector('#ss-content');
  const values = [...(root?.querySelectorAll('#ss-info dd, #ss-organization dd, #ss-workplace dd, #ss-contract dd') || [])];
  const filled = values.filter(dd => !dd.querySelector('.value-empty')).length;
  const complete = values.length ? Math.round(100 * filled / values.length) : 0;
  const missing = [
    ...(S.ready?.collecte?.piecesDemandees || []).map(piece => tr(`Il manque : ${piece}`, `Missing: ${piece}`)),
    ...S.documents.filter(doc => doc.statut === 'a_remplacer').map(doc => tr(`À remplacer : ${String(doc.filename).replace(/\.pdf$/i, '').replaceAll('_', ' ')}`, `To replace: ${doc.filename}`)),
  ];
  const emptyContacts = root?.querySelectorAll('#ss-info .value-empty').length || 0;
  if (emptyContacts) missing.push(tr(`${plural(emptyContacts, 'coordonnée', 'coordonnées')} à compléter`, `${emptyContacts} contact detail(s) to complete`));
  return { complete, missing, emptyContacts };
}
function pillCount(id) {
  if (id === 'documents') return (S.ready?.collecte?.piecesDemandees || []).length + S.documents.filter(doc => doc.statut === 'a_remplacer').length;
  if (id === 'coordonnees') return dossierState().emptyContacts;
  if (id === 'a-traiter') return (S.requests?.queue || []).length + (S.ready?.canEdit ? S.ready.corrections : 0) + (S.ready?.attestations || []).filter(item => item.status === 'pending' && S.ready.canEdit).length + (S.ready?.skills?.toReview || []).length;
  return 0;
}
function refreshDossierHead() {
  const head = document.querySelector('#tile-moi .moi-head');
  if (!head) return;
  const { complete } = dossierState();
  const info = S.ready?.info || S.me;
  head.innerHTML = `${avatar(S.me.id, 48)}<div><h3>${tr('Mon dossier', 'My file')}</h3><p data-i18n-ignore>${escape([fullName(info), S.me.intitule_poste, S.me.type_contrat].filter(Boolean).join(' · '))}${S.ready ? ` · ${tr('complet à', 'complete at')} ${complete} %` : ''}</p></div>
    <form class="moi-search" data-dossier-search role="search"><label class="visually-hidden" for="moi-search-input">${tr('Chercher dans mon dossier', 'Search my file')}</label><span aria-hidden="true">${icon('search')}</span><input id="moi-search-input" name="q" type="search" placeholder="${tr('Chercher dans mon dossier (ex. IBAN)', 'Search my file (e.g. IBAN)')}" autocomplete="off"></form>`;
  const pills = document.querySelector('#tile-moi .moi-pills');
  pills.innerHTML = RUBRIQUES.filter(([id]) => id !== 'a-traiter' || pillCount(id)).map(([id, label]) => {
    const count = pillCount(id);
    return `<button type="button" class="moi-pill ${count && id !== 'a-traiter' ? 'is-missing' : ''}" data-rubrique="${id}" aria-pressed="${S.rubrique === id}">${escape(label())}${count ? ` · ${count}` : ''}</button>`;
  }).join('');
  fillIcons(head);
}
function applyRubrique(id, { silent = false } = {}) {
  const entry = RUBRIQUES.find(([key]) => key === id) || RUBRIQUES[0];
  S.rubrique = entry[0];
  const root = document.querySelector('#ss-content');
  document.querySelectorAll('#tile-moi .moi-pill').forEach(pill => pill.setAttribute('aria-pressed', String(pill.dataset.rubrique === S.rubrique)));
  if (!root) return;
  root.querySelectorAll('.tiles-show').forEach(el => el.classList.remove('tiles-show'));
  let shown = 0;
  for (const target of entry[2]) {
    let el = root.querySelector(`#${target}`);
    if (!el || (!el.textContent.trim() && !el.querySelector('img,svg'))) continue;
    shown++;
    while (el && el !== root) { el.classList.add('tiles-show'); el = el.parentElement; }
  }
  const empty = document.querySelector('#tile-moi .moi-empty');
  if (empty) {
    empty.hidden = Boolean(shown) || !S.ready;
    empty.textContent = { parcours: tr('Aucun parcours d’arrivée en cours.', 'No onboarding in progress.'), securite: tr('Ces réglages ne sont pas disponibles en démonstration.', 'These settings are not available in the demo.'), historique: tr('Aucune modification enregistrée sur votre dossier.', 'No change recorded on your file.') }[S.rubrique] || tr('Rien à afficher dans cette rubrique.', 'Nothing to show in this section.');
  }
  // Compétences et CV : le CV est généré depuis le dossier (même fenêtre que dans Mon espace).
  root.querySelector('.tiles-cv')?.remove();
  if (S.rubrique === 'competences' && root.querySelector('[data-cv]')) {
    const bar = document.createElement('div');
    bar.className = 'tiles-cv tiles-show';
    bar.innerHTML = `<button type="button" class="button-secondary">${icon('user')}<span class="button-label">${tr('Voir et télécharger mon CV', 'See and download my CV')}</span></button>`;
    bar.querySelector('button').addEventListener('click', () => root.querySelector('[data-cv]')?.click());
    root.prepend(bar);
  }
  if (!silent) document.querySelector('[data-dossier-status]').textContent = `${tr('Rubrique', 'Section')} ${entry[1]()}`;
  S.board?.relayout();
}
function searchDossier(query) {
  const q = normalize(query).trim();
  const status = document.querySelector('[data-dossier-status]');
  if (!q) return;
  const root = document.querySelector('#ss-content');
  const byKeyword = RUBRIQUES.find(([, , , words]) => words.some(word => q.includes(word) || word.includes(q)));
  const byText = RUBRIQUES.find(([, , ids]) => ids.some(id => normalize(root?.querySelector(`#${id}`)?.textContent).includes(q)));
  const found = byKeyword || byText;
  if (!found) { status.textContent = tr('Aucune rubrique ne correspond.', 'No matching section.'); toast(tr(`Rien trouvé pour « ${query} ».`, `Nothing found for “${query}”.`), { tone: 'info' }); return; }
  applyRubrique(found[0]);
  document.querySelector(`#tile-moi [data-rubrique="${found[0]}"]`)?.focus();
  status.textContent = `${tr('Résultat dans', 'Found in')} « ${found[1]()} »`;
}
