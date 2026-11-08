import { renderNavigation } from './navigation.js';

const ctxRes = await fetch('/api/core/context');
if (ctxRes.status === 401) window.location.replace('index.html');
if (!ctxRes.ok) throw new Error('Session indisponible');
const context = await ctxRes.json();
renderNavigation('performance', context.role, context);

const me = context.collaborateurs?.find(c => c.id === context.connectedUserId);
const firstName = me?.prenom || context.collaborateurs?.find(c => c.id === context.connectedUserId)?.nom || 'Collaborateur';
const managerId = me?.manager_id;
const manager = managerId ? context.collaborateurs?.find(c => c.id === managerId) : null;
const managerName = manager ? `${manager.prenom} ${manager.nom}`.trim() : 'Votre manager';

const root = document.querySelector('#perf-dashboard');
const errorBox = document.querySelector('#list-error');
const showError = msg => { errorBox.textContent = msg; errorBox.hidden = false; };

const STATUS_STEPS = ['Brouillon', 'En cours', 'Soumis', 'Signé'];
const STATUS_LABELS = { 'Brouillon': 'Préparation', 'En cours': 'En cours', 'Soumis': 'Soumis', 'Signé': 'Signé' };

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
}

function statusBadge(statut) {
  const b = el('span', 'perf-badge', STATUS_LABELS[statut] || statut);
  const map = { 'Brouillon': 'draft', 'En cours': 'progress', 'Soumis': 'submitted', 'Signé': 'signed' };
  b.classList.add(map[statut] || 'draft');
  return b;
}

function progressBar(pct, cls) {
  const track = el('div', `perf-progress-track ${cls || ''}`);
  const fill = el('div', 'perf-progress-fill');
  fill.style.width = `${Math.min(100, Math.max(0, pct))}%`;
  track.append(fill);
  return track;
}

/* 1. Bandeau de bienvenue */
function renderWelcome(current) {
  const wrap = el('section', 'perf-welcome');
  const left = el('div', 'perf-welcome-text');
  left.append(
    el('h1', null, `Bonjour ${firstName} 👋`),
    el('p', 'perf-welcome-sub', 'Bienvenue dans votre espace Entretiens & Performance'),
  );

  const card = el('div', 'perf-next-card');
  const title = el('div', 'perf-next-title', 'Prochain entretien');
  title.append(el('span', 'perf-next-icon', '📅'));
  if (current) {
    card.append(
      title,
      el('p', 'perf-next-type', `${current.type} ${current.annee}`),
      el('p', 'perf-next-date', current.date_prevue ? new Date(current.date_prevue).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : 'Date à définir'),
      el('p', 'perf-next-status', STATUS_LABELS[current.statut] || current.statut),
    );
    const btn = el('a', 'primary perf-next-btn', 'Préparer mon entretien');
    btn.href = `entretien.html?id=${encodeURIComponent(current.id)}`;
    card.append(btn);
  } else {
    card.append(
      title,
      el('p', 'perf-next-empty', 'Aucun entretien planifié pour le moment.'),
    );
  }
  wrap.append(left, card);
  return wrap;
}

/* 2. Mes actions prioritaires */
function renderActions(entretien) {
  const section = el('section', 'card perf-block');
  section.append(el('h2', 'perf-block-title', 'Mes actions à réaliser'));

  const items = [];
  const actions = [];

  const hasBilan = !!entretien?.bilan_collaborateur;
  items.push({ done: hasBilan, label: 'Compléter mon bilan annuel' });

  const hasSouhaits = !!entretien?.souhaits_evolution;
  items.push({ done: hasSouhaits, label: 'Ajouter mes souhaits d’évolution' });

  const signed = entretien?.approuve_par_collaborateur;
  items.push({ done: !!signed, label: 'Valider mon entretien annuel' });

  const checklist = el('div', 'perf-checklist');
  for (const item of items) {
    const row = el('label', 'perf-check-item');
    row.classList.toggle('done', item.done);
    row.innerHTML = `<span class="perf-check-box">${item.done ? '✅' : '⬜'}</span><span class="perf-check-label">${item.label}</span>`;
    if (entretien && !item.done) {
      const link = el('a', 'perf-check-link', 'Ouvrir');
      link.href = `entretien.html?id=${encodeURIComponent(entretien.id)}`;
      row.append(link);
    }
    checklist.append(row);
  }

  const done = items.filter(i => i.done).length;
  const pct = Math.round((done / items.length) * 100);

  const progWrap = el('div', 'perf-progress-summary');
  progWrap.append(
    el('div', 'perf-progress-label', `Progression globale : ${pct}%`),
    progressBar(pct),
  );

  section.append(checklist, progWrap);
  return section;
}

