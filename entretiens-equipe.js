// entretiens-equipe.js — Entretiens de mon équipe (MANAGER), données réelles de entretiens-store.
import { renderNavigation } from './navigation.js';
import { STATUT_LABEL } from './entretiens-labels.js';

const STATUS_CLASS = { 'Brouillon': 'status-prepare', 'En cours': 'status-progress', 'Soumis': 'status-planned', 'Signé': 'status-done' };
const STATUS_LABEL = STATUT_LABEL;
let board = { entretiens: [], campagnes: [], notifications: [] };

const $ = id => document.getElementById(id);
const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fullName = p => p ? `${p.prenom || ''} ${p.nom || ''}`.trim() : 'Collaborateur';
const initials = p => p ? `${p.prenom?.[0] || ''}${p.nom?.[0] || ''}`.toUpperCase() : '?';
const formatDate = date => date ? new Date(`${date.slice(0, 10)}T12:00:00`).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }) : 'À planifier';
const statusBadge = e => `<span class="interview-status ${STATUS_CLASS[e.statut] || ''}">${escape(STATUS_LABEL[e.statut] || e.statut)}</span>${e.retard ? ' <span class="interview-status status-late">En retard</span>' : ''}`;
const nextStep = e => e.statut === 'Signé' ? 'Consulter' : e.statut === 'Soumis' ? (e.approuve && !e.finalise ? 'Finaliser' : 'Suivre') : e.statut === 'En cours' ? 'Compléter' : 'Préparer';
const link = e => `entretien-manager.html?id=${encodeURIComponent(e.id)}`;

function filtered() {
  const q = $('employee-search').value.trim().toLocaleLowerCase('fr'), type = $('type-filter').value, status = $('status-filter').value, campaign = $('campaign-filter').value;
  return board.entretiens.filter(e => (!q || fullName(e.collaborateur).toLocaleLowerCase('fr').includes(q)) && (!type || e.type === type)
    && (!campaign || e.campagne_id === campaign) && (!status || (status === 'retard' ? e.retard : status === 'a-finaliser' ? (e.approuve && !e.finalise) : e.statut === status)))
    .sort((a, b) => Number(b.retard) - Number(a.retard) || (a.date_prevue || '9999').localeCompare(b.date_prevue || '9999'));
}

function scope() { const c = $('campaign-filter').value; return c ? board.entretiens.filter(e => e.campagne_id === c) : board.entretiens; }

function renderKpis() {
  const list = scope(), total = list.length, signed = list.filter(e => e.statut === 'Signé').length, late = list.filter(e => e.retard).length;
  const todo = list.filter(e => ['Brouillon', 'En cours'].includes(e.statut)).length;
  const next = list.filter(e => e.date_prevue && e.date_prevue >= board.today && e.statut !== 'Signé').sort((a, b) => a.date_prevue.localeCompare(b.date_prevue))[0];
  const completed = total - todo, pctOf = n => total ? Math.round(100 * n / total) : 0;
  // Mêmes indicateurs et mêmes libellés que la vue RH (onglet Campagnes).
  const kpis = [
    ['Entretiens complétés', `${pctOf(completed)} %`, `${completed} / ${total} soumis · ${todo} à réaliser`, 'rate', pctOf(completed)],
    ['Entretiens signés', `${pctOf(signed)} %`, `${signed} / ${total} signés par les deux parties`, 'rate', pctOf(signed)],
    ['Entretiens en retard', late, 'Date prévue dépassée, non soumis', 'danger'],
    ['Prochain entretien', next ? formatDate(next.date_prevue) : '—', next ? fullName(next.collaborateur) : 'Aucun entretien planifié', '']
  ];
  $('interview-kpis').innerHTML = kpis.map(([label, value, note, tone, bar]) => `<article class="card interview-kpi ${tone}"><span>${label}</span><strong>${escape(value)}</strong>${tone === 'rate' ? `<i class="progress-track"><b style="width:${bar}%"></b></i>` : ''}<small>${escape(note)}</small></article>`).join('');
}

function renderRows() {
  const rows = filtered();
  $('result-count').textContent = `${rows.length} entretien${rows.length > 1 ? 's' : ''}`;
  $('table-summary').textContent = rows.length ? `${rows.length} sur ${board.entretiens.length} entretiens` : 'Aucun entretien trouvé';
  $('interview-rows').innerHTML = rows.map(e => `<tr><td><div class="person"><span class="initials">${escape(initials(e.collaborateur))}</span><span><strong>${escape(fullName(e.collaborateur))}</strong><small>${escape(e.collaborateur?.poste || 'Collaborateur')}</small></span></div></td><td>${escape(e.campagne)}</td><td>${formatDate(e.date_prevue)}</td><td>${statusBadge(e)}</td><td><a class="table-action" href="${link(e)}">${nextStep(e)}</a></td></tr>`).join('')
    || '<tr><td colspan="5" class="muted">Aucun entretien ne correspond aux filtres.</td></tr>';
}

