import { computeEqualityIndex } from './equality-index.js';
import { formatCivilDate } from './adp-rules.js';

const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const locale = () => globalThis.SynapseI18n?.locale || 'fr-FR';
const num = (value, digits = 1) => value == null ? '—' : new Intl.NumberFormat(locale(), { maximumFractionDigits: digits }).format(value);
const euro = value => value == null ? '—' : new Intl.NumberFormat(locale(), { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(value);
const SCALE = { pay: [40, 40], raises: [35, 20], promotions: [null, 15], maternity: [15, 15], top10: [10, 10] };

let eventsRequest = null;
function loadEvents() {
  eventsRequest ||= fetch('/api/core/equality-events').then(res => res.ok ? res.json() : Promise.reject(new Error())).catch(() => { eventsRequest = null; return null; });
  return eventsRequest;
}

function result(indicator) {
  if (indicator.applicable === false) return 'Non applicable';
  if (!indicator.calculable) return 'Non calculable';
  switch (indicator.key) {
    case 'pay': return indicator.gap ? `${num(indicator.gap)}\u202F% en faveur des ${indicator.favours}` : 'Aucun écart significatif';
    case 'raises': case 'promotions': return `${num(indicator.gap)} point${indicator.gap > 1 ? 's' : ''} d’écart${indicator.gapPeople != null ? ` · ${num(indicator.gapPeople)} salarié(s)` : ''}${indicator.catchUp ? ' · rattrapage' : ''}`;
    case 'maternity': return `${indicator.raised} / ${indicator.returns} salariée(s) augmentée(s)`;
    case 'top10': return `${indicator.women} femme(s) · ${indicator.men} homme(s)`;
  }
  return '—';
}

function details(indicator, report) {
  if (indicator.applicable === false || !indicator.calculable && !indicator.rows) return `<p class="muted small">${escape(indicator.reason || '')}</p>`;
  const reason = indicator.calculable ? '' : `<p class="muted small">${escape(indicator.reason)}</p>`;
  if (indicator.key === 'pay') {
    return `${reason}<p class="muted small">Rémunération annuelle brute équivalent temps plein, par CSP et tranche d’âge. Groupe pris en compte avec au moins 3 femmes et 3 hommes. Seuil de pertinence : 2 % pour les cadres, 5 % pour les autres CSP. Groupes valides : ${num(indicator.coverage * 100, 0)}\u202F% de l’effectif.${indicator.missing ? ` ${indicator.missing} salarié(s) sans CSP, âge, salaire ou quotité exploitable.` : ''}</p>
      <div class="table-scroll"><table class="bi-summary-table"><thead><tr><th>CSP</th><th>Tranche d’âge</th><th>Femmes</th><th>Hommes</th><th>Moyenne femmes</th><th>Moyenne hommes</th><th>Écart</th><th>Après seuil</th></tr></thead><tbody>${indicator.rows.map(r => `<tr${r.valid ? '' : ' class="equality-invalid"'}><td>${escape(r.csp)}</td><td>${escape(r.age)}</td><td>${r.women}</td><td>${r.men}</td><td>${r.valid ? euro(r.meanWomen) : '—'}</td><td>${r.valid ? euro(r.meanMen) : '—'}</td><td>${r.valid ? num(r.gap) + ' %' : 'Groupe non pris en compte'}</td><td>${r.valid ? num(r.adjusted) + ' %' : '—'}</td></tr>`).join('')}</tbody></table></div>`;
  }
  if ((indicator.key === 'raises' || indicator.key === 'promotions') && indicator.rows) {
    return `${reason}<p class="muted small">Taux de salariés ${indicator.key === 'raises' ? 'augmentés' : 'promus'} par CSP. Catégorie prise en compte avec au moins 10 femmes et 10 hommes.</p>
      <div class="table-scroll"><table class="bi-summary-table"><thead><tr><th>CSP</th><th>Femmes</th><th>Hommes</th><th>Taux femmes</th><th>Taux hommes</th></tr></thead><tbody>${indicator.rows.map(r => `<tr${r.valid ? '' : ' class="equality-invalid"'}><td>${escape(r.csp)}</td><td>${r.women}</td><td>${r.men}</td><td>${num(r.rateWomen)}\u202F%</td><td>${num(r.rateMen)}\u202F%</td></tr>`).join('')}</tbody></table></div>`;
  }
  if (indicator.key === 'raises') {
    return `${reason}${indicator.calculable ? `<p class="muted small">${num(indicator.rateWomen)}\u202F% des femmes et ${num(indicator.rateMen)}\u202F% des hommes ont été augmentés ou promus sur la période. Le résultat le plus favorable entre l’écart en points et l’écart en nombre de salariés est retenu.${indicator.catchUp ? ' L’écart bénéficie à la population la moins bien rémunérée : la note maximale est attribuée.' : ''}</p>` : ''}`;
  }
  if (indicator.key === 'maternity') {
    return `${reason}${indicator.calculable ? `<p class="muted small">15 points uniquement si toutes les salariées revenues de congé maternité sur la période ont été augmentées à leur retour.${indicator.missingIds.length ? ` ${indicator.missingIds.length} salariée(s) non augmentée(s).` : ''}</p>` : ''}`;
  }
  if (indicator.key === 'top10') return `${reason}${indicator.calculable ? '<p class="muted small">10 points avec au moins 4 personnes du sexe sous-représenté parmi les 10 plus hautes rémunérations, 5 points avec 2 ou 3, 0 sinon.</p>' : ''}`;
  return reason;
}

export async function renderEqualityIndex(container, people, { year, contracts = [], today }) {
  if (!container) return;
  const start = `${year}-01-01`, yearEnd = `${year}-12-31`, date = yearEnd < today ? yearEnd : today;
  const scope = contracts.length ? people.filter(p => contracts.includes(p.type_contrat)) : people;
  const data = await loadEvents();
  if (!data) { container.innerHTML = '<p class="card bi-empty" role="status">L’historique des augmentations, promotions et retours de congé maternité est indisponible. Rechargez la page.</p>'; return; }
  const report = computeEqualityIndex(scope, data.events, date, start);
  const shown = report.indicators.filter(indicator => indicator.applicable !== false);
  const column = report.bracket === 'large' ? 1 : 0;
  const level = !report.calculable ? 'neutral' : report.score < 75 ? 'danger' : report.score < 85 ? 'warning' : 'success';
  const message = !report.calculable ? `Index non calculable : les indicateurs calculables totalisent ${report.maxPoints} points (75 minimum).`
    : report.score < 75 ? 'Moins de 75 points : mesures de correction obligatoires.' : report.score < 85 ? 'Moins de 85 points : objectifs de progression à fixer et publier.' : 'Au moins 85 points.';
  const excluded = report.excluded;
  container.innerHTML = `
    ${data.fictional ? '<p class="positions-notice equality-notice">Démo : sexe et historique d’augmentations, de promotions et de retours de congé maternité fictifs.</p>' : data.source === 'none' ? '<p class="positions-notice equality-notice">Aucun historique d’augmentations, de promotions ni de retours de congé maternité n’est renseigné : les indicateurs correspondants sont non calculables.</p>' : ''}
    <div class="equality-header">
      <section class="card equality-score is-${level}"><h3>Index égalité professionnelle ${year}${date < yearEnd ? ' (provisoire)' : ''}</h3><strong>${report.calculable ? `${report.score}<small> / 100</small>` : 'Non calculable'}</strong><p>${escape(message)}</p></section>
      <section class="card equality-context"><dl>
        <div><dt>Période de référence</dt><dd>${escape(formatCivilDate(report.period.start))} → ${escape(formatCivilDate(report.period.end))}</dd></div>
        <div><dt>Effectif retenu</dt><dd>${report.size} salariés · ${report.women} femmes · ${report.men} hommes</dd></div>
        <div><dt>Barème appliqué</dt><dd>${report.bracket === 'large' ? '250 salariés et plus' : '50 à 249 salariés'}${report.size < 50 ? ' (moins de 50 salariés : publication non obligatoire)' : ''}</dd></div>
        <div><dt>Exclus du calcul</dt><dd>${excluded.contract} stagiaires, alternants ou prestataires · ${excluded.presence} présents moins de 6 mois sur la période${excluded.sex ? ` · ${excluded.sex} sexe non renseigné` : ''}</dd></div>
      </dl></section>
    </div>
    <section class="card chart-card"><h3>Indicateurs et pondération</h3>
      <div class="table-scroll"><table class="bi-summary-table equality-table"><thead><tr><th>Indicateur</th><th>Résultat</th><th>Points obtenus</th><th${column === 0 ? ' class="is-current"' : ''}>50-249 salariés</th><th${column === 1 ? ' class="is-current"' : ''}>250+ salariés</th></tr></thead><tbody>
      ${shown.map(indicator => `<tr><td>${escape(indicator.label)}</td><td>${escape(result(indicator))}</td><td><strong>${indicator.applicable === false ? '—' : indicator.calculable ? indicator.points : 'NC'}</strong></td>${SCALE[indicator.key].map((points, i) => `<td${i === column ? ' class="is-current"' : ''}>${points ?? 'Non applicable'}</td>`).join('')}</tr>`).join('')}
      <tr class="equality-total"><td>Total</td><td>${report.calculable ? `${report.obtained} / ${report.maxPoints} points calculables` : 'Non calculable'}</td><td><strong>${report.calculable ? report.score : 'NC'}</strong></td><td${column === 0 ? ' class="is-current"' : ''}>100</td><td${column === 1 ? ' class="is-current"' : ''}>100</td></tr>
      </tbody></table></div>
      ${report.indicators.some(i => i.applicable === false) ? '<p class="muted small">Écart de taux de promotions : non applicable aux entreprises de 50 à 249 salariés, les promotions sont incluses dans l’écart de taux d’augmentations.</p>' : ''}
      <p class="muted small">NC : non calculable. Quand un indicateur est non calculable, la note est ramenée sur 100 à partir des points calculables, à condition qu’ils atteignent 75. Calcul sur l’année civile ${year}${date < yearEnd ? ` arrêtée au ${escape(formatCivilDate(date))} (année en cours : résultat provisoire, l’index légal porte sur l’année civile complète)` : ''}, ${contracts.length ? `contrats : ${escape(contracts.join(', '))}` : 'tous contrats'}.</p>
    </section>
    ${shown.map(indicator => `<details class="card equality-detail"><summary><span>${escape(indicator.label)}</span><span class="muted">${escape(result(indicator))}</span></summary>${details(indicator, report)}</details>`).join('')}`;
}

/** Index de l'année civile, tous contrats, pour la tuile de la Synthèse (null si l'historique est indisponible). */
// Historique de l'index sur plusieurs années : courbe avec les seuils légaux (75 et 85 points).
export async function renderEqualityHistory(container, people, { years, contracts = [], today, selected }) {
  if (!container) return;
  const scope = contracts.length ? people.filter(p => contracts.includes(p.type_contrat)) : people;
  const rows = await Promise.all(years.map(async year => ({ year, report: await equalitySummary(scope, { year, today }) })));
  const points = rows.filter(r => r.report?.calculable);
  if (!points.length) { container.innerHTML = '<p class="muted">Index non calculable sur les années disponibles.</p>'; return; }
  const low = Math.min(70, ...points.map(r => r.report.score)) - 2, y = score => 100 - 100 * (score - low) / (100 - low), x = i => years.length === 1 ? 50 : 6 + 88 * i / (years.length - 1);
  const line = rows.map((r, i) => r.report?.calculable ? `${x(i)},${y(r.report.score)}` : null).filter(Boolean).join(' ');
  container.innerHTML = `<div class="eq-history"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><line x1="0" x2="100" y1="${y(85)}" y2="${y(85)}" class="eq-threshold"/><line x1="0" x2="100" y1="${y(75)}" y2="${y(75)}" class="eq-threshold is-low"/><polyline points="${line}" vector-effect="non-scaling-stroke"/></svg>
    <span class="eq-threshold-label" style="top:${y(85)}%">85 : seuil d’objectifs de progression</span><span class="eq-threshold-label is-low" style="top:${y(75)}%">75 : seuil de mesures correctives</span>
    ${rows.map((r, i) => r.report?.calculable ? `<span class="eq-point${String(r.year) === String(selected) ? ' is-selected' : ''}" style="left:${x(i)}%;top:${y(r.report.score)}%"><b>${r.report.score}</b></span>` : `<span class="eq-point is-missing" style="left:${x(i)}%;top:100%"><b>NC</b></span>`).join('')}</div>
    <div class="eq-years">${rows.map((r, i) => `<span style="left:${x(i)}%">${r.year}</span>`).join('')}</div>
    <p class="muted small">Index calculé pour chaque année civile avec les mêmes contrats. NC : non calculable. L’année affichée dans le détail ci-dessous est mise en avant.</p>`;
  const { setChartData } = await import('./chart-data.js');
  setChartData(container, { title: 'Index égalité sur 5 ans', columns: [{ label: 'Année' }, { label: 'Index (sur 100)', type: 'number' }, { label: 'Points calculables', type: 'number' }], rows: rows.map(r => [String(r.year), r.report?.calculable ? r.report.score : null, r.report?.maxPoints ?? null]) });
}

export async function equalitySummary(people, { year, today }) {
  const data = await loadEvents();
  if (!data) return null;
  const yearEnd = `${year}-12-31`;
  return computeEqualityIndex(people, data.events, yearEnd < today ? yearEnd : today, `${year}-01-01`);
}
