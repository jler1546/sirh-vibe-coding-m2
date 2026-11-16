import { ABSENCE_REASONS, computeAbsenteeism, computeTurnover } from './hr-rates.js';
import { formatCivilDate } from './adp-rules.js';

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
    : `<td style="--level:${Math.round(100 * Math.min((item.rate || 0) / scale, 1))}%"${title ? ` title="${escape(title)}"` : ''}>${value(item.rate, item.absent)}</td>`;
  // Détail : teinte calculée sur l'échelle propre au détail du service (un collaborateur peut atteindre 100 %).
  const subRows = (service, index, kind, rows) => { const scale = Math.max(...rows.flatMap(row => row.months.map(m => m.rate || 0)), 0.01); return rows.map(row => `<tr class="matrix-sub" data-parent="${index}" data-kind="${kind}" hidden><td><span class="matrix-sub-label">${escape(row.label)}</span>${kind === 'people' ? `<small class="matrix-sub-note">${row.stops} arrêt(s)</small>` : ''}</td>${row.months.map(m => m.absent ? cell(m, '', scale) : '<td class="is-zero">·</td>').join('')}<td class="is-total">${value(row.rate, row.absent)}</td></tr>`).join('')
    || `<tr class="matrix-sub" data-parent="${index}" data-kind="${kind}" hidden><td colspan="${report.months.length + 2}" class="matrix-sub-empty">Aucune absence sur la période.</td></tr>`; };
  const body = services.map((service, index) => `<tr class="matrix-service" data-service="${index}"><td><button type="button" class="matrix-toggle" aria-expanded="false" data-toggle="${index}"><span class="matrix-chevron" aria-hidden="true"></span>${escape(service.label)}</button><small class="matrix-count" data-count-reasons="${service.reasons.length} motif(s)" data-count-people="${service.people.length} absent(s)">${service.reasons.length} motif(s)</small></td>${service.months.map(m => cell(m, `${num(m.absent)} jour(s) d’absence sur ${num(m.expected, 0)} jours théoriques`)).join('')}<td class="is-total">${value(service.rate, service.absent)}</td></tr>${subRows(service, index, 'reasons', service.reasons)}${subRows(service, index, 'people', service.people)}`).join('');
  return `<div class="matrix-toolbar"><div class="matrix-segment" role="group" aria-label="Détail des services"><span>Détail :</span><button type="button" data-detail="reasons" aria-pressed="true">Par motif</button><button type="button" data-detail="people" aria-pressed="false">Par collaborateur</button></div><div class="matrix-actions"><button type="button" data-expand="all">Tout développer</button><button type="button" data-expand="none">Tout réduire</button></div></div><div class="table-scroll"><table class="bi-summary-table absence-matrix" data-detail="reasons"><tbody>${body}</tbody><tfoot><tr><td>Total</td>${report.months.map(m => `<td class="is-total">${value(m.rate, m.absent)}</td>`).join('')}<td class="is-total">${value(report.rate, report.absent)}</td></tr><tr class="absence-matrix-axis"><th scope="col">Service</th>${report.months.map(m => `<th scope="col">${escape(monthLabel(m.month))}</th>`).join('')}<th scope="col">Période</th></tr></tfoot></table></div><p class="muted small">Taux d’absentéisme de chaque service par mois, jours d’absence en dessous. Plus la case est foncée, plus le taux est élevé. Cliquez sur un service pour afficher son détail.</p>`;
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

export function renderTurnover(container, people, start, end, services, reasons = [], scope = 'aucun filtre de périmètre', compare = null) {
  if (!container) return;
  const report = computeTurnover(people, start, end, services, { reasons });
  const before = compare ? computeTurnover(compare.people, compare.start, compare.end, services, { reasons }) : null;
  const d = (key, format, options) => before ? deltaBadge(report[key], before[key], format, options) : '';
  const rate = value => value == null ? '—' : num(value, 2) + ' %';
  container.innerHTML = `
    <div class="analytics-grid">
      ${tile('Taux de turnover', percent(report.turnover), `((entrées + sorties) / 2) / effectif moyen · ${percent(report.annualized)} sur 12 mois`, d('turnover', rate, { unit: 'pt', digits: 2 }))}
      ${tile('Taux de sortie', percent(report.exitRate), `${report.leavers} sortie(s) dont ${report.resignations} démission(s)`, d('exitRate', rate, { unit: 'pt', digits: 2 }))}
      ${tile('Taux d’entrée', percent(report.entryRate), `${report.entrants} entrée(s)`, d('entryRate', rate, { unit: 'pt', digits: 2 }))}
      ${tile('Départs de moins d’un an', num(report.earlyLeavers, 0), report.leavers ? `${num(report.earlyLeavers / report.leavers * 100)} % des sorties` : 'Aucune sortie sur la période', d('earlyLeavers', v => num(v, 0), { digits: 0 }))}
      ${tile('Effectif', `${report.initial} → ${report.final}`, `Début → fin de période · moyenne ${num(report.average)}`, d('final', v => num(v, 0), { digits: 0 }))}
    </div>${compareNote(compare)}
    <div class="bi-demographics">
      <section class="card chart-card"><h3>Turnover par service</h3>${table(['Service', 'Effectif moyen', 'Entrées', 'Sorties', 'Turnover'], report.byService.map(r => [r.label, num(r.average), r.entrants, r.leavers, percent(r.turnover)]))}</section>
      <section class="card chart-card"><h3>Turnover par type de contrat</h3>${table(['Contrat', 'Effectif moyen', 'Entrées', 'Sorties', 'Turnover'], report.byContract.map(r => [r.label, num(r.average), r.entrants, r.leavers, percent(r.turnover)]))}</section>
      <section class="card chart-card"><h3>Motifs de sortie</h3>${table(['Motif', 'Sorties', 'Part'], report.reasons.map(r => [r.label, r.count, num(r.count / report.leavers * 100) + ' %']))}</section>
    </div>
    <p class="muted small">Effectif moyen = (effectif en début + effectif en fin de période) / 2. Le taux sur 12 mois est proportionnel à la durée de la période. Une fin de CDD, de stage ou d’alternance compte comme une sortie à la date de fin de contrat.</p>`;
}