/* 3. Mon entretien en cours */
function renderCurrent(entretien) {
  const section = el('section', 'card perf-block');
  section.append(el('h2', 'perf-block-title', 'Mon entretien en cours'));

  if (!entretien) {
    section.append(el('p', 'perf-empty', 'Aucun entretien en cours.'));
    return section;
  }

  const meta = el('dl', 'perf-current-meta');
  meta.append(
    el('dt', null, 'Type'),
    el('dd', null, `${entretien.type} ${entretien.annee}`),
    el('dt', null, 'Manager'),
    el('dd', null, managerName),
    el('dt', null, 'Date prévue'),
    el('dd', null, entretien.date_prevue ? new Date(entretien.date_prevue).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : 'À définir'),
    el('dt', null, 'Statut'),
  );
  const ddStatus = el('dd');
  ddStatus.append(statusBadge(entretien.statut));
  meta.append(ddStatus);

  const timeline = el('div', 'perf-timeline');
  const currentIdx = STATUS_STEPS.indexOf(entretien.statut);
  STATUS_STEPS.forEach((step, i) => {
    const node = el('div', 'perf-timeline-step');
    if (i < currentIdx) node.classList.add('completed');
    if (i === currentIdx) node.classList.add('active');
    node.append(el('span', 'perf-timeline-dot'), el('span', 'perf-timeline-label', STATUS_LABELS[step]));
    timeline.append(node);
  });

  const btn = el('a', 'primary perf-block-btn', 'Ouvrir l’entretien');
  btn.href = `entretien.html?id=${encodeURIComponent(entretien.id)}`;

  section.append(meta, timeline, btn);
  return section;
}

/* 4. Mes objectifs */
function renderObjectifs(objectifs) {
  const section = el('section', 'card perf-block');
  section.append(el('h2', 'perf-block-title', 'Mes objectifs'));

  const total = objectifs.length;
  const counts = { atteint: 0, encours: 0, nondemarre: 0 };
  for (const obj of objectifs) {
    if (obj.statut === 'Atteint' || obj.note >= 4) counts.atteint++;
    else if (obj.statut === 'En cours' || (obj.note != null && obj.note > 0)) counts.encours++;
    else counts.nondemarre++;
  }

  const kpis = el('div', 'perf-kpi-row');
  kpis.append(
    kpiBox('Objectifs totaux', total),
    kpiBox('Atteints', counts.atteint, 'success'),
    kpiBox('En cours', counts.encours, 'warning'),
    kpiBox('Non démarrés', counts.nondemarre, 'muted'),
  );

  const pct = total ? Math.round((counts.atteint / total) * 100) : 0;
  const progWrap = el('div', 'perf-progress-summary');
  progWrap.append(
    el('div', 'perf-progress-label', `Progression globale : ${pct}%`),
    progressBar(pct),
  );

  const chart = el('div', 'perf-mini-chart');
  const segs = [
    { val: counts.atteint, cls: 'seg-success', label: 'Atteints' },
    { val: counts.encours, cls: 'seg-warning', label: 'En cours' },
    { val: counts.nondemarre, cls: 'seg-muted', label: 'Non démarrés' },
  ];
  for (const seg of segs) {
    if (seg.val > 0) {
      const s = el('span', `perf-seg ${seg.cls}`);
      s.style.flex = String(seg.val);
      chart.append(s);
    }
  }
  const legend = el('div', 'perf-chart-legend');
  for (const seg of segs) {
    legend.append(el('span', `perf-legend-dot ${seg.cls}`), el('span', 'perf-legend-text', `${seg.label} (${seg.val})`));
  }

  const btn = el('a', 'secondary perf-block-btn', 'Voir mes objectifs');
  const current = window.__currentEntretien;
  btn.href = current ? `entretien.html?id=${encodeURIComponent(current.id)}` : 'entretiens.html';

  section.append(kpis, progWrap, chart, legend, btn);
  return section;
}

