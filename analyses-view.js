// Analyses Synapse (nouveauté en test, page Administration) : question → agent → graphiques croisés.
// Graphiques : Apache ECharts, copie locale (vendor/echarts), chargée à la demande, sans CDN.
// Les données affichées sont toujours agrégées (groupes de 5 personnes et plus) ; chaque vue a son équivalent en tableau.
import { icon, fillIcons } from './ui-icons.js';
import { escapeHtml as escape, toast } from './ui-kit.js';
import { agentAvatar } from './preview-illustration.js';

const VIEW_LABELS = { heatmap: 'Carte de chaleur', bar: 'Barres', line: 'Courbes', bubble: 'Bulles', sankey: 'Flux', treemap: 'Mosaïque', radar: 'Radar', sites: 'Établissements', table: 'Tableau' };
const DRILL = { direction: 'service', service: 'equipe_manager', etablissement: 'service', contrat: 'service', classification: 'service' };
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const num = (value, unit = '') => value == null ? '—' : `${Number(value).toLocaleString('fr-FR', { maximumFractionDigits: 2 })}${unit === '%' ? ' %' : unit ? ` ${unit}` : ''}`;
// Texte lisible sur une couleur de fond (clair sur foncé, foncé sur clair).
function readableOn(color) {
  const hex = String(color).trim().match(/^#([0-9a-f]{6})$/i)?.[1], rgb = String(color).match(/rgba?\((\d+)[ ,]+(\d+)[ ,]+(\d+)/i);
  const [r, g, b] = hex ? [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16)) : rgb ? rgb.slice(1, 4).map(Number) : [80, 80, 80];
  return (0.299 * r + 0.587 * g + 0.114 * b) > 150 ? '#1D2939' : '#FFFFFF';
}
const css = (name, fallback) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;

let echartsPromise = null;
function loadEcharts() {
  if (window.echarts) return Promise.resolve(window.echarts);
  echartsPromise ||= new Promise((resolve, reject) => {
    const script = Object.assign(document.createElement('script'), { src: 'vendor/echarts/echarts.min.js', async: true });
    script.onload = () => resolve(window.echarts);
    script.onerror = () => { echartsPromise = null; reject(new Error('Bibliothèque de graphiques indisponible.')); };
    document.head.append(script);
  });
  return echartsPromise;
}

// Couleurs de la charte, relues à chaque rendu (thème clair ou sombre).
function palette() {
  return {
    text: css('--color-text-primary', '#252D3B'), muted: css('--color-text-secondary', '#5B6475'), line: css('--color-border-divider', '#E4E7EC'),
    card: css('--color-bg-card', '#FFFFFF'), masked: css('--color-bg-surface-secondary', '#F2F4F7'),
    seq: ['--color-data-seq-1', '--color-data-seq-2', '--color-data-seq-3', '--color-data-seq-4', '--color-data-seq-5'].map((n, i) => css(n, ['#E7EEFB', '#BCCDF1', '#7F9BE0', '#4F6FC2', '#2D4B95'][i])),
    hot: [css('--color-status-success-bg', '#E2F0ED'), css('--color-accent-ocre', '#B08A22'), css('--color-role-admin', '#8E4129')],
    series: [css('--color-data-1', '#36579A'), css('--color-role-admin', '#B84E30'), css('--color-data-3', '#2F7A70'), css('--color-accent-ocre', '#B08A22'), css('--color-data-2', '#7F9BE0'), css('--color-data-4', '#6B5B95')],
  };
}

const post = async (url, body) => {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null);
  const json = await res?.json().catch(() => ({})) || {};
  return res?.ok ? { ok: true, json } : { ok: false, status: res?.status || 0, json, error: json.error || (res ? 'Analyse impossible pour le moment.' : 'Serveur injoignable.') };
};
// Lien partagé : question et plan encodés dans l'adresse (base64 sûr pour une URL).
const encodePlan = value => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(value)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const decodePlan = text => { try { return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)))); } catch { return null; } };

