// performance-9box.js — Matrice 9-box de mon équipe (manager) : même matrice et même fiche que la vue RH
// (nine-box-page.js), en lecture seule : pas de saisie du potentiel ni de mode Liste.
import { renderNavigation } from './navigation.js';
import { renderNineBoxPage } from './nine-box-page.js';

function showError(message) {
  const element = document.getElementById('perf-error');
  element.textContent = message;
  element.hidden = false;
}

async function init() {
  try {
    const contextResponse = await fetch('/api/core/context?scope=session');
    if (contextResponse.status === 401) { window.location.replace('index.html'); return; }
    if (!contextResponse.ok) { showError('Session indisponible.'); return; }
    const context = await contextResponse.json();
    renderNavigation('performance', context.role, context);
    if (context.role === 'COLLABORATEUR') { showError('La matrice 9 box est confidentielle. Elle est réservée aux managers et aux RH.'); return; }
    const response = await fetch('/api/performance/team-reviews');
    if (!response.ok) { showError('Impossible de charger les données de l’équipe.'); return; }
    const data = await response.json();
    const team = data.team || [], services = data.services || {};
    if (!team.length) { showError('Aucun collaborateur dans votre équipe pour alimenter la matrice.'); return; }
    const people = team.map(m => ({
      id: m.id, prenom: m.prenom, nom: m.nom, poste: m.intitule_poste || '', classification: m.classification || '', serviceLabel: services[m.code_service] || m.code_service || '', managerName: '',
      evaluations: (m.reviews || []).map(r => ({ annee: r.annee, evaluation: r.evaluation_globale, entretien_id: r.id })),
      potentiel: m.potentiel ? Number(m.potentiel) : null
    }));
    renderNineBoxPage(document.getElementById('perf-root'), people, { editable: false, exportName: 'matrice-9-box-equipe.csv', openEntretien: id => { location.href = `entretien-manager.html?id=${encodeURIComponent(id)}`; } });
  } catch (error) {
    showError('Une erreur est survenue lors du chargement de la matrice. ' + (error?.message || ''));
  }
}

init();
