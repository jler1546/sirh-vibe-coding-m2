// Rémunérations en graphiques : dispersion (boîtes à moustaches), écart F/H, position dans la grille,
// simulation d'augmentation. Salaires en équivalent temps plein (ETP) ; prestataires exclus.
import { setChartData } from './chart-data.js';

const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const locale = () => globalThis.SynapseI18n?.locale || 'fr-FR';
const euro = value => value == null ? '—' : new Intl.NumberFormat(locale(), { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(value);
const num = (value, digits = 1) => value == null ? '—' : new Intl.NumberFormat(locale(), { maximumFractionDigits: digits }).format(value);
const SEX = p => /^f/i.test(p.sexe || '') ? 'femme' : /^h|^m/i.test(p.sexe || '') ? 'homme' : 'inconnu';

/** Salariés avec un salaire exploitable et leur salaire en équivalent temps plein. */
export function payPeople(people, isProvider) {
  return people.filter(p => !isProvider(p) && Number(p.salaire_brut_mensuel) > 0).map(p => {
    const rate = Number(p.taux_temps_travail), ratio = rate > 0 && rate <= 1 ? rate : 1;
    return { person: p, monthly: Number(p.salaire_brut_mensuel), fte: Number(p.salaire_brut_mensuel) / ratio };
  });
}
const quantile = (sorted, q) => { const position = (sorted.length - 1) * q, low = Math.floor(position), high = Math.ceil(position); return sorted[low] + (sorted[high] - sorted[low]) * (position - low); };
const name = p => `${p.prenom || ''} ${p.nom || ''}`.trim();

// ---- 18. Boîtes à moustaches ----
export function boxPlot(container, items, groupOf, { title, open }) {
  const groups = [...items.reduce((map, item) => map.set(groupOf(item.person), [...(map.get(groupOf(item.person)) || []), item]), new Map())]
    .map(([label, list]) => {
      const values = list.map(i => i.fte).sort((a, b) => a - b), q1 = quantile(values, .25), q3 = quantile(values, .75), iqr = q3 - q1;
      const low = q1 - 1.5 * iqr, high = q3 + 1.5 * iqr, inside = values.filter(v => v >= low && v <= high);
      return { label, list, count: values.length, min: values[0], max: values[values.length - 1], q1, median: quantile(values, .5), q3, whiskerLow: inside[0], whiskerHigh: inside[inside.length - 1], outliers: list.filter(i => i.fte < low || i.fte > high) };
    }).sort((a, b) => b.median - a.median);
  if (!groups.length) { container.innerHTML = '<p class="muted">Aucun salaire exploitable.</p>'; return; }
  const min = Math.min(...groups.map(g => g.min)), max = Math.max(...groups.map(g => g.max)), x = value => 100 * (value - min) / (max - min || 1);
  container.innerHTML = `<div class="box-plot">${groups.map((g, gi) => `<div class="box-row"><span class="box-label">${escape(g.label)}<small>${g.count} salarié${g.count > 1 ? 's' : ''}</small></span><div class="box-track">
      <i class="box-whisker" style="left:${x(g.whiskerLow)}%;width:${x(g.whiskerHigh) - x(g.whiskerLow)}%"></i>
      <i class="box-box" style="left:${x(g.q1)}%;width:${Math.max(x(g.q3) - x(g.q1), .6)}%" title="Moitié centrale : ${escape(euro(g.q1))} à ${escape(euro(g.q3))}"></i>
      <i class="box-median" style="left:${x(g.median)}%" title="Médiane : ${escape(euro(g.median))}"></i>
      ${g.outliers.map((o, oi) => `<button type="button" class="box-outlier" style="left:${x(o.fte)}%" data-box-group="${gi}" data-box-outlier="${oi}" title="${escape(name(o.person))} : ${escape(euro(o.fte))}" aria-label="Salaire atypique : ${escape(name(o.person))}, ${escape(euro(o.fte))}"></button>`).join('')}
    </div><span class="box-value"><b>${escape(euro(g.median))}</b><small>${escape(euro(g.min))} – ${escape(euro(g.max))}</small></span></div>`).join('')}
    <div class="box-axis"><span>${escape(euro(min))}</span><span>${escape(euro((min + max) / 2))}</span><span>${escape(euro(max))}</span></div></div>
    <p class="hc-legend"><span><i class="box-key-box"></i>Moitié centrale des salaires</span><span><i class="box-key-median"></i>Médiane</span><span><i class="box-key-out"></i>Salaire atypique (cliquable)</span></p>`;
  container.querySelectorAll('[data-box-outlier]').forEach(dot => dot.onclick = () => { const o = groups[dot.dataset.boxGroup].outliers[dot.dataset.boxOutlier]; open(`Salaire atypique – ${groups[dot.dataset.boxGroup].label}`, [o.person]); });
  setChartData(container, { title, columns: [{ label: 'Groupe' }, { label: 'Salariés', type: 'number' }, { label: 'Minimum (€)', type: 'number' }, { label: '1er quartile (€)', type: 'number' }, { label: 'Médiane (€)', type: 'number' }, { label: '3e quartile (€)', type: 'number' }, { label: 'Maximum (€)', type: 'number' }, { label: 'Salaires atypiques', type: 'number' }],
    rows: groups.map(g => [g.label, g.count, Math.round(g.min), Math.round(g.q1), Math.round(g.median), Math.round(g.q3), Math.round(g.max), g.outliers.length]), note: 'Salaires bruts mensuels en équivalent temps plein. Atypique : au-delà de 1,5 fois l’écart interquartile.' });
}

// ---- 19. Écart F/H (moyennes ETP) par groupe ----
export function genderGap(container, items, groupOf, { title, open }) {
  const rows = [...items.reduce((map, item) => map.set(groupOf(item.person), [...(map.get(groupOf(item.person)) || []), item]), new Map())].map(([label, list]) => {
    const women = list.filter(i => SEX(i.person) === 'femme'), men = list.filter(i => SEX(i.person) === 'homme');
    const mean = group => group.length ? group.reduce((s, i) => s + i.fte, 0) / group.length : null;
    const w = mean(women), m = mean(men);
    return { label, women, men, w, m, gap: w != null && m ? 100 * (m - w) / m : null, small: women.length < 3 || men.length < 3 };
  }).filter(r => r.gap != null).sort((a, b) => b.gap - a.gap);
  if (!rows.length) { container.innerHTML = '<p class="muted">Pas assez de femmes et d’hommes pour comparer.</p>'; return; }
  const scale = Math.max(...rows.map(r => Math.abs(r.gap)), 5);
  container.innerHTML = `<div class="gap-chart">${rows.map((r, i) => `<div class="gap-row${r.small ? ' is-small' : ''}"><span class="gap-label">${escape(r.label)}<small>${r.women.length} F · ${r.men.length} H${r.small ? ' · effectif faible' : ''}</small></span><div class="gap-track"><i class="gap-axis"></i><button type="button" class="gap-bar ${r.gap >= 0 ? 'is-men' : 'is-women'}" data-gap-row="${i}" style="${r.gap >= 0 ? 'left:50%' : `right:50%`};width:${50 * Math.abs(r.gap) / scale}%" title="Moyenne femmes ${escape(euro(r.w))} · hommes ${escape(euro(r.m))}"></button></div><span class="gap-value"><b>${r.gap > 0 ? '+' : ''}${escape(num(r.gap))} %</b><small>F ${escape(euro(r.w))} · H ${escape(euro(r.m))}</small></span></div>`).join('')}
    <div class="gap-axis-labels"><span>← En faveur des femmes</span><span>En faveur des hommes →</span></div></div>
    <p class="muted small">Écart = (moyenne hommes − moyenne femmes) / moyenne hommes, en équivalent temps plein. À interpréter avec prudence quand il y a moins de 3 femmes ou 3 hommes.</p>`;
  container.querySelectorAll('[data-gap-row]').forEach(bar => bar.onclick = () => { const r = rows[bar.dataset.gapRow]; open(`Rémunérations F/H – ${r.label}`, [...r.women, ...r.men].map(i => i.person)); });
  setChartData(container, { title, columns: [{ label: 'Groupe' }, { label: 'Femmes', type: 'number' }, { label: 'Moyenne femmes (€)', type: 'number' }, { label: 'Hommes', type: 'number' }, { label: 'Moyenne hommes (€)', type: 'number' }, { label: 'Écart (%)', type: 'number' }],
    rows: rows.map(r => [r.label, r.women.length, Math.round(r.w), r.men.length, Math.round(r.m), Math.round(r.gap * 10) / 10]) });
}

// ---- 21. Position de chaque salarié dans la fourchette de son niveau de grille ----
// Fourchette observée : médiane du niveau ± 15 % (la grille interne ne fixe que des coefficients).
export function gridPosition(container, items, { open }) {
  const levels = [...items.filter(i => i.person.niveau_grille_interne && !['Stage', 'Alternance'].includes(i.person.type_contrat))
    .reduce((map, item) => map.set(item.person.niveau_grille_interne, [...(map.get(item.person.niveau_grille_interne) || []), item]), new Map())]
    .map(([level, list]) => {
      const median = quantile(list.map(i => i.fte).sort((a, b) => a - b), .5), low = median * .85, high = median * 1.15;
      const parts = { under: list.filter(i => i.fte < low), within: list.filter(i => i.fte >= low && i.fte <= high), over: list.filter(i => i.fte > high) };
      return { level, classification: list[0].person.classification, list, median, low, high, parts };
    }).sort((a, b) => a.level.localeCompare(b.level, 'fr'));
  if (!levels.length) { container.innerHTML = '<p class="muted">Aucun niveau de grille renseigné.</p>'; return; }
  const labels = { under: 'Sous la fourchette', within: 'Dans la fourchette', over: 'Au-dessus' };
  container.innerHTML = `<div class="grid-position">${levels.map((l, li) => `<div class="grid-row"><span class="grid-label">${escape(l.level)}<small>${escape(l.classification || '')} · ${escape(euro(l.low))} – ${escape(euro(l.high))}</small></span><div class="stack-bar grid-bar">${['under', 'within', 'over'].map(key => l.parts[key].length ? `<button type="button" class="grid-${key}" style="flex:${l.parts[key].length} 1 0" data-grid-level="${li}" data-grid-part="${key}" title="${labels[key]} : ${l.parts[key].length}">${l.parts[key].length}</button>` : '').join('')}</div><b class="grid-total">${l.list.length}</b></div>`).join('')}</div>
    <p class="hc-legend"><span><i class="grid-key-under"></i>Sous la fourchette</span><span><i class="grid-key-within"></i>Dans la fourchette</span><span><i class="grid-key-over"></i>Au-dessus</span></p>
    <p class="muted small">Fourchette de chaque niveau de la grille interne : salaire médian du niveau ± 15 %, en équivalent temps plein (stagiaires et alternants exclus). Cliquez sur un segment pour voir les personnes.</p>`;
  container.querySelectorAll('[data-grid-part]').forEach(part => part.onclick = () => { const l = levels[part.dataset.gridLevel]; open(`${l.level} – ${labels[part.dataset.gridPart].toLowerCase()}`, l.parts[part.dataset.gridPart].map(i => i.person)); });
  setChartData(container, { title: 'Position dans la grille', columns: [{ label: 'Matricule' }, { label: 'Nom' }, { label: 'Niveau de grille' }, { label: 'Classification' }, { label: 'Salaire ETP (€)', type: 'number' }, { label: 'Médiane du niveau (€)', type: 'number' }, { label: 'Écart à la médiane (%)', type: 'number' }, { label: 'Position' }],
    rows: levels.flatMap(l => ['under', 'within', 'over'].flatMap(key => l.parts[key].map(i => [i.person.id, name(i.person), l.level, l.classification || '', Math.round(i.fte), Math.round(l.median), Math.round(1000 * (i.fte - l.median) / l.median) / 10, labels[key]]))),
    note: 'Fourchette : médiane du niveau ± 15 %, salaires bruts mensuels en équivalent temps plein.' });
}

// ---- 20. Simulation d'augmentation ----
export function raiseSimulation(container, items, services) {
  const options = [['all', 'Tous les salariés du périmètre'], ...[...new Set(items.map(i => i.person.classification).filter(Boolean))].sort().map(v => [`classification:${v}`, `Classification : ${v}`]),
    ...[...new Set(items.map(i => i.person.niveau_grille_interne).filter(Boolean))].sort().map(v => [`niveau:${v}`, `Niveau de grille : ${v}`]),
    ...[...new Set(items.map(i => i.person.code_service).filter(Boolean))].sort((a, b) => (services[a] || a).localeCompare(services[b] || b, 'fr')).map(v => [`service:${v}`, `Service : ${services[v] || v}`])];
  const previous = { target: container.querySelector('[name=sim-target]')?.value || 'all', rate: container.querySelector('[name=sim-rate]')?.value || '2' };
  container.innerHTML = `<div class="sim-form"><label>Qui ?<select name="sim-target">${options.map(([v, l]) => `<option value="${escape(v)}">${escape(l)}</option>`).join('')}</select></label><label>Augmentation<span class="objective-input"><input type="number" name="sim-rate" min="-50" max="100" step="0.1"> %</span></label></div><div class="sim-result" aria-live="polite"></div>`;
  const target = container.querySelector('[name=sim-target]'), rate = container.querySelector('[name=sim-rate]');
  target.value = options.some(([v]) => v === previous.target) ? previous.target : 'all';rate.value = previous.rate;
  const update = () => {
    const [kind, value] = target.value.split(/:(.*)/s), concerned = items.filter(i => kind === 'all' || (kind === 'classification' ? i.person.classification === value : kind === 'niveau' ? i.person.niveau_grille_interne === value : i.person.code_service === value));
    const percent = Number(rate.value) || 0, total = items.reduce((s, i) => s + i.monthly, 0), extra = concerned.reduce((s, i) => s + i.monthly, 0) * percent / 100;
    container.querySelector('.sim-result').innerHTML = `<div class="sim-figures"><div><span>Personnes concernées</span><b>${concerned.length}</b></div><div><span>Masse salariale mensuelle</span><b>${escape(euro(total))} → ${escape(euro(total + extra))}</b></div><div><span>Coût supplémentaire annuel</span><b class="sim-cost">${extra >= 0 ? '+' : ''}${escape(euro(extra * 12))}</b></div><div><span>Effet sur la masse salariale</span><b>${total ? (extra >= 0 ? '+' : '') + escape(num(100 * extra / total, 2)) + ' %' : '—'}</b></div></div><p class="muted small">Salaires bruts contractuels (temps de travail réel), sur 12 mois, hors charges patronales et hors primes.</p>`;
  };
  target.onchange = update;rate.oninput = update;update();
}

// Salaire moyen et médian ETP par groupe (remplace les tableaux bruts ; chiffres complets via « Données »).
export function meanChart(container, rows, title) {
  if (!rows.length) { container.innerHTML = '<p class="muted">Aucune donnée disponible.</p>'; return; }
  const max = Math.max(...rows.flatMap(r => [r.fteMean || 0, r.fteMedian || 0]), 1);
  container.innerHTML = `<div class="bar-chart lollipop">${[...rows].sort((a, b) => (b.fteMean || 0) - (a.fteMean || 0)).map(r => `<div class="bar-row"><span class="bar-label">${escape(r.label)}</span><div class="bar-track"><div class="bar-fill" style="width:${100 * (r.fteMean || 0) / max}%"></div><i class="bar-ghost bar-median" style="left:${100 * (r.fteMedian || 0) / max}%" title="Médiane : ${escape(euro(r.fteMedian))}"></i></div><span class="bar-val">${escape(euro(r.fteMean))} <small>méd. ${escape(euro(r.fteMedian))} · ${r.count} pers.</small></span></div>`).join('')}</div><p class="hc-legend"><span><i class="box-key-median"></i>Point plein : moyenne · cercle pointillé : médiane</span></p>`;
  setChartData(container, { title, columns: [{ label: 'Groupe' }, { label: 'Effectif renseigné', type: 'number' }, { label: 'Masse mensuelle (€)', type: 'number' }, { label: 'Moyenne ETP (€)', type: 'number' }, { label: 'Médiane ETP (€)', type: 'number' }],
    rows: rows.map(r => [r.label, r.count, Math.round(r.total || 0), Math.round(r.fteMean || 0), Math.round(r.fteMedian || 0)]) });
}
