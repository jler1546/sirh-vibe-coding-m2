import { ABSENCE_REASONS, computeAbsenteeism, computeTurnover } from './hr-rates.js';
import { formatCivilDate } from './adp-rules.js';
import { setChartData } from './chart-data.js';

// Cartes de chaleur à 5 paliers (charte, lot 3) : palier dérivé du niveau calculé, légende Faible → Élevé.
const heatAttrs = level => `style="--level:${level}%" data-step="${level <= 0 ? 0 : Math.min(5, Math.ceil(level / 20))}"`;
const heatLegend = () => `<p class="heat-legend" aria-hidden="true"><span>Faible</span>${[1, 2, 3, 4, 5].map(step => `<i data-step="${step}"></i>`).join('')}<span>Élevé</span></p>`;


const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const locale = () => globalThis.SynapseI18n?.locale || 'fr-FR';
const num = (value, digits = 1) => value == null ? '—' : new Intl.NumberFormat(locale(), { maximumFractionDigits: digits }).format(value);
const euro = value => value == null ? '—' : new Intl.NumberFormat(locale(), { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(value);
const percent = value => value == null ? 'Non calculable' : num(value, 2) + ' %';
// Écart avec la période de comparaison : flèche, différence signée et valeur de référence.
// format : met en forme une valeur ; unit : suffixe de la différence (« pt » pour un taux).
export function deltaBadge(current, previous, format, { unit = '', digits = 1 } = {}) {
  if (current == null || previous == null || !Number.isFinite(current) || !Number.isFinite(previous)) return '';
  const diff = current - previous, rounded = Math.round(diff * 10 ** digits) / 10 ** digits;
  const direction = rounded > 0 ? 'up' : rounded < 0 ? 'down' : 'same';
  const sign = rounded > 0 ? '+' : rounded < 0 ? '−' : '';
  const magnitude = new Intl.NumberFormat(locale(), { maximumFractionDigits: digits }).format(Math.abs(rounded));
  return `<span class="kpi-delta is-${direction}"><b>${direction === 'up' ? '▲' : direction === 'down' ? '▼' : '='} ${sign}${magnitude}${unit ? ' ' + unit : ''}</b> vs ${escape(format(previous))}</span>`;
}
const tile = (label, value, detail = '', delta = '') => `<section class="card stat-block"><h3>${escape(label)}</h3><strong>${escape(value)}</strong>${delta}${detail ? `<p class="muted small">${escape(detail)}</p>` : ''}</section>`;
const compareNote = compare => compare ? `<p class="muted small kpi-compare-note">Écarts calculés par rapport à la période du ${escape(formatCivilDate(compare.start))} au ${escape(formatCivilDate(compare.end))}, avec les mêmes filtres.</p>` : '';
const table = (headers, rows) => rows.length ? `<div class="table-scroll"><table class="bi-summary-table hr-rate-table"><thead><tr>${headers.map(h => `<th>${escape(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${escape(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : '<p class="muted">Aucune donnée sur la période.</p>';
const monthLabel = month => new Intl.DateTimeFormat(locale(), { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(month + '-15T12:00:00Z'));

// Tableau croisé service × mois : taux d'absentéisme (jours d'absence en dessous), teinte selon l'intensité.
// Chaque service se déplie sur son détail : par motif ou par collaborateur absent.
function monthServiceMatrix(report) {
  const services = report.byService;
  if (!report.months.length || !services.length) return '<p class="muted">Aucune donnée disponible.</p>';
  const max = Math.max(...services.flatMap(service => service.months.map(m => m.rate || 0)), 0.01);
  const value = (rate, absent) => `<b>${escape(percent(rate))}</b><small>${escape(num(absent))} j</small>`;
  const cell = (item, title = '', scale = max) => item?.rate == null && !item?.absent ? '<td class="is-empty">—</td>'
    : `<td ${heatAttrs(Math.round(100 * Math.min((item.rate || 0) / scale, 1)))}${title ? ` title="${escape(title)}"` : ''}>${value(item.rate, item.absent)}</td>`;
  // Détail : teinte calculée sur l'échelle propre au détail du service (un collaborateur peut atteindre 100 %).
  const subRows = (service, index, kind, rows) => { const scale = Math.max(...rows.flatMap(row => row.months.map(m => m.rate || 0)), 0.01); return rows.map(row => `<tr class="matrix-sub" data-parent="${index}" data-kind="${kind}" hidden><td><span class="matrix-sub-label">${escape(row.label)}</span>${kind === 'people' ? `<small class="matrix-sub-note">${row.stops} arrêt(s) · <span class="bradford${row.bradford >= 200 ? ' is-high' : ''}" title="Facteur de Bradford : (nombre d’arrêts)² × jours d’absence. Au-delà de 200, arrêts courts et répétés à examiner.">Bradford ${row.bradford}</span></small>` : ''}</td>${row.months.map(m => m.absent ? cell(m, '', scale) : '<td class="is-zero">·</td>').join('')}<td class="is-total">${value(row.rate, row.absent)}</td></tr>`).join('')
    || `<tr class="matrix-sub" data-parent="${index}" data-kind="${kind}" hidden><td colspan="${report.months.length + 2}" class="matrix-sub-empty">Aucune absence sur la période.</td></tr>`; };
  const body = services.map((service, index) => `<tr class="matrix-service" data-service="${index}"><td><button type="button" class="matrix-toggle" aria-expanded="false" data-toggle="${index}"><span class="matrix-chevron" aria-hidden="true"></span>${escape(service.label)}</button><small class="matrix-count" data-count-reasons="${service.reasons.length} motif(s)" data-count-people="${service.people.length} absent(s)">${service.reasons.length} motif(s)</small></td>${service.months.map(m => cell(m, `${num(m.absent)} jour(s) d’absence sur ${num(m.expected, 0)} jours théoriques`)).join('')}<td class="is-total">${value(service.rate, service.absent)}</td></tr>${subRows(service, index, 'reasons', service.reasons)}${subRows(service, index, 'people', service.people)}`).join('');
  return `<div class="matrix-toolbar"><div class="matrix-segment" role="group" aria-label="Détail des directions"><span>Détail :</span><button type="button" data-detail="reasons" aria-pressed="true">Par motif</button><button type="button" data-detail="people" aria-pressed="false">Par collaborateur</button></div><div class="matrix-actions"><button type="button" data-expand="all">Tout développer</button><button type="button" data-expand="none">Tout réduire</button></div></div><div class="table-scroll"><table class="bi-summary-table absence-matrix" data-detail="reasons"><tbody>${body}</tbody><tfoot><tr><td>Total</td>${report.months.map(m => `<td class="is-total">${value(m.rate, m.absent)}</td>`).join('')}<td class="is-total">${value(report.rate, report.absent)}</td></tr><tr class="absence-matrix-axis"><th scope="col">Service</th>${report.months.map(m => `<th scope="col">${escape(monthLabel(m.month))}</th>`).join('')}<th scope="col">Période</th></tr></tfoot></table></div><p class="muted small">Taux d’absentéisme de chaque service par mois, jours d’absence en dessous. Plus la case est foncée, plus le taux est élevé. Cliquez sur un service pour afficher son détail.</p>`+heatLegend();
}

// Carte de chaleur jour de la semaine × mois (nombre moyen d’absents par jour ouvré).
const WEEKDAYS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi'];
function weekdayHeat(weeks) {
  const values = weeks.flatMap(w => w.average).filter(v => v != null);
  if (!values.length) return '<p class="muted">Aucune donnée disponible.</p>';
  const max = Math.max(...values, 0.01), mean = row => { const list = weeks.map(w => w.average[row]).filter(v => v != null); return list.length ? list.reduce((a, b) => a + b, 0) / list.length : null; };
  return `<div class="table-scroll"><table class="bi-summary-table absence-matrix heat-matrix"><tbody>${WEEKDAYS.map((day, row) => `<tr><td>${day}</td>${weeks.map(w => w.average[row] == null ? '<td class="is-zero">·</td>' : `<td ${heatAttrs(Math.round(100 * w.average[row] / max))}><b>${escape(num(w.average[row], 1))}</b></td>`).join('')}<td class="is-total"><b>${escape(num(mean(row), 1))}</b></td></tr>`).join('')}</tbody><tfoot><tr class="absence-matrix-axis"><th scope="col">Jour</th>${weeks.map(w => `<th scope="col">${escape(monthLabel(w.month).replace(/ \d{4}$/, ''))}</th>`).join('')}<th scope="col">Moyenne</th></tr></tfoot></table></div><p class="muted small">Nombre moyen de salariés absents chaque lundi, mardi… du mois (jours fériés exclus). Plus la case est foncée, plus il y a d’absents : repère un effet « lundi » ou « vendredi » et les périodes chargées.</p>`+heatLegend();
}

// Dépliage des services et choix du détail (motif / collaborateur).
function bindMonthServiceMatrix(container) {
  const card = container.querySelector('.absence-matrix-card'), table = card?.querySelector('.absence-matrix');
  if (!table) return;
  const open = new Set();
  const sync = () => {
    const kind = table.dataset.detail;
    table.querySelectorAll('.matrix-sub').forEach(row => { row.hidden = row.dataset.kind !== kind || !open.has(row.dataset.parent); });
    table.querySelectorAll('.matrix-toggle').forEach(button => { const expanded = open.has(button.dataset.toggle); button.setAttribute('aria-expanded', String(expanded)); button.closest('tr').classList.toggle('is-open', expanded); });
    table.querySelectorAll('.matrix-count').forEach(count => { count.textContent = kind === 'people' ? count.dataset.countPeople : count.dataset.countReasons; });
    card.querySelectorAll('[data-detail]').forEach(button => { if (button.tagName === 'BUTTON') button.setAttribute('aria-pressed', String(button.dataset.detail === kind)); });
  };
  card.addEventListener('click', event => {
    const toggle = event.target.closest('[data-toggle]'), detail = event.target.closest('button[data-detail]'), expand = event.target.closest('[data-expand]');
    if (toggle) open.has(toggle.dataset.toggle) ? open.delete(toggle.dataset.toggle) : open.add(toggle.dataset.toggle);
    else if (detail) table.dataset.detail = detail.dataset.detail;
    else if (expand) { open.clear(); if (expand.dataset.expand === 'all') table.querySelectorAll('[data-toggle]').forEach(button => open.add(button.dataset.toggle)); }
    else return;
    sync();
  });
  sync();
}

// ---- Petits graphiques réutilisables (style vert sauge) ----
const SAUGE = ['var(--color-data-1)', 'var(--color-data-2)', 'var(--color-data-3)', 'var(--color-data-4)', 'var(--color-data-seq-3)', 'var(--color-data-seq-2)'];
const inkOf = i => i === 5 ? 'var(--color-text-primary)' : 'var(--color-bg-card)';
// Barres horizontales « points sur une ligne » : rows = [{ label, value, text, sub }].
function lollipop(rows, { max = Math.max(...rows.map(r => r.value || 0), 0.01) } = {}) {
  return rows.length ? `<div class="bar-chart lollipop">${rows.map(r => `<div class="bar-row"><span class="bar-label">${escape(r.label)}</span><div class="bar-track"><div class="bar-fill" style="width:${100 * Math.min((r.value || 0) / max, 1)}%"></div></div><span class="bar-val">${escape(r.text)}${r.sub ? ` <small>${escape(r.sub)}</small>` : ''}</span></div>`).join('')}</div>` : '<p class="muted">Aucune donnée disponible.</p>';
}
// Barre 100 % : rows = [{ label, value }].
function stack100(rows, format = value => num(value, 0)) {
  const total = rows.reduce((sum, r) => sum + r.value, 0);
  if (!total) return '<p class="muted">Aucune donnée disponible.</p>';
  return `<div class="stack-bar">${rows.map((r, i) => { const share = 100 * r.value / total; return `<span style="flex:${share} 1 0;background:${SAUGE[i % 6]};color:${inkOf(i % 6)}" title="${escape(r.label)} : ${escape(num(share))}\u202F%">${share > 6 ? escape(num(share)) + ' %' : ''}</span>`; }).join('')}</div><ul class="stack-legend">${rows.map((r, i) => `<li><i style="background:${SAUGE[i % 6]}"></i><span>${escape(r.label)}</span><b>${escape(format(r.value))}</b><small>${escape(num(100 * r.value / total))}\u202F%</small></li>`).join('')}</ul>`;
}
// Colonnes groupées par mois : entrées (vert sauge) et sorties (beige), nombres au-dessus.
function flowColumns(months) {
  if (!months.length) return '<p class="muted">Aucune donnée disponible.</p>';
  const max = Math.max(...months.flatMap(m => [m.entrants, m.leavers]), 1);
  return `<div class="flow-chart" style="--months:${months.length}">${months.map(m => `<div class="flow-col"><div class="flow-bars"><span class="flow-in" style="height:${100 * m.entrants / max}%" title="${escape(m.label)} : ${m.entrants} entrée(s)"><b>${m.entrants || ''}</b></span><span class="flow-out" style="height:${100 * m.leavers / max}%" title="${escape(m.label)} : ${m.leavers} sortie(s)"><b>${m.leavers || ''}</b></span></div><span class="flow-label">${escape(m.short)}</span><span class="flow-net ${m.entrants - m.leavers > 0 ? 'is-up' : m.entrants - m.leavers < 0 ? 'is-down' : ''}">${m.entrants - m.leavers > 0 ? '+' : ''}${m.entrants - m.leavers}</span></div>`).join('')}</div><p class="hc-legend"><span><i class="hc-key-in"></i>Entrées</span><span><i class="hc-key-out"></i>Sorties</span><span>Sous chaque mois : évolution nette</span></p>`;
}
export { flowColumns };
const round1 = value => value == null ? null : Math.round(value * 10) / 10, round2 = value => value == null ? null : Math.round(value * 100) / 100;
// Colonnes simples (un taux par mois), valeur au-dessus.
function rateColumns(rows) {
  if (!rows.length) return '<p class="muted">Aucune donnée disponible.</p>';
  const max = Math.max(...rows.map(r => r.value || 0), 0.01);
  return `<div class="flow-chart" style="--months:${rows.length}">${rows.map(r => `<div class="flow-col"><div class="flow-bars"><span class="flow-in" style="height:${100 * (r.value || 0) / max}%;width:min(60%,26px)" title="${escape(r.label)} : ${escape(percent(r.value))}${r.sub ? ' · ' + escape(r.sub) : ''}"><b>${escape(num(r.value, 1))}</b></span></div><span class="flow-label">${escape(r.label.replace(/ \d{4}$/, ''))}</span></div>`).join('')}</div>`;
}
const monthsOf = (start, end) => {
  const list = [];
  for (let month = start.slice(0, 7); month <= end.slice(0, 7);) {
    const [y, m] = month.split('-').map(Number), last = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
    list.push({ month, start: `${month}-01` < start ? start : `${month}-01`, end: last > end ? end : last });
    month = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
  }
  return list;
};
const exitDay = p => p.date_sortie || p.date_fin_contrat || null;

export function renderTurnover(container, people, start, end, services, reasons = [], scope = 'aucun filtre de périmètre', compare = null) {
  if (!container) return;
  const report = computeTurnover(people, start, end, services, { reasons });
  const before = compare ? computeTurnover(compare.people, compare.start, compare.end, services, { reasons }) : null;
  const d = (key, format, options) => before ? deltaBadge(report[key], before[key], format, options) : '';
  const rate = value => value == null ? '—' : num(value, 2) + ' %';
  // Turnover mensuel par service (mêmes règles, période limitée à chaque mois).
  // Mois enchaînés (début = fin du mois précédent) : chaque entrée et chaque sortie est comptée une seule fois,
  // la somme des mois redonne donc les entrées et sorties de la période.
  const chained = monthsOf(start, end).map((m, i, list) => ({ ...m, start: i ? list[i - 1].end : start }));
  const monthly = chained.slice(-36).map(m => ({ ...m, report: computeTurnover(people, m.start, m.end, services, { reasons }) }));
  // Ancienneté au départ des sortants de la période.
  const byId = new Map(people.map(p => [p.id, p])), years = p => (Date.parse(exitDay(p)) - Date.parse(p.date_embauche)) / (365.25 * 86400000);
  const leavers = report.leaverIds.map(id => byId.get(id)).filter(p => p && p.date_embauche && exitDay(p));
  // La carte « Entrées et sorties par mois » (rendue ailleurs) est conservée et replacée sous le tableau croisé.
  const movement = container.querySelector('.movement-card') || document.querySelector('.movement-card');
  movement?.remove();
  const tenure = [['Moins d’un an', 0, 1], ['1 à 3 ans', 1, 3], ['3 à 5 ans', 3, 5], ['Plus de 5 ans', 5, Infinity]].map(([label, min, max]) => ({ label, count: leavers.filter(p => years(p) >= min && years(p) < max).length }));
  container.innerHTML = `
    <div class="analytics-grid">
      ${tile('Taux de turnover', percent(report.turnover), `((entrées + sorties) / 2) / effectif moyen · ${percent(report.annualized)} sur 12 mois`, d('turnover', rate, { unit: 'pt', digits: 2 }))}
      ${tile('Taux de sortie', percent(report.exitRate), `${report.leavers} sortie(s) dont ${report.resignations} démission(s)`, d('exitRate', rate, { unit: 'pt', digits: 2 }))}
      ${tile('Taux d’entrée', percent(report.entryRate), `${report.entrants} entrée(s)`, d('entryRate', rate, { unit: 'pt', digits: 2 }))}
      ${tile('Départs de moins d’un an', num(report.earlyLeavers, 0), report.leavers ? `${num(report.earlyLeavers / report.leavers * 100)}\u202F% des sorties` : 'Aucune sortie sur la période', d('earlyLeavers', v => num(v, 0), { digits: 0 }))}
      ${tile('Effectif', `${report.initial} → ${report.final}`, `Début → fin de période · moyenne ${num(report.average)}`, d('final', v => num(v, 0), { digits: 0 }))}
    </div>${compareNote(compare)}
    <section class="card chart-card" data-chart="turnover-matrix"><h3>Turnover par direction et par mois</h3>${turnoverMatrix(monthly, report)}</section>
    <div data-slot="movement"></div>
    <div class="bi-demographics">
      <section class="card chart-card" data-chart="turnover-service"><h3>Turnover par direction</h3>${lollipop(report.byService.map(r => ({ label: r.label, value: r.turnover || 0, text: percent(r.turnover), sub: `${r.entrants} e · ${r.leavers} s` })))}</section>
      <section class="card chart-card" data-chart="turnover-contract"><h3>Turnover par type de contrat</h3>${lollipop(report.byContract.map(r => ({ label: r.label, value: r.turnover || 0, text: percent(r.turnover), sub: `${r.entrants} e · ${r.leavers} s` })))}</section>
      <section class="card chart-card" data-chart="turnover-reasons"><h3>Motifs de sortie</h3>${stack100(report.reasons.map(r => ({ label: r.label, value: r.count })))}</section>
      <section class="card chart-card" data-chart="turnover-tenure"><h3>Ancienneté au départ</h3>${lollipop(tenure.map(r => ({ label: r.label, value: r.count, text: `${r.count} départ${r.count > 1 ? 's' : ''}`, sub: report.leavers ? num(100 * r.count / report.leavers) + ' %' : '' })))}<p class="muted small">Ancienneté entre l’embauche et la date de sortie. Les départs de moins d’un an signalent souvent un problème d’intégration ou de recrutement.</p></section>
    </div>
    <p class="muted small">Effectif moyen = (effectif en début + effectif en fin de période) / 2. Le taux sur 12 mois est proportionnel à la durée de la période. Une fin de CDD, de stage ou d’alternance compte comme une sortie à la date de fin de contrat.</p>`;
  if (movement) container.querySelector('[data-slot="movement"]').replaceWith(movement);
  const card = name => container.querySelector(`[data-chart="${name}"]`);
  const rateColumns = [{ label: 'Effectif moyen', type: 'number' }, { label: 'Entrées', type: 'number' }, { label: 'Sorties', type: 'number' }, { label: 'Turnover (%)', type: 'number' }];
  const rateRow = r => [r.label, r.average, r.entrants, r.leavers, r.turnover == null ? null : Math.round(r.turnover * 100) / 100];
  setChartData(card('turnover-service'), { title: 'Turnover par direction', columns: [{ label: 'Direction' }, ...rateColumns], rows: report.byService.map(rateRow) });
  setChartData(card('turnover-contract'), { title: 'Turnover par contrat', columns: [{ label: 'Contrat' }, ...rateColumns], rows: report.byContract.map(rateRow) });
  setChartData(card('turnover-reasons'), { title: 'Motifs de sortie', columns: [{ label: 'Motif' }, { label: 'Sorties', type: 'number' }, { label: 'Part (%)', type: 'number' }], rows: report.reasons.map(r => [r.label, r.count, report.leavers ? Math.round(1000 * r.count / report.leavers) / 10 : null]) });
  setChartData(card('turnover-tenure'), { title: 'Ancienneté au départ', columns: [{ label: 'Ancienneté' }, { label: 'Départs', type: 'number' }], rows: tenure.map(r => [r.label, r.count]) });
  setChartData(card('turnover-matrix'), { title: 'Turnover direction x mois', columns: [{ label: 'Direction' }, ...monthly.flatMap(m => [{ label: `${monthLabel(m.month)} turnover (%)`, type: 'number' }, { label: `${monthLabel(m.month)} entrées`, type: 'number' }, { label: `${monthLabel(m.month)} sorties`, type: 'number' }])],
    rows: report.byService.map(service => [service.label, ...monthly.flatMap(m => { const row = m.report.byService.find(r => r.label === service.label); return [row?.turnover == null ? null : Math.round(row.turnover * 100) / 100, row?.entrants ?? 0, row?.leavers ?? 0]; })]) });
}

// Tableau croisé service × mois du turnover (cases teintées, mois en bas).
function turnoverMatrix(monthly, report) {
  if (!monthly.length || !report.byService.length) return '<p class="muted">Aucune donnée disponible.</p>';
  const cells = report.byService.map(service => monthly.map(m => m.report.byService.find(r => r.label === service.label) || null));
  const max = Math.max(...cells.flat().map(r => r?.turnover || 0), 0.01);
  const cell = r => !r || (!r.entrants && !r.leavers) ? '<td class="is-zero">·</td>' : `<td ${heatAttrs(Math.round(100 * Math.min((r.turnover || 0) / max, 1)))} title="${r.entrants} entrée(s), ${r.leavers} sortie(s), effectif moyen ${escape(num(r.average))}"><b>${escape(percent(r.turnover))}</b><small>${r.entrants} e · ${r.leavers} s</small></td>`;
  return `<div class="table-scroll"><table class="bi-summary-table absence-matrix"><tbody>${report.byService.map((service, i) => `<tr><td>${escape(service.label)}</td>${cells[i].map(cell).join('')}<td class="is-total"><b>${escape(percent(service.turnover))}</b><small>${service.entrants} e · ${service.leavers} s</small></td></tr>`).join('')}</tbody><tfoot><tr><td>Total</td>${monthly.map(m => `<td class="is-total"><b>${escape(percent(m.report.turnover))}</b><small>${m.report.entrants} e · ${m.report.leavers} s</small></td>`).join('')}<td class="is-total"><b>${escape(percent(report.turnover))}</b><small>${report.entrants} e · ${report.leavers} s</small></td></tr><tr class="absence-matrix-axis"><th scope="col">Service</th>${monthly.map(m => `<th scope="col">${escape(monthLabel(m.month))}</th>`).join('')}<th scope="col">Période</th></tr></tfoot></table></div><p class="muted small">Turnover du mois pour chaque service, entrées (e) et sorties (s) en dessous. Plus la case est foncée, plus le taux est élevé.</p>`+heatLegend();
}

let absencesRequest = null, absencesSignature = null;
const signatureOf = data => JSON.stringify(data?.absences || []);
function loadAbsences() {
  absencesRequest ||= fetch('/api/core/absences', { cache: 'no-store' }).then(res => res.ok ? res.json() : Promise.reject(new Error()))
    .then(data => { absencesSignature = signatureOf(data); return data; })
    .catch(() => { absencesRequest = null; return null; });
  return absencesRequest;
}

/**
 * Suivi des absences saisies dans Temps & activités : toutes les 30 s (et au retour sur l'onglet
 * du navigateur), les absences sont relues ; si elles ont changé, onChange redessine le tableau de bord.
 */
let absencesWatch = null;
export function watchAbsences(onChange, interval = 30000) {
  if (absencesWatch) return;
  const check = async () => {
    if (document.hidden || absencesSignature === null) return;
    try {
      const res = await fetch('/api/core/absences', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json(), signature = signatureOf(data);
      if (signature === absencesSignature) return;
      absencesSignature = signature;
      absencesRequest = Promise.resolve(data);
      onChange();
    } catch { /* réseau indisponible : nouvel essai au prochain passage */ }
  };
  absencesWatch = setInterval(check, interval);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
}

export async function renderAbsenteeism(container, people, start, end, services, reasons = [], scope = 'aucun filtre de périmètre', compare = null) {
  if (!container) return;
  const data = await loadAbsences();
  if (!data) { container.innerHTML = '<p class="card bi-empty" role="status">Les absences sont indisponibles. Rechargez la page.</p>'; return; }
  const absences = reasons.length ? data.absences.filter(a => reasons.includes(a.reason)) : data.absences;
  const report = computeAbsenteeism(people, absences, start, end, services);
  const before = compare ? computeAbsenteeism(compare.people, absences, compare.start, compare.end, services) : null;
  const d = (key, format, options) => before ? deltaBadge(report[key], before[key], format, options) : '';
  const rate = value => value == null ? '—' : num(value, 2) + ' %';
  container.innerHTML = `
    ${data.source === 'gta' ? '<p class="positions-notice equality-notice">Absences issues du module Temps et activités (arrêts maladie de l’historique et déclarés dans l’application). Accidents du travail et maladies professionnelles : à venir dans le module.</p>' : data.fictional ? '<p class="positions-notice equality-notice">Démo : absences fictives (maladie, accident du travail, maladie professionnelle, absence injustifiée).</p>' : data.source === 'none' ? '<p class="positions-notice equality-notice">Aucune absence n’est renseignée : le taux d’absentéisme est nul faute de données.</p>' : ''}
    <div class="analytics-grid">
      ${tile('Taux d’absentéisme', percent(report.rate), 'Jours ouvrés d’absence / jours ouvrés théoriques', d('rate', rate, { unit: 'pt', digits: 2 }))}
      ${tile('Jours d’absence', num(report.absent), `Sur ${num(report.expected, 0)} jours théoriques`, d('absent', v => num(v), { unit: 'j' }))}
      ${tile('Arrêts', num(report.stops, 0), `Durée moyenne : ${report.averageLength == null ? '—' : num(report.averageLength) + ' jours ouvrés'}`, d('stops', v => num(v, 0), { digits: 0 }))}
      ${tile('Jours d’absence par salarié', num(report.daysPerEmployee), `Moyenne sur ${report.workforce} salariés présents sur la période`, d('daysPerEmployee', v => num(v), { unit: 'j' }))}
      ${tile('Salariés absents au moins une fois', percent(report.frequency), `${report.people} sur ${report.workforce} salariés présents sur la période`, d('frequency', rate, { unit: 'pt' }))}
      ${tile('Coût estimé', euro(report.cost), 'Salaire brut des jours d’absence, hors charges patronales', d('cost', euro, { unit: '€', digits: 0 }))}
    </div>${compareNote(compare)}
    <section class="card chart-card absence-matrix-card"><h3>Taux d’absentéisme par mois</h3>${rateColumns(report.months.map(m => ({ label: monthLabel(m.month), value: m.rate, sub: `${num(m.absent)} j` })))}
      <details class="matrix-details"><summary>Détail par direction et par mois</summary>${monthServiceMatrix(report)}</details></section>
    <div class="bi-demographics">
      <section class="card chart-card heat-card" data-chart="absence-heat"><h3>Absences par jour de la semaine et par mois</h3>${weekdayHeat(report.weekdays)}</section>
      <section class="card chart-card" data-chart="absence-reasons"><h3>Par motif</h3>${lollipop(report.reasons.map(r => ({ label: r.label, value: r.days, text: `${num(r.days)} j`, sub: `${percent(r.rate)} · ${r.stops} arrêt(s)` })))}</section>
      <section class="card chart-card" data-chart="absence-durations"><h3>Par durée d’arrêt</h3>${lollipop(report.durations.map(r => ({ label: r.label, value: r.stops, text: `${r.stops} arrêt(s)`, sub: `${num(r.days)} j` })))}</section>
      <section class="card chart-card" data-chart="absence-services"><h3>Par direction</h3>${lollipop(report.byService.map(r => ({ label: r.label, value: r.rate || 0, text: percent(r.rate), sub: `${num(r.absent)} j` })))}</section>
      <section class="card chart-card" data-chart="absence-cost"><h3>Coût estimé par direction</h3>${lollipop([...report.byService].sort((a, b) => b.cost - a.cost).map(r => ({ label: r.label, value: r.cost, text: euro(r.cost), sub: report.cost ? `${num(100 * r.cost / report.cost)}\u202F%` : '' })))}<p class="muted small">Salaire brut des jours d’absence, hors charges patronales.</p></section>
    </div>
    <p class="muted small">Jours ouvrés : du lundi au vendredi, hors jours fériés, au prorata de la quotité de travail. Congés payés, RTT, congé maternité et formation ne sont pas comptés comme des absences. Coût estimé : jours d’absence × salaire brut mensuel en équivalent temps plein / 21,67 jours ouvrés, hors charges et indemnités.</p>`;
  bindMonthServiceMatrix(container);
  const card = name => container.querySelector(`[data-chart="${name}"]`);
  setChartData(card('absence-heat'), { title: 'Absences jour x mois', columns: [{ label: 'Jour' }, ...report.weekdays.map(w => ({ label: monthLabel(w.month), type: 'number' }))], rows: WEEKDAYS.map((day, row) => [day, ...report.weekdays.map(w => w.average[row] == null ? null : Math.round(w.average[row] * 10) / 10)]), note: 'Nombre moyen de salariés absents par jour ouvré.' });
  setChartData(card('absence-reasons'), { title: 'Absences par motif', columns: [{ label: 'Motif' }, { label: 'Arrêts', type: 'number' }, { label: 'Jours', type: 'number' }, { label: 'Taux (%)', type: 'number' }], rows: report.reasons.map(r => [r.label, r.stops, round1(r.days), round2(r.rate)]) });
  setChartData(card('absence-durations'), { title: 'Absences par durée', columns: [{ label: 'Durée de l’arrêt' }, { label: 'Arrêts', type: 'number' }, { label: 'Jours sur la période', type: 'number' }], rows: report.durations.map(r => [r.label, r.stops, round1(r.days)]) });
  setChartData(card('absence-services'), { title: 'Absences par direction', columns: [{ label: 'Direction' }, { label: 'Jours théoriques', type: 'number' }, { label: 'Jours d’absence', type: 'number' }, { label: 'Taux (%)', type: 'number' }], rows: report.byService.map(r => [r.label, Math.round(r.expected), round1(r.absent), round2(r.rate)]) });
  setChartData(card('absence-cost'), { title: 'Coût absences par direction', columns: [{ label: 'Direction' }, { label: 'Coût estimé (€)', type: 'number' }, { label: 'Jours d’absence', type: 'number' }], rows: report.byService.map(r => [r.label, Math.round(r.cost), round1(r.absent)]), note: 'Coût estimé : jours d’absence × salaire brut mensuel en équivalent temps plein / 21,67 jours ouvrés, hors charges et indemnités.' });
  setChartData(container.querySelector('.absence-matrix-card'), { title: 'Absentéisme direction x mois', columns: [{ label: 'Direction' }, { label: 'Détail' }, ...report.months.flatMap(m => [{ label: `${monthLabel(m.month)} taux (%)`, type: 'number' }, { label: `${monthLabel(m.month)} jours`, type: 'number' }]), { label: 'Période taux (%)', type: 'number' }, { label: 'Période jours', type: 'number' }],
    rows: [...report.byService.flatMap(service => [[service.label, 'Direction', ...service.months.flatMap(m => [round2(m.rate), round1(m.absent)]), round2(service.rate), round1(service.absent)], ...service.reasons.map(r => [service.label, r.label, ...r.months.flatMap(m => [round2(m.rate), round1(m.absent)]), round2(r.rate), round1(r.absent)]), ...service.people.map(r => [service.label, `${r.label} (Bradford ${r.bradford})`, ...r.months.flatMap(m => [round2(m.rate), round1(m.absent)]), round2(r.rate), round1(r.absent)])]),
      ['Total', 'Entreprise', ...report.months.flatMap(m => [round2(m.rate), round1(m.absent)]), round2(report.rate), round1(report.absent)]] });
}

/** Taux d'absentéisme pour la tuile de la Synthèse (null si les absences sont indisponibles). */
export async function absenteeismSummary(people, start, end, services = {}) {
  const data = await loadAbsences();
  return data ? computeAbsenteeism(people, data.absences, start, end, services) : null;
}
