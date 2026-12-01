import { NAV_ITEMS, navigationIcon, renderNavigation, PERFORMANCE_HOME } from './navigation.js';
import { icon } from './ui-icons.js';
// Pictogramme propre à chaque rubrique (l'icône du module était répétée sur toutes les tuiles).
const TOPIC_ICONS = { 'Campagnes': 'calendar', 'Entretiens': 'clipboard', 'Entretiens de mon équipe': 'clipboard', 'Objectifs': 'star', 'Objectifs de mon équipe': 'star', 'Compétences': 'graduation', 'Compétences clés de mon équipe': 'graduation', 'Historique': 'clock', 'Historique de mon équipe': 'clock', 'Matrice 9-box': 'chart', 'Matrice 9 box de mon équipe': 'chart', 'Potentiels': 'arrowUp', 'Mes demandes': 'document', 'Planning des absences': 'calendar', 'Demandes à valider': 'checkCircle', 'Compteurs CP / RTT': 'clock' };

const response = await fetch('/api/core/context?scope=session');
if (response.status === 401) window.location.replace('index.html');
if (!response.ok) throw new Error('Session indisponible');
const context = await response.json();
const { role } = context;
// Entretiens & performance : plus de page de cartes, on arrive directement sur les rubriques en onglets (anciens liens compris).
if (new URLSearchParams(location.search).get('module') === 'performance' && PERFORMANCE_HOME[role]) location.replace(PERFORMANCE_HOME[role]);

const content = {
  gta: [
    ['Mes demandes', 'Déclarer une absence et suivre sa validation.'],
    ['Planning des absences', 'Consulter les absences de la semaine sur le périmètre autorisé.'],
    ['Demandes à valider', 'Examiner les demandes de l’équipe et les valider ou les refuser.'],
    ['Compteurs CP / RTT', 'Consulter les soldes et les durées demandées.'],
    ['Historique', 'Retrouver les absences des douze derniers mois.']
  ],
  performance: role === 'MANAGER' ? [
    ['Entretiens de mon équipe', 'Préparer, suivre et finaliser les entretiens des collaborateurs de votre équipe.', 'available', 'entretiens-equipe.html'],
    ['Objectifs de mon équipe', 'Suivre l’avancement des objectifs individuels et collectifs de vos collaborateurs.', 'available', 'objectifs-equipe.html'],
    ['Compétences clés de mon équipe', 'Cartographier les expertises présentes et repérer les besoins de développement.', 'available', 'competences-equipe.html'],
    ['Matrice 9 box de mon équipe', 'Visualiser les niveaux de performance et de potentiel des collaborateurs de votre équipe.', 'available', 'performance-9box.html'],
    ['Mon entretien et mes objectifs', 'Préparer votre propre entretien, suivre vos objectifs et retrouver votre historique.', 'available', 'entretiens.html']
  ] : role === 'RH_ADMIN' ? [
    ['Campagnes d’entretiens', 'Lancer les campagnes, suivre leur avancement et relancer les retardataires.', 'available', 'rh-entretiens.html#campagnes'],
    ['Consulter les entretiens', 'Retrouver n’importe quel entretien, toutes campagnes confondues, et lire son contenu.', 'available', 'rh-entretiens.html#entretiens'],
    ['Objectifs de l’entreprise', 'Suivre les objectifs fixés lors des entretiens annuels et leur progression.', 'available', 'rh-entretiens.html#objectifs'],
    ['Compétences clés de l’entreprise', 'Cartographier les compétences et repérer les expertises rares ou à partager.', 'available', 'rh-entretiens.html#competences'],
    ['Matrice 9-box de l’entreprise', 'Positionner les collaborateurs selon leur performance et leur potentiel, et définir les potentiels.', 'available', 'rh-entretiens.html#9box']
  ] : [
    ['Campagnes', 'Définir la population, les dates et suivre l’avancement.', 'planned'],
    ['Entretiens', 'Préparer les bilans, évaluer les compétences et finaliser les formulaires.', 'planned'],
    ['Objectifs', 'Définir les objectifs et suivre leur progression.', 'planned'],
    ['Historique', 'Consulter les entretiens précédents et leurs documents.', 'planned'],
    ['Matrice 9-box', 'Analyser performance et potentiel avec les profils habilités.', 'planned']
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
  // Toutes les rubriques sont disponibles : le message « restent à construire » n'a plus lieu d'être.
  if (content[module.id].every(([, , status]) => status === 'available')) document.querySelector('#module-notice').hidden = true;
  for (const [title, description, status, href] of content[module.id]) {
    const card = document.createElement('article');
    card.className = `card module-topic${status === 'available' ? '' : ' planned'}`;
    const badge = status === 'available' ? 'Disponible' : 'À construire';
    const linkHref = href || '#';
    const link = status === 'available'
      ? `<a class="secondary module-topic-link" href="${linkHref}">Ouvrir la rubrique</a>`
      : '';
    card.innerHTML = `<span class="tile-icon ${module.tone}">${TOPIC_ICONS[title] ? icon(TOPIC_ICONS[title]) : navigationIcon(module.icon)}</span><span class="badge">${status === 'available' ? icon('checkCircle', { size: 14 }) : ''}${badge}</span><h2></h2><p></p>${link}`;
    card.querySelector('h2').textContent = title;
    card.querySelector('p').textContent = description;
    if (href) {
      const link = card.querySelector('.module-topic-link');
      link.href = href;
      link.innerHTML = `${icon('arrowRight', { size: 16 })}<span>Ouvrir la rubrique</span>`;
    }
    topics.append(card);
  }
} else {
  renderNavigation('', role, context);
  // Rubrique inconnue : le titre redevient visible pour expliquer l’erreur.
  document.querySelector('.page-heading').classList.remove('heading-visually-hidden');
  document.querySelector('#module-title').textContent = 'Rubrique introuvable';
  document.querySelector('#module-description').textContent = 'Choisissez une rubrique dans le menu ou revenez à l’accueil.';
  document.querySelector('#module-notice').hidden = true;
}
