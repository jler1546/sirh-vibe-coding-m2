// Variante d'affichage de l'écran RH Entretiens et performance (proposition d'Élodie), à comparer en réunion
// avec la version d'Anaïs. Ce fichier ne modifie aucun fichier d'Anaïs : il s'ajoute par-dessus sa page,
// seulement quand l'option « Variante » est choisie (voir display-options.js).
// - Onglets : la consultation d'abord (groupes « Entreprise » et « Moi » d'Anaïs), le « Paramétrage » (campagnes) à la fin.
// - Onglet « Comparaison » : collaborateurs côte à côte et comparaison des services (lecture seule).
import { displayChoice, displaySwitch } from './display-options.js';

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pct = (a, b) => b ? Math.round(100 * a / b) : 0;
const EVAL_ORDER = ['Insuffisant', 'À améliorer', 'Atteint', 'Dépasse les attentes', 'Exceptionnel'];
const PAGE = 15;

let D = null, byPerson = {}, page = 0;
const compareIds = new Set();

function waitFor(selector, timeout = 8000) {
  return new Promise(resolve => {
    const found = document.querySelector(selector);
    if (found) return resolve(found);
    const observer = new MutationObserver(() => { const el = document.querySelector(selector); if (el) { observer.disconnect(); resolve(el); } });
    observer.observe(document.body, { childList: true, subtree: true });
    setTimeout(() => { observer.disconnect(); resolve(document.querySelector(selector)); }, timeout);
  });
}

const name = id => { const p = D.people[id]; return p ? `${p.prenom} ${p.nom}` : `Collaborateur ${id}`; };
const initials = id => { const p = D.people[id]; return p ? `${p.prenom?.[0] || ''}${p.nom?.[0] || ''}`.toUpperCase() : '?'; };
const service = id => D.people[id]?.service || '';
const serviceLabel = code => D.services?.[code] || code || '—';
const person = (id, sub) => `<span class="person"><span class="initials">${esc(initials(id))}</span><span><strong>${esc(name(id))}</strong>${sub ? `<br><span class="muted small">${esc(sub)}</span>` : ''}</span></span>`;
const evalCell = v => v ? `<span class="rh-eval rh-eval-${EVAL_ORDER.indexOf(v) + 1}">${esc(v)}</span>` : '<span class="muted small">—</span>';
const TREND = { up: '▲ En progression', down: '▼ En baisse', flat: '= Stable', '': '—' };

function historyRows() {
  const years = [...new Set(D.entretiens.filter(e => e.type === 'Annuel' && e.statut === 'Signé').map(e => e.annee))].sort((a, b) => b - a).slice(0, 3).reverse();
  const rows = Object.entries(byPerson).map(([id, list]) => {
    const byYear = Object.fromEntries(list.filter(e => e.type === 'Annuel' && e.statut === 'Signé').map(e => [e.annee, e.evaluation_globale]));
    const values = years.map(y => byYear[y]).filter(Boolean);
    const last = values.at(-1), prev = values.at(-2);
    const trend = !prev ? '' : EVAL_ORDER.indexOf(last) > EVAL_ORDER.indexOf(prev) ? 'up' : EVAL_ORDER.indexOf(last) < EVAL_ORDER.indexOf(prev) ? 'down' : 'flat';
    return { id, byYear, trend, count: values.length };
  }).filter(r => r.count);
  return { years, rows };
}

function panelHtml() {
  return `<section class="card rh-card">
      <div class="section-title"><div><h2>Comparer des collaborateurs</h2><p class="muted small">Cochez jusqu’à 4 collaborateurs dans le tableau ci-dessous pour les voir côte à côte.</p></div><button type="button" class="text-button" id="v-clear" hidden>Vider la comparaison</button></div>
      <div id="v-compare" class="rh-compare"></div>
    </section>
    <section class="card rh-card">
      <div class="section-title"><div><h2>Comparer les services</h2><p class="muted small">Dernier entretien annuel signé de chaque collaborateur.</p>
        <p class="rh-dist-legend small">${EVAL_ORDER.map((l, i) => `<span><i class="rh-eval-${i + 1}"></i>${esc(l)}</span>`).join('')}</p></div></div>
      <div class="table-scroll"><table class="rh-table"><thead><tr><th>Service</th><th>Évalués</th><th>Répartition des évaluations</th><th>Au-dessus des attentes</th><th>En progression</th></tr></thead><tbody id="v-services"></tbody></table></div>
    </section>
    <section class="card rh-card">
      <div class="section-title"><div><h2>Trois derniers entretiens annuels</h2><p class="muted small">Évaluation globale signée de chaque année et évolution par rapport à l’année précédente.</p></div></div>
      <div class="rh-filters"><input id="v-search" type="search" placeholder="Rechercher un collaborateur…" aria-label="Rechercher un collaborateur"><select id="v-service" aria-label="Filtrer par service"></select></div>
      <div class="table-scroll"><table class="rh-table"><thead><tr id="v-head"></tr></thead><tbody id="v-rows"></tbody></table></div>
      <div class="table-footer rh-pager"><span class="muted small" id="v-summary"></span><span><button type="button" class="text-button" id="v-prev">Précédent</button> <span class="muted small" id="v-page"></span> <button type="button" class="text-button" id="v-next">Suivant</button></span></div>
    </section>`;
}

