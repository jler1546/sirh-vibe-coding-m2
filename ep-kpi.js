// ep-kpi.js — Cadres du haut cliquables, communs au module Entretiens & performance (RH, manager) :
// chaque cadre reçoit un lien « Voir … → » qui ouvre, sous les cadres, la liste qui justifie son chiffre.
// Un seul panneau ouvert à la fois ; ✕, ▴ ou Échap pour refermer ; 15 lignes par page ; export CSV.
import { pageOf, pagerHtml, bindPager } from './ep-pager.js';

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Ajoute au cadre (HTML d'un <article>) son lien, ou une mention quand il n'y a rien à montrer (key = null). */
export function withKpiLink(cardHtml, key, label, openKey, emptyText = '') {
  const end = cardHtml.lastIndexOf('</article>');
  if (end < 0) return cardHtml;
  const active = key && openKey === key;
  const foot = key ? `<button type="button" class="ep-kpi-link" data-ep-kpi="${key}" aria-expanded="${active}">${esc(label)} ${active ? '▴' : '→'}</button>`
    : emptyText ? `<span class="ep-kpi-info">${emptyText}</span>` : '';
  const html = cardHtml.slice(0, end) + foot + cardHtml.slice(end);
  return html.replace(/class="card /, `class="card ep-kpi-card${key ? ' clickable' : ''}${active ? ' active' : ''} `);
}

/** Panneau sous les cadres. `body` déjà en HTML ; `exportable` ajoute « Exporter (CSV) ». */
export function kpiPanelHtml({ title, sub = '', body, exportable = true }) {
  return `<section class="card ep-kpi-panel" aria-live="polite"><div class="ep-kpi-panel-head"><div><h2>${title}</h2>${sub ? `<p>${sub}</p>` : ''}</div>
    <span class="ep-kpi-panel-actions">${exportable ? '<button type="button" class="secondary" data-ep-kpi-export>Exporter (CSV)</button>' : ''}<button type="button" class="icon-button" data-ep-kpi-close aria-label="Fermer">✕</button></span></div>${body}</section>`;
}

/** Tableau paginé (15 lignes) pour un panneau : renvoie le HTML ; `state.page` est borné. */
export function pagedTable(state, headers, rows, unit, empty = 'Aucune ligne.') {
  const slice = pageOf(rows, state.page); state.page = slice.page;
  return `<div class="table-scroll"><table class="ep-kpi-table"><thead><tr>${headers.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>
    ${slice.items.join('') || `<tr><td colspan="${headers.length}" class="muted">${empty}</td></tr>`}</tbody></table></div>${pagerHtml('kp', slice, unit)}`;
}

/**
 * Branche les cadres et le panneau d'une page.
 * ctrl = { get: () => clé ouverte, set: clé => void (puis rendu), onExport: clé => void, state: { page } }
 */
export function bindKpis(root, ctrl) {
  root.querySelectorAll('[data-ep-kpi]').forEach(b => b.onclick = () => { const k = b.dataset.epKpi; ctrl.state.page = 0; ctrl.set(ctrl.get() === k ? null : k); });
  root.querySelectorAll('[data-ep-kpi-close]').forEach(b => b.onclick = () => ctrl.set(null));
  root.querySelectorAll('[data-ep-kpi-export]').forEach(b => b.onclick = () => ctrl.onExport?.(ctrl.get()));
  const panel = root.querySelector('.ep-kpi-panel');
  if (panel) bindPager(panel, 'kp', d => { ctrl.state.page += d; ctrl.set(ctrl.get()); });
  if (!ctrl.escBound) {
    ctrl.escBound = true;
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && ctrl.get() && !document.querySelector('dialog[open]')) ctrl.set(null); });
  }
}

/** Petites briques de rendu partagées. */
export const kpiChips = (items, current, attr = 'data-ep-kpi-chip') => `<div class="ep-kpi-chips">${items.map(([k, label]) => `<button type="button" ${attr}="${esc(k)}" aria-pressed="${current === k}">${label}</button>`).join('')}</div>`;
export const rateBar = p => `<span class="ep-kpi-rate"><i><b class="${p < 25 ? 'low' : ''}" style="width:${p}%"></b></i><strong class="${p < 25 ? 'ep-red' : ''}">${p}\u202F%</strong></span>`;
export { esc };
