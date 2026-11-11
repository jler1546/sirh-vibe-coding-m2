import { NAV_ITEMS, renderNavigation } from './navigation.js';

const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const BOX_LABELS = [
  ['Dilemme', 'Enjeu', 'Star'],
  ['Sous-performeur', 'Contributeur solide', 'Performeur à haut potentiel'],
  ['À accompagner', 'Contributeur fiable', 'Talent confirmé']
];

const BOX_CLASSES = [
  ['box-low-low', 'box-low-mid', 'box-low-high'],
  ['box-mid-low', 'box-mid-mid', 'box-mid-high'],
  ['box-high-low', 'box-high-mid', 'box-high-high']
];

function initials(prenom, nom) {
  return ((prenom?.[0] || '') + (nom?.[0] || '')).toUpperCase();
}

function formatDate(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' });
}

function trendArrow(scores) {
  if (scores.length < 2) return null;
  const last = scores[0];
  const prev = scores[1];
  if (last > prev) return { dir: 'up', diff: last - prev };
  if (last < prev) return { dir: 'down', diff: prev - last };
  return { dir: 'flat', diff: 0 };
}

let allTeam = [];
let servicesMap = {};

async function init() {
  try {
    const ctxResp = await fetch('/api/core/context');
    if (ctxResp.status === 401) { window.location.replace('index.html'); return; }
    if (!ctxResp.ok) { showError('Session indisponible.'); return; }
    const context = await ctxResp.json();
    const { role } = context;

    renderNavigation('performance', role, context);
    document.title = 'Matrice 9 box — Synapse 360';

    if (role === 'COLLABORATEUR') {
      showError("La matrice 9 box est confidentielle. Elle est réservée aux managers et aux RH.");
      return;
    }

    const resp = await fetch('/api/performance/team-reviews');
    if (!resp.ok) {
      const err = await resp.json().catch(() => ({}));
      showError(err.error || 'Impossible de charger les données de l\u2019équipe.');
      return;
    }
    const data = await resp.json();
    allTeam = data.team || [];
    servicesMap = data.services || {};

    if (allTeam.length === 0) {
      showError('Aucun collaborateur dans votre équipe pour alimenter la matrice.');
      return;
    }

    document.getElementById('perf-toolbar').hidden = false;
    document.getElementById('perf-matrix-section').hidden = false;

    populateServiceFilter(servicesMap);
    renderMatrix();
    renderInterviewList();
  } catch (err) {
    console.error('9-box init error:', err);
    showError('Une erreur est survenue lors du chargement de la matrice. ' + (err?.message || ''));
  }
}

function populateServiceFilter(services) {
  const select = document.getElementById('perf-filter-service');
  select.innerHTML = '<option value="">Tous les services</option>';
  for (const [code, label] of Object.entries(services).sort((a, b) => a[1].localeCompare(b[1], 'fr'))) {
    select.add(new Option(label, code));
  }
  select.onchange = () => {
    renderMatrix();
    renderInterviewList();
  };
}

function getFilteredTeam() {
  const svc = document.getElementById('perf-filter-service').value;
  return svc ? allTeam.filter(emp => emp.code_service === svc) : allTeam;
}

function renderMatrix() {
  const team = getFilteredTeam();
  const grid = document.getElementById('perf-matrix');
  grid.innerHTML = '';

  const employeesByBox = new Map();
  let placed = 0;
  let unplaced = 0;

  for (const emp of team) {
    if (!emp.box) { unplaced++; continue; }
    const key = `${emp.box.row}-${emp.box.col}`;
    if (!employeesByBox.has(key)) employeesByBox.set(key, []);
    employeesByBox.get(key).push(emp);
    placed++;
  }

  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      const cell = document.createElement('div');
      cell.className = `perf-cell ${BOX_CLASSES[row][col]}`;

      const label = document.createElement('span');
      label.className = 'perf-cell-label';
      label.textContent = BOX_LABELS[row][col];
      cell.append(label);

      const empWrap = document.createElement('div');
      empWrap.className = 'perf-cell-employees';
      const emps = employeesByBox.get(`${row}-${col}`) || [];
      for (const emp of emps) {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'perf-emp-chip';
        chip.textContent = initials(emp.prenom, emp.nom);
        chip.title = `${emp.prenom} ${emp.nom} — ${emp.intitule_poste || ''}\nPerformance: ${emp.performance ?? '—'}/20 · Potentiel: ${emp.potentiel ?? '—'}/3`;
        chip.onclick = () => showDetail(emp);
        empWrap.append(chip);
      }
      cell.append(empWrap);
      grid.append(cell);
    }
  }

  const statsEl = document.getElementById('perf-stats');
  statsEl.innerHTML = '';
  const total = team.length;
  const withReviews = team.filter(e => e.reviews.length > 0).length;
  const stats = document.createElement('span');
  stats.className = 'perf-stats-text';
  stats.textContent = `${placed} positionné${placed > 1 ? 's' : ''} · ${unplaced} sans évaluation · ${total} collaborateur${total > 1 ? 's' : ''}`;
  statsEl.append(stats);
}

