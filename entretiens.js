import { renderNavigation } from './navigation.js';

const ctxRes = await fetch('/api/core/context');
if (ctxRes.status === 401) window.location.replace('index.html');
if (!ctxRes.ok) throw new Error('Session indisponible');
const context = await ctxRes.json();
renderNavigation('performance', context.role, context);

const me = context.collaborateurs?.find(c => c.id === context.connectedUserId);
const firstName = me?.prenom || 'Collaborateur';

const root = document.querySelector('#perf-dashboard');
const errorBox = document.querySelector('#list-error');
const showError = msg => { errorBox.textContent = msg; errorBox.hidden = false; };

const STATUS_STEPS = ['Brouillon', 'En cours', 'Soumis', 'Signé'];
const STATUS_LABELS = { 'Brouillon': 'Préparation', 'En cours': 'En cours', 'Soumis': 'Soumis', 'Signé': 'Signé' };
const OBJECTIF_STATUTS = { 'non_demarre': 'Non démarré', 'en_cours': 'En cours', 'atteint': 'Atteint', 'non_atteint': 'Non atteint' };
const OBJECTIF_CLS = { 'non_demarre': 'muted', 'en_cours': 'warning', 'atteint': 'success', 'non_atteint': 'error' };

/* Placeholder data — real data to come later */
const EMPTY_CURRENT = { id: null, type: '', annee: '', statut: '', date_prevue: null, manager: '', dateLabel: '—' };
const EMPTY_COMPETENCES = [
  { competence: '—', note: null },
  { competence: '—', note: null },
  { competence: '—', note: null },
  { competence: '—', note: null },
];
const EMPTY_HISTORY = { date: '—', evaluation: '—' };
const EMPTY_OBJECTIFS = [];

const DEMO_ACTIONS = [
  { done: false, label: 'Compléter mon bilan annuel' },
  { done: false, label: 'Ajouter mes souhaits d’évolution' },
  { done: false, label: 'Valider mon entretien annuel' },
];

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
}

