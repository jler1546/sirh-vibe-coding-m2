// competences-equipe.js — Compétences clés de mon équipe : même page que la vue RH (competences-pilotage.js),
// limitée à l'équipe du manager (organigramme), avec la matrice de polyvalence.
import { renderNavigation } from './navigation.js';
import { renderCompetencesPage } from './competences-pilotage.js';

async function init() {
  try {
    const contextResponse = await fetch('/api/core/context?scope=session');
    if (contextResponse.status === 401) { window.location.replace('index.html'); return; }
    if (!contextResponse.ok) throw new Error('Session indisponible');
    const context = await contextResponse.json();
    renderNavigation('performance', context.role, context);
    if (context.role !== 'MANAGER' && context.role !== 'RH_ADMIN') throw new Error('Cette rubrique est réservée aux managers et aux RH.');
    const response = await fetch('/api/performance/team-reviews');
    if (!response.ok) throw new Error('Impossible de charger les collaborateurs de votre équipe.');
    const data = await response.json();
    const people = data.competencesPeople || [];
    document.getElementById('competency-scope').textContent = `${people.length} collaborateurs dans l’équipe`;
    if (!people.length) throw new Error('Aucun collaborateur rattaché à votre équipe.');
    renderCompetencesPage(document.getElementById('competency-root'), people, { mode: 'equipe', exportName: 'competences-equipe.csv' });
  } catch (error) {
    const element = document.getElementById('competency-error');
    element.textContent = error.message;
    element.hidden = false;
  }
}
init();