function renderInterviewList() {
  const section = document.getElementById('perf-interviews-section');
  const list = document.getElementById('perf-interviews-list');
  const team = getFilteredTeam();
  section.hidden = false;
  list.innerHTML = '';

  for (const emp of team) {
    const reviews = emp.reviews || [];
    const row = document.createElement('article');
    row.className = 'perf-interview-row';

    const identity = document.createElement('div');
    identity.className = 'perf-interview-identity';
    identity.innerHTML = `<span class="perf-detail-avatar">${escape(initials(emp.prenom, emp.nom))}</span><div><strong>${escape(emp.prenom)} ${escape(emp.nom)}</strong><span>${escape(emp.intitule_poste || '')}</span></div>`;
    row.append(identity);

    const comparison = document.createElement('div');
    comparison.className = 'perf-interview-comparison';
    if (reviews.length === 0) {
      comparison.innerHTML = '<span class="muted small">Aucun entretien enregistré</span>';
    } else {
      for (const review of reviews) {
        const item = document.createElement('div');
        item.className = 'perf-interview-score';
        item.innerHTML = `<span>${formatDate(review.date_entretien)}</span><strong>${review.note_globale ?? '—'}<small>/20</small></strong>`;
        comparison.append(item);
      }
    }
    row.append(comparison);

    const action = document.createElement('button');
    action.type = 'button';
    action.className = 'secondary perf-interview-action';
    action.textContent = 'Voir les entretiens';
    action.disabled = reviews.length === 0;
    action.onclick = () => showDetail(emp);
    row.append(action);
    list.append(row);
  }
}

function showDetail(emp) {
  const section = document.getElementById('perf-detail-section');
  section.hidden = false;

  document.getElementById('perf-detail-name').textContent = `${emp.prenom} ${emp.nom}`;
  document.getElementById('perf-detail-role').textContent = [
    emp.intitule_poste,
    servicesMap[emp.code_service] || emp.code_service
  ].filter(Boolean).join(' · ');
  document.getElementById('perf-detail-avatar').textContent = initials(emp.prenom, emp.nom);

  const reviews = emp.reviews || [];
  const trendEl = document.getElementById('perf-trend-summary');
  trendEl.innerHTML = '';

  if (reviews.length > 0) {
    const scores = reviews.map(r => r.note_globale);
    const trend = trendArrow(scores);
    const summary = document.createElement('div');
    summary.className = 'perf-trend-row';

    const scoreLabel = document.createElement('div');
    scoreLabel.className = 'perf-trend-score';
    scoreLabel.innerHTML = `<span class="perf-trend-label">Note globale actuelle</span><strong>${scores[0] ?? '—'}<small>/20</small></strong>`;
    summary.append(scoreLabel);

    if (trend) {
      const badge = document.createElement('span');
      badge.className = `perf-trend-badge perf-trend-${trend.dir}`;
      const arrow = trend.dir === 'up' ? '▲' : trend.dir === 'down' ? '▼' : '—';
      badge.textContent = `${arrow} ${trend.dir === 'flat' ? 'Stable' : (trend.diff + ' pt' + (trend.diff > 1 ? 's' : ''))}`;
      scoreLabel.append(badge);
    }

    const perfPot = document.createElement('div');
    perfPot.className = 'perf-trend-perfpot';
    perfPot.innerHTML = `<div><span>Performance</span><strong>${emp.performance ?? '—'}<small>/20</small></strong></div><div><span>Potentiel</span><strong>${emp.potentiel ?? '—'}<small>/3</small></strong></div>`;
    summary.append(perfPot);

    trendEl.append(summary);
  } else {
    trendEl.innerHTML = '<p class="muted">Aucun entretien enregistré pour ce collaborateur.</p>';
  }

  const listEl = document.getElementById('perf-reviews-list');
  listEl.innerHTML = '';

  if (reviews.length === 0) {
    listEl.innerHTML = '<p class="muted">Aucun historique d\u2019entretien disponible.</p>';
    section.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    return;
  }

  const title = document.createElement('h3');
  title.className = 'perf-reviews-title';
  title.textContent = `${reviews.length} dernier${reviews.length > 1 ? 's' : ''} entretien${reviews.length > 1 ? 's' : ''}`;
  listEl.append(title);

  const chart = document.createElement('div');
  chart.className = 'perf-comparison-chart';
  const maxScore = 20;
  for (const review of reviews) {
    const bar = document.createElement('div');
    bar.className = 'perf-comparison-bar';
    const height = Math.max(4, ((review.note_globale || 0) / maxScore) * 100);
    bar.innerHTML = `<span class="perf-comparison-value">${review.note_globale ?? '—'}</span><div class="perf-comparison-fill" style="height:${height}%"></div><span class="perf-comparison-date">${formatDate(review.date_entretien)}</span><span class="perf-comparison-type">${escape(review.type || '')}</span>`;
    chart.append(bar);
  }
  listEl.append(chart);

  for (const review of reviews) {
    const card = document.createElement('article');
    card.className = 'perf-review-card';
    card.innerHTML = `<div class="perf-review-head"><div><span class="perf-review-date">${formatDate(review.date_entretien)}</span><span class="perf-review-type">${escape(review.type || '')}</span></div><span class="perf-review-score">Note globale : <strong>${review.note_globale ?? '—'}/20</strong></span></div><div class="perf-review-scores"><span>Évaluateur : <strong>${escape(review.evaluateur || '—')}</strong></span></div><p class="perf-review-synthese">${escape(review.synthese || '')}</p>`;
    listEl.append(card);
  }

  section.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function showError(message) {
  const el = document.getElementById('perf-error');
  el.textContent = message;
  el.hidden = false;
}

document.getElementById('perf-detail-close').onclick = () => {
  document.getElementById('perf-detail-section').hidden = true;
};

init();
