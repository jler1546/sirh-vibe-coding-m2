import { NAV_ITEMS, navigationIcon, renderNavigation } from './navigation.js';

const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const BOX_LABELS = [
  ['Dilemme', 'Enjeu', 'Star'],
  ['Sous-performeur', 'Contributeur solide', 'Performeur à haut potentiel'],
  ['Dilemme',  'Contributeur fiable', 'Talent confirmé']
];

const BOX_CLASSES = [
  ['box-low-low', 'box-low-mid', 'box-low-high'],
  ['box-mid-low', 'box-mid-mid', 'box-mid-high'],
  ['box-high-low', 'box-high-mid', 'box-high-high']
];

function boxFor(performance, potentiel) {
  const p = Math.min(2, Math.max(0, Math.round(performance) - 1));
  const t = Math.min(2, Math.max(0, Math.round(potentiel) - 1));
  return { row: 2 - t, col: p };
}

function formatDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' });
}

function trendArrow(scores) {
  if (scores.length < 2) return null;
  const last = scores[0];
  const prev = scores[1];
  if (last > prev) return { dir: 'up', diff: last - prev };
  if (last < prev) return { dir: 'down', diff: prev - last };
  return { dir: 'flat', diff: 0 };
}

async function init() {
  const ctxResp = await fetch('/api/core/context');
  if (ctxResp.status === 401) { window.location.replace('index.html'); return; }
  if (!ctxResp.ok) { showError('Session indisponible.'); return; }
  const context = await ctxResp.json();
  const { role } = context;

  const module = NAV_ITEMS.find(item => item.id === 'performance');
  renderNavigation('performance', role, context);
  document.title = 'Matrice 9 box — Synapse 360';

  if (role !== 'MANAGER' && role !== 'RH_ADMIN') {
    showError("La matrice 9 box est réservée aux managers et aux RH.");
    return;
  }

  const resp = await fetch('/api/performance/team-reviews');
  if (!resp.ok) {
    const err = await resp.json().catch(() => ({}));
    showError(err.error || 'Impossible de charger les données de l\'équipe.');
    return;
  }
  const { team } = await resp.json();

  if (!team || team.length === 0) {
    showError('Aucun collaborateur dans votre équipe pour alimenter la matrice.');
    return;
  }

  renderMatrix(team, context.services || {});
}

function showError(message) {
  const el = document.getElementById('perf-error');
  el.textContent = message;
  el.hidden = false;
  document.getElementById('perf-matrix-section').hidden = true;
}

function renderMatrix(team, services) {
  const grid = document.getElementById('perf-matrix');
  grid.innerHTML = '';

  const cells = Array.from({ length: 3 }, () => [null, null, null, null, null, null]);
  const employeesByBox = new Map();

  for (const emp of team) {
    const latest = emp.reviews?.[0];
    if (!latest) continue;
    const { row, col } = boxFor(latest.performance, latest.potentiel);
    const key = `${row}-${col}`;
    if (!employeesByBox.has(key)) employeesByBox.set(key, []);
    employeesByBox.get(key).push(emp);
  }

  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      const cell = document.createElement('div');
      cell.className = `perf-cell ${BOX_CLASSES[row][col]}`;
      cell.dataset.row = row;
      cell.dataset.col = col;

      const label = document.createElement('span');
      label.className = 'perf-cell-label';
      label.textContent = BOX_LABELS[row][col];
      cell.append(label);

      const empList = document.createElement('div');
      empList.className = 'perf-cell-employees';
      const emps = employeesByBox.get(`${row}-${col}`) || [];
      for (const emp of emps) {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'perf-emp-chip';
        chip.textContent = `${emp.prenom} ${emp.nom}`;
        chip.title = emp.intitule_poste || '';
        chip.onclick = () => showDetail(emp, services);
        empList.append(chip);
      }
      cell.append(empList);
      grid.append(cell);
    }
  }

  if (employeesByBox.size === 0) {
    const empty = document.createElement('p');
    empty.className = 'muted perf-matrix-empty';
    empty.textContent = 'Aucun entretien enregistré pour votre équipe. Les collaborateurs apparaîtront dans la matrice dès qu\'un entretien sera finalisé.';
    grid.replaceWith(empty);
  }
}

