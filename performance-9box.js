import { renderNavigation } from './navigation.js';
import { NINE_BOX } from './entretiens-labels.js';

// Même matrice que la vue RH (entretiens-labels.js) : ligne 0 = potentiel élevé, colonne 0 = performance faible.
const boxOf = (row, col) => NINE_BOX.find(b => b.potentiel === 3 - row && b.performance === col + 1);
const TONE = ['nb-low', 'nb-mid', 'nb-high'];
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
  const waiting = [];
  for (const employee of team) {
    if (!employee.box) { unplaced++; waiting.push(employee); continue; }
    const key = `${employee.box.row}-${employee.box.col}`;
    if (!employeesByBox.has(key)) employeesByBox.set(key, []);
    employeesByBox.get(key).push(employee);
    placed++;
  }
  for (let row = 0; row < 3; row++) for (let col = 0; col < 3; col++) {
    const cell = document.createElement('div');
    const box = boxOf(row, col);
    const inBox = employeesByBox.get(`${row}-${col}`) || [];
    cell.className = `perf-cell ${TONE[col]}`;
    cell.title = box.aide;
    const head = document.createElement('div');
    head.className = 'nb-head';
    const label = document.createElement('span');
    label.className = 'perf-cell-label';
    label.textContent = box.nom;
    const count = document.createElement('span');
    count.className = 'nb-count';
    count.textContent = inBox.length;
    head.append(label, count);
    cell.append(head);
    const employees = document.createElement('div');
    employees.className = 'perf-cell-employees';
    for (const employee of inBox) {
      const chip = document.createElement('span');
      chip.className = 'nb-initials';
      chip.textContent = initials(employee.prenom, employee.nom);
      chip.setAttribute('aria-label', `${employee.prenom} ${employee.nom}`);
      chip.title = `${employee.prenom} ${employee.nom} — ${employee.intitule_poste || ''}`;
      employees.append(chip);
    }
    cell.append(employees);
    grid.append(cell);
  }
  // Toute l'équipe reste visible : les collaborateurs non positionnés sont listés sous la matrice, avec la raison.
  const list = document.getElementById('perf-unplaced-list');
  list.innerHTML = '';
  for (const employee of waiting.sort((a, b) => `${a.nom} ${a.prenom}`.localeCompare(`${b.nom} ${b.prenom}`, 'fr'))) {
    const item = document.createElement('li');
    const who = document.createElement('strong');
    who.textContent = `${employee.prenom} ${employee.nom}`;
    const why = document.createElement('span');
    why.className = 'muted small';
    why.textContent = employee.raison_non_positionne || 'Données insuffisantes';
    item.append(who, why);
    list.append(item);
  }
  document.getElementById('perf-unplaced-count').textContent = `(${waiting.length})`;
  document.getElementById('perf-unplaced').hidden = !waiting.length;
  const stats = document.getElementById('perf-stats');
  stats.innerHTML = '';
  const text = document.createElement('span');
  text.className = 'perf-stats-text';
  text.textContent = `${team.length} collaborateur${team.length > 1 ? 's' : ''} dans l’équipe · ${placed} positionné${placed > 1 ? 's' : ''}${unplaced ? ` · ${unplaced} pas encore positionné${unplaced > 1 ? 's' : ''}` : ''}`;
  stats.append(text);
}

function showError(message) {
  const element = document.getElementById('perf-error');
  element.textContent = message;
  element.hidden = false;
}

init();
