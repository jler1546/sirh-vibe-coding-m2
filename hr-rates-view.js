import { ABSENCE_REASONS, computeAbsenteeism, computeTurnover } from './hr-rates.js';
import { formatCivilDate } from './adp-rules.js';

const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const locale = () => globalThis.SynapseI18n?.locale || 'fr-FR';
const num = (value, digits = 1) => value == null ? '—' : new Intl.NumberFormat(locale(), { maximumFractionDigits: digits }).format(value);
const euro = value => value == null ? '—' : new Intl.NumberFormat(locale(), { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(value);
const percent = value => value == null ? 'Non calculable' : num(value, 2) + ' %';
const tile = (label, value, detail = '') => `<section class="card stat-block"><h3>${escape(label)}</h3><strong>${escape(value)}</strong>${detail ? `<p class="muted small">${escape(detail)}</p>` : ''}</section>`;
const table = (headers, rows) => rows.length ? `<div class="table-scroll"><table class="bi-summary-table hr-rate-table"><thead><tr>${headers.map(h => `<th>${escape(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${escape(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : '<p class="muted">Aucune donnée sur la période.</p>';
const monthLabel = month => new Intl.DateTimeFormat(locale(), { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(month + '-15T12:00:00Z'));

// Tableau croisé mois × service : taux d'absentéisme (jours d'absence en dessous), teinte selon l'intensité.
function monthServiceMatrix(report) {
  const services = report.byService.map(r => r.label);
  if (!report.months.length || !services.length) return '<p class="muted">Aucune donnée disponible.</p>';
  const max = Math.max(...report.months.flatMap(m => m.services.map(s => s.rate || 0)), 0.01);
  const cell = value => value?.rate == null ? '<td class="is-empty">—</td>'
    : `<td style="--level:${Math.round(100 * Math.min(value.rate / max, 1))}%" title="${escape(num(value.absent))} jour(s) d’absence sur ${escape(num(value.expected, 0))} jours théoriques"><b>${escape(percent(value.rate))}</b><small>${escape(num(value.absent))} j</small></td>`;
  const total = Object.fromEntries(report.byService.map(r => [r.label, r]));
  return `<div class="table-scroll"><table class="bi-summary-table absence-matrix"><thead><tr><th>Mois</th>${services.map(label => `<th>${escape(label)}</th>`).join('')}<th>Total</th></tr></thead><tbody>${report.months.map(m => {
    const byLabel = Object.fromEntries(m.services.map(s => [s.label, s]));
    return `<tr><td>${escape(monthLabel(m.month))}</td>${services.map(label => cell(byLabel[label])).join('')}<td class="is-total"><b>${escape(percent(m.rate))}</b><small>${escape(num(m.absent))} j</small></td></tr>`;
  }).join('')}</tbody><tfoot><tr><td>Période</td>${services.map(label => `<td class="is-total"><b>${escape(percent(total[label].rate))}</b><small>${escape(num(total[label].absent))} j</small></td>`).join('')}<td class="is-total"><b>${escape(percent(report.rate))}</b><small>${escape(num(report.absent))} j</small></td></tr></tfoot></table></div><p class="muted small">Taux d’absentéisme du mois pour chaque service, jours d’absence en dessous. Plus la case est foncée, plus le taux est élevé.</p>`;
}

export function renderTurnover(container, people, start, end, services, reasons = [], scope = 'aucun filtre de périmètre') {
  if (!container) return;
  const report = computeTurnover(people, start, end, services, { reasons });
  container.innerHTML = `
    <div class="analytics-grid">
      ${tile('Taux de turnover', percent(report.turnover), `((entrées + sorties) / 2) / effectif moyen · ${percent(report.annualized)} sur 12 mois`)}
      ${tile('Taux de sortie', percent(report.exitRate), `${report.leavers} sortie(s) dont ${report.resignations} démission(s)`)}
      ${tile('Taux d’entrée', percent(report.entryRate), `${report.entrants} entrée(s)`)}
      ${tile('Départs de moins d’un an', num(report.earlyLeavers, 0), report.leavers ? `${num(report.earlyLeavers / report.leavers * 100)} % des sorties` : 'Aucune sortie sur la période')}
      ${tile('Effectif', `${report.initial} → ${report.final}`, `Début → fin de période · moyenne ${num(report.average)}`)}
    </div>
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

export async function renderAbsenteeism(container, people, start, end, services, reasons = [], scope = 'aucun filtre de périmètre') {
  if (!container) return;
  const data = await loadAbsences();
  if (!data) { container.innerHTML = '<p class="card bi-empty" role="status">Les absences sont indisponibles. Rechargez la page.</p>'; return; }
  const absences = reasons.length ? data.absences.filter(a => reasons.includes(a.reason)) : data.absences;
  const report = computeAbsenteeism(people, absences, start, end, services);
  container.innerHTML = `
    ${data.fictional ? '<p class="positions-notice equality-notice">Démo : absences fictives (maladie, accident du travail, maladie professionnelle, absence injustifiée).</p>' : data.source === 'none' ? '<p class="positions-notice equality-notice">Aucune absence n’est renseignée : le taux d’absentéisme est nul faute de données.</p>' : ''}
    <div class="analytics-grid">
      ${tile('Taux d’absentéisme', percent(report.rate), 'Jours ouvrés d’absence / jours ouvrés théoriques')}
      ${tile('Jours d’absence', num(report.absent), `Sur ${num(report.expected, 0)} jours théoriques`)}
      ${tile('Arrêts', num(report.stops, 0), `Durée moyenne : ${report.averageLength == null ? '—' : num(report.averageLength) + ' jours ouvrés'}`)}
      ${tile('Jours d’absence par salarié', num(report.daysPerEmployee), `Moyenne sur ${report.workforce} salariés présents sur la période`)}
      ${tile('Salariés absents au moins une fois', percent(report.frequency), `${report.people} sur ${report.workforce} salariés présents sur la période`)}
      ${tile('Coût estimé', euro(report.cost), 'Salaire brut des jours d’absence, hors charges patronales')}
    </div>
    <div class="bi-demographics">
      <section class="card chart-card"><h3>Par motif</h3>${table(['Motif', 'Arrêts', 'Jours', 'Taux'], report.reasons.map(r => [r.label, r.stops, num(r.days), percent(r.rate)]))}</section>
      <section class="card chart-card"><h3>Par durée d’arrêt</h3>${table(['Durée de l’arrêt (jours ouvrés)', 'Arrêts', 'Jours d’absence sur la période'], report.durations.map(r => [r.label.replace(' jours', ''), r.stops, num(r.days)]))}</section>
      <section class="card chart-card"><h3>Par service</h3>${table(['Service', 'Jours théoriques', 'Jours d’absence', 'Taux'], report.byService.map(r => [r.label, num(r.expected, 0), num(r.absent), percent(r.rate)]))}</section>
      <section class="card chart-card"><h3>Par mois</h3>${table(['Mois', 'Jours d’absence', 'Taux'], report.months.map(r => [monthLabel(r.month), num(r.absent), percent(r.rate)]))}</section>
      <section class="card chart-card absence-matrix-card"><h3>Par mois et par service</h3>${monthServiceMatrix(report)}</section>
    </div>
    <p class="muted small">Jours ouvrés : du lundi au vendredi, hors jours fériés, au prorata de la quotité de travail. Congés payés, RTT, congé maternité et formation ne sont pas comptés comme des absences. Coût estimé : jours d’absence × salaire brut mensuel en équivalent temps plein / 21,67 jours ouvrés, hors charges et indemnités.</p>`;
}

/** Taux d'absentéisme pour la tuile de la Synthèse (null si les absences sont indisponibles). */
export async function absenteeismSummary(people, start, end) {
  const data = await loadAbsences();
  return data ? computeAbsenteeism(people, data.absences, start, end) : null;
}