let absencesRequest = null;
function loadAbsences() {
  absencesRequest ||= fetch('/api/core/absences').then(res => res.ok ? res.json() : Promise.reject(new Error())).catch(() => { absencesRequest = null; return null; });
  return absencesRequest;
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
    ${data.fictional ? '<p class="positions-notice equality-notice">Démo : absences fictives (maladie, accident du travail, maladie professionnelle, absence injustifiée).</p>' : data.source === 'none' ? '<p class="positions-notice equality-notice">Aucune absence n’est renseignée : le taux d’absentéisme est nul faute de données.</p>' : ''}
    <div class="analytics-grid">
      ${tile('Taux d’absentéisme', percent(report.rate), 'Jours ouvrés d’absence / jours ouvrés théoriques', d('rate', rate, { unit: 'pt', digits: 2 }))}
      ${tile('Jours d’absence', num(report.absent), `Sur ${num(report.expected, 0)} jours théoriques`, d('absent', v => num(v), { unit: 'j' }))}
      ${tile('Arrêts', num(report.stops, 0), `Durée moyenne : ${report.averageLength == null ? '—' : num(report.averageLength) + ' jours ouvrés'}`, d('stops', v => num(v, 0), { digits: 0 }))}
      ${tile('Jours d’absence par salarié', num(report.daysPerEmployee), `Moyenne sur ${report.workforce} salariés présents sur la période`, d('daysPerEmployee', v => num(v), { unit: 'j' }))}
      ${tile('Salariés absents au moins une fois', percent(report.frequency), `${report.people} sur ${report.workforce} salariés présents sur la période`, d('frequency', rate, { unit: 'pt' }))}
      ${tile('Coût estimé', euro(report.cost), 'Salaire brut des jours d’absence, hors charges patronales', d('cost', euro, { unit: '€', digits: 0 }))}
    </div>${compareNote(compare)}
    <section class="card chart-card absence-matrix-card"><h3>Par service et par mois</h3>${monthServiceMatrix(report)}</section>
    <div class="bi-demographics">
      <section class="card chart-card"><h3>Par motif</h3>${table(['Motif', 'Arrêts', 'Jours', 'Taux'], report.reasons.map(r => [r.label, r.stops, num(r.days), percent(r.rate)]))}</section>
      <section class="card chart-card"><h3>Par durée d’arrêt</h3>${table(['Durée de l’arrêt (jours ouvrés)', 'Arrêts', 'Jours d’absence sur la période'], report.durations.map(r => [r.label.replace(' jours', ''), r.stops, num(r.days)]))}</section>
      <section class="card chart-card"><h3>Par service</h3>${table(['Service', 'Jours théoriques', 'Jours d’absence', 'Taux'], report.byService.map(r => [r.label, num(r.expected, 0), num(r.absent), percent(r.rate)]))}</section>
      <section class="card chart-card"><h3>Par mois</h3>${table(['Mois', 'Jours d’absence', 'Taux'], report.months.map(r => [monthLabel(r.month), num(r.absent), percent(r.rate)]))}</section>
    </div>
    <p class="muted small">Jours ouvrés : du lundi au vendredi, hors jours fériés, au prorata de la quotité de travail. Congés payés, RTT, congé maternité et formation ne sont pas comptés comme des absences. Coût estimé : jours d’absence × salaire brut mensuel en équivalent temps plein / 21,67 jours ouvrés, hors charges et indemnités.</p>`;
  bindMonthServiceMatrix(container);
}

/** Taux d'absentéisme pour la tuile de la Synthèse (null si les absences sont indisponibles). */
export async function absenteeismSummary(people, start, end, services = {}) {
  const data = await loadAbsences();
  return data ? computeAbsenteeism(people, data.absences, start, end, services) : null;
}
