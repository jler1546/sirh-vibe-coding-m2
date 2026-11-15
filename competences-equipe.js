import { renderNavigation } from './navigation.js';

const escape = value => String(value ?? '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));
const fullName = employee => `${employee.prenom || ''} ${employee.nom || ''}`.trim();
const initials = employee => `${employee.prenom?.[0] || ''}${employee.nom?.[0] || ''}`.toUpperCase();
let team = [];
let competencyRows = [];

function buildRows() {
  const counts = new Map();
  for (const employee of team) for (const name of String(employee.competences_cles || '').split('|').map(item => item.trim()).filter(Boolean)) {
    if (!counts.has(name)) counts.set(name, []);
    counts.get(name).push(employee);
  }
  competencyRows = [...counts.entries()].flatMap(([name, employees]) => employees.map(employee => ({ name, employee, count: employees.length })));
}

function renderKpis() {
  const names = new Set(competencyRows.map(row => row.name));
  const expertises = [...names].filter(name => competencyRows.filter(row => row.name === name).length >= 2).length;
  const average = team.length ? Math.round((competencyRows.length / team.length) * 10) : 0;
  document.getElementById('competency-kpis').innerHTML = `<article class="card competency-kpi"><span>Compétences évaluées</span><strong>${names.size}</strong><small>Réparties sur ${team.length} collaborateurs</small></article><article class="card competency-kpi"><span>Niveau de couverture</span><strong>${average}%</strong><i class="progress-track"><b style="width:${Math.min(100, average)}%"></b></i><small>Compétences clés renseignées</small></article><article class="card competency-kpi"><span>Compétences à partager</span><strong>${expertises}</strong><small>Présentes chez plusieurs collaborateurs</small></article><article class="card competency-kpi"><span>Expertises identifiées</span><strong>${team.filter(employee => String(employee.competences_cles || '').split('|').length >= 4).length}</strong><small>Collaborateurs référents</small></article>`;
}

function renderFilters() {
  const select = document.getElementById('competency-employee');
  for (const employee of [...team].sort((a, b) => fullName(a).localeCompare(fullName(b), 'fr'))) select.add(new Option(fullName(employee), employee.id));
  ['competency-search', 'competency-employee', 'competency-status'].forEach(id => document.getElementById(id).addEventListener('input', renderTable));
}

function renderTable() {
  const search = document.getElementById('competency-search').value.trim().toLocaleLowerCase('fr');
  const employeeId = document.getElementById('competency-employee').value;
  const status = document.getElementById('competency-status').value;
  const rows = competencyRows.filter(row => (!search || row.name.toLocaleLowerCase('fr').includes(search)) && (!employeeId || row.employee.id === employeeId) && (!status || status === 'expertise' && row.count >= 2 || status === 'rare' && row.count === 1));
  document.getElementById('competency-count').textContent = `${rows.length} compétence${rows.length > 1 ? 's' : ''}`;
  document.getElementById('competency-rows').innerHTML = rows.map(row => `<tr><td><strong>${escape(row.name)}</strong></td><td><div class="competency-person"><span class="initials">${escape(initials(row.employee))}</span><span>${escape(fullName(row.employee))}<small>${escape(row.employee.intitule_poste || '')}</small></span></div></td><td><div class="competency-meter"><i><b style="width:${Math.min(100, row.count / team.length * 100)}%"></b></i><span>${Math.round(row.count / team.length * 100)}%</span></div></td><td><span class="competency-dot ${row.count === 1 ? 'rare' : 'common'}"></span>${row.count === 1 ? 'Rare' : 'Partagée'}</td><td>${row.count === 1 ? 'À développer' : 'Stable'}</td><td><span class="competency-status ${row.count === 1 ? 'priority' : row.count >= 3 ? 'expert' : 'progress'}">${row.count === 1 ? 'À développer' : row.count >= 3 ? 'Expertise' : 'En progression'}</span></td></tr>`).join('') || '<tr><td colspan="6" class="muted">Aucune compétence ne correspond à votre recherche.</td></tr>';
}

function renderWatch() {
  const counts = new Map();
  for (const row of competencyRows) counts.set(row.name, (counts.get(row.name) || 0) + 1);
  const entries = [...counts.entries()].sort((a, b) => a[1] - b[1]);
  const rare = entries.filter(([, count]) => count === 1).slice(0, 3);
  document.getElementById('competency-watch-items').innerHTML = rare.map(([name], index) => `<article class="competency-watch-item"><span class="watch-number">0${index + 1}</span><div><strong>${escape(name)}</strong><small>Une seule personne identifiée</small><em>Voir le collaborateur →</em></div></article>`).join('') || '<p class="muted small">Aucun point de vigilance identifié.</p>';
}

function renderBottom() {
  const counts = new Map();
  for (const row of competencyRows) counts.set(row.name, (counts.get(row.name) || 0) + 1);
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  document.getElementById('coverage-bars').innerHTML = top.map(([name, count]) => `<div class="coverage-row"><span>${escape(name)}</span><i><b style="width:${Math.round(count / team.length * 100)}%"></b></i><strong>${Math.round(count / team.length * 100)}%</strong></div>`).join('');
  const experts = team.filter(employee => String(employee.competences_cles || '').split('|').filter(Boolean).length >= 4).sort((a, b) => b.competences_cles.split('|').length - a.competences_cles.split('|').length).slice(0, 3);
  document.getElementById('expert-items').innerHTML = experts.map(employee => `<article class="expert-item"><span class="initials">${escape(initials(employee))}</span><div><strong>${escape(fullName(employee))}</strong><small>${escape(employee.competences_cles.split('|').slice(0, 3).join(' · '))}</small></div><b>${employee.competences_cles.split('|').filter(Boolean).length}</b></article>`).join('');
  document.getElementById('expert-note').textContent = `${experts.length} collaborateur${experts.length > 1 ? 's' : ''} peuvent être mobilisés comme référents internes.`;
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
    team = data.team || [];
    buildRows();
    document.getElementById('competency-scope').textContent = `${team.length} collaborateurs · données des profils actuels`;
    renderKpis(); renderFilters(); renderTable(); renderWatch(); renderBottom();
  } catch (error) {
    const element = document.getElementById('competency-error');
    element.textContent = error.message;
    element.hidden = false;
  }
}
init();
