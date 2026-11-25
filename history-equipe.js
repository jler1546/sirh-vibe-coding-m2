import { renderNavigation } from './navigation.js';

const escape = value => String(value ?? '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));
const initials = (prenom, nom) => ((prenom?.[0] || '') + (nom?.[0] || '')).toUpperCase();
const formatDate = iso => iso ? new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' }) : '—';

let allTeam = [];
let servicesMap = {};

function trendArrow(scores) {
  if (scores.length < 2) return null;
  if (scores[0] > scores[1]) return { dir: 'up', diff: scores[0] - scores[1] };
  if (scores[0] < scores[1]) return { dir: 'down', diff: scores[1] - scores[0] };
  return { dir: 'flat', diff: 0 };
}

function getFilteredTeam() {
  const service = document.getElementById('history-filter-service').value;
  return service ? allTeam.filter(employee => employee.code_service === service) : allTeam;
}

function populateServiceFilter() {
  const select = document.getElementById('history-filter-service');
  select.innerHTML = '<option value="">Tous les services</option>';
  for (const [code, label] of Object.entries(servicesMap).sort((a, b) => a[1].localeCompare(b[1], 'fr'))) select.add(new Option(label, code));
  select.onchange = renderInterviewList;
}

function renderInterviewList() {
  const section = document.getElementById('history-interviews-section');
  const list = document.getElementById('history-interviews-list');
  section.hidden = false;
  list.innerHTML = '';
  for (const employee of getFilteredTeam()) {
    const reviews = employee.reviews || [];
    const row = document.createElement('article');
    row.className = 'perf-interview-row';
    const identity = document.createElement('div');
    identity.className = 'perf-interview-identity';
    identity.innerHTML = `<span class="perf-detail-avatar">${escape(initials(employee.prenom, employee.nom))}</span><div><strong>${escape(employee.prenom)} ${escape(employee.nom)}</strong><span>${escape(employee.intitule_poste || '')}</span></div>`;
    row.append(identity);
    const comparison = document.createElement('div');
    comparison.className = 'perf-interview-comparison';
    if (!reviews.length) comparison.innerHTML = '<span class="muted small">Aucun entretien annuel enregistré</span>';
    else for (const review of reviews) {
      const item = document.createElement('div');
      item.className = 'perf-interview-score';
      item.innerHTML = `<span>${formatDate(review.date_entretien)}</span><strong class="ep-eval-label">${escape(review.evaluation_globale || '—')}<small> (${review.note_globale ?? '—'}/5)</small></strong>`;
      comparison.append(item);
    }
    row.append(comparison);
    const action = document.createElement('button');
    action.type = 'button';
    action.className = 'secondary perf-interview-action';
    action.textContent = 'Voir les entretiens';
    action.disabled = !reviews.length;
    action.onclick = () => showDetail(employee);
    row.append(action);
    list.append(row);
  }
}

function showDetail(employee) {
  const section = document.getElementById('history-detail-section');
  section.hidden = false;
  document.getElementById('history-detail-name').textContent = `${employee.prenom} ${employee.nom}`;
  document.getElementById('history-detail-role').textContent = [employee.intitule_poste, servicesMap[employee.code_service] || employee.code_service].filter(Boolean).join(' · ');
  document.getElementById('history-detail-avatar').textContent = initials(employee.prenom, employee.nom);
  const reviews = employee.reviews || [];
  const trendElement = document.getElementById('history-trend-summary');
  trendElement.innerHTML = '';
  if (!reviews.length) trendElement.innerHTML = '<p class="muted">Aucun entretien annuel enregistré pour ce collaborateur.</p>';
  else {
    const scores = reviews.map(review => review.note_globale);
    const trend = trendArrow(scores);
    const summary = document.createElement('div');
    summary.className = 'perf-trend-row';
    const score = document.createElement('div');
    score.className = 'perf-trend-score';
    score.innerHTML = `<span class="perf-trend-label">Note globale actuelle</span><strong>${escape(reviews[0].evaluation_globale || '—')}<small> (${scores[0] ?? '—'}/5)</small></strong>`;
    if (trend) {
      const badge = document.createElement('span');
      badge.className = `perf-trend-badge perf-trend-${trend.dir}`;
      badge.textContent = `${trend.dir === 'up' ? '▲' : trend.dir === 'down' ? '▼' : '—'} ${trend.dir === 'flat' ? 'Stable' : `${trend.diff} niveau${trend.diff > 1 ? 'x' : ''}`}`;
      score.append(badge);
    }
    summary.append(score);
    const performance = document.createElement('div');
    performance.className = 'perf-trend-perfpot';
    performance.innerHTML = `<div><span>Performance</span><strong>${employee.performance ?? '—'}<small>/5</small></strong></div><div><span>Potentiel</span><strong>${employee.potentiel ?? '—'}<small>/3</small></strong></div>`;
    summary.append(performance);
    trendElement.append(summary);
  }
  const list = document.getElementById('history-reviews-list');
  list.innerHTML = '';
  if (!reviews.length) list.innerHTML = '<p class="muted">Aucun historique d’entretien annuel disponible.</p>';
  else {
    const title = document.createElement('h3');
    title.className = 'perf-reviews-title';
    title.textContent = `${reviews.length} entretien${reviews.length > 1 ? 's' : ''} annuel${reviews.length > 1 ? 's' : ''}`;
    list.append(title);
    const chart = document.createElement('div');
    chart.className = 'perf-comparison-chart';
    for (const review of reviews) {
      const bar = document.createElement('div');
      bar.className = 'perf-comparison-bar';
      const height = Math.max(4, ((review.note_globale || 0) / 5) * 100);
      bar.innerHTML = `<span class="perf-comparison-value">${review.note_globale ?? '—'}</span><div class="perf-comparison-fill" style="height:${height}%"></div><span class="perf-comparison-date">${formatDate(review.date_entretien)}</span><span class="perf-comparison-type">Entretien annuel</span>`;
      chart.append(bar);
    }
    list.append(chart);
    for (const review of reviews) {
      const card = document.createElement('article');
      card.className = 'perf-review-card';
      card.innerHTML = `<div class="perf-review-head"><div><span class="perf-review-date">${formatDate(review.date_entretien)}</span><span class="perf-review-type">Entretien annuel ${review.annee || ''}</span></div><span class="perf-review-score">Évaluation globale : <strong>${escape(review.evaluation_globale || '—')} (${review.note_globale ?? '—'}/5)</strong></span></div><div class="perf-review-scores"><span>Évaluateur : <strong>${escape(review.evaluateur || '—')}</strong></span></div><p class="perf-review-synthese">${escape(review.synthese || '')}</p>`;
      list.append(card);
    }
  }
  section.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

async function init() {
  try {
    const contextResponse = await fetch('/api/core/context?scope=session');
    if (contextResponse.status === 401) { window.location.replace('index.html'); return; }
    if (!contextResponse.ok) throw new Error('Session indisponible');
    const context = await contextResponse.json();
    renderNavigation('performance', context.role, context);
    if (context.role !== 'MANAGER' && context.role !== 'RH_ADMIN') throw new Error('Cette rubrique est réservée aux managers et aux RH.');
    const response = await fetch('/api/performance/team-reviews');
    if (!response.ok) throw new Error('Impossible de charger les collaborateurs de votre équipe.');
    const data = await response.json();
    allTeam = data.team || [];
    servicesMap = data.services || {};
    document.getElementById('history-toolbar').hidden = false;
    populateServiceFilter();
    renderInterviewList();
  } catch (error) {
    const element = document.getElementById('history-error');
    element.textContent = error.message;
    element.hidden = false;
  }
}

document.getElementById('history-detail-close').onclick = () => { document.getElementById('history-detail-section').hidden = true; };
init();