function render() {
  const { years, rows: all } = historyRows();
  const $ = id => document.getElementById(id);
  $('v-head').innerHTML = '<th>Collaborateur (cocher pour comparer)</th><th>Service</th>' + years.map(y => `<th>Annuel ${y}</th>`).join('') + '<th>Évolution</th><th>Potentiel</th>';
  const q = $('v-search').value.trim().toLocaleLowerCase('fr'), sv = $('v-service').value;
  const rows = all.filter(r => (!sv || service(r.id) === sv) && (!q || name(r.id).toLocaleLowerCase('fr').includes(q))).sort((a, b) => name(a.id).localeCompare(name(b.id), 'fr'));
  const pages = Math.max(1, Math.ceil(rows.length / PAGE)); page = Math.min(page, pages - 1);
  const from = page * PAGE, to = from + PAGE;
  $('v-summary').textContent = rows.length ? `${from + 1}–${Math.min(to, rows.length)} sur ${rows.length} collaborateurs` : 'Aucun collaborateur ne correspond aux filtres.';
  $('v-page').textContent = `Page ${page + 1} / ${pages}`;
  $('v-prev').disabled = page === 0; $('v-next').disabled = page >= pages - 1;
  $('v-rows').innerHTML = rows.slice(from, to).map(r => `<tr><td><label class="rh-compare-pick"><input type="checkbox" data-compare="${esc(r.id)}"${compareIds.has(r.id) ? ' checked' : ''}${!compareIds.has(r.id) && compareIds.size >= 4 ? ' disabled' : ''} aria-label="Comparer ${esc(name(r.id))}">${person(r.id, D.people[r.id]?.poste)}</label></td><td>${esc(serviceLabel(service(r.id)))}</td>${years.map(y => `<td>${evalCell(r.byYear[y])}</td>`).join('')}<td><span class="rh-trend ${r.trend}">${TREND[r.trend]}</span></td><td>${D.potentiels?.[r.id] ? `${D.potentiels[r.id]}/3` : '—'}</td></tr>`).join('');
  document.querySelectorAll('[data-compare]').forEach(box => box.onchange = () => { if (box.checked) compareIds.add(box.dataset.compare); else compareIds.delete(box.dataset.compare); render(); });
  $('v-clear').hidden = !compareIds.size;
  const byId = Object.fromEntries(all.map(r => [r.id, r]));
  $('v-compare').innerHTML = compareIds.size ? `<div class="rh-compare-grid" style="--n:${compareIds.size}">${[...compareIds].map(id => {
    const r = byId[id] || { byYear: {}, trend: '' };
    const objectifs = (D.objectifs || []).filter(o => byPerson[id]?.some(e => e.id === o.entretien_id));
    const reached = objectifs.filter(o => o.statut_suivi === 'Atteint').length;
    return `<article class="rh-compare-card"><header>${person(id, D.people[id]?.poste)}<button type="button" class="icon-button" data-uncompare="${esc(id)}" aria-label="Retirer ${esc(name(id))} de la comparaison">×</button></header>
      <dl><div><dt>Service</dt><dd>${esc(serviceLabel(service(id)))}</dd></div>${years.map(y => `<div><dt>Annuel ${y}</dt><dd>${evalCell(r.byYear[y])}</dd></div>`).join('')}
      <div><dt>Évolution</dt><dd class="rh-trend ${r.trend}">${TREND[r.trend]}</dd></div><div><dt>Potentiel</dt><dd>${D.potentiels?.[id] ? `${D.potentiels[id]}/3` : 'À définir'}</dd></div>
      ${objectifs.length ? `<div><dt>Objectifs atteints</dt><dd>${reached} sur ${objectifs.length}</dd></div>` : ''}</dl></article>`;
  }).join('')}</div>` : '<p class="rh-compare-empty muted">Aucun collaborateur sélectionné. Cochez des cases dans le tableau « Trois derniers entretiens annuels ».</p>';
  document.querySelectorAll('[data-uncompare]').forEach(b => b.onclick = () => { compareIds.delete(b.dataset.uncompare); render(); });
  const groups = new Map();
  for (const r of all) {
    const last = [...years].reverse().map(y => r.byYear[y]).find(Boolean);
    if (!last) continue;
    const key = service(r.id) || '—';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ last, trend: r.trend });
  }
  $('v-services').innerHTML = [...groups].sort((a, b) => serviceLabel(a[0]).localeCompare(serviceLabel(b[0]), 'fr')).map(([code, list]) => {
    const dist = EVAL_ORDER.map(level => list.filter(x => x.last === level).length);
    return `<tr><td><strong>${esc(serviceLabel(code))}</strong></td><td>${list.length}</td><td><span class="rh-dist" title="${EVAL_ORDER.map((l, i) => `${l} : ${dist[i]}`).join(' · ')}">${dist.map((n, i) => n ? `<span class="rh-eval-${i + 1}" style="flex:${n}"></span>` : '').join('')}</span></td><td>${pct(list.filter(x => EVAL_ORDER.indexOf(x.last) >= 3).length, list.length)} %</td><td>${pct(list.filter(x => x.trend === 'up').length, list.length)} %</td></tr>`;
  }).join('') || '<tr><td colspan="5" class="muted">Aucun entretien annuel signé.</td></tr>';
}

