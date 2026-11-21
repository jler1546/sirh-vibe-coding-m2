// ep-pager.js — Pagination commune du module Entretiens & performance : 15 lignes maximum par liste,
// la suite sur les pages suivantes (Précédent / Suivant). Utilisé par les vues RH, manager et collaborateur.
export const PAGE_SIZE = 15;

/** Découpe `list` pour la page demandée (bornée). */
export function pageOf(list, page = 0, size = PAGE_SIZE) {
  const pages = Math.max(1, Math.ceil(list.length / size)), p = Math.min(Math.max(0, page || 0), pages - 1);
  return { page: p, pages, from: p * size, items: list.slice(p * size, p * size + size), total: list.length };
}

/** Pied de liste : « 1–15 sur 72 … » + boutons, uniquement s'il y a plus d'une page. */
export function pagerHtml(key, slice, unit = 'lignes') {
  if (slice.pages <= 1) return '';
  return `<div class="ep-pager" data-ep-pager="${key}"><span class="muted small">${slice.from + 1}–${slice.from + slice.items.length} sur ${slice.total.toLocaleString('fr-FR')} ${unit}</span>
    <span class="ep-pager-nav"><button type="button" class="text-button" data-ep-prev ${slice.page === 0 ? 'disabled' : ''}>Précédent</button><span class="muted small">Page ${slice.page + 1} / ${slice.pages}</span><button type="button" class="text-button" data-ep-next ${slice.page >= slice.pages - 1 ? 'disabled' : ''}>Suivant</button></span></div>`;
}

/** Branche les boutons du pied `key` présent dans `root` : onMove(+1 | -1). */
export function bindPager(root, key, onMove) {
  const box = root.querySelector(`[data-ep-pager="${key}"]`);
  if (!box) return;
  box.querySelector('[data-ep-prev]').onclick = () => onMove(-1);
  box.querySelector('[data-ep-next]').onclick = () => onMove(1);
}
