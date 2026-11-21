import { renderNavigation } from './navigation.js';
import { STATUT_LABEL } from './entretiens-labels.js';
import { pageOf, pagerHtml, bindPager } from './ep-pager.js';

const ctxRes = await fetch('/api/core/context');
if (ctxRes.status === 401) window.location.replace('index.html');
if (!ctxRes.ok) throw new Error('Session indisponible');
const context = await ctxRes.json();
renderNavigation(context.role === 'COLLABORATEUR' ? 'performance-collab' : 'performance', context.role, context);

const me = context.collaborateurs?.find(c => c.id === context.connectedUserId);
const firstName = me?.prenom || 'Collaborateur';

const root = document.querySelector('#perf-dashboard');
const errorBox = document.querySelector('#list-error');
const showError = msg => { errorBox.textContent = msg; errorBox.hidden = false; };

const STATUS_STEPS = ['Brouillon', 'En cours', 'Soumis', 'Signé'];
const STATUS_LABELS = STATUT_LABEL;
const OBJECTIF_STATUTS = { 'non_demarre': 'Non démarré', 'en_cours': 'En cours', 'atteint': 'Atteint', 'non_atteint': 'Non atteint' };
const OBJECTIF_CLS = { 'non_demarre': 'muted', 'en_cours': 'warning', 'atteint': 'success', 'non_atteint': 'error' };

/* Valeurs par défaut quand le collaborateur n’a encore aucun entretien */
const EMPTY_CURRENT = { id: null, type: '', annee: '', statut: '', date_prevue: null, manager: '', dateLabel: '—' };
const EMPTY_COMPETENCES = [
  { competence: '—', note: null },
  { competence: '—', note: null },
  { competence: '—', note: null },
  { competence: '—', note: null },
];
const EMPTY_HISTORY = { date: '—', evaluation: '—' };
const EMPTY_OBJECTIFS = [];

const EMPTY_ACTIONS = [];

/** Liste paginée (15 éléments max par page, module Entretiens & performance) : remplit `container`, renvoie le pied de pagination. */
function pagedList(container, items, renderItem, unit) {
  let page = 0;
  const pagerBox = document.createElement('div');
  const draw = () => {
    const s = pageOf(items, page); page = s.page;
    container.replaceChildren(...s.items.map(renderItem));
    pagerBox.innerHTML = pagerHtml('p', s, unit);
    bindPager(pagerBox, 'p', d => { page += d; draw(); });
  };
  draw();
  return pagerBox;
}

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
function renderWelcome(current, upcoming) {
  const wrap = el('section', 'perf-welcome');
  const left = el('div', 'perf-welcome-text');
  left.append(
    el('h1', null, `Bonjour ${firstName}`),
    el('p', 'perf-welcome-sub', 'Bienvenue dans votre espace Entretiens & Performance'),
  );

  // Carte du haut : d'abord ce qui attend une action du collaborateur, sinon le prochain entretien à venir.
  const toApprove = current.id && current.statut === 'Soumis' && !current.approuve;
  const shown = toApprove || !upcoming ? current : upcoming;
  const card = el('div', 'perf-next-card');
  card.append(el('div', 'perf-next-title', toApprove ? 'Entretien à relire et approuver' : shown === upcoming ? 'Prochain entretien' : 'Mon entretien en cours'));
  const typeText = shown.type ? `${shown.type} ${shown.annee || ''}`.trim() : '—';
  const pastDate = shown.date_prevue && shown.date_prevue < today;
  card.append(
    el('p', 'perf-next-type', typeText),
    el('p', 'perf-next-date', `${pastDate ? 'Entretien du' : 'Date prévue'} : ${shown.dateLabel || 'à planifier par votre manager'}`),
    el('p', 'perf-next-status', `Statut : ${shown.statut ? (STATUS_LABELS[shown.statut] || shown.statut) : 'Aucun entretien en cours'}`),
  );
  if (shown.id && shown !== upcoming) {
    const btn = el('a', 'primary perf-next-btn', toApprove ? 'Relire et approuver' : 'Préparer mon entretien');
    btn.href = entretienLink(shown.id);
    card.append(btn);
  } else card.append(el('p', 'perf-next-status', 'Votre manager prépare l’entretien : il apparaîtra ici dès qu’il le commencera.'));
  if (toApprove && upcoming) card.append(el('p', 'perf-next-status', `Ensuite : ${upcoming.type}${upcoming.date_prevue ? `, prévu le ${upcoming.dateLabel}` : ''}.`));

  wrap.append(left, card);
  return wrap;
}