/** Monte le widget dans `host`. */
export async function mountAnalyses(host, { onRun = () => {} } = {}) {
  host.innerHTML = '<p class="muted">Chargement des sources…</p>';
  const res = await fetch('/api/adp/analyses/suggestions').catch(() => null);
  const meta = await res?.json().catch(() => ({}));
  if (!res?.ok) { host.innerHTML = `<p class="form-banner is-error" role="alert">${escape(meta?.error || 'Analyses indisponibles.')}</p>`; return; }
  const sourceCount = Object.values(meta.sources || {}).filter(Boolean).length;
  const updated = new Date(meta.updatedAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  host.innerHTML = `
    <div class="analyses">
      <div class="analyses-meta"><span>${icon('layers')}${sourceCount} sources croisées · ${Object.values(meta.sources || {}).reduce((s, n) => s + (n || 0), 0).toLocaleString('fr-FR')} lignes · mises à jour à ${escape(updated)}</span>
        ${meta.mode === 'demo' ? `<span class="analyses-mode">${icon('info')}Mode démonstration : réponses préparées</span>` : `<span class="analyses-mode is-agent">${icon('sparkle')}Agent connecté</span>`}</div>
      <form class="analyses-ask" novalidate>
        <label class="visually-hidden" for="analyses-question">Votre question</label>
        <input id="analyses-question" maxlength="300" autocomplete="off" placeholder="Croise l’absentéisme par service et par mois avec les entretiens non signés">
        <button type="submit" class="button-primary">${icon('sparkle')}<span class="button-label">Analyser</span></button>
      </form>
      <div class="analyses-chips" role="list" aria-label="Questions proposées">${(meta.suggestions || []).map(q => `<button type="button" role="listitem" class="analyses-chip" data-question="${escape(q)}">${escape(q)}</button>`).join('')}</div>
      <details class="analyses-pins"><summary>${icon('star')}Mes analyses épinglées <span data-pin-count></span></summary><div data-pins></div></details>
      <p class="form-banner is-error" role="alert" data-error hidden></p>
      <div class="analyses-result" data-result aria-live="polite"></div>
    </div>`;
  fillIcons(host);
  const $ = selector => host.querySelector(selector);
  const input = $('#analyses-question'), resultBox = $('[data-result]'), errorBox = $('[data-error]');
  let current = null, chart = null, view = null, measureIndex = 0, themeObserver = null;

  const showError = text => { errorBox.hidden = !text; errorBox.textContent = text || ''; };
  async function run({ question = input.value.trim(), plan = null } = {}) {
    if (!question && !plan) { showError('Posez une question ou choisissez une suggestion.'); input.focus(); return; }
    showError('');
    resultBox.innerHTML = `<div class="analyses-loading" role="status">${agentAvatar(36)}<span>L’agent croise les données<span class="analyses-dots" aria-hidden="true"><i>.</i><i>.</i><i>.</i></span></span></div>`;
    const answer = await post('/api/adp/analyses/ask', { question, ...(plan ? { plan } : {}) });
    if (!answer.ok) { resultBox.innerHTML = ''; showError(answer.error); return; }
    current = answer.json; measureIndex = 0; view = current.result.views[0];
    render();
    onRun();
  }

  function kpiHtml(result) {
    const cards = result.kpis.map(k => `<div class="analyses-kpi"><span>${escape(k.label)}</span><strong>${escape(num(k.value, k.unit))}</strong></div>`);
    if (result.top) cards.push(`<div class="analyses-kpi"><span>Plus haut</span><strong class="is-text">${escape(Object.values(result.top.keys).join(' · '))}</strong></div>`);
    if (result.correlation != null) cards.push(`<div class="analyses-kpi"><span>Corrélation</span><strong>${escape(String(result.correlation).replace('.', ','))}</strong></div>`);
    return cards.slice(0, 4).join('');
  }
  function summaryText(result) {
    const m = result.measures[0], k = result.kpis[0];
    return `${current.title}. ${m.label} sur l’ensemble : ${num(k?.value, m.unit)}.${result.top ? ` Plus haut : ${num(result.top.value, m.unit)} (${Object.values(result.top.keys).join(', ')}).` : ''}${result.masked ? ` ${result.masked} groupe(s) de moins de 5 personnes masqué(s).` : ''}`;
  }

  function render() {
    const { result, reading } = current;
    const filters = result.plan.filters || [];
    resultBox.innerHTML = `
      <h3 class="analyses-title">${escape(current.title)}</h3>
      ${current.agentNote ? `<p class="form-banner is-info">${escape(current.agentNote)}</p>` : ''}
      ${filters.length ? `<div class="analyses-filters">${filters.map((f, i) => `<span class="analyses-filter">${escape(f.values.join(', '))}<button type="button" data-remove-filter="${i}" aria-label="Retirer le filtre ${escape(f.values.join(', '))}">${icon('close')}</button></span>`).join('')}</div>` : ''}
      <div class="analyses-kpis">${kpiHtml(result)}</div>
      <div class="analyses-toolbar">
        <div class="analyses-views" role="tablist" aria-label="Vues du résultat">${result.views.map(v => `<button type="button" role="tab" aria-selected="${v === view}" tabindex="${v === view ? 0 : -1}" data-view="${v}">${VIEW_LABELS[v]}</button>`).join('')}</div>
        ${result.measures.length > 1 && ['heatmap', 'bar', 'line', 'treemap', 'sites'].includes(view) ? `<label class="analyses-measure">Mesure <select data-measure>${result.measures.map((m, i) => `<option value="${i}"${i === measureIndex ? ' selected' : ''}>${escape(m.label)}</option>`).join('')}</select></label>` : ''}
      </div>
      <div class="analyses-chart" data-chart role="img" aria-label="${escape(summaryText(result))}"></div>
      <div class="analyses-table" data-table hidden></div>
      <p class="analyses-tip muted small" data-tip>${result.dims.some(d => DRILL[d.id]) ? 'Cliquez sur un groupe pour zoomer dessus.' : 'Survolez le graphique pour voir le détail.'}</p>
      <div class="analyses-explain">
        <section class="analyses-reading">${agentAvatar(44)}<div><h4>Lecture de l’agent</h4><p>${escape(reading.text)}</p>
          ${reading.followUp ? `<button type="button" class="analyses-followup" data-question="${escape(reading.followUp.replace(/\.$/, ''))}">${icon('arrowRight')}${escape(reading.followUp)}</button>` : ''}</div></section>
        <section class="analyses-how"><h4>${icon('layers')}Comment c’est calculé</h4>
          <p>Sources : ${escape(result.tables.join(', '))}. Période : du ${escape(result.period.start.split('-').reverse().join('/'))} au ${escape(result.period.end.split('-').reverse().join('/'))}.
          Groupes de moins de 5 personnes masqués${result.masked ? ` (${result.masked})` : ''}. Résultats agrégés uniquement.${result.measures.some(m => m.sensitive) ? ' Données sensibles (salaire ou santé) : agrégées seulement.' : ''}</p>
          <details><summary>Voir la requête</summary><pre>${escape(JSON.stringify(result.plan, null, 2))}</pre></details></section>
      </div>
      <div class="analyses-actions">
        <button type="button" class="button-secondary" data-act="png">${icon('download')}<span class="button-label">Image</span></button>
        <button type="button" class="button-secondary" data-act="csv">${icon('download')}<span class="button-label">CSV</span></button>
        <button type="button" class="button-secondary" data-act="pin">${icon('star')}<span class="button-label">Épingler</span></button>
        <button type="button" class="button-secondary" data-act="share">${icon('send')}<span class="button-label">Partager</span></button>
      </div>`;
    fillIcons(resultBox);
    draw();
  }

  async function draw() {
    const chartBox = $('[data-chart]'), tableBox = $('[data-table]');
    const isTable = view === 'table';
    chartBox.hidden = isTable; tableBox.hidden = !isTable;
    tableBox.innerHTML = tableHtml(current.result);
    if (isTable) { chart?.dispose(); chart = null; return; }
    try {
      const echarts = await loadEcharts();
      chart?.dispose();
      chartBox.style.height = chartHeight(view, current.result) + 'px';
      chart = echarts.init(chartBox, null, { renderer: 'canvas' });
      chart.setOption(optionFor(view, current.result, measureIndex, palette()), true);
      chart.on('click', params => drill(params));
      chart.on('mouseover', params => { const tip = $('[data-tip]'); if (tip && params?.name) tip.textContent = tipText(params); });
    } catch (error) { chartBox.innerHTML = `<p class="form-banner is-error">${escape(error.message)} La vue Tableau reste disponible.</p>`; }
  }

  function tipText(params) {
    const v = Array.isArray(params.value) ? params.value.at(-1) : params.value;
    return `${params.name}${params.seriesName && !/^series/.test(params.seriesName) ? ` · ${params.seriesName}` : ''} : ${v == null || v === '-' ? 'groupe de moins de 5 personnes, masqué' : num(v)}`;
  }

  // Clic sur un groupe : on zoome dessus (filtre) et on relance l'analyse avec l'axe suivant.
  function drill(params) {
    const plan = structuredClone(current.result.plan);
    const dim = plan.dims.find(d => DRILL[d] && params.data?.keys?.[d] != null);
    const value = params.data?.keys?.[dim];
    if (!dim || !value) return;
    plan.filters = [...(plan.filters || []).filter(f => f.dim !== dim), { dim, values: [value] }];
    plan.dims = plan.dims.map(d => d === dim ? DRILL[d] : d).filter((d, i, list) => list.indexOf(d) === i);
    plan.title = `${current.title} · ${value}`;
    plan.view = null;
    run({ question: '', plan });
  }

  resultBox.addEventListener('click', async event => {
    const tab = event.target.closest('[data-view]');
    if (tab) { view = tab.dataset.view; render(); resultBox.querySelector(`[data-view="${view}"]`)?.focus(); return; }
    const remove = event.target.closest('[data-remove-filter]');
    if (remove) { const plan = structuredClone(current.result.plan); plan.filters.splice(Number(remove.dataset.removeFilter), 1); plan.view = view; return run({ question: '', plan }); }
    const follow = event.target.closest('.analyses-followup');
    if (follow) { input.value = follow.dataset.question; return run(); }
    const act = event.target.closest('[data-act]')?.dataset.act;
    if (act) actions[act]();
  });
  resultBox.addEventListener('change', event => { if (event.target.matches('[data-measure]')) { measureIndex = Number(event.target.value); draw(); } });
  resultBox.addEventListener('keydown', event => {
    const tabs = [...resultBox.querySelectorAll('[data-view]')], index = tabs.indexOf(event.target);
    if (index < 0) return;
    const next = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: tabs.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault(); tabs[(next + tabs.length) % tabs.length].click();
  });

  const download = (name, href) => { const a = Object.assign(document.createElement('a'), { href, download: name }); document.body.append(a); a.click(); a.remove(); };
  const fileName = ext => `Synapse360-analyse-${new Date().toISOString().slice(0, 10)}.${ext}`;
  const logExport = format => post('/api/adp/analyses/export-log', { question: current.question, format, rows: current.result.rows.length });
  const actions = {
    async png() {
      if (!chart) { toast('Choisissez une vue graphique pour exporter une image.', { tone: 'info' }); return; }
      const traced = await logExport('png'); if (!traced.ok) { showError(traced.error); return; }
      download(fileName('png'), chart.getDataURL({ pixelRatio: 2, backgroundColor: palette().card }));
    },
    async csv() {
      const traced = await logExport('csv'); if (!traced.ok) { showError(traced.error); return; }
      const blob = new Blob(['﻿' + csvText(current.result)], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob); download(fileName('csv'), url); setTimeout(() => URL.revokeObjectURL(url), 60000);
    },
    async pin() {
      const saved = await post('/api/adp/analyses/pins', { action: 'add', question: current.question, plan: current.result.plan, view });
      if (!saved.ok) { showError(saved.error); return; }
      renderPins(saved.json.pins); toast('Analyse épinglée dans « Mes analyses ».', { tone: 'success' });
    },
    async share() {
      const url = new URL(location.href);
      url.searchParams.set('analyse', encodePlan({ q: current.question, p: current.result.plan }));
      url.hash = 'set-analyses';
      try { await navigator.clipboard.writeText(url.href); toast('Lien copié : un autre RH relance l’analyse sur ses propres droits.', { tone: 'success' }); }
      catch { window.prompt?.('Lien de l’analyse', url.href); }
    },
  };

  function renderPins(pins) {
    $('[data-pin-count]').textContent = pins.length ? `(${pins.length})` : '';
    $('[data-pins]').innerHTML = pins.length ? `<ul>${pins.map(pin => `<li><button type="button" class="analyses-pin" data-pin="${escape(pin.id)}">${escape(pin.question)}</button><button type="button" class="analyses-unpin" data-unpin="${escape(pin.id)}" aria-label="Retirer ${escape(pin.question)}">${icon('close')}</button></li>`).join('')}</ul>`
      : '<p class="muted small">Épinglez une analyse pour la relancer plus tard sur des données à jour.</p>';
    fillIcons($('[data-pins]'));
    $('[data-pins]').onclick = async event => {
      const open = event.target.closest('[data-pin]'), close = event.target.closest('[data-unpin]');
      const pin = pins.find(p => p.id === (open || close)?.dataset.pin || p.id === close?.dataset.unpin);
      if (open && pin) { input.value = pin.question; run({ question: pin.question, plan: { ...pin.plan, view: pin.view || pin.plan.view } }); }
      if (close) { const saved = await post('/api/adp/analyses/pins', { action: 'remove', id: close.dataset.unpin }); if (saved.ok) renderPins(saved.json.pins); }
    };
  }
  fetch('/api/adp/analyses/pins').then(r => r.ok ? r.json() : { pins: [] }).then(({ pins }) => renderPins(pins || [])).catch(() => renderPins([]));

  $('.analyses-ask').addEventListener('submit', event => { event.preventDefault(); run(); });
  $('.analyses-chips').addEventListener('click', event => { const chip = event.target.closest('[data-question]'); if (chip) { input.value = chip.dataset.question; run(); } });
  // Thème clair / sombre : les couleurs du graphique suivent la charte.
  themeObserver = new MutationObserver(() => { if (chart && current) chart.setOption(optionFor(view, current.result, measureIndex, palette()), true); });
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class', 'style'] });
  addEventListener('resize', () => chart?.resize());
  // Lien partagé : relance la même analyse (droits de la personne qui l'ouvre).
  const shared = new URLSearchParams(location.search).get('analyse');
  const decoded = shared && decodePlan(shared);
  if (decoded?.p) { input.value = decoded.q || ''; run({ question: '', plan: decoded.p }); }
}

// Hauteur du graphique selon le nombre de lignes (une ligne lisible par groupe).
function chartHeight(view, result) {
  const dims = result.dims.map(d => d.id), rowsOf = key => new Set(result.rows.map(r => r.keys[key])).size;
  if (view === 'heatmap') { return Math.max(320, Math.min(900, rowsOf(dims.includes('mois') ? dims.find(d => d !== 'mois') : dims[0]) * 26 + 110)); }
  if (view === 'bar' || view === 'sites') { const n = new Set(result.rows.filter(r => !r.masked).map(r => r.keys[dims[0]])).size; return n > 8 ? Math.max(320, Math.min(900, n * 30 + 70)) : 380; }
  return view === 'sankey' ? 420 : 380;
}

// ---- Tableau (équivalent accessible de chaque vue) et CSV ----
function cellsOf(result) {
  return result.rows.map(row => [...result.dims.map(d => row.keys[d.id]), ...result.measures.map(m => row.masked ? '< 5 pers.' : num(row.values[m.id], m.unit))]);
}
function tableHtml(result) {
  return `<div class="table-scroll"><table class="data-table"><caption class="visually-hidden">Résultats agrégés</caption><thead><tr>${result.dims.map(d => `<th scope="col">${escape(d.label)}</th>`).join('')}${result.measures.map(m => `<th scope="col" class="num">${escape(m.label)}</th>`).join('')}</tr></thead>
    <tbody>${cellsOf(result).map(cells => `<tr>${cells.map((c, i) => i < result.dims.length ? `<th scope="row">${escape(c)}</th>` : `<td class="num">${escape(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
function csvText(result) {
  const cell = v => /[;"\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v);
  const head = [...result.dims.map(d => d.label), ...result.measures.map(m => `${m.label}${m.unit ? ` (${m.unit})` : ''}`)];
  const rows = result.rows.map(row => [...result.dims.map(d => row.keys[d.id]), ...result.measures.map(m => row.masked ? '< 5 pers.' : row.values[m.id] ?? '')]);
  return [head, ...rows].map(r => r.map(cell).join(';')).join('\r\n');
}

// ---- Options des graphiques ----
function base(c) {
  return {
    animation: !reducedMotion(), animationDuration: 700, animationEasing: 'cubicOut', animationDurationUpdate: 500,
    textStyle: { fontFamily: css('--font-sans', 'system-ui'), color: c.text },
    tooltip: { backgroundColor: c.card, borderColor: c.line, textStyle: { color: c.text }, confine: true },
    color: c.series,
  };
}
const axisStyle = c => ({ axisLine: { lineStyle: { color: c.line } }, axisLabel: { color: c.muted, fontSize: 11 }, splitLine: { lineStyle: { color: c.line } } });
const valuesOf = (rows, key) => [...new Set(rows.map(r => r.keys[key]))];

export function optionFor(view, result, measureIndex, c) {
  const m = result.measures[Math.min(measureIndex, result.measures.length - 1)];
  const rows = result.rows;
  const fmt = v => v == null ? '< 5 pers.' : num(v, m.unit);
  const [d1, d2, d3] = result.dims.map(d => d.id);
  if (view === 'heatmap') {
    const [xDim, yDim] = result.dims.some(d => d.id === 'mois') ? [result.dims.find(d => d.id === 'mois').id, result.dims.find(d => d.id !== 'mois').id] : [d2, d1];
    const xs = valuesOf(rows, xDim), ys = valuesOf(rows, yDim);
    const point = r => ({ value: [xs.indexOf(r.keys[xDim]), ys.indexOf(r.keys[yDim]), r.masked ? '-' : r.values[m.id] ?? '-'], keys: r.keys, name: r.keys[yDim] });
    const data = rows.filter(r => !r.masked && r.values[m.id] != null).map(point);
    // Groupes masqués (moins de 5 personnes) ou sans donnée : cases grises, sans valeur.
    const hidden = rows.filter(r => r.masked || r.values[m.id] == null).map(r => ({ ...point(r), value: [xs.indexOf(r.keys[xDim]), ys.indexOf(r.keys[yDim]), 0], masked: r.masked }));
    const values = data.map(d => d.value[2]).filter(v => typeof v === 'number');
    return { ...base(c), grid: { left: 8, right: 16, top: 12, bottom: 64, containLabel: true },
      tooltip: { ...base(c).tooltip, formatter: p => `<b>${p.data.keys[yDim]}</b> · ${p.data.keys[xDim]}<br>${m.label} : ${p.seriesIndex ? (p.data.masked ? 'groupe de moins de 5 personnes, masqué' : 'pas de donnée') : fmt(p.value[2])}` },
      xAxis: { type: 'category', data: xs, ...axisStyle(c), splitArea: { show: false }, axisPointer: { show: true, type: 'shadow', label: { show: false } } },
      yAxis: { type: 'category', data: ys, ...axisStyle(c), axisLabel: { ...axisStyle(c).axisLabel, interval: 0 }, axisPointer: { show: true, type: 'shadow', label: { show: false } } },
      visualMap: { seriesIndex: 0, min: Math.min(...values, 0), max: Math.max(...values, 1), calculable: true, orient: 'horizontal', left: 'center', bottom: 4, itemHeight: 140, textStyle: { color: c.muted }, inRange: { color: [c.seq[0], c.seq[2], c.hot[1], c.hot[2]] }, outOfRange: { color: c.masked } },
      series: [{ type: 'heatmap', data, label: { show: ys.length * xs.length <= 120, fontSize: 10, color: c.text, formatter: p => p.value[2] === '-' ? '<5' : num(p.value[2]) },
        itemStyle: { borderColor: c.card, borderWidth: 2, borderRadius: 4 }, emphasis: { itemStyle: { borderColor: c.text, borderWidth: 2, shadowBlur: 8, shadowColor: 'rgba(0,0,0,.25)' } } },
        { type: 'heatmap', data: hidden, itemStyle: { color: c.masked, borderColor: c.card, borderWidth: 2, borderRadius: 4 }, label: { show: ys.length * xs.length <= 120, fontSize: 9, color: c.muted, formatter: p => p.data.masked ? '<5' : '' }, emphasis: { disabled: true } }] };
  }
  if (view === 'line') {
    const time = result.dims.find(d => d.id === 'mois').id, other = result.dims.find(d => d.id !== 'mois')?.id;
    const xs = valuesOf(rows, time);
    const groups = other ? valuesOf(rows, other).map(g => ({ g, total: rows.filter(r => r.keys[other] === g).reduce((s, r) => s + (r.values[m.id] || 0), 0) })).sort((a, b) => b.total - a.total).slice(0, 6).map(x => x.g) : [null];
    const serie = g => xs.map(x => { const r = rows.find(r => r.keys[time] === x && (!other || r.keys[other] === g)); return r && !r.masked ? r.values[m.id] : null; });
    const series = groups.map((g, i) => ({ name: g || m.label, type: 'line', smooth: true, symbolSize: 7, data: serie(g).map((v, j) => ({ value: v, keys: { [time]: xs[j], ...(other ? { [other]: g } : {}) } })), connectNulls: false,
      lineStyle: { width: 3 }, emphasis: { focus: 'series' }, areaStyle: groups.length === 1 ? { opacity: .12 } : undefined, endLabel: groups.length > 1 ? { show: true, formatter: '{a}', color: c.muted, fontSize: 10 } : undefined }));
    if (groups.length === 1) {
      // Zone de confiance : moyenne mobile sur 3 mois ± un écart type.
      const values = serie(null), band = values.map((_, i) => { const w = values.slice(Math.max(0, i - 1), i + 2).filter(v => v != null); if (w.length < 2) return [null, null]; const mean = w.reduce((s, v) => s + v, 0) / w.length, sd = Math.sqrt(w.reduce((s, v) => s + (v - mean) ** 2, 0) / w.length); return [Math.max(0, mean - sd), mean + sd]; });
      series.unshift({ name: 'bas', type: 'line', data: band.map(b => b[0]), lineStyle: { opacity: 0 }, stack: 'conf', symbol: 'none', silent: true, tooltip: { show: false } },
        { name: 'Zone de confiance', type: 'line', data: band.map(b => b[0] == null ? null : b[1] - b[0]), lineStyle: { opacity: 0 }, stack: 'conf', symbol: 'none', areaStyle: { color: c.seq[1], opacity: .55 }, silent: true, tooltip: { show: false } });
    }
    return { ...base(c), grid: { left: 8, right: groups.length > 1 ? 110 : 16, top: 20, bottom: 8, containLabel: true }, tooltip: { ...base(c).tooltip, trigger: 'axis', valueFormatter: v => fmt(v) },
      xAxis: { type: 'category', data: xs, boundaryGap: false, ...axisStyle(c) }, yAxis: { type: 'value', name: m.unit, ...axisStyle(c) }, series };
  }
  if (view === 'bubble') {
    const [mx, my, ms] = result.measures;
    const visible = rows.filter(r => !r.masked && r.values[mx.id] != null && r.values[my.id] != null);
    const sizes = visible.map(r => ms ? r.values[ms.id] || 0 : r.size || 0), maxSize = Math.max(...sizes, 1);
    return { ...base(c), grid: { left: 16, right: 32, top: 44, bottom: 36, containLabel: true },
      tooltip: { ...base(c).tooltip, formatter: p => `<b>${p.data.name}</b><br>${mx.label} : ${num(p.value[0], mx.unit)}<br>${my.label} : ${num(p.value[1], my.unit)}${ms ? `<br>${ms.label} : ${num(p.value[2], ms.unit)}` : ''}` },
      xAxis: { type: 'value', name: `${mx.label}${mx.unit ? ` (${mx.unit})` : ''}`, nameLocation: 'middle', nameGap: 30, nameTextStyle: { color: c.muted }, scale: true, ...axisStyle(c) },
      yAxis: { type: 'value', name: `${my.label}${my.unit ? ` (${my.unit})` : ''}`, nameLocation: 'end', nameTextStyle: { color: c.muted, align: 'left' }, scale: true, ...axisStyle(c) },
      series: [{ type: 'scatter', data: visible.map((r, i) => ({ name: r.keys[d1], keys: r.keys, value: [r.values[mx.id], r.values[my.id], sizes[i]], itemStyle: { color: c.series[i % c.series.length], opacity: .82 } })),
        symbolSize: v => 14 + 46 * Math.sqrt(Math.max(v[2], 0) / maxSize), label: { show: true, formatter: p => p.data.name, position: 'top', distance: 6, color: c.text, fontSize: 11 }, labelLayout: { hideOverlap: true, moveOverlap: 'shiftY' },
        emphasis: { focus: 'self', scale: 1.15 }, animationDelay: i => i * 60 }] };
  }
  if (view === 'sankey') {
    const dims = result.dims.map(d => d.id), nodes = new Map(), links = new Map();
    for (const r of rows.filter(r => !r.masked)) {
      const value = r.values[m.id] ?? r.size ?? 0;
      dims.forEach((d, i) => { const name = `${result.dims[i].label} : ${r.keys[d]}`; nodes.set(name, { name, depth: i }); if (i) { const key = `${result.dims[i - 1].label} : ${r.keys[dims[i - 1]]}→${name}`; links.set(key, (links.get(key) || 0) + value); } });
    }
    return { ...base(c), tooltip: { ...base(c).tooltip, trigger: 'item', formatter: p => p.dataType === 'edge' ? `${p.data.source.split(' : ')[1]} → ${p.data.target.split(' : ')[1]} : ${num(p.data.value)} pers.` : p.name },
      series: [{ type: 'sankey', left: 8, right: 150, top: 12, bottom: 12, nodeGap: 14, nodeWidth: 14, draggable: false, emphasis: { focus: 'adjacency' },
        data: [...nodes.values()].map((n, i) => ({ ...n, itemStyle: { color: c.series[n.depth * 2 % c.series.length], borderColor: c.card } })),
        links: [...links].map(([key, value]) => { const [source, target] = key.split('→'); return { source, target, value }; }),
        lineStyle: { color: 'gradient', opacity: .35, curveness: .5 }, label: { color: c.text, fontSize: 11, formatter: p => p.name.split(' : ')[1] } }] };
  }
  if (view === 'treemap') {
    const outer = d1, inner = d2;
    const known = rows.filter(r => !r.masked).map(r => r.values[m.id]).filter(Number.isFinite);
    const low = Math.min(...known, 0), high = Math.max(...known, 1);
    // Couleur par niveau (bas, moyen, haut) : la case la plus foncée est la valeur la plus haute.
    const shade = v => v == null ? c.masked : [c.seq[2], c.seq[3], c.hot[1], c.hot[2]][Math.min(3, Math.floor((v - low) / ((high - low) || 1) * 4))];
    const leaf = r => { const color = shade(r.masked ? null : r.values[m.id]); return { name: r.keys[inner || outer], keys: r.keys, value: [r.size || 0, r.masked ? null : r.values[m.id]], itemStyle: { color }, label: { color: readableOn(color) } }; };
    const data = inner ? valuesOf(rows, outer).map(g => ({ name: g, children: rows.filter(r => r.keys[outer] === g && !r.masked).map(leaf) })).filter(g => g.children.length) : rows.filter(r => !r.masked).map(leaf);
    return { ...base(c), tooltip: { ...base(c).tooltip, formatter: p => Array.isArray(p.value) ? `<b>${p.name}</b><br>Effectif : ${num(p.value[0])}<br>${m.label} : ${fmt(p.value[1])}` : p.name },
      series: [{ type: 'treemap', data, top: 8, bottom: 8, left: 8, right: 8, roam: false, nodeClick: false, breadcrumb: { show: false }, label: { fontSize: 12, fontWeight: 600, lineHeight: 17, formatter: p => `${p.name}\n${fmt(Array.isArray(p.value) ? p.value[1] : null)}` },
        upperLabel: { show: Boolean(inner), height: 22, color: c.text }, itemStyle: { borderColor: c.card, borderWidth: 2, gapWidth: 2, borderRadius: 6 },
        levels: [{ itemStyle: { borderWidth: 3, gapWidth: 3, borderColor: c.card } }, {}] }] };
  }
  if (view === 'radar') {
    const comp = 'competence', other = result.dims.find(d => d.id !== comp)?.id;
    const skills = valuesOf(rows, comp);
    const complete = g => skills.filter(sk => rows.some(r => r.keys[comp] === sk && (!other || r.keys[other] === g) && !r.masked && r.values[m.id] != null)).length;
    const groups = other ? valuesOf(rows, other).filter(g => complete(g) >= Math.ceil(skills.length * .5)).slice(0, 5) : [null];
    return { ...base(c), legend: { bottom: 0, textStyle: { color: c.muted }, type: 'scroll' }, tooltip: { ...base(c).tooltip, trigger: 'item' },
      radar: { indicator: skills.map(name => ({ name, max: 4, min: 0 })), radius: '62%', center: ['50%', '46%'], axisName: { color: c.muted, fontSize: 11 }, splitLine: { lineStyle: { color: c.line } }, splitArea: { areaStyle: { color: ['transparent'] } }, axisLine: { lineStyle: { color: c.line } } },
      series: [{ type: 'radar', emphasis: { focus: 'self', lineStyle: { width: 4 } }, data: groups.map((g, i) => ({ name: g || m.label, value: skills.map(s => { const r = rows.find(r => r.keys[comp] === s && (!other || r.keys[other] === g)); return r && !r.masked && r.values[m.id] != null ? r.values[m.id] : '-'; }),
        areaStyle: { opacity: .14 }, lineStyle: { width: 2.5 }, symbolSize: 5, itemStyle: { color: c.series[i % c.series.length] } })) }] };
  }
  // Barres (et Établissements : barres horizontales classées).
  // Groupes masqués retirés du graphique (ils restent listés dans la vue Tableau).
  const shown = rows.filter(r => !r.masked);
  const cats = valuesOf(shown.length ? shown : rows, d1);
  const horizontal = view === 'sites' || cats.length > 8;
  let series;
  if (d2 && view !== 'sites') {
    const groups = valuesOf(rows, d2).slice(0, 8);
    series = groups.map(g => ({ name: g, type: 'bar', emphasis: { focus: 'series' }, barMaxWidth: 26, itemStyle: { borderRadius: horizontal ? [0, 4, 4, 0] : [4, 4, 0, 0] },
      data: cats.map(cat => { const r = rows.find(r => r.keys[d1] === cat && r.keys[d2] === g); return { value: r && !r.masked ? r.values[m.id] : null, keys: r?.keys || { [d1]: cat, [d2]: g }, name: cat }; }) }));
  } else {
    const data = cats.map(cat => { const r = rows.find(r => r.keys[d1] === cat); return { value: r && !r.masked ? r.values[m.id] : null, keys: r?.keys || { [d1]: cat }, name: cat }; });
    const max = Math.max(...data.map(d => d.value ?? 0), 1);
    series = [{ name: m.label, type: 'bar', barMaxWidth: 30, data: data.map(d => ({ ...d, itemStyle: { color: d.value == null ? c.masked : d.value === max ? c.hot[2] : c.series[0], borderRadius: horizontal ? [0, 6, 6, 0] : [6, 6, 0, 0] } })),
      label: { show: true, position: horizontal ? 'right' : 'top', color: c.muted, fontSize: 10, formatter: p => p.value == null ? '< 5' : num(p.value) }, animationDelay: i => i * 40 }];
  }
  const catAxis = { type: 'category', data: cats, ...axisStyle(c), axisLabel: { ...axisStyle(c).axisLabel, interval: 0, width: horizontal ? 150 : 90, overflow: 'truncate', rotate: horizontal || cats.length <= 5 ? 0 : 30 } };
  const valAxis = { type: 'value', name: m.unit, ...axisStyle(c) };
  return { ...base(c), legend: d2 && view !== 'sites' ? { top: 0, type: 'scroll', textStyle: { color: c.muted } } : undefined,
    grid: { left: 8, right: 36, top: d2 ? 34 : 18, bottom: 8, containLabel: true }, tooltip: { ...base(c).tooltip, trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: v => fmt(v) },
    xAxis: horizontal ? valAxis : catAxis, yAxis: horizontal ? { ...catAxis, inverse: true } : valAxis, series };
}
