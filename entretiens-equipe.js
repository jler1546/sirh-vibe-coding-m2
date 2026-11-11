import { renderNavigation } from './navigation.js';

const statusLabels = { prepare: 'À préparer', planned: 'Planifié', progress: 'En cours', done: 'Validé', late: 'En retard' };
const statusClasses = { prepare: 'status-prepare', planned: 'status-planned', progress: 'status-progress', done: 'status-done', late: 'status-late' };
const types = ['Entretien annuel', 'Entretien professionnel', 'Point intermédiaire'];
let interviews = [];

const initials = person => `${person.prenom?.[0] || ''}${person.nom?.[0] || ''}`.toUpperCase();
const fullName = person => `${person.prenom || ''} ${person.nom || ''}`.trim();
const formatDate = date => new Date(`${date}T12:00:00`).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
const escape = value => String(value ?? '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));

function makeInterview(person, index, review) {
  const statusOrder = ['prepare', 'planned', 'progress', 'done', 'late'];
  const status = statusOrder[index % statusOrder.length];
  const dates = ['2026-11-23', '2026-11-16', '2026-11-11', '2026-11-05', '2026-11-05'];
  return { person, type: types[index % types.length], date: dates[index % dates.length], status, review };
}

function filteredInterviews() {
  const search = document.getElementById('employee-search').value.trim().toLocaleLowerCase('fr');
  const type = document.getElementById('type-filter').value;
  const status = document.getElementById('status-filter').value;
  return interviews.filter(item => (!search || fullName(item.person).toLocaleLowerCase('fr').includes(search)) && (!type || item.type === type) && (!status || item.status === status));
}

function renderKpis() {
  const counts = Object.fromEntries(Object.keys(statusLabels).map(status => [status, interviews.filter(item => item.status === status).length]));
  const completed = counts.done;
  const total = interviews.length;
  const completion = total ? Math.round((completed / total) * 100) : 0;
  const kpis = [
    ['Entretiens à réaliser', counts.prepare + counts.late, `sur ${total} entretiens de campagne`, ''],
    ['Entretiens planifiés', counts.planned, 'Prochain entretien · 16 novembre', ''],
    ['Entretiens en retard', counts.late, 'À reprogrammer en priorité', 'danger'],
    ['Taux de réalisation', `${completion} %`, `${completed} entretiens sur ${total} finalisés`, 'rate']
  ];
  document.getElementById('interview-kpis').innerHTML = kpis.map(([label, value, note, tone]) => `<article class="card interview-kpi ${tone}"><span>${label}</span><strong>${value}</strong>${tone === 'rate' ? `<i class="progress-track"><b style="width:${completion}%"></b></i>` : ''}<small>${note}</small></article>`).join('');
}

function renderRows() {
  const rows = filteredInterviews();
  document.getElementById('result-count').textContent = `${rows.length} entretien${rows.length > 1 ? 's' : ''}`;
  document.getElementById('table-summary').textContent = rows.length ? `1–${rows.length} sur ${interviews.length} entretiens` : 'Aucun entretien trouvé';
  document.getElementById('interview-rows').innerHTML = rows.map((item, index) => `<tr><td><div class="person"><span class="initials">${escape(initials(item.person))}</span><span><strong>${escape(fullName(item.person))}</strong><small>${escape(item.person.intitule_poste || 'Collaborateur')}</small></span></div></td><td>${item.type}</td><td>${formatDate(item.date)}</td><td><span class="interview-status ${statusClasses[item.status]}">${statusLabels[item.status]}</span></td><td><button type="button" class="table-action" data-interview-index="${interviews.indexOf(item)}">${item.status === 'done' ? 'Consulter le compte-rendu' : item.status === 'progress' ? 'Compléter' : 'Préparer'}</button></td></tr>`).join('');
  document.querySelectorAll('[data-interview-index]').forEach(button => button.addEventListener('click', () => openInterview(interviews[Number(button.dataset.interviewIndex)])));
}

function renderPriorities() {
  const groups = [['prepare', 'Entretiens à préparer', 'Préparer les prochains échanges', 'Voir les entretiens'], ['progress', 'Comptes-rendus à valider', 'Finaliser les échanges terminés', 'Voir les comptes-rendus'], ['late', 'Entretiens en retard', 'Reprogrammer les rendez-vous', 'Voir les retards']];
  document.getElementById('priority-items').innerHTML = groups.map(([status, title, note, link]) => `<button type="button" class="priority-item" data-priority="${status}"><span class="priority-count">${String(interviews.filter(item => item.status === status).length).padStart(2, '0')}</span><span><strong>${title}</strong><small>${note}</small><em>${link} →</em></span></button>`).join('');
  document.querySelectorAll('[data-priority]').forEach(button => button.addEventListener('click', () => { document.getElementById('status-filter').value = button.dataset.priority; renderRows(); document.querySelector('.interview-list-card').scrollIntoView({ behavior: 'smooth', block: 'start' }); }));
}

function renderCampaigns() {
  const campaigns = [['Entretien annuel', 'Faire le bilan et définir les perspectives', '75%', '6 / 8 entretiens finalisés'], ['Entretien professionnel', 'Accompagner les parcours et les compétences', '50%', '4 / 8 entretiens finalisés'], ['Point intermédiaire', 'Faire le point sur les avancées de l’équipe', '25%', '2 / 8 entretiens finalisés']];
  document.getElementById('campaign-grid').innerHTML = campaigns.map(([title, description, progress, note]) => `<article class="card campaign-card"><h3>${title}</h3><p>${description}</p><div><small>${note}</small><strong>${progress}</strong></div><i class="progress-track"><b style="width:${progress}"></b></i><button type="button" class="text-button">Voir la campagne →</button></article>`).join('');
}

function openInterview(item) {
  document.getElementById('dialog-title').textContent = fullName(item.person);
  document.getElementById('dialog-content').innerHTML = `<dl class="interview-detail-grid"><div><dt>Type</dt><dd>${item.type}</dd></div><div><dt>Date prévue</dt><dd>${formatDate(item.date)}</dd></div><div><dt>Statut</dt><dd><span class="interview-status ${statusClasses[item.status]}">${statusLabels[item.status]}</span></dd></div><div><dt>Poste</dt><dd>${escape(item.person.intitule_poste || 'Collaborateur')}</dd></div></dl><p class="muted small">Retrouvez ici les éléments de préparation, les objectifs de l’échange et le compte-rendu de cet entretien.</p>`;
  document.getElementById('dialog-primary').textContent = item.status === 'done' ? 'Consulter le compte-rendu' : 'Ouvrir l’entretien';
  document.getElementById('interview-dialog').showModal();
}

async function init() {
  try {
    const contextResponse = await fetch('/api/core/context');
    if (contextResponse.status === 401) { window.location.replace('index.html'); return; }
    if (!contextResponse.ok) throw new Error('Session indisponible');
    const context = await contextResponse.json();
    renderNavigation('performance', context.role, context);
    if (context.role !== 'MANAGER' && context.role !== 'RH_ADMIN') throw new Error('Cette rubrique est réservée aux managers et aux RH.');
    const response = await fetch('/api/performance/team-reviews');
    if (!response.ok) throw new Error('Impossible de charger les collaborateurs de votre équipe.');
    const data = await response.json();
    const team = data.team || [];
    const reviewByEmployee = new Map(team.map(person => [person.id, person.reviews?.[0]]));
    interviews = team.map((person, index) => makeInterview(person, index, reviewByEmployee.get(person.id)));
    document.getElementById('team-scope').textContent = `Équipe de ${context.collaborateurs.find(person => person.id === context.connectedUserId)?.prenom || ''} · ${team.length} collaborateurs`;
    document.getElementById('campaign-team-count').textContent = team.length;
    renderKpis(); renderRows(); renderPriorities(); renderCampaigns();
    ['employee-search', 'type-filter', 'status-filter', 'campaign-filter'].forEach(id => document.getElementById(id).addEventListener('input', renderRows));
  } catch (error) { const element = document.getElementById('interview-error'); element.textContent = error.message; element.hidden = false; }
}

document.getElementById('dialog-close').onclick = () => document.getElementById('interview-dialog').close();
document.getElementById('dialog-cancel').onclick = () => document.getElementById('interview-dialog').close();
document.getElementById('interview-dialog').addEventListener('click', event => { if (event.target === event.currentTarget) event.currentTarget.close(); });
init();
