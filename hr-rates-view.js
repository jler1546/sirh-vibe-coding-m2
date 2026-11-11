import { ABSENCE_REASONS, computeAbsenteeism, computeTurnover } from './hr-rates.js';
import { formatCivilDate } from './adp-rules.js';

const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const locale = () => globalThis.SynapseI18n?.locale || 'fr-FR';
const num = (value, digits = 1) => value == null ? '—' : new Intl.NumberFormat(locale(), { maximumFractionDigits: digits }).format(value);
const percent = value => value == null ? 'Non calculable' : num(value, 2) + ' %';
const tile = (label, value, detail = '') => `<section class="card stat-block"><h3>${escape(label)}</h3><strong>${escape(value)}</strong>${detail ? `<p class="muted small">${escape(detail)}</p>` : ''}</section>`;
const table = (headers, rows) => rows.length ? `<div class="table-scroll"><table class="bi-summary-table hr-rate-table"><thead><tr>${headers.map(h => `<th>${escape(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${escape(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : '<p class="muted">Aucune donnée sur la période.</p>';
const monthLabel = month => new Intl.DateTimeFormat(locale(), { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(month + '-15T12:00:00Z'));

export function renderTurnover(container, people, start, end, services, reasons = []) {
  if (!container) return;
  const report = computeTurnover(people, start, end, services, { reasons });
  container.innerHTML = `
    <p class="muted small">Période du ${escape(formatCivilDate(start))} au ${escape(formatCivilDate(end))} (${report.days} jours) · filtres Service, Contrat, Classification, Établissement et Sexe appliqués · ${reasons.length ? 'motifs de départ : ' + escape(reasons.join(', ')) + ' (les entrées restent toutes comptées)' : 'tous les motifs de départ'} · prestataires exclus.</p>
    <div class="analytics-grid">
      ${tile('Taux de turnover', percent(report.turnover), '((entrées + sorties) / 2) / effectif en début de période')}
      ${tile('Taux de sortie', percent(report.exitRate), `${report.leavers} sortie(s) dont ${report.resignations} démission(s)`)}
      ${tile('Taux d’entrée', percent(report.entryRate), `${report.entrants} entrée(s)`)}
      ${tile('Effectif', `${report.initial} → ${report.final}`, `Début → fin de période · moyenne ${num(report.average)}`)}
    </div>
    <div class="bi-demographics">
      <section class="card chart-card"><h3>Turnover par service</h3>${table(['Service', 'Effectif début', 'Entrées', 'Sorties', 'Turnover'], report.byService.map(r => [r.label, r.initial, r.entrants, r.leavers, percent(r.turnover)]))}</section>
      <section class="card chart-card"><h3>Turnover par type de contrat</h3>${table(['Contrat', 'Effectif début', 'Entrées', 'Sorties', 'Turnover'], report.byContract.map(r => [r.label, r.initial, r.entrants, r.leavers, percent(r.turnover)]))}</section>
      <section class="card chart-card"><h3>Motifs de sortie</h3>${table(['Motif', 'Sorties', 'Part'], report.reasons.map(r => [r.label, r.count, num(r.count / report.leavers * 100) + ' %']))}</section>
    </div>
    <p class="muted small">Une fin de CDD, de stage ou d’alternance compte comme une sortie à la date de fin de contrat. Ajustez le début de période dans les filtres pour calculer un turnover annuel (12 mois).</p>`;
}

let absencesRequest = null;
function loadAbsences() {
  absencesRequest ||= fetch('/api/core/absences').then(res => res.ok ? res.json() : Promise.reject(new Error())).catch(() => { absencesRequest = null; return null; });
  return absencesRequest;
}

export async function renderAbsenteeism(container, people, start, end, services, reasons = []) {
  if (!container) return;
  const data = await loadAbsences();
  if (!data) { container.innerHTML = '<p class="card bi-empty" role="status">Les absences sont indisponibles. Rechargez la page.</p>'; return; }
  const absences = reasons.length ? data.absences.filter(a => reasons.includes(a.reason)) : data.absences;
  const report = computeAbsenteeism(people, absences, start, end, services);
  container.innerHTML = `
    ${data.fictional ? '<p class="positions-notice equality-notice">Démo : absences fictives (maladie, accident du travail, maladie professionnelle, absence injustifiée).</p>' : data.source === 'none' ? '<p class="positions-notice equality-notice">Aucune absence n’est renseignée : le taux d’absentéisme est nul faute de données.</p>' : ''}
    <p class="muted small">Période du ${escape(formatCivilDate(start))} au ${escape(formatCivilDate(end))} · filtres Service, Contrat, Classification, Établissement et Sexe appliqués · ${reasons.length ? 'types : ' + escape(reasons.map(r => ABSENCE_REASONS[r] || r).join(', ')) : 'tous les types d’absence'} · prestataires exclus.</p>
    <div class="analytics-grid">
      ${tile('Taux d’absentéisme', percent(report.rate), 'Jours ouvrés d’absence / jours ouvrés théoriques')}
      ${tile('Jours d’absence', num(report.absent), `Sur ${num(report.expected, 0)} jours théoriques`)}
      ${tile('Arrêts', num(report.stops, 0), `Durée moyenne : ${report.averageLength == null ? '—' : num(report.averageLength) + ' jours ouvrés'}`)}
      ${tile('Salariés absents au moins une fois', percent(report.frequency), `${report.people} sur ${report.workforce} salariés`)}
    </div>
    <div class="bi-demographics">
      <section class="card chart-card"><h3>Par motif</h3>${table(['Motif', 'Arrêts', 'Jours', 'Taux'], report.reasons.map(r => [r.label, r.stops, num(r.days), percent(r.rate)]))}</section>
      <section class="card chart-card"><h3>Par durée d’arrêt</h3>${table(['Durée', 'Arrêts', 'Jours sur la période'], report.durations.map(r => [r.label, r.stops, num(r.days)]))}</section>
      <section class="card chart-card"><h3>Par service</h3>${table(['Service', 'Jours théoriques', 'Jours d’absence', 'Taux'], report.byService.map(r => [r.label, num(r.expected, 0), num(r.absent), percent(r.rate)]))}</section>
      <section class="card chart-card"><h3>Par mois</h3>${table(['Mois', 'Jours d’absence', 'Taux'], report.months.map(r => [monthLabel(r.month), num(r.absent), percent(r.rate)]))}</section>
    </div>
    <p class="muted small">Jours ouvrés : du lundi au vendredi, hors jours fériés, au prorata de la quotité de travail. Congés payés, RTT, congé maternité et formation ne sont pas comptés comme des absences.</p>`;
}
