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

const coordinateData = {
  'DEMO-01': {
    telephone_professionnel: '01 23 45 67 89',
    email_personnel: 'camille.exemple@perso.fr',
    telephone_personnel: '06 12 34 56 78',
    adresse_personnelle: '12 rue des Lilas',
    code_postal_personnel: '75011', ville_personnelle: 'Paris', pays_personnel: 'France',
    code_etablissement: 'ETAB-01', libelle_etablissement: 'Siège Paris',
    adresse_professionnelle: '15 avenue des Champs-Élysées',
    code_postal_professionnel: '75008', ville_professionnelle: 'Paris', pays_professionnel: 'France'
  },
  'DEMO-02': {
    telephone_professionnel: '01 23 45 67 90',
    email_personnel: 'alex.exemple@perso.fr',
    telephone_personnel: '06 23 45 67 89',
    adresse_personnelle: '8 boulevard Voltaire',
    code_postal_personnel: '75011', ville_personnelle: 'Paris', pays_personnel: 'France',
    code_etablissement: 'ETAB-01', libelle_etablissement: 'Siège Paris',
    adresse_professionnelle: '15 avenue des Champs-Élysées',
    code_postal_professionnel: '75008', ville_professionnelle: 'Paris', pays_professionnel: 'France'
  },
  'DEMO-03': {
    telephone_professionnel: '01 23 45 67 91',
    email_personnel: 'lou.exemple@perso.fr',
    telephone_personnel: '06 34 56 78 90',
    adresse_personnelle: '3 rue de Rivoli',
    code_postal_personnel: '75004', ville_personnelle: 'Paris', pays_personnel: 'France',
    code_etablissement: 'ETAB-01', libelle_etablissement: 'Siège Paris',
    adresse_professionnelle: '15 avenue des Champs-Élysées',
    code_postal_professionnel: '75008', ville_professionnelle: 'Paris', pays_professionnel: 'France'
  },
  'DEMO-04': {
    telephone_professionnel: '01 23 45 67 92',
    email_personnel: 'sacha.exemple@perso.fr',
    telephone_personnel: '06 45 67 89 01',
    adresse_personnelle: '25 rue du Faubourg Saint-Antoine',
    code_postal_personnel: '75012', ville_personnelle: 'Paris', pays_personnel: 'France',
    code_etablissement: 'ETAB-02', libelle_etablissement: 'Agèle Lyon',
    adresse_professionnelle: '4 place Bellecour',
    code_postal_professionnel: '69002', ville_professionnelle: 'Lyon', pays_professionnel: 'France'
  }
};

const collaborateurs = profiles.map(([id, prenom, nom, role, id_manager, code_service, intitule_poste]) => ({
  id, prenom, nom, role, id_manager, code_service, intitule_poste,
  email: id.toLowerCase() + '@synapse360.test',
  niveau_formation: 'Bac +3',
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
  salaire_brut_mensuel: 3000, solde_cp: 15, solde_rtt: 5, photo: null, documents: [],
  ...coordinateData[id]
}));
export const demoData = { services, collaborateurs };

export function demoReadResult(pathname, user, scope, body) {
  if (pathname === '/api/ged/demandes-list') return { demandes: [] };
  if (!scope.some(emp => emp.id === body?.empId)) return null;
  if (pathname === '/api/ged/list') return { documents: [] };
  if (pathname === '/api/ged/collecte-get') return { collecte: null };
  if (pathname === '/api/ged/self-service' && body.empId === user.id) {
    const c = coordinateData[user.id] || {};
    return {
      info: {
        id: user.id, nom: user.nom, prenom: user.prenom,
        email: user.email, date_naissance: user.date_naissance,
        hasPhoto: !!user.photo,
        telephone_professionnel: c.telephone_professionnel || null,
        email_personnel: c.email_personnel || null,
        telephone_personnel: c.telephone_personnel || null,
        adresse_personnelle: c.adresse_personnelle || null,
        code_postal_personnel: c.code_postal_personnel || null,
        ville_personnelle: c.ville_personnelle || null,
        pays_personnel: c.pays_personnel || null
      },
      workplace: {
        code_etablissement: c.code_etablissement || null,
        libelle_etablissement: c.libelle_etablissement || null,
        adresse_professionnelle: c.adresse_professionnelle || null,
        code_postal_professionnel: c.code_postal_professionnel || null,
        ville_professionnelle: c.ville_professionnelle || null,
        pays_professionnel: c.pays_professionnel || null
      }
    };
  }
  return null;
}