function statusBadge(statut) {
  const label = statut ? (STATUS_LABELS[statut] || statut) : 'À préparer';
  const b = el('span', 'perf-badge', label);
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
  return id ? `entretien.html?id=${encodeURIComponent(id)}` : 'entretien.html';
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
  const typeText = current.type ? `${current.type} ${current.annee || ''}`.trim() : '—';
  const dateText = current.dateLabel || '—';
  card.append(
    title,
    el('p', 'perf-next-type', typeText),
    el('p', 'perf-next-date', `Date : ${dateText}`),
    el('p', 'perf-next-status', 'Statut : À préparer'),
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
  const pct = actions.length ? Math.round((done / actions.length) * 100) : 0;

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
  const typeText = entretien.type ? `${entretien.type} ${entretien.annee || ''}`.trim() : '—';
  meta.append(
    el('dt', null, 'Type d’entretien'),
    el('dd', null, typeText),
    el('dt', null, 'Manager'),
    el('dd', null, entretien.manager || '—'),
    el('dt', null, 'Date prévue'),
    el('dd', null, entretien.dateLabel || '—'),
    el('dt', null, 'Statut'),
  );
  const ddStatus = el('dd');
  ddStatus.append(statusBadge(entretien.statut));
  meta.append(ddStatus);

  const timeline = el('div', 'perf-timeline');
  const currentIdx = entretien.statut ? Math.max(0, STATUS_STEPS.indexOf(entretien.statut)) : -1;
  STATUS_STEPS.forEach((step, i) => {
    const node = el('div', 'perf-timeline-step');
    if (currentIdx >= 0) {
      if (i < currentIdx) node.classList.add('completed');
      if (i === currentIdx) node.classList.add('active');
    }
    node.append(el('span', 'perf-timeline-dot'), el('span', 'perf-timeline-label', STATUS_LABELS[step]));
    timeline.append(node);
  });

  const btn = el('a', 'primary perf-block-btn', 'Ouvrir l’entretien');
  btn.href = entretienLink(entretien.id);

  section.append(meta, timeline, btn);
  return section;
}

/* 4. Mes objectifs */
function renderObjectifs(objectifs, entretienId) {
  const section = el('section', 'card perf-block');
  section.append(el('h2', 'perf-block-title', 'Mes objectifs'));

  const total = objectifs.length;
  const counts = { atteint: 0, en_cours: 0, non_demarre: 0, non_atteint: 0 };
  for (const obj of objectifs) {
    if (counts[obj.statut] != null) counts[obj.statut]++;
  }

  const kpis = el('div', 'perf-kpi-row');
  kpis.append(
    kpiBox('Objectifs totaux', total),
    kpiBox('Atteints', counts.atteint, 'success'),
    kpiBox('En cours', counts.en_cours, 'warning'),
    kpiBox('Non démarrés', counts.non_demarre, 'muted'),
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
    { val: counts.en_cours, cls: 'seg-warning', label: 'En cours' },
    { val: counts.non_demarre, cls: 'seg-muted', label: 'Non démarrés' },
    { val: counts.non_atteint, cls: 'seg-error', label: 'Non atteints' },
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

  /* Detailed list of individual objectives */
  const list = el('div', 'perf-objectif-list');
  if (objectifs.length === 0) {
    list.append(el('p', 'perf-empty', 'Aucun objectif défini pour le moment.'));
  } else {
    for (const obj of objectifs) {
      const item = el('div', 'perf-objectif-item');
      const header = el('div', 'perf-objectif-header');
      header.append(el('span', 'perf-objectif-label', obj.libelle || '—'));
      const stBadge = el('span', `perf-objectif-badge ${OBJECTIF_CLS[obj.statut] || 'muted'}`);
      stBadge.textContent = OBJECTIF_STATUTS[obj.statut] || '—';
      header.append(stBadge);
      item.append(header);
      if (obj.commentaire || obj.indicateur) {
        item.append(el('p', 'perf-objectif-comment', obj.commentaire || obj.indicateur || ''));
      }
      const meta = el('div', 'perf-objectif-meta');
      if (obj.echeance) {
        meta.append(el('span', null, `Échéance : ${formatDate(obj.echeance)}`));
      }
      if (obj.date_maj) {
        meta.append(el('span', null, `Mise à jour : ${formatDate(obj.date_maj)}`));
      }
      if (meta.children.length) item.append(meta);
      list.append(item);
    }
  }

  const btn = el('a', 'secondary perf-block-btn', 'Voir mes objectifs');
  btn.href = entretienLink(entretienId);

  section.append(kpis, progWrap, chart, legend, list, btn);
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
    const note = comp.note != null ? Number(comp.note) : null;
    const max = 5;
    const pct = note != null ? (note / max) * 100 : 0;
    const row = el('div', 'perf-competence-row');
    row.append(
      el('span', 'perf-competence-name', comp.competence || '—'),
      el('span', 'perf-competence-note', note != null ? `${note}/${max}` : '—/5'),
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
    el('dd', null, history.date || '—'),
    el('dt', null, 'Évaluation globale'),
    el('dd', null, history.evaluation || '—'),
  );

  const btn = el('a', 'secondary perf-block-btn', 'Consulter l’historique');
  btn.href = entretienLink(latestId);

  section.append(info, btn);
  return section;
}

function formatDate(val) {
  if (!val) return '—';
  try {
    return new Date(val).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  } catch {
    return val;
  }
}

/* ---- Main rendering ---- */
let currentEnt = { ...EMPTY_CURRENT };
let actions = DEMO_ACTIONS;
let objectifs = EMPTY_OBJECTIFS;
let competences = EMPTY_COMPETENCES;
let history = { ...EMPTY_HISTORY };
let latestId = null;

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
      manager: '',
      dateLabel: formatDate(found.date_prevue),
    };
  }

  if (latest) {
    latestId = latest.id;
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

      if (detail.competences?.length) {
        competences = detail.competences.slice(0, 4).map(c => ({ competence: c.competence, note: c.note }));
      }
      if (detail.objectifs?.length) {
        objectifs = detail.objectifs.map(o => ({
          libelle: o.libelle,
          indicateur: o.indicateur,
          echeance: o.echeance,
          commentaire: o.commentaire_manager || o.commentaire_collaborateur,
          date_maj: o.date_maj || detail.entretien?.date_soumission,
          statut: o.statut || 'non_demarre',
        }));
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
      // Detail fetch optional — use placeholder fallbacks
    }
  }
} catch {
  // API unavailable — use placeholder data so the dashboard is always rendered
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