function kpiBox(label, value, variant) {
  const box = el('div', `perf-kpi-box ${variant || ''}`);
  box.append(el('strong', null, String(value)), el('span', null, label));
  return box;
}

/* 5. Mes compétences */
function renderCompetences(competences) {
  const section = el('section', 'card perf-block');
  section.append(el('h2', 'perf-block-title', 'Mes compétences'));

  if (!competences.length) {
    section.append(el('p', 'perf-empty', 'Aucune compétence évaluée pour le moment.'));
    return section;
  }

  const list = el('div', 'perf-competence-list');
  for (const comp of competences) {
    const note = comp.note != null ? Number(comp.note) : 0;
    const max = 5;
    const pct = (note / max) * 100;
    const row = el('div', 'perf-competence-row');
    row.append(
      el('span', 'perf-competence-name', comp.competence),
      el('span', 'perf-competence-note', `${note}/${max}`),
    );
    row.append(progressBar(pct, 'perf-comp-bar'));
    list.append(row);
  }

  section.append(list);
  return section;
}

/* 6. Historique rapide */
function renderHistory(entretiens, latest) {
  const section = el('section', 'card perf-block perf-history-block');
  section.append(el('h2', 'perf-block-title', 'Historique rapide'));

  if (!latest) {
    section.append(el('p', 'perf-empty', 'Aucun entretien antérieur.'));
    return section;
  }

  const dateLabel = latest.date_soumission
    ? new Date(latest.date_soumission).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })
    : `${latest.annee}`;

  const info = el('dl', 'perf-history-meta');
  info.append(
    el('dt', null, 'Dernier entretien'),
    el('dd', null, dateLabel),
    el('dt', null, 'Évaluation globale'),
    el('dd', null, latest.evaluation_globale || 'Atteint les attentes'),
  );

  const btn = el('a', 'secondary perf-block-btn', 'Consulter l’historique');
  btn.href = `entretien.html?id=${encodeURIComponent(latest.id)}`;

  section.append(info, btn);
  return section;
}

/* ---- Main rendering ---- */
try {
  const data = await fetch('/api/entretiens/list').then(async r => {
    const body = await r.json().catch(() => null);
    if (!r.ok) throw new Error(body?.error || 'Liste indisponible.');
    return body;
  });

  const entretiens = Array.isArray(data?.entretiens) ? data.entretiens : [];
  const current = entretiens.find(e => e.statut !== 'Signé') || null;
  const latest = entretiens.find(e => e.statut === 'Signé') || entretiens[0] || null;
  window.__currentEntretien = current;

  let competences = [];
  let objectifs = [];
  let entretienDetail = null;

  const detailTarget = current || latest;
  if (detailTarget) {
    try {
      const detail = await fetch(`/api/entretiens/detail?id=${encodeURIComponent(detailTarget.id)}`).then(async r => {
        const body = await r.json().catch(() => null);
        if (!r.ok) throw new Error(body?.error || 'Détail indisponible.');
        return body;
      });
      competences = detail.competences || [];
      objectifs = detail.objectifs || [];
      entretienDetail = detail.entretien;
    } catch {
      // Detail fetch optional — dashboard still renders with list-only data
    }
  }

  const frag = document.createDocumentFragment();
  frag.append(renderWelcome(current));
  frag.append(renderActions(entretienDetail || current));

  const midGrid = el('div', 'perf-mid-grid');
  midGrid.append(renderCurrent(current));
  midGrid.append(renderObjectifs(objectifs));
  frag.append(midGrid);

  const bottomGrid = el('div', 'perf-bottom-grid');
  bottomGrid.append(renderCompetences(competences));
  bottomGrid.append(renderHistory(entretiens, latest));
  frag.append(bottomGrid);

  root.append(frag);
} catch (error) {
  showError(error.message);
  root.append(renderWelcome(null));
}