function showDetail(emp, services) {
  const section = document.getElementById('perf-detail-section');
  section.hidden = false;
  document.getElementById('perf-detail-name').textContent = `${emp.prenom} ${emp.nom}`;
  document.getElementById('perf-detail-role').textContent = [
    emp.intitule_poste,
    services[emp.code_service] || emp.code_service
  ].filter(Boolean).join(' · ');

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
      const trendBadge = document.createElement('span');
      trendBadge.className = `perf-trend-badge perf-trend-${trend.dir}`;
      const arrow = trend.dir === 'up' ? '▲' : trend.dir === 'down' ? '▼' : '—';
      trendBadge.textContent = `${arrow} ${trend.dir === 'flat' ? 'Stable' : (trend.diff + ' pt' + (trend.diff > 1 ? 's' : ''))}`;
      scoreLabel.append(trendBadge);
    }

    const perfPot = document.createElement('div');
    perfPot.className = 'perf-trend-perfpot';
    const latest = reviews[0];
    perfPot.innerHTML = `<div><span>Performance</span><strong>${latest.performance ?? '—'}<small>/5</small></strong></div><div><span>Potentiel</span><strong>${latest.potentiel ?? '—'}<small>/5</small></strong></div>`;
    summary.append(perfPot);

    trendEl.append(summary);
  } else {
    trendEl.innerHTML = '<p class="muted">Aucun entretien enregistré pour ce collaborateur.</p>';
  }

  const listEl = document.getElementById('perf-reviews-list');
  listEl.innerHTML = '';

  if (reviews.length === 0) {
    listEl.innerHTML = '<p class="muted">Aucun historique d\'entretien disponible.</p>';
    return;
  }

  const title = document.createElement('h3');
  title.className = 'perf-reviews-title';
  title.textContent = '3 derniers entretiens';
  listEl.append(title);

  const chart = document.createElement('div');
  chart.className = 'perf-comparison-chart';
  const maxScore = 20;
  for (const review of reviews) {
    const bar = document.createElement('div');
    bar.className = 'perf-comparison-bar';
    const height = Math.max(4, ((review.note_globale || 0) / maxScore) * 100);
    bar.innerHTML = `
      <span class="perf-comparison-value">${review.note_globale ?? '—'}</span>
      <div class="perf-comparison-fill" style="height:${height}%"></div>
      <span class="perf-comparison-date">${formatDate(review.date_entretien)}</span>
      <span class="perf-comparison-type">${escape(review.type || '')}</span>`;
    chart.append(bar);
  }
  listEl.append(chart);

  for (const review of reviews) {
    const card = document.createElement('article');
    card.className = 'perf-review-card';
    card.innerHTML = `
      <div class="perf-review-head">
        <div><span class="perf-review-date">${formatDate(review.date_entretien)}</span><span class="perf-review-type">${escape(review.type || '')}</span></div>
        <span class="perf-review-score">Note globale : <strong>${review.note_globale ?? '—'}/20</strong></span>
      </div>
      <div class="perf-review-scores">
        <span>Performance : <strong>${review.performance ?? '—'}/5</strong></span>
        <span>Potentiel : <strong>${review.potentiel ?? '—'}/5</strong></span>
        <span>Évaluateur : <strong>${escape(review.evaluateur || '—')}</strong></span>
      </div>
      <p class="perf-review-synthese">${escape(review.synthese || '')}</p>`;
    listEl.append(card);
  }

  section.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

document.getElementById('perf-detail-close').onclick = () => {
  document.getElementById('perf-detail-section').hidden = true;
};

init();