/* 2. Mes actions prioritaires */
function renderActions(actions, entretienId) {
  const section = el('section', 'card perf-block');
  section.append(el('h2', 'perf-block-title', 'Mes actions à réaliser'));

  const checklist = el('div', 'perf-checklist');
  if (actions.length === 0) {
    checklist.append(el('p', 'perf-empty', 'Aucune action à réaliser pour le moment.'));
  } else {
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

  if (!entretien.statut) {
    section.replaceChildren(el('h2', 'perf-block-title', 'Mon entretien en cours'), el('p', 'perf-empty', 'Aucun entretien en cours. Vos entretiens signés sont dans l’historique ci-dessous.'));
    return section;
  }
  section.append(meta, timeline);
  if (entretien.id) {
    const btn = el('a', 'primary perf-block-btn', 'Ouvrir l’entretien');
    btn.href = entretienLink(entretien.id);
    section.append(btn);
  }
  return section;
}

/* 4. Mes objectifs */
function renderObjectifs(objectifs, entretienId) {
  const section = el('section', 'card perf-block');
  section.append(el('h2', 'perf-block-title', objectifsAnnee?.annee ? `Mes objectifs ${objectifsAnnee.annee}` : 'Mes objectifs'));

  const total = objectifs.length;
  const counts = { atteint: 0, en_cours: 0, non_demarre: 0, non_atteint: 0 };
  for (const obj of objectifs) {
    if (counts[obj.statut] != null) counts[obj.statut]++;
  }

  const kpis = el('div', 'perf-kpi-row');
  // Les cadres filtrent la liste d'objectifs juste en dessous (un cadre à 0 n'est pas cliquable).
  const boxes = [['', 'Objectifs totaux', total, ''], ['atteint', 'Atteints', counts.atteint, 'success'], ['en_cours', 'En cours', counts.en_cours, 'warning'], ['non_demarre', 'Non démarrés', counts.non_demarre, 'muted']]
    .map(([key, label, value, variant]) => { const b = kpiBox(label, value, variant); b.dataset.filter = key; if (value) { b.classList.add('clickable'); b.tabIndex = 0; b.setAttribute('role', 'button'); b.append(el('em', 'perf-kpi-hint', key ? 'Afficher →' : 'Tout afficher')); } return b; });
  kpis.append(...boxes);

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
  }
  const renderObjective = obj => {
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
      if (obj.id) item.append(objectiveEditor(obj));
      return item;
    };
  const pagerSlot = el('div'), filterInfo = el('p', 'perf-filter-info');
  let filter = '';
  const draw = () => {
    const items = filter ? objectifs.filter(o => o.statut === filter) : objectifs;
    pagerSlot.replaceChildren(items.length ? pagedList(list, items, renderObjective, 'objectifs') : '');
    if (objectifs.length && !items.length) list.replaceChildren();
    boxes.forEach(b => { const on = b.dataset.filter === filter && filter !== ''; b.classList.toggle('active', on); const hint = b.querySelector('.perf-kpi-hint'); if (hint && b.dataset.filter) hint.textContent = on ? 'Afficher ▴' : 'Afficher →'; });
    filterInfo.hidden = !filter;
    filterInfo.innerHTML = filter ? `Filtre : ${OBJECTIF_STATUTS[filter]} (${items.length}) · <button type="button" class="text-button">Tout afficher</button>` : '';
    filterInfo.querySelector('button')?.addEventListener('click', () => { filter = ''; draw(); });
  };
  boxes.forEach(b => { if (!b.classList.contains('clickable')) return; const go = () => { filter = b.dataset.filter === filter ? '' : b.dataset.filter; draw(); }; b.addEventListener('click', go); b.addEventListener('keydown', e => { if (e.key === 'Enter') go(); }); });
  if (objectifs.length) draw();
  const objPager = pagerSlot;

  section.append(kpis, progWrap, chart, legend, filterInfo, list, objPager);
  if (!objectifs.length) section.append(el('p', 'perf-empty', 'Les objectifs de l’année sont fixés lors de l’entretien annuel signé de l’année précédente.'));
  return section;
}

