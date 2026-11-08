import { NAV_ITEMS, navigationIcon, renderNavigation } from './navigation.js';

const response = await fetch('/api/core/context');
if (response.status === 401) window.location.replace('index.html');
if (!response.ok) throw new Error('Session indisponible');
const context = await response.json();
const { role } = context;

const content = {
  gta: [
    ['Mes demandes', 'Déclarer une absence et suivre sa validation.'],
    ['Planning des absences', 'Consulter les absences de la semaine sur le périmètre autorisé.'],
    ['Demandes à valider', 'Examiner les demandes de l’équipe et les valider ou les refuser.'],
    ['Compteurs CP / RTT', 'Consulter les soldes et les durées demandées.'],
    ['Historique', 'Retrouver les absences des douze derniers mois.']
  ],
  performance: [
    ['Campagnes d’entretiens', 'Définir la population, les dates et suivre l’avancement.', ['RH_ADMIN']],
    ['Entretiens', 'Préparer les bilans, évaluer les compétences et finaliser les formulaires.', null, 'entretiens.html'],
    ['Objectifs', 'Définir les objectifs et suivre leur progression.'],
    ['Historique', 'Consulter les entretiens précédents et leurs documents.'],
    ['Matrice 9-box', 'Analyser performance et potentiel avec les profils habilités.']
  ]
};
const moduleId = new URLSearchParams(location.search).get('module') || 'gta';
const module = NAV_ITEMS.find(item => item.id === moduleId && Object.hasOwn(content, item.id));
if (module) {
  renderNavigation(module.id, role, context);
  document.title = `${module.label} — Synapse 360`;
  document.querySelector('#module-name').textContent = module.label;
  document.querySelector('#module-title').textContent = module.label;
  document.querySelector('#module-description').textContent = module.description;
  const topics = document.querySelector('#module-topics');
  for (const [title, description, allowedRoles, href] of content[module.id]) {
    if (allowedRoles && !allowedRoles.includes(role)) continue;
    const card = document.createElement('article');
    card.className = 'card module-topic';
    card.innerHTML = `<span class="tile-icon ${module.tone}">${navigationIcon(module.icon)}</span><span class="badge"></span><h2></h2><p></p>${href ? '<a class="text-button module-topic-link"></a>' : ''}`;
    card.querySelector('.badge').textContent = href ? 'Disponible' : 'À construire';
    card.querySelector('h2').textContent = title;
    card.querySelector('p').textContent = description;
    if (href) {
      const link = card.querySelector('.module-topic-link');
      link.href = href;
      link.textContent = 'Ouvrir la rubrique';
    }
    topics.append(card);
  }
} else {
  renderNavigation('', role, context);
  document.querySelector('#module-title').textContent = 'Rubrique introuvable';
  document.querySelector('#module-description').textContent = 'Choisissez une rubrique dans le menu ou revenez à l’accueil.';
  document.querySelector('#module-notice').hidden = true;
}
