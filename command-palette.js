// T1 · Recherche universelle (Ctrl K / Cmd K) : personnes, pages et actions, selon le rôle.
// Les personnes viennent de l'annuaire déjà autorisé pour l'utilisateur : rien de plus n'est exposé.
import { avatarSvg, loadAvatar } from './avatar.js';
import { icon } from './ui-icons.js';
import { setupSearchableSelects } from './searchable-select.js';

const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const normalize = value => String(value || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleLowerCase('fr-FR');
const absolute = href => (/^(https?:|\/)/.test(href) ? href : `/${href}`);

const ACTIONS = [
  { label: 'Poser un congé', hint: 'Temps et activités', href: 'views/collaborateur.html?demande=conge', icon: 'calendar', roles: ['COLLABORATEUR', 'MANAGER', 'RH_ADMIN'] },
  { label: 'Signaler une absence', hint: 'Maladie, absence imprévue', href: 'views/collaborateur.html?demande=absence', icon: 'calendar', roles: ['COLLABORATEUR', 'MANAGER', 'RH_ADMIN'] },
  { label: 'Demander une attestation', hint: 'Mon espace › Faire une demande', href: 'mon-espace.html', icon: 'document', roles: ['COLLABORATEUR', 'MANAGER'] },
  { label: 'Proposer une compétence', hint: 'Mon espace › Mes compétences', href: 'mon-espace.html#ss-skills', icon: 'graduation', roles: ['COLLABORATEUR', 'MANAGER', 'RH_ADMIN'] },
  { label: 'Télécharger mes données', hint: 'Mon espace › Mes données personnelles', href: 'mon-espace.html#ss-my-data', icon: 'download', roles: ['COLLABORATEUR', 'MANAGER', 'RH_ADMIN'] },
  { label: 'Valider les demandes de mon équipe', hint: 'Temps et activités', href: 'views/manager.html', icon: 'check', roles: ['MANAGER'] },
  { label: 'Valider les demandes d’absence', hint: 'Temps et activités', href: 'views/rh.html', icon: 'check', roles: ['RH_ADMIN'] },
  { label: 'Entretiens de mon équipe', hint: 'Entretiens et performance', href: 'entretiens-equipe.html', icon: 'clipboard', roles: ['MANAGER', 'RH_ADMIN'] },
  { label: 'Alertes contractuelles', hint: 'Administration du personnel', href: 'core-rh.html?view=adp', icon: 'bell', roles: ['RH_ADMIN', 'MANAGER'] },
  { label: 'Qualité des données', hint: 'Tableau de bord', href: 'core-rh.html?view=dashboard', icon: 'chart', roles: ['RH_ADMIN'] },
];

let state = null;

async function loadPeople(context) {
  if (Array.isArray(context?.annuaire)) return context.annuaire;
  try {
    const res = await fetch('/api/core/context', { cache: 'no-store' });
    return res.ok ? (await res.json()).annuaire || [] : [];
  } catch { return []; }
}

function results(query) {
  const needle = normalize(query).trim();
  const match = (...values) => !needle || values.some(value => normalize(value).includes(needle));
  const people = needle.length >= 2 ? state.people.filter(person => match(`${person.prenom} ${person.nom}`, `${person.nom} ${person.prenom}`, person.intitule_poste, ...(person.competences || []))).slice(0, 6)
    .map(person => ({ group: 'Personnes', label: `${person.prenom} ${person.nom}`, hint: [person.intitule_poste, (person.competences || []).find(skill => needle && normalize(skill).includes(needle))].filter(Boolean).join(' · '), href: `core-rh.html?view=collaborateurs&person=${encodeURIComponent(person.id)}`, initials: `${(person.prenom || '')[0] || ''}${(person.nom || '')[0] || ''}`, personId: person.id })) : [];
  const actions = ACTIONS.filter(action => action.roles.includes(state.role) && match(action.label, action.hint)).slice(0, needle ? 5 : 4).map(action => ({ ...action, group: 'Actions' }));
  const pages = state.pages.filter(page => match(page.label, page.description)).slice(0, needle ? 5 : 4).map(page => ({ group: 'Pages', label: page.label, hint: page.description, href: page.href, icon: page.icon }));
  return [...people, ...actions, ...pages];
}

function render() {
  const list = state.dialog.querySelector('.palette-results');
  state.items = results(state.input.value);
  state.active = Math.min(state.active, Math.max(state.items.length - 1, 0));
  let group = '';
  list.innerHTML = state.items.length ? state.items.map((item, index) => {
    const head = item.group !== group ? `<li class="palette-group" role="presentation">${esc(item.group)}</li>` : '';
    group = item.group;
    const visual = item.personId ? `<span class="palette-avatar has-art">${avatarSvg(loadAvatar(item.personId), { size: 32 })}</span>` : item.initials ? `<span class="palette-avatar">${esc(item.initials)}</span>` : `<span class="palette-icon">${icon(item.icon || 'arrowRight')}</span>`;
    return `${head}<li role="option" id="palette-option-${index}" aria-selected="${index === state.active}" data-index="${index}">${visual}<span><strong>${esc(item.label)}</strong>${item.hint ? `<small>${esc(item.hint)}</small>` : ''}</span></li>`;
  }).join('') : '<li class="palette-empty" role="presentation">Aucun résultat. Essayez un nom, une compétence ou une page.</li>';
  state.input.setAttribute('aria-activedescendant', state.items.length ? `palette-option-${state.active}` : '');
  list.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
}

function go(index) {
  const item = state.items[index];
  if (item) window.location.assign(absolute(item.href));
}

function open() {
  if (!state) return;
  if (!state.peopleRequested) {
    state.peopleRequested = true;
    loadPeople(state.context).then(people => { state.people = people; if (!state.dialog.hidden) render(); });
  }
  state.lastFocus = document.activeElement;
  state.dialog.hidden = false;
  state.input.value = '';
  state.active = 0;
  render();
  state.input.focus();
}

function close() {
  if (!state || state.dialog.hidden) return;
  state.dialog.hidden = true;
  state.lastFocus?.focus?.();
}

export function setupCommandPalette({ role, pages, context, actions: headerActions }) {
  if (document.body.classList.contains('login-page')) return;
  setupSearchableSelects();
  if (state) { state.role = role; state.pages = pages; return; }
  const dialog = document.createElement('div');
  dialog.className = 'palette-backdrop';
  dialog.hidden = true;
  dialog.innerHTML = `<div class="palette" role="dialog" aria-modal="true" aria-label="Recherche universelle">
    <div class="palette-search">${icon('search')}<input type="text" role="combobox" aria-expanded="true" aria-controls="palette-results" aria-autocomplete="list" aria-label="Rechercher une personne, une page ou une action" autocomplete="off"></div>
    <ul class="palette-results" id="palette-results" role="listbox" aria-label="Résultats"></ul>
  </div>`;
  document.body.append(dialog);
  state = { dialog, input: dialog.querySelector('input'), role, pages, people: [], items: [], active: 0, lastFocus: null };
  // L'annuaire n'est chargé qu'à la première ouverture de la recherche (ou tout de suite s'il est déjà là) :
  // plus de téléchargement de l'annuaire complet à chaque changement de page.
  state.context = context;
  if (Array.isArray(context?.annuaire)) { state.people = context.annuaire; state.peopleRequested = true; }
  state.input.addEventListener('input', () => { state.active = 0; render(); });
  state.input.addEventListener('keydown', event => {
    if (event.key === 'ArrowDown') { event.preventDefault(); state.active = Math.min(state.active + 1, state.items.length - 1); render(); }
    else if (event.key === 'ArrowUp') { event.preventDefault(); state.active = Math.max(state.active - 1, 0); render(); }
    else if (event.key === 'Enter') { event.preventDefault(); go(state.active); }
    else if (event.key === 'Escape') { event.preventDefault(); close(); }
  });
  dialog.addEventListener('mousedown', event => { if (event.target === dialog) close(); });
  dialog.querySelector('.palette-results').addEventListener('click', event => { const option = event.target.closest('[data-index]'); if (option) go(Number(option.dataset.index)); });
  document.addEventListener('keydown', event => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); dialog.hidden ? open() : close(); }
    else if (event.key === 'Escape' && !dialog.hidden) close();
  });
  if (headerActions && !headerActions.querySelector('.palette-trigger')) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'palette-trigger';
    button.setAttribute('aria-label', 'Rechercher');
    button.title = 'Rechercher';
    button.innerHTML = icon('search');
    button.addEventListener('click', open);
    headerActions.prepend(button);
  }
}
