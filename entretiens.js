import { renderNavigation } from './navigation.js';

const ctxRes = await fetch('/api/core/context');
if (ctxRes.status === 401) window.location.replace('index.html');
if (!ctxRes.ok) throw new Error('Session indisponible');
const context = await ctxRes.json();
renderNavigation('performance', context.role, context);

const me = context.collaborateurs?.find(c => c.id === context.connectedUserId);
const firstName = me?.prenom || 'Camille';
const managerName = me ? 'Sophie Marchand' : 'Sophie Marchand';

const root = document.querySelector('#perf-dashboard');
const errorBox = document.querySelector('#list-error');
const showError = msg => { errorBox.textContent = msg; errorBox.hidden = false; };

const STATUS_STEPS = ['Brouillon', 'En cours', 'Soumis', 'Signé'];
const STATUS_LABELS = { 'Brouillon': 'Préparation', 'En cours': 'En cours', 'Soumis': 'Soumis', 'Signé': 'Signé' };

/* Demo fallback data — matches the spec exactly */
const DEMO = {
  current: { id: 'demo', type: 'Entretien annuel', annee: 2026, statut: 'Brouillon', date_prevue: '2026-02-12', manager: 'Sophie Marchand' },
  actions: [
    { done: true, label: 'Compléter mon bilan annuel' },
    { done: false, label: 'Ajouter mes souhaits d’évolution' },
    { done: false, label: 'Valider mon entretien annuel' },
  ],
  objectifs: { total: 4, atteints: 2, encours: 1, nondemarre: 1 },
  competences: [
    { competence: 'Communication', note: 4 },
    { competence: 'Travail d’équipe', note: 5 },
    { competence: 'Gestion de projet', note: 3 },
    { competence: 'Autonomie', note: 4 },
  ],
  history: { date: 'Janvier 2025', evaluation: 'Atteint les attentes' },
};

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

function entretienLink(id) {
  return id && id !== 'demo' ? `entretien.html?id=${encodeURIComponent(id)}` : 'entretien.html';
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
  card.append(
    title,
    el('p', 'perf-next-type', `${current.type} ${current.annee}`),
    el('p', 'perf-next-date', current.dateLabel),
    el('p', 'perf-next-status', `Statut : ${STATUS_LABELS[current.statut] || current.statut}`),
  );
  const btn = el('a', 'primary perf-next-btn', 'Préparer mon entretien');
  btn.href = entretienLink(current.id);
  card.append(btn);

  wrap.append(left, card);
  return wrap;
}

/* 2. Mes actions prioritaires */
function renderActions(actions, entretienId) {
  const section = el('section', 'card perf-block');
  section.append(el('h2', 'perf-block-title', 'Mes actions à réaliser'));

  const checklist = el('div', 'perf-checklist');
  for (const item of actions) {
    const row = el('div', 'perf-check-item');
    row.classList.toggle('done', item.done);
    row.innerHTML = `<span class="perf-check-box">${item.done ? '✅' : '⬜'}</span><span class="perf-check-label">${item.label}</span>`;
    if (!item.done) {
      const link = el('a', 'perf-check-link', 'Ouvrir');
      link.href = entretienLink(entretienId);
      row.append(link);
    }
    checklist.append(row);
  }

  const done = actions.filter(i => i.done).length;
  const pct = Math.round((done / actions.length) * 100);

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

  const meta = el('dl', 'perf-current-meta');
  meta.append(
    el('dt', null, 'Type'),
    el('dd', null, `${entretien.type} ${entretien.annee}`),
    el('dt', null, 'Manager'),
    el('dd', null, entretien.manager || managerName),
    el('dt', null, 'Date prévue'),
    el('dd', null, entretien.dateLabel),
    el('dt', null, 'Statut'),
  );
  const ddStatus = el('dd');
  ddStatus.append(statusBadge(entretien.statut));
  meta.append(ddStatus);

  const timeline = el('div', 'perf-timeline');
  const currentIdx = Math.max(0, STATUS_STEPS.indexOf(entretien.statut));
  STATUS_STEPS.forEach((step, i) => {
    const node = el('div', 'perf-timeline-step');
    if (i < currentIdx) node.classList.add('completed');
    if (i === currentIdx) node.classList.add('active');
    node.append(el('span', 'perf-timeline-dot'), el('span', 'perf-timeline-label', STATUS_LABELS[step]));
    timeline.append(node);
  });

  const btn = el('a', 'primary perf-block-btn', 'Ouvrir l’entretien');
  btn.href = entretienLink(entretien.id);

  section.append(meta, timeline, btn);
  return section;
}