function showComparison() {
  const active = location.hash === '#comparaison';
  const tabs = document.querySelector('.rh-tabs');
  tabs.classList.toggle('is-settings-active', location.hash === '#campagnes' || location.hash === '');
  if (!active) { document.getElementById('panel-comparaison').hidden = true; tabs.querySelector('[data-tab="comparaison"]')?.classList.remove('active'); return; }
  document.querySelectorAll('.rh-panel').forEach(p => { p.hidden = p.id !== 'panel-comparaison'; });
  tabs.querySelectorAll('a').forEach(a => { const on = a.dataset.tab === 'comparaison'; a.classList.toggle('active', on); a.setAttribute('aria-selected', on); });
  const title = document.getElementById('rh-title'), subtitle = document.getElementById('rh-subtitle');
  if (title) title.textContent = 'Comparaison';
  if (subtitle) subtitle.textContent = 'Comparer des collaborateurs côte à côte et comparer les services sur les derniers entretiens annuels signés.';
  document.title = 'Comparaison — Synapse 360';
  if (D) render();
}

async function apply() {
  const tabs = await waitFor('.rh-tabs');
  const heading = document.querySelector('.rh-heading, .page-heading');
  if (heading && !document.querySelector('.display-switch')) heading.after(displaySwitch('entretiensRh'));
  if (displayChoice('entretiensRh') !== 'variante' || !tabs) return;
  document.body.classList.add('rh-variante');
  // Onglets : consultation d'abord, Paramétrage (Campagnes) à la fin.
  const campagnes = tabs.querySelector('[data-tab="campagnes"]');
  tabs.insertAdjacentHTML('beforeend', '<a href="#comparaison" data-tab="comparaison">Comparaison</a><span class="rh-tabs-sep" aria-hidden="true"></span><span class="rh-tabs-group is-settings" aria-hidden="true">Paramétrage</span>');
  if (campagnes) { campagnes.classList.add('is-settings'); tabs.append(campagnes); }
  const nineBox = tabs.querySelector('[data-tab="9box"]');
  if (nineBox) nineBox.after(tabs.querySelector('[data-tab="comparaison"]'));
  const panel = document.createElement('section');
  panel.className = 'rh-panel'; panel.id = 'panel-comparaison'; panel.hidden = true;
  panel.innerHTML = panelHtml();
  (document.getElementById('panel-9box') || document.querySelector('.rh-panel:last-of-type')).after(panel);
  // Données en lecture seule (même source que la page).
  try {
    const res = await fetch('/api/ep/rh/overview');
    if (res.ok) {
      D = await res.json();
      D.entretiens = (D.entretiens || []).filter(e => D.people[e.collaborateur_id]);
      byPerson = {};
      for (const e of D.entretiens) (byPerson[e.collaborateur_id] ||= []).push(e);
      const sel = document.getElementById('v-service');
      sel.innerHTML = '<option value="">Tous les services</option>' + [...new Set(Object.values(D.people).map(p => p.service).filter(Boolean))].sort((a, b) => serviceLabel(a).localeCompare(serviceLabel(b), 'fr')).map(c => `<option value="${esc(c)}">${esc(serviceLabel(c))}</option>`).join('');
    }
  } catch { /* la page d'Anaïs affiche déjà ses propres erreurs */ }
  for (const id of ['v-search', 'v-service']) document.getElementById(id).addEventListener('input', () => { page = 0; render(); });
  document.getElementById('v-prev').onclick = () => { page--; render(); };
  document.getElementById('v-next').onclick = () => { page++; render(); };
  document.getElementById('v-clear').onclick = () => { compareIds.clear(); render(); };
  window.addEventListener('hashchange', showComparison);
  showComparison();
}

if (location.pathname.endsWith('rh-entretiens.html')) apply();
