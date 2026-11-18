// Contrat explicite du référentiel ; aucune colonne secrète n’est exposée.
export const DOSSIER_FIELDS = [
  {
    "csv": "id_collaborateur",
    "field": "id",
    "label": "Id collaborateur",
    "group": "Identité et formation",
    "type": "text",
    "private": false
  },
  {
    "csv": "matricule_paie",
    "field": "matricule_paie",
    "label": "Matricule de paie",
    "group": "Identité et formation",
    "type": "text",
    "private": true
  },
  {
    "csv": "nom",
    "field": "nom",
    "label": "Nom",
    "group": "Identité et formation",
    "type": "text",
    "private": false
  },
  {
    "csv": "prenom",
    "field": "prenom",
    "label": "Prenom",
    "group": "Identité et formation",
    "type": "text",
    "private": false
  },
  {
    "csv": "sexe",
    "field": "sexe",
    "label": "Sexe",
    "group": "Identité et formation",
    "type": "text",
    "private": true
  },
  {
    "csv": "date_naissance",
    "field": "date_naissance",
    "label": "Date naissance",
    "group": "Identité et formation",
    "type": "date",
    "private": true
  },
  {
    "csv": "email",
    "field": "email",
    "label": "Email",
    "group": "Coordonnées",
    "type": "text",
    "private": false
  },
  {
    "csv": "telephone_professionnel",
    "field": "telephone_professionnel",
    "label": "Telephone professionnel",
    "group": "Coordonnées",
    "type": "text",
    "private": false
  },
  {
    "csv": "profil_acces",
    "field": "role",
    "label": "Profil acces",
    "group": "Identité et formation",
    "type": "text",
    "private": false
  },
  {
    "csv": "code_direction",
    "field": "code_direction",
    "label": "Code direction",
    "group": "Organisation",
    "type": "text",
    "private": false
  },
  {
    "csv": "libelle_direction",
    "field": "libelle_direction",
    "label": "Libelle direction",
    "group": "Organisation",
    "type": "text",
    "private": false
  },
  {
    "csv": "code_service",
    "field": "code_service",
    "label": "Code service",
    "group": "Organisation",
    "type": "text",
    "private": false
  },
  {
    "csv": "libelle_service",
    "field": "libelle_service",
    "label": "Libelle service",
    "group": "Organisation",
    "type": "text",
    "private": false
  },
  {
    "csv": "intitule_poste",
    "field": "intitule_poste",
    "label": "Intitule poste",
    "group": "Contrat",
    "type": "text",
    "private": false
  },
  {
    "csv": "id_manager",
    "field": "id_manager",
    "label": "Id manager",
    "group": "Organisation",
    "type": "text",
    "private": false
  },
  {
    "csv": "code_etablissement",
    "field": "code_etablissement",
    "label": "Code etablissement",
    "group": "Organisation",
    "type": "text",
    "private": false
  },
  {
    "csv": "libelle_etablissement",
    "field": "libelle_etablissement",
    "label": "Libelle etablissement",
    "group": "Organisation",
    "type": "text",
    "private": false
  },
  {
    "csv": "adresse_professionnelle",
    "field": "adresse_professionnelle",
    "label": "Adresse professionnelle",
    "group": "Coordonnées",
    "type": "text",
    "private": false
  },
  {
    "csv": "code_postal_professionnel",
    "field": "code_postal_professionnel",
    "label": "Code postal professionnel",
    "group": "Coordonnées",
    "type": "text",
    "private": false
  },
  {
    "csv": "ville_professionnelle",
    "field": "ville_professionnelle",
    "label": "Ville professionnelle",
    "group": "Coordonnées",
    "type": "text",
    "private": false
  },
  {
    "csv": "pays_professionnel",
    "field": "pays_professionnel",
    "label": "Pays professionnel",
    "group": "Coordonnées",
    "type": "text",
    "private": false
  },
  {
    "csv": "type_contrat",
    "field": "type_contrat",
    "label": "Type contrat",
    "group": "Contrat",
    "type": "text",
    "private": false
  },
  {
    "csv": "statut_collaborateur",
    "field": "statut_collaborateur",
    "label": "Statut collaborateur",
    "group": "Contrat",
    "type": "text",
    "private": false
  },
  {
    "csv": "date_embauche",
    "field": "date_embauche",
    "label": "Date embauche",
    "group": "Contrat",
    "type": "date",
    "private": false
  },
  {
    "csv": "date_entree",
    "field": "date_entree",
    "label": "Date d’entrée",
    "group": "Contrat",
    "type": "date",
    "private": false
  },
  {
    "csv": "date_fin_periode_essai_simulee",
    "field": "date_fin_periode_essai_simulee",
    "label": "Fin d’essai simulée (source CSV)",
    "group": "Contrat",
    "type": "date",
    "private": false
  },
  {
    "csv": "date_fin_contrat",
    "field": "date_fin_contrat",
    "label": "Date fin contrat",
    "group": "Contrat",
    "type": "date",
    "private": false
  },
  {
    "csv": "date_fin_alternance",
    "field": "date_fin_alternance",
    "label": "Fin d’alternance",
    "group": "Contrat",
    "type": "date",
    "private": false
  },
  {
    "csv": "date_sortie",
    "field": "date_sortie",
    "label": "Date sortie",
    "group": "Contrat",
    "type": "date",
    "private": false
  },
  {
    "csv": "motif_sortie",
    "field": "motif_sortie",
    "label": "Motif sortie",
    "group": "Contrat",
    "type": "text",
    "private": false
  },
  {
    "csv": "niveau_classification",
    "field": "classification",
    "label": "Niveau classification",
    "group": "Classification et rémunération",
    "type": "text",
    "private": false
  },
  {
    "csv": "categorie_professionnelle",
    "field": "categorie_professionnelle",
    "label": "Categorie professionnelle",
    "group": "Classification et rémunération",
    "type": "text",
    "private": false
  },
  {
    "csv": "niveau_grille_interne",
    "field": "niveau_grille_interne",
    "label": "Niveau grille interne",
    "group": "Classification et rémunération",
    "type": "text",
    "private": false
  },
  {
    "csv": "coefficient_interne_simule",
    "field": "coefficient_interne_simule",
    "label": "Coefficient interne simulé",
    "group": "Classification et rémunération",
    "type": "text",
    "private": false
  },
  {
    "csv": "salaire_brut_mensuel",
    "field": "salaire_brut_mensuel",
    "label": "Salaire brut mensuel",
    "group": "Classification et rémunération",
    "type": "number",
    "private": true
  },
  {
    "csv": "salaire_base_reference",
    "field": "salaire_base_reference",
    "label": "Salaire de base de référence",
    "group": "Classification et rémunération",
    "type": "text",
    "private": true
  },
  {
    "csv": "regime_temps_travail",
    "field": "regime_temps_travail",
    "label": "Regime temps travail",
    "group": "Temps de travail et soldes",
    "type": "text",
    "private": false
  },
  {
    "csv": "taux_temps_travail",
    "field": "taux_temps_travail",
    "label": "Taux temps travail",
    "group": "Temps de travail et soldes",
    "type": "number",
    "private": false
  },
  {
    "csv": "quotite_activite",
    "field": "quotite_activite",
    "label": "Quotité d’activité",
    "group": "Temps de travail et soldes",
    "type": "text",
    "private": false
  },
  {
    "csv": "jours_travailles",
    "field": "jours_travailles",
    "label": "Jours travaillés",
    "group": "Temps de travail et soldes",
    "type": "text",
    "private": false
  },
  {
    "csv": "heures_hebdomadaires_contractuelles",
    "field": "heures_hebdomadaires_contractuelles",
    "label": "Heures hebdomadaires contractuelles",
    "group": "Temps de travail et soldes",
    "type": "number",
    "private": false
  },
  {
    "csv": "forfait_jours_annuel",
    "field": "forfait_jours_annuel",
    "label": "Forfait jours annuel",
    "group": "Temps de travail et soldes",
    "type": "number",
    "private": false
  },
  {
    "csv": "eligible_rtt",
    "field": "eligible_rtt",
    "label": "Eligible rtt",
    "group": "Temps de travail et soldes",
    "type": "text",
    "private": false
  },
  {
    "csv": "solde_cp",
    "field": "solde_cp",
    "label": "Solde cp",
    "group": "Temps de travail et soldes",
    "type": "number",
    "private": false
  },
  {
    "csv": "solde_rtt",
    "field": "solde_rtt",
    "label": "Solde rtt",
    "group": "Temps de travail et soldes",
    "type": "number",
    "private": false
  },
  {
    "csv": "date_reference_soldes",
    "field": "date_reference_soldes",
    "label": "Date de référence des soldes",
    "group": "Temps de travail et soldes",
    "type": "date",
    "private": false
  },
  {
    "csv": "debut_periode_cp",
    "field": "debut_periode_cp",
    "label": "Début de période CP",
    "group": "Temps de travail et soldes",
    "type": "date",
    "private": false
  },
  {
    "csv": "fin_periode_cp",
    "field": "fin_periode_cp",
    "label": "Fin de période CP",
    "group": "Temps de travail et soldes",
    "type": "date",
    "private": false
  },
  {
    "csv": "niveau_formation",
    "field": "niveau_formation",
    "label": "Niveau formation",
    "group": "Identité et formation",
    "type": "text",
    "private": false
  },
  {
    "csv": "niveau_formation_complet",
    "field": "niveau_formation_complet",
    "label": "Niveau formation complet",
    "group": "Identité et formation",
    "type": "text",
    "private": false
  },
  {
    "csv": "competences_cles",
    "field": "competences_cles",
    "label": "Competences cles",
    "group": "Identité et formation",
    "type": "text",
    "private": false
  },
  {
    "csv": "email_personnel",
    "field": "email_personnel",
    "label": "Email personnel",
    "group": "Coordonnées",
    "type": "text",
    "private": true
  },
  {
    "csv": "telephone_personnel",
    "field": "telephone_personnel",
    "label": "Telephone personnel",
    "group": "Coordonnées",
    "type": "text",
    "private": true
  },
  {
    "csv": "adresse_personnelle",
    "field": "adresse_personnelle",
    "label": "Adresse personnelle",
    "group": "Coordonnées",
    "type": "text",
    "private": true
  },
  {
    "csv": "code_postal_personnel",
    "field": "code_postal_personnel",
    "label": "Code postal personnel",
    "group": "Coordonnées",
    "type": "text",
    "private": true
  },
  {
    "csv": "ville_personnelle",
    "field": "ville_personnelle",
    "label": "Ville personnelle",
    "group": "Coordonnées",
    "type": "text",
    "private": true
  },
  {
    "csv": "pays_personnel",
    "field": "pays_personnel",
    "label": "Pays personnel",
    "group": "Coordonnées",
    "type": "text",
    "private": true
  },
  {
    "csv": "categorie_personnel",
    "field": "categorie_personnel",
    "label": "Categorie personnel",
    "group": "Contrat",
    "type": "text",
    "private": false
  },
  {
    "csv": "honoraires_mensuels",
    "field": "honoraires_mensuels",
    "label": "Honoraires mensuels",
    "group": "Classification et rémunération",
    "type": "number",
    "private": true
  },
  {
    "csv": "compte_actif",
    "field": "compte_actif",
    "label": "Compte actif",
    "group": "Contrat",
    "type": "text",
    "private": false
  }
];
export function projectDossier(person, viewer) {
  const confidential = viewer?.role === 'RH_ADMIN' || viewer?.id === person.id;
  const allowed = new Set(DOSSIER_FIELDS.filter(f => confidential || !f.private).map(f => f.field));
  for (const key of ['managerName','photo','entite_juridique','code_entite_juridique','code_equipe','libelle_equipe','avatar_initiales','avatar_couleur']) allowed.add(key);
  const visible = Object.fromEntries(DOSSIER_FIELDS.filter(f => allowed.has(f.field)).map(f => [f.field, person[f.field] ?? null]));
  return {...visible, ...Object.fromEntries(Object.entries(person).filter(([key]) => allowed.has(key)))};
}
