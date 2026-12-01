// Panneau latéral de filtres réutilisable (même présentation que le tableau de bord).
// Les listes déroulantes existantes sont déplacées dans le panneau : leurs identifiants et
// leurs écouteurs sont conservés, la page continue donc de réagir à chaque changement.
// Chaque liste native est doublée d’une liste stylée (lignes de 40 px, choix courant coché).
import { enhanceSelect } from './ui-kit.js';
const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const filterIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M4 5h16l-6 7.5V19l-4 1.5v-8z"/></svg>';
const closeIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17"/></svg>';
let drawerCount = 0;

// Valeur « sans filtre » : l’option vide si elle existe, sinon la première option.
const defaultValue = select => [...select.options].some(option => option.value === '') ? '' : select.options[0]?.value ?? '';

/**
 * @param {HTMLElement} anchor élément devant lequel placer le bouton « Filtres »
 * @param {{title?: string, fields: {select: HTMLSelectElement, label: string}[], getAdditionalFilterLabel?: () => string, onReset?: () => void}} options
 */
export function mountFilterDrawer(anchor, { title = 'Filtres', fields, getAdditionalFilterLabel, onReset }) {
  const items = fields.filter(field => field.select);
  if (!anchor || !items.length) return null;
  const id = `filter-drawer-${++drawerCount}`;
  const bar = document.createElement('div');
  bar.className = 'bi-filter-bar page-filter-bar';
  bar.innerHTML = `<button type="button" class="bi-filter-open" aria-haspopup="dialog" aria-controls="${id}" aria-expanded="false">${filterIcon}<span>Filtres</span><span class="bi-filter-count" hidden></span></button><p class="bi-filter-bar-summary"></p>`;
  anchor.before(bar);
  const veil = document.createElement('div');
  veil.className = 'bi-drawer-veil';veil.hidden = true;
  const drawer = document.createElement('aside');
  drawer.className = 'bi-drawer page-filter-drawer';drawer.id = id;drawer.hidden = true;
  drawer.setAttribute('role', 'dialog');drawer.setAttribute('aria-modal', 'true');drawer.setAttribute('aria-labelledby', id + '-title');
  drawer.innerHTML = `<div class="bi-drawer-head"><h2 id="${id}-title">${escape(title)}</h2><button type="button" class="icon-button bi-drawer-close" aria-label="Fermer les filtres">${closeIcon}</button></div><div class="bi-drawer-body"><div class="bi-filter-grid"></div></div><div class="bi-drawer-foot"><button type="button" class="text-button" data-reset>Réinitialiser</button><button type="button" class="primary" data-apply>Voir les résultats</button></div>`;
  document.body.append(veil, drawer);
  const grid = drawer.querySelector('.bi-filter-grid');
  const wrappers = items.map(({ select, label }, index) => {
    const wrapper = document.createElement('div');
    wrapper.className = 'bi-filter-field';
    const caption = document.createElement('span');
    caption.id = `${id}-label-${index}`;caption.textContent = label;
    wrapper.append(caption, select);
    select.removeAttribute('aria-label');
    select.setAttribute('aria-labelledby', caption.id);
    grid.append(wrapper);
    const styled = enhanceSelect(select, { labelledBy: caption.id });
    // Un filtre masqué par la page (ex. réservé aux RH) reste masqué dans le panneau.
    const syncHidden = () => { wrapper.hidden = select.hidden; };
    new MutationObserver(syncHidden).observe(select, { attributes: true, attributeFilter: ['hidden'] });
    syncHidden();
    return { select, label, wrapper, styled };
  });
  const open = bar.querySelector('.bi-filter-open'), count = bar.querySelector('.bi-filter-count'), summary = bar.querySelector('.bi-filter-bar-summary');
  function refresh() {
    const active = wrappers.filter(({ select }) => !select.hidden && select.options.length && select.value !== defaultValue(select))
      .map(({ select, label }) => `${label} : ${select.selectedOptions[0]?.textContent.trim() || select.value}`);
    const additionalFilterLabel = getAdditionalFilterLabel?.();
    if (additionalFilterLabel) active.push(additionalFilterLabel);
    count.hidden = !active.length;count.textContent = String(active.length);
    summary.textContent = active.length ? active.join(' · ') : 'Aucun filtre';
  }
  function setOpen(state) {
    drawer.hidden = !state;veil.hidden = !state;open.setAttribute('aria-expanded', String(state));document.body.classList.toggle('bi-drawer-open', state);
    refresh();
    for (const { styled } of wrappers) styled?.refresh();
    if (state) { const first = wrappers.find(({ wrapper }) => !wrapper.hidden); (first?.styled || first?.select)?.focus(); } else open.focus();
  }
  open.onclick = () => setOpen(true);
  veil.onclick = () => setOpen(false);
  drawer.querySelector('.bi-drawer-close').onclick = () => setOpen(false);
  drawer.querySelector('[data-apply]').onclick = () => setOpen(false);
  drawer.querySelector('[data-reset]').onclick = () => {
    for (const { select } of wrappers) if (select.value !== defaultValue(select)) { select.value = defaultValue(select);select.dispatchEvent(new Event('change', { bubbles: true })); }
    onReset?.();
    refresh();
  };
  drawer.addEventListener('change', () => queueMicrotask(refresh));
  drawer.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !event.defaultPrevented) { event.preventDefault();setOpen(false); }
    if (event.key === 'Tab') {
      const focusable = [...drawer.querySelectorAll('button,select:not(.select-native-hidden),input')].filter(element => !element.disabled && element.offsetParent);
      const first = focusable[0], last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault();last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault();first.focus(); }
    }
  });
  refresh();
  return { refresh, open: () => setOpen(true), close: () => setOpen(false) };
}
