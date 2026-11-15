import { renderNavigation } from './navigation.js';

const BOX_LABELS = [['Dilemme', 'Enjeu', 'Star'], ['Sous-performeur', 'Contributeur solide', 'Performeur à haut potentiel'], ['À accompagner', 'Contributeur fiable', 'Talent confirmé']];
const BOX_CLASSES = [['box-low-low', 'box-low-mid', 'box-low-high'], ['box-mid-low', 'box-mid-mid', 'box-mid-high'], ['box-high-low', 'box-high-mid', 'box-high-high']];
let allTeam = [];
let servicesMap = {};

function initials(prenom, nom) {
  return ((prenom?.[0] || '') + (nom?.[0] || '')).toUpperCase();
}

async function init() {
  try {
    const contextResponse = await fetch('/api/core/context');
    if (contextResponse.status === 401) { window.location.replace('index.html'); return; }
    if (!contextResponse.ok) { showError('Session indisponible.'); return; }
    const context = await contextResponse.json();
    renderNavigation('performance', context.role, context);
    if (context.role === 'COLLABORATEUR') { showError('La matrice 9 box est confidentielle. Elle est réservée aux managers et aux RH.'); return; }
    const response = await fetch('/api/performance/team-reviews');
    if (!response.ok) { showError('Impossible de charger les données de l’équipe.'); return; }
    const data = await response.json();
    allTeam = data.team || [];
    servicesMap = data.services || {};
    if (!allTeam.length) { showError('Aucun collaborateur dans votre équipe pour alimenter la matrice.'); return; }
    document.getElementById('perf-toolbar').hidden = false;
    document.getElementById('perf-matrix-section').hidden = false;
    populateServiceFilter();
    renderMatrix();
  } catch (error) {
    showError('Une erreur est survenue lors du chargement de la matrice. ' + (error?.message || ''));
  }
}

function populateServiceFilter() {
  const select = document.getElementById('perf-filter-service');
  select.innerHTML = '<option value="">Tous les services</option>';
  for (const [code, label] of Object.entries(servicesMap).sort((a, b) => a[1].localeCompare(b[1], 'fr'))) select.add(new Option(label, code));
  select.onchange = renderMatrix;
}

function getFilteredTeam() {
  const service = document.getElementById('perf-filter-service').value;
  return service ? allTeam.filter(employee => employee.code_service === service) : allTeam;
}

function renderMatrix() {
  const team = getFilteredTeam();
  const grid = document.getElementById('perf-matrix');
  grid.innerHTML = '';
  const employeesByBox = new Map();
  let placed = 0;
  let unplaced = 0;
  for (const employee of team) {
    if (!employee.box) { unplaced++; continue; }
    const key = `${employee.box.row}-${employee.box.col}`;
    if (!employeesByBox.has(key)) employeesByBox.set(key, []);
    employeesByBox.get(key).push(employee);
    placed++;
  }
  for (let row = 0; row < 3; row++) for (let col = 0; col < 3; col++) {
    const cell = document.createElement('div');
    cell.className = `perf-cell ${BOX_CLASSES[row][col]}`;
    const label = document.createElement('span');
    label.className = 'perf-cell-label';
    label.textContent = BOX_LABELS[row][col];
    cell.append(label);
    const employees = document.createElement('div');
    employees.className = 'perf-cell-employees';
    for (const employee of employeesByBox.get(`${row}-${col}`) || []) {
      const chip = document.createElement('span');
      chip.className = 'perf-emp-chip';
      chip.textContent = initials(employee.prenom, employee.nom);
      chip.title = `${employee.prenom} ${employee.nom} — ${employee.intitule_poste || ''}`;
      employees.append(chip);
    }
    cell.append(employees);
    grid.append(cell);
  }
  const stats = document.getElementById('perf-stats');
  stats.innerHTML = '';
  const text = document.createElement('span');
  text.className = 'perf-stats-text';
  text.textContent = `${placed} positionné${placed > 1 ? 's' : ''} · ${unplaced} sans évaluation · ${team.length} collaborateur${team.length > 1 ? 's' : ''}`;
  stats.append(text);
}

function showError(message) {
  const element = document.getElementById('perf-error');
  element.textContent = message;
  element.hidden = false;
}

init();
