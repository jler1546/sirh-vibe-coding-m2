import { renderNavigation } from './navigation.js';

const statusLabels = { 'on-track': 'En bonne voie', risk: 'À risque', late: 'En retard', done: 'Atteint' };
const statusClasses = { 'on-track': 'objective-on-track', risk: 'objective-risk', late: 'objective-late', done: 'objective-done' };
const objectiveNames = ['Améliorer la satisfaction client', 'Développer la visibilité de la marque', 'Optimiser le parcours d’inscription', 'Réduire les incidents de production', 'Structurer le suivi des projets', 'Renforcer la qualité de service', 'Automatiser les tâches récurrentes', 'Partager les connaissances'];
const descriptions = ['Satisfaction à 90 %', '12 contenus publiés par mois', 'Taux de conversion +15 %', 'Moins de 3 incidents par mois', '100 % des projets documentés'];
let objectives = [];

const fullName = person => `${person.prenom || ''} ${person.nom || ''}`.trim();
const initials = person => `${person.prenom?.[0] || ''}${person.nom?.[0] || ''}`.toUpperCase();
const escape = value => String(value ?? '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));
const formatDate = date => new Date(`${date}T12:00:00`).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });

function buildObjectives(team) {
  const progress = [75, 60, 40, 85, 100, 68, 52, 92];
  const statuses = ['on-track', 'risk', 'late', 'on-track', 'done', 'on-track', 'risk', 'done'];
  const dates = ['2026-12-31', '2026-11-30', '2026-10-31', '2026-12-31', '2026-11-06', '2026-12-15'];
  return team.flatMap((person, personIndex) => [0, 1, 2].map((offset, offsetIndex) => { const index = (personIndex * 3 + offset) % objectiveNames.length; return { id: `${person.id}-${offset}`, name: objectiveNames[index], description: descriptions[index % descriptions.length], person, progress: progress[index], status: statuses[index], dueDate: dates[index % dates.length], type: offsetIndex === 0 ? 'Individuel' : 'Performance' }; }));
}

function filteredObjectives() {
  const search = document.getElementById('objective-search').value.trim().toLocaleLowerCase('fr');
  const employee = document.getElementById('employee-filter').value;
  const status = document.getElementById('objective-status-filter').value;
  return objectives.filter(objective => (!search || `${objective.name} ${fullName(objective.person)}`.toLocaleLowerCase('fr').includes(search)) && (!employee || objective.person.id === employee) && (!status || objective.status === status));
}

function renderKpis() {
  const active = objectives.length;
  const average = active ? Math.round(objectives.reduce((sum, objective) => sum + objective.progress, 0) / active) : 0;
  const late = objectives.filter(objective => objective.status === 'late').length;
  const done = objectives.filter(objective => objective.status === 'done').length;
  document.getElementById('objective-kpis').innerHTML = [['Objectifs actifs', active, `Répartis entre ${new Set(objectives.map(objective => objective.person.id)).size} collaborateurs`, ''], ['Avancement moyen', `${average} %`, 'Sur l’ensemble des objectifs actifs', 'progress'], ['Objectifs en retard', late, 'Nécessitent une action de suivi', 'danger'], ['Objectifs atteints', done, `sur ${active} objectifs de l’année`, '']].map(([label, value, note, tone]) => `<article class="card objective-kpi ${tone}"><span>${label}</span><strong>${value}</strong>${tone === 'progress' ? `<i class="progress-track"><b style="width:${average}%"></b></i>` : ''}<small>${note}</small></article>`).join('');
}

function renderRows() {
  const rows = filteredObjectives();
  document.getElementById('objective-count').textContent = `${objectives.length} objectifs`;
  document.getElementById('objective-summary').textContent = rows.length ? `1–${Math.min(rows.length, 5)} sur ${objectives.length} objectifs` : 'Aucun objectif trouvé';
  document.getElementById('objective-rows').innerHTML = rows.slice(0, 8).map(objective => `<tr><td><strong>${escape(objective.name)}</strong><small>${escape(objective.description)}</small></td><td><div class="person"><span class="initials">${escape(initials(objective.person))}</span>${escape(fullName(objective.person))}</div></td><td>${formatDate(objective.dueDate)}</td><td><div class="objective-progress"><i class="progress-track"><b style="width:${objective.progress}%"></b></i><span>${objective.progress} %</span></div></td><td><span class="objective-status ${statusClasses[objective.status]}">${statusLabels[objective.status]}</span></td></tr>`).join('');
}

function renderPriorities() {
  const groups = [['late', 'Objectifs en retard', 'Revoir les échéances avec l’équipe', 'Voir les objectifs en retard'], ['risk', 'Objectifs à risque', 'Identifier les besoins et les freins', 'Voir les objectifs à risque'], ['on-track', 'Échéances cette semaine', 'Faire le point sur les priorités', 'Voir les échéances']];
  document.getElementById('objective-priorities').innerHTML = groups.map(([status, title, note, link]) => `<button type="button" class="priority-item" data-objective-priority="${status}"><span class="priority-count">${String(objectives.filter(objective => objective.status === status).length).padStart(2, '0')}</span><span><strong>${title}</strong><small>${note}</small><em>${link} →</em></span></button>`).join('');
  document.querySelectorAll('[data-objective-priority]').forEach(button => button.addEventListener('click', () => { document.getElementById('objective-status-filter').value = button.dataset.objectivePriority; renderRows(); document.querySelector('.objective-list-card').scrollIntoView({ behavior: 'smooth', block: 'start' }); }));
}

function renderCollective() {
  const items = [['Satisfaction client', 'Atteindre un score de satisfaction de 90 %', '31 déc. 2026', 72], ['Qualité de livraison', 'Livrer 95 % des projets dans les délais', '31 déc. 2026', 65], ['Partage des connaissances', 'Organiser 10 ateliers internes sur l’année', '15 déc. 2026', 80]];
  document.getElementById('collective-objectives').innerHTML = items.map(([title, description, date, progress]) => `<article class="card campaign-card"><h3>${title}</h3><p>${description}</p><div><small>Échéance : ${date}</small><strong>${progress} %</strong></div><i class="progress-track"><b style="width:${progress}%"></b></i><button type="button" class="text-button">Voir l’objectif →</button></article>`).join('');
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
    objectives = buildObjectives(data.team || []);
    const connected = context.collaborateurs.find(person => person.id === context.connectedUserId);
    document.getElementById('team-scope').textContent = `Équipe de ${connected?.prenom || ''} · ${new Set(objectives.map(objective => objective.person.id)).size} collaborateurs`;
    const employeeFilter = document.getElementById('employee-filter');
    for (const person of data.team || []) employeeFilter.add(new Option(fullName(person), person.id));
    renderKpis(); renderRows(); renderPriorities(); renderCollective();
    ['objective-search', 'employee-filter', 'objective-status-filter', 'year-filter'].forEach(id => document.getElementById(id).addEventListener('input', renderRows));
  } catch (error) { const element = document.getElementById('objectives-error'); element.textContent = error.message; element.hidden = false; }
}

const recommendationsDialog = document.getElementById('recommendations-dialog');
document.getElementById('recommendations-button').onclick = () => recommendationsDialog.showModal();
document.getElementById('recommendations-close').onclick = () => recommendationsDialog.close();
document.getElementById('recommendations-cancel').onclick = () => recommendationsDialog.close();
recommendationsDialog.addEventListener('click', event => { if (event.target === event.currentTarget) recommendationsDialog.close(); });
init();
