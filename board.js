// Tableau de bord personnalisable (Accueil et Mon espace) : catalogue de blocs à ajouter ou retirer,
// glisser-déposer, trois tailles, grille sans trou. Les choix sont gardés par personne dans ce navigateur.
import { icon, fillIcons } from './ui-icons.js';
import { escapeHtml as escape, tr } from './ui-kit.js';

const SIZES = { s: tr('Petit', 'Small'), m: tr('Moyen', 'Medium'), l: tr('Large', 'Large') };
const read = key => { try { return JSON.parse(localStorage.getItem(key)) || null; } catch { return null; } };
const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} };

/**
 * items : [{ id, title, html, size: 's'|'m'|'l', essential?, optional? (absent par défaut), autoHide? }]
 * Retourne { relayout, root }.
 */
export function mountBoard(host, { key, title, items, help }) {
  const byId = new Map(items.map(item => [item.id, item]));
  const defaults = () => ({ order: items.map(i => i.id), hidden: items.filter(i => i.optional).map(i => i.id), size: Object.fromEntries(items.map(i => [i.id, i.size || 'm'])) });
  const load = () => {
    const saved = read(key);
    const base = defaults();
    if (!saved) return base;
    const order = (saved.order || []).filter(id => byId.has(id));
    items.forEach(i => { if (!order.includes(i.id)) order.push(i.id); });
    const hidden = (saved.hidden || []).filter(id => byId.has(id) && !byId.get(id).essential);
    items.filter(i => i.optional && !(saved.known || []).includes(i.id) && !hidden.includes(i.id) && !(saved.order || []).includes(i.id)).forEach(i => hidden.push(i.id));
    return { order, hidden, size: { ...base.size, ...(saved.size || {}) } };
  };
  let state = load();
  const save = () => write(key, { ...state, known: items.map(i => i.id) });

  host.classList.add('board');
  host.innerHTML = `
    <header class="board-head"><h2>${escape(title)}</h2><button type="button" class="button-secondary board-customize" aria-pressed="false">${icon('edit')}<span>${tr('Personnaliser', 'Customise')}</span></button></header>
    <div class="board-panel" hidden>
      <p class="board-help">${escape(help || tr('Glissez les blocs pour les déplacer, choisissez leur taille, retirez ceux dont vous n’avez pas besoin et ajoutez-en depuis la liste.', 'Drag blocks to move them, pick their size, remove the ones you don’t need and add more from the list.'))}</p>
      <div class="board-catalog" aria-label="${tr('Blocs disponibles', 'Available blocks')}"></div>
      <div class="board-panel-actions"><button type="button" class="button-tertiary" data-board-reset>${tr('Rétablir la disposition par défaut', 'Restore default layout')}</button><button type="button" class="button-primary" data-board-done>${icon('check')}<span class="button-label">${tr('Terminer', 'Done')}</span></button></div>
    </div>
    <div class="board-grid"></div>
    <p class="visually-hidden" role="status" data-board-status></p>`;
  const grid = host.querySelector('.board-grid');
  const panel = host.querySelector('.board-panel');
  const status = host.querySelector('[data-board-status]');
  const customize = host.querySelector('.board-customize');
  let editing = false, dragged = null;

  // Chaque bloc est créé une seule fois : on déplace les nœuds, on ne les recrée pas (le contenu chargé reste).
  const nodes = new Map(items.map(item => {
    const el = document.createElement('article');
    el.className = 'board-item';
    el.dataset.id = item.id;
    el.innerHTML = `<div class="board-tools" hidden>
        <span class="board-drag" title="${tr('Glisser pour déplacer', 'Drag to move')}">${icon('list')}</span>
        <span class="board-tool-title">${escape(item.title)}</span>
        <span class="board-sizes" role="group" aria-label="${tr('Taille', 'Size')}">${Object.entries(SIZES).map(([s, label]) => `<button type="button" data-size="${s}" aria-label="${label}" title="${label}">${s.toUpperCase()}</button>`).join('')}</span>
        <button type="button" class="tile-tool" data-up aria-label="${tr('Avancer', 'Move earlier')} ${escape(item.title)}">${icon('arrowUp')}</button>
        ${item.essential ? '' : `<button type="button" class="tile-tool" data-remove aria-label="${tr('Retirer', 'Remove')} ${escape(item.title)}" title="${tr('Retirer', 'Remove')}">${icon('close')}</button>`}
      </div><div class="board-body">${item.html || ''}</div>`;
    return [item.id, el];
  }));

  function render() {
    const visible = state.order.filter(id => !state.hidden.includes(id));
    visible.forEach(id => grid.append(nodes.get(id)));
    nodes.forEach((el, id) => {
      const shown = visible.includes(id);
      el.hidden = !shown;
      el.dataset.size = state.size[id] || 'm';
      el.draggable = editing;
      el.querySelector('.board-tools').hidden = !editing;
      el.querySelectorAll('[data-size]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.size === el.dataset.size)));
    });
    const missing = items.filter(i => state.hidden.includes(i.id));
    host.querySelector('.board-catalog').innerHTML = missing.length
      ? missing.map(i => `<button type="button" class="board-add" data-add="${i.id}">${icon('plus')}<span>${escape(i.title)}</span></button>`).join('')
      : `<span class="board-help">${tr('Tous les blocs disponibles sont affichés.', 'All available blocks are shown.')}</span>`;
    fillIcons(host);
    relayout();
  }

  // Grille « maçonnerie » : chaque bloc prend autant de rangées de 8 px que son contenu réel. Plus de trou.
  // Écart vertical régulier : si la grille fixe --board-space (row-gap à 0, rangées fines), chaque bloc réserve
  // exactement cet écart sous lui ; sinon, calcul d'origine (rangées de 8 px + row-gap).
  function relayout() {
    const style = getComputedStyle(grid);
    const gap = parseFloat(style.rowGap) || 0;
    const space = parseFloat(style.getPropertyValue('--board-space')) || 0;
    const unit = parseFloat(style.gridAutoRows) || 8;
    nodes.forEach(el => {
      if (el.hidden) return;
      const body = el.querySelector('.board-body');
      const card = space ? cardOf(body) : null;
      if (card) card.style.minHeight = '';
      const empty = !editing && !body.textContent.trim() && !body.querySelector('img,svg,canvas,button,a');
      el.classList.toggle('is-empty', empty);
      el.toggleAttribute('data-empty', editing && !body.textContent.trim() && !body.querySelector('img,svg,canvas,button,a'));
      if (empty) { el.style.gridRowEnd = ''; return; }
      const tools = el.querySelector('.board-tools');
      const height = body.scrollHeight + (editing ? tools.offsetHeight : 0);
      el.style.gridRowEnd = `span ${Math.max(1, Math.ceil((height + space + (space ? 0 : gap)) / (unit + gap)))}`;
    });
    if (space && !editing) fillHoles(space);
  }

  // Cartes alignées : un bloc qui laisse un vide au-dessus du bloc placé sous lui s'allonge jusqu'à lui
  // (même écart partout). Seule la hauteur de la carte change ; la place des blocs reste celle de la grille.
  const cardOf = body => {
    let node = body;
    for (let depth = 0; depth < 3; depth += 1) {
      const kids = [...node.children].filter(kid => kid.offsetParent);
      if (kids.length !== 1) return null;
      node = kids[0];
      if (node.classList.contains('card')) return node;
    }
    return null;
  };
  function fillHoles(space) {
    const boxes = [...nodes.values()].filter(el => !el.hidden && el.offsetParent)
      .map(el => ({ card: cardOf(el.querySelector('.board-body')), rect: el.getBoundingClientRect() }));
    boxes.forEach(box => {
      if (!box.card) return;
      const { top, bottom, left, right } = box.rect;
      const below = boxes.filter(other => other !== box && other.rect.top >= bottom - 1 && other.rect.left < right - 1 && other.rect.right > left + 1);
      if (!below.length) return;
      const extra = Math.floor(Math.min(...below.map(other => other.rect.top)) - space - bottom);
      if (extra >= 2) box.card.style.minHeight = `${Math.round(bottom - top + extra)}px`;
    });
  }

  function setEditing(on) {
    editing = on;
    customize.setAttribute('aria-pressed', String(on));
    customize.hidden = on;
    panel.hidden = !on;
    host.classList.toggle('is-customizing', on);
    render();
    if (!on) { save(); customize.focus(); return; }
    // « Personnaliser » est masqué pendant l'édition : le focus passe au panneau (sinon il retombait en haut de page).
    panel.tabIndex = -1; panel.focus({ preventScroll: true });
    status.textContent = tr('Personnalisation ouverte : déplacez, redimensionnez ou retirez les blocs, puis « Terminer ».', 'Customisation open: move, resize or remove blocks, then “Done”.');
  }
  customize.addEventListener('click', () => setEditing(true));
  host.querySelector('[data-board-done]').addEventListener('click', () => setEditing(false));
  host.querySelector('[data-board-reset]').addEventListener('click', () => { state = defaults(); render(); status.textContent = tr('Disposition par défaut rétablie', 'Default layout restored'); });
  host.addEventListener('click', event => {
    const add = event.target.closest('[data-add]');
    if (add) { state.hidden = state.hidden.filter(id => id !== add.dataset.add); state.order = [...state.order.filter(id => id !== add.dataset.add), add.dataset.add]; render(); status.textContent = tr('Bloc ajouté', 'Block added'); return; }
    const el = event.target.closest('.board-item');
    if (!el || !editing) return;
    const id = el.dataset.id;
    if (event.target.closest('[data-remove]')) { state.hidden.push(id); render(); status.textContent = tr('Bloc retiré', 'Block removed'); }
    else if (event.target.closest('[data-size]')) { state.size[id] = event.target.closest('[data-size]').dataset.size; render(); }
    else if (event.target.closest('[data-up]')) { const i = state.order.indexOf(id); if (i > 0) { state.order.splice(i, 1); state.order.splice(i - 1, 0, id); render(); } }
  });
  grid.addEventListener('dragstart', event => { const el = event.target.closest('.board-item'); if (!editing || !el) return; dragged = el.dataset.id; el.classList.add('is-dragging'); event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', dragged); });
  grid.addEventListener('dragend', event => { event.target.closest('.board-item')?.classList.remove('is-dragging'); dragged = null; });
  grid.addEventListener('dragover', event => { if (dragged) event.preventDefault(); });
  grid.addEventListener('drop', event => {
    const target = event.target.closest('.board-item');
    if (!dragged || !target || target.dataset.id === dragged) return;
    event.preventDefault();
    state.order = state.order.filter(id => id !== dragged);
    state.order.splice(state.order.indexOf(target.dataset.id), 0, dragged);
    render();
  });
  new ResizeObserver(() => relayout()).observe(grid);
  nodes.forEach(el => new ResizeObserver(() => relayout()).observe(el.querySelector('.board-body')));
  render();
  return { relayout, root: host, body: id => nodes.get(id)?.querySelector('.board-body') };
}