/* Mise à jour du statut d'un objectif par le collaborateur (CDC §7.4) */
function objectiveEditor(obj) {
  const box = el('div', 'ep-objective-edit');
  const select = el('select');
  select.setAttribute('aria-label', 'Statut de l’objectif');
  for (const label of Object.values(OBJECTIF_STATUTS)) { const o = new Option(label, label); o.selected = label === OBJECTIF_STATUTS[obj.statut]; select.add(o); }
  const input = el('input');
  input.maxLength = 1000; input.placeholder = 'Commentaire de suivi'; input.value = obj.commentaire || '';
  input.setAttribute('aria-label', 'Commentaire de suivi');
  const button = el('button', 'secondary', 'Mettre à jour');
  button.type = 'button';
  const info = el('span', 'ep-history', obj.historique?.length ? `${obj.historique.length} mise(s) à jour` : '');
  button.onclick = async () => {
    button.disabled = true;
    const res = await fetch('/api/ep/objectif', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: obj.id, statut_suivi: select.value, commentaire_suivi: input.value }) });
    const data = await res.json().catch(() => null);
    if (!res.ok) { showError(data?.error || 'Mise à jour impossible.'); button.disabled = false; return; }
    location.reload();
  };
  box.append(select, input, button, info);
  return box;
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
  const compPager = pagedList(list, competences, comp => {
    const note = comp.note != null ? Number(comp.note) : null;
    const max = 5;
    const pct = note != null ? (note / max) * 100 : 0;
    const row = el('div', 'perf-competence-row');
    row.append(
      el('span', 'perf-competence-name', comp.competence || '—'),
      el('span', 'perf-competence-note', note != null ? `${note}/${max}` : '—/5'),
    );
    row.append(progressBar(pct, 'perf-comp-bar'));
    return row;
  }, 'compétences');

  section.append(list, compPager);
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

  section.append(info);
  if (history.all?.length > 1) {
    const list = el('ul', 'perf-history-list');
    const histPager = pagedList(list, history.all, h => { const li = el('li'); const a = el('a', null, `${h.campagne || h.type + ' ' + h.annee} · ${h.evaluation_globale || '—'}`); a.href = entretienLink(h.id); li.append(a); return li; }, 'entretiens');
    section.append(list, histPager);
  }
  if (latestId) {
    const btn = el('a', 'secondary perf-block-btn', 'Consulter le dernier entretien');
    btn.href = entretienLink(latestId);
    const pdf = el('a', 'text-button', 'Télécharger le compte rendu PDF');
    pdf.href = `/api/ep/pdf?id=${encodeURIComponent(latestId)}`;
    section.append(btn, pdf);
  }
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

/* ---- Main rendering : données réelles (entretiens-store, même source que les vues manager et RH) ---- */
const LABEL_TO_KEY = { 'Non démarré': 'non_demarre', 'En cours': 'en_cours', 'Atteint': 'atteint', 'Non atteint': 'non_atteint' };
let currentEnt = { ...EMPTY_CURRENT };
let upcomingEnt = null;
let today = new Date().toISOString().slice(0, 10);
let actions = EMPTY_ACTIONS;
let objectifs = EMPTY_OBJECTIFS;
let competences = EMPTY_COMPETENCES;
let history = { ...EMPTY_HISTORY };
let latestId = null;
let objectifsAnnee = null;
try {
  const res = await fetch('/api/ep/collaborateur/dashboard');
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error || 'Tableau de bord indisponible.');
  const cur = data.current;
  if (data.today) today = data.today;
  if (data.upcoming) upcomingEnt = { ...EMPTY_CURRENT, type: data.upcoming.campagne, annee: '', statut: 'Brouillon', manager: data.upcoming.manager, date_prevue: data.upcoming.date_prevue, dateLabel: data.upcoming.date_prevue ? formatDate(data.upcoming.date_prevue) : '' };
  if (cur) {
    currentEnt = { id: cur.id, type: cur.type, annee: cur.annee, statut: cur.statut, date_prevue: cur.date_prevue, manager: cur.manager, dateLabel: formatDate(cur.date_prevue), campagne: cur.campagne, approuve: Boolean(cur.approuve_par_collaborateur) };
    actions = [
      { label: 'Rédiger mon bilan (section 1)', done: Boolean(cur.bilan_collaborateur) },
      { label: 'Exprimer mes souhaits d’évolution (section 4)', done: Boolean(cur.souhaits_evolution) }
    ];
    if (cur.statut === 'Soumis' || cur.approuve_par_collaborateur) actions.push({ label: 'Relire et approuver mon entretien (« Vu et approuvé »)', done: Boolean(cur.approuve_par_collaborateur) });
  } else if (upcomingEnt) {
    currentEnt = { ...upcomingEnt };
    upcomingEnt = null;
  }
  if (data.competences?.length) competences = data.competences;
  objectifsAnnee = data.objectifs;
  objectifs = (data.objectifs?.objectifs || []).map(o => ({ id: o.id, libelle: o.libelle, indicateur: o.indicateur, echeance: o.echeance, commentaire: o.commentaire_suivi, date_maj: o.date_derniere_maj, statut: LABEL_TO_KEY[o.statut_suivi] || 'non_demarre', statutLabel: o.statut_suivi, poids: o.poids, historique: o.historique || [] }));
  const last = data.historique?.[0];
  if (last) { latestId = last.id; history = { date: formatDate(last.date_signature), evaluation: last.evaluation_globale || '—', campagne: last.campagne, all: data.historique }; }
} catch (error) {
  showError(error.message);
}

const frag = document.createDocumentFragment();
frag.append(renderWelcome(currentEnt, upcomingEnt));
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