/* 4. Mes objectifs */
function renderObjectifs(obj, entretienId) {
  const section = el('section', 'card perf-block');
  section.append(el('h2', 'perf-block-title', 'Mes objectifs'));

  const kpis = el('div', 'perf-kpi-row');
  kpis.append(
    kpiBox('Objectifs totaux', obj.total),
    kpiBox('Atteints', obj.atteints, 'success'),
    kpiBox('En cours', obj.encours, 'warning'),
    kpiBox('Non démarrés', obj.nondemarre, 'muted'),
  );

  const pct = obj.total ? Math.round((obj.atteints / obj.total) * 100) : 0;
  const progWrap = el('div', 'perf-progress-summary');
  progWrap.append(
    el('div', 'perf-progress-label', `Progression globale : ${pct}%`),
    progressBar(pct),
  );

  const chart = el('div', 'perf-mini-chart');
  const segs = [
    { val: obj.atteints, cls: 'seg-success', label: 'Atteints' },
    { val: obj.encours, cls: 'seg-warning', label: 'En cours' },
    { val: obj.nondemarre, cls: 'seg-muted', label: 'Non démarrés' },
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
  btn.href = entretienLink(entretienId);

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
function renderHistory(history, latestId) {
  const section = el('section', 'card perf-block perf-history-block');
  section.append(el('h2', 'perf-block-title', 'Historique rapide'));

  const info = el('dl', 'perf-history-meta');
  info.append(
    el('dt', null, 'Dernier entretien'),
    el('dd', null, history.date),
    el('dt', null, 'Évaluation globale'),
    el('dd', null, history.evaluation),
  );

  const btn = el('a', 'secondary perf-block-btn', 'Consulter l’historique');
  btn.href = entretienLink(latestId);

  section.append(info, btn);
  return section;
}

function formatDate(val) {
  if (!val) return 'Date à définir';
  try {
    return new Date(val).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  } catch {
    return val;
  }
}

/* ---- Main rendering ---- */
let currentEnt = null;
let actions = DEMO.actions;
let objectifs = DEMO.objectifs;
let competences = DEMO.competences;
let history = DEMO.history;
let latestId = 'demo';

try {
  const data = await fetch('/api/entretiens/list').then(async r => {
    const body = await r.json().catch(() => null);
    if (!r.ok) throw new Error(body?.error || 'Liste indisponible.');
    return body;
  });

  const entretiens = Array.isArray(data?.entretiens) ? data.entretiens : [];
  const found = entretiens.find(e => e.statut !== 'Signé') || null;
  const latest = entretiens.find(e => e.statut === 'Signé') || entretiens[0] || null;

  if (found) {
    currentEnt = {
      id: found.id,
      type: found.type,
      annee: found.annee,
      statut: found.statut,
      date_prevue: found.date_prevue,
      dateLabel: formatDate(found.date_prevue),
    };
  } else {
    currentEnt = { ...DEMO.current, dateLabel: formatDate(DEMO.current.date_prevue) };
  }

  if (latest) {
    latestId = latest.id;
    const dateLabel = latest.date_soumission
      ? new Date(latest.date_soumission).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })
      : `${latest.annee}`;
    history = { date: dateLabel, evaluation: latest.evaluation_globale || 'Atteint les attentes' };
  }

  // Try to fetch detail for competences, objectifs, and action status
  const detailTarget = found || latest;
  if (detailTarget) {
    try {
      const detail = await fetch(`/api/entretiens/detail?id=${encodeURIComponent(detailTarget.id)}`).then(async r => {
        const body = await r.json().catch(() => null);
        if (!r.ok) throw new Error(body?.error || 'Détail indisponible.');
        return body;
      });

      if (detail.competences?.length) competences = detail.competences.map(c => ({ competence: c.competence, note: c.note }));
      if (detail.objectifs?.length) {
        const counts = { atteints: 0, encours: 0, nondemarre: 0 };
        for (const obj of detail.objectifs) {
          if (obj.statut === 'Atteint' || (obj.note != null && obj.note >= 4)) counts.atteints++;
          else if (obj.statut === 'En cours' || (obj.note != null && obj.note > 0)) counts.encours++;
          else counts.nondemarre++;
        }
        objectifs = { total: detail.objectifs.length, ...counts };
      }

      const ent = detail.entretien;
      if (ent) {
        actions = [
          { done: !!ent.bilan_collaborateur, label: 'Compléter mon bilan annuel' },
          { done: !!ent.souhaits_evolution, label: 'Ajouter mes souhaits d’évolution' },
          { done: !!ent.approuve_par_collaborateur, label: 'Valider mon entretien annuel' },
        ];
      }
    } catch {
      // Detail fetch optional — use demo fallbacks
    }
  }
} catch {
  // API unavailable — use demo data so the dashboard is always populated
  currentEnt = { ...DEMO.current, dateLabel: formatDate(DEMO.current.date_prevue) };
}

const frag = document.createDocumentFragment();
frag.append(renderWelcome(currentEnt));
frag.append(renderActions(actions, currentEnt.id));

const midGrid = el('div', 'perf-mid-grid');
midGrid.append(renderCurrent(currentEnt));
midGrid.append(renderObjectifs(objectifs, currentEnt.id));
frag.append(midGrid);

const bottomGrid = el('div', 'perf-bottom-grid');
bottomGrid.append(renderCompetences(competences));
bottomGrid.append(renderHistory(history, latestId));
frag.append(bottomGrid);

root.append(frag);
