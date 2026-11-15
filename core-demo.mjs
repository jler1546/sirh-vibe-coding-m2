// Jeu de démonstration indépendant du référentiel importé.
const services = { DEMO: 'Équipe démo', RH: 'Ressources humaines', MKT: 'Marketing', TECH: 'Technique' };
const profiles = [
  ['DEMO-01', 'Camille', 'Exemple', 'COLLABORATEUR', 'DEMO-02', 'DEMO', 'Chargée de projet'],
  ['DEMO-02', 'Alex', 'Exemple', 'MANAGER', null, 'DEMO', "Responsable d'équipe"],
  ['DEMO-03', 'Lou', 'Exemple', 'RH_ADMIN', null, 'RH', 'Responsable RH'],
  ['DEMO-04', 'Sacha', 'Exemple', 'COLLABORATEUR', 'DEMO-02', 'DEMO', 'Chargé de clientèle'],
  ['DEMO-05', 'Emma', 'Rousseau', 'COLLABORATEUR', 'DEMO-02', 'MKT', 'Chef de produit junior'],
  ['DEMO-06', 'Lucas', 'Bernard', 'COLLABORATEUR', 'DEMO-02', 'MKT', 'Community manager'],
  ['DEMO-07', 'Chloé', 'Moreau', 'COLLABORATEUR', 'DEMO-02', 'TECH', 'Développeuse full-stack'],
  ['DEMO-08', 'Hugo', 'Lefebvre', 'COLLABORATEUR', 'DEMO-02', 'TECH', 'Ingénieur DevOps'],
  ['DEMO-09', 'Manon', 'Garnier', 'COLLABORATEUR', 'DEMO-02', 'MKT', 'Responsable SEO'],
  ['DEMO-10', 'Nathan', 'Faure', 'COLLABORATEUR', 'DEMO-02', 'DEMO', 'Commercial sédentaire'],
  ['DEMO-11', 'Léa', 'Mercier', 'COLLABORATEUR', 'DEMO-02', 'TECH', 'UX designer'],
  ['DEMO-12', 'Tom', 'Roux', 'COLLABORATEUR', 'DEMO-02', 'DEMO', 'Gestionnaire back-office']
];
const collaborateurs = profiles.map(([id, prenom, nom, role, id_manager, code_service, intitule_poste]) => ({
  id, prenom, nom, role, id_manager, code_service, intitule_poste,
  email: id.toLowerCase() + '@synapse360.test',
  niveau_formation: 'Bac+3',
  competences_cles: {
    'DEMO-01': 'Gestion de projet|Communication|Organisation',
    'DEMO-04': 'Relation client|Négociation|Organisation',
    'DEMO-05': 'Marketing|Analyse de données|Gestion de projet',
    'DEMO-06': 'Réseaux sociaux|Communication|Création de contenu',
    'DEMO-07': 'JavaScript|Architecture|Tests logiciels',
    'DEMO-08': 'Cloud|Linux|Automatisation',
    'DEMO-09': 'SEO|Analyse de données|Rédaction',
    'DEMO-10': 'Négociation|Relation client|Prospection',
    'DEMO-11': 'UX design|Recherche utilisateur|Prototypage',
    'DEMO-12': 'Organisation|Excel|Gestion administrative'
  }[id] || '',
  type_contrat: 'CDI', classification: 'Employé', date_embauche: '2023-04-01',
  date_naissance: '1990-06-15', date_fin_contrat: null, taux_temps_travail: 1,
  salaire_brut_mensuel: 3000, solde_cp: 15, solde_rtt: 5, photo: null, documents: []
}));
export const demoData = { services, collaborateurs };

export function demoReadResult(pathname, user, scope, body) {
  if (pathname === '/api/ged/demandes-list') return { demandes: [] };
  if (!scope.some(emp => emp.id === body?.empId)) return null;
  if (pathname === '/api/ged/list') return { documents: [] };
  if (pathname === '/api/ged/collecte-get') return { collecte: null };
  if (pathname === '/api/ged/self-service' && body.empId === user.id) {
    const { id, nom, prenom, email, date_naissance } = user;
    return { info: { id, nom, prenom, email, date_naissance, hasPhoto: false } };
  }
  return null;
}