function renderPriorities() {
  const list = scope();
  const groups = [
    ['retard', 'Entretiens en retard', 'Date prévue dépassée : à réaliser en priorité', list.filter(e => e.retard).length],
    ['Brouillon', 'Entretiens à préparer', 'Formulaires pas encore commencés', list.filter(e => e.statut === 'Brouillon').length],
    ['En cours', 'Formulaires à terminer et soumettre', 'Compléter les 5 sections puis soumettre', list.filter(e => e.statut === 'En cours').length],
    ['a-finaliser', 'Approuvés, à finaliser', 'Cocher « Finalisé par le manager » pour signer', list.filter(e => e.approuve && !e.finalise).length]
  ].filter(g => g[3] > 0);
  // Pas de doublon avec le bandeau « Relance RH » : les relances de retard n'y sont pas répétées.
  const notes = board.notifications.filter(n => !(n.type === 'relance_campagne' && /dépassent la date prévue/.test(n.message)));
  $('priority-items').innerHTML = (groups.length ? '' : '<p class="muted small">Aucune action en attente pour votre équipe.</p>')
    + groups.map(([status, title, note, count]) => `<button type="button" class="priority-item" data-priority="${status}"><span class="priority-count" aria-label="${count} entretien${count > 1 ? 's' : ''}">${count}</span><span><strong>${title}</strong><small>${note}</small><em>Voir les entretiens →</em></span></button>`).join('')
    + (notes.length ? `<h3 class="ep-notif-title">Notifications</h3>${notes.slice(0, 5).map(n => `<p class="ep-notif">${escape(n.message)}${n.entretien_id ? ` <a href="entretien-manager.html?id=${encodeURIComponent(n.entretien_id)}">Ouvrir</a>` : ''}</p>`).join('')}` : '');
  document.querySelectorAll('[data-priority]').forEach(button => button.addEventListener('click', () => { $('status-filter').value = button.dataset.priority; renderRows(); document.querySelector('.interview-list-card').scrollIntoView({ behavior: 'smooth', block: 'start' }); }));
}

function renderRelance() {
  const late = board.entretiens.filter(e => e.retard);
  const box = $('interview-relance');
  if (!late.length) { box.hidden = true; return; }
  const byCampaign = Object.entries(late.reduce((acc, e) => ({ ...acc, [e.campagne]: (acc[e.campagne] || 0) + 1 }), {}));
  box.innerHTML = `<strong>Relance RH :</strong> ${byCampaign.map(([c, n]) => `${n} entretien${n > 1 ? 's' : ''} en retard dans « ${escape(c)} »`).join(' · ')}. <button type="button" class="text-button" id="relance-filter">Afficher les entretiens en retard</button>`;
  box.hidden = false;
  $('relance-filter').onclick = () => { $('status-filter').value = 'retard'; renderRows(); };
}

async function init() {
  try {
    const contextResponse = await fetch('/api/core/context');
    if (contextResponse.status === 401) { window.location.replace('index.html'); return; }
    if (!contextResponse.ok) throw new Error('Session indisponible');
    const context = await contextResponse.json();
    renderNavigation('performance', context.role, context);
    if (context.role !== 'MANAGER' && context.role !== 'RH_ADMIN') throw new Error('Cette rubrique est réservée aux managers et aux RH.');
    const response = await fetch('/api/ep/manager/board');
    board = await response.json();
    if (!response.ok) throw new Error(board.error || 'Impossible de charger les entretiens de votre équipe.');
    $('campaign-filter').innerHTML = '<option value="">Toutes les campagnes en cours</option>' + board.campagnes.map(c => `<option value="${escape(c.id)}">${escape(c.nom)}</option>`).join('');
    const annual = board.campagnes.find(c => c.type === 'Annuel');
    if (annual) $('campaign-filter').value = annual.id;
    $('team-scope').textContent = `Équipe de ${context.collaborateurs.find(p => p.id === context.connectedUserId)?.prenom || ''} · ${new Set(board.entretiens.map(e => e.collaborateur_id)).size} collaborateurs évalués`;
    const refresh = () => { renderKpis(); renderRows(); renderPriorities(); };
    renderRelance(); refresh();
    ['employee-search', 'type-filter', 'status-filter'].forEach(id => $(id).addEventListener('input', renderRows));
    $('campaign-filter').addEventListener('input', refresh);
    if (!board.entretiens.length) { $('interview-error').textContent = 'Aucun entretien à conduire dans les campagnes en cours.'; $('interview-error').className = 'alert-banner orange'; $('interview-error').hidden = false; }
  } catch (error) { const element = $('interview-error'); element.textContent = error.message; element.hidden = false; }
}

init();
