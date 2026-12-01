// Règles RGPD communes au serveur et au navigateur : statuts d'effacement, durées de conservation
// et catégories de champs (libellés métier du journal).
//   - « Archivé » : ancien collaborateur dont la fiche reste nominative (obligations légales : paie, contrat),
//     retirée de l'annuaire et des listes, consultable par l'administrateur RH seulement, en lecture seule.
//   - « Anonymisé » : anonymisation définitive par généralisation (plus aucun identifiant direct ou indirect).
export const ARCHIVED = 'Archivé';
export const ANONYMIZED = 'Anonymisé';
export const isErased = person => [ARCHIVED, ANONYMIZED].includes(person?.statut_collaborateur);

export const GDPR_REASONS = {
  depart: 'Départ du collaborateur (archivage intermédiaire)',
  conservation: 'Fin de la durée de conservation',
  effacement: 'Demande d’effacement de la personne (article 17 du RGPD)',
  doublon: 'Doublon ou fiche créée par erreur',
};
// Motifs acceptés pour chaque méthode.
export const METHOD_REASONS = { archive: ['depart'], anonymize: ['conservation', 'effacement'], delete: ['doublon'] };
export const METHOD_LABELS = { archive: 'Archivage', anonymize: 'Anonymisation définitive', delete: 'Suppression définitive' };

/** Fiche effacée parce qu'elle avait été créée par erreur : jamais comptée dans les indicateurs. */
export const isDuplicateRecord = person => [person?.anonymise_motif, person?.archive_motif].includes(GDPR_REASONS.doublon);

// Durées de conservation après la sortie (en années), par catégorie de données. Valeurs par défaut à valider par le DPO.
export const CONSERVATION_CATEGORIES = [
  { key: 'paie', label: 'Bulletins de paie et éléments de paie', years: 5 },
  { key: 'contrat', label: 'Contrat de travail et dossier administratif', years: 5 },
];
export function conservationYears(settings = {}) {
  return Object.fromEntries(CONSERVATION_CATEGORIES.map(({ key, years }) => {
    const value = Number(settings?.[key]);
    return [key, Number.isInteger(value) && value >= 1 && value <= 50 ? value : years];
  }));
}
const addYears = (iso, years) => {
  const [y, m, d] = iso.split('-');
  return `${Number(y) + years}-${m}-${m === '02' && d === '29' ? '28' : d}`;
};
/** Échéances de conservation d'une fiche archivée (une par catégorie) et échéance globale (la plus tardive). */
export function archiveDeadlines(person, settings) {
  const exit = String(person?.date_sortie || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(exit)) return { categories: [], deadline: null };
  const years = conservationYears(settings);
  const categories = CONSERVATION_CATEGORIES.map(({ key, label }) => ({ key, label, years: years[key], date: addYears(exit, years[key]) }));
  return { categories, deadline: categories.map(c => c.date).sort().at(-1) };
}

// Catégories de champs : le journal n'affiche que ces libellés, jamais les noms de colonnes.
export const FIELD_CATEGORIES = [
  ['identité', ['nom', 'prenom', 'date_naissance', 'sexe', 'photo', 'photoMime', 'avatar_initiales', 'avatar_couleur', 'nationalite']],
  ['coordonnées', ['email', 'email_personnel', 'telephone_professionnel', 'telephone_personnel', 'adresse_personnelle', 'code_postal_personnel', 'ville_personnelle', 'pays_personnel', 'adresse_professionnelle', 'code_postal_professionnel', 'ville_professionnelle', 'pays_professionnel']],
  ['poste et organisation', ['intitule_poste', 'code_service', 'libelle_service', 'code_direction', 'libelle_direction', 'code_equipe', 'libelle_equipe', 'code_etablissement', 'libelle_etablissement', 'id_manager', 'code_entite_juridique', 'entite_juridique']],
  ['contrat', ['type_contrat', 'date_embauche', 'date_entree', 'date_sortie', 'motif_sortie', 'date_fin_contrat', 'date_fin_alternance', 'date_fin_periode_essai_simulee', 'date_fin_essai_renouvelee', 'date_confirmation_essai', 'niveau_classification', 'classification', 'categorie_personnel', 'categorie_professionnelle']],
  ['rémunération', ['salaire_brut_mensuel', 'matricule_paie', 'honoraires_mensuels', 'reference_base_remuneration', 'salaire_base_reference', 'coefficient_interne_simule', 'niveau_grille_interne', 'devise']],
  ['temps de travail', ['taux_temps_travail', 'quotite_activite', 'regime_temps_travail', 'jours_travailles', 'heures_hebdomadaires_contractuelles', 'forfait_jours_annuel', 'eligible_rtt', 'solde_cp', 'solde_rtt', 'date_reference_soldes', 'debut_periode_cp', 'fin_periode_cp']],
  ['santé au travail', ['date_derniere_visite_medicale', 'type_visite_medicale']],
  ['formation et compétences', ['diplome', 'competences_cles', 'niveau_formation', 'niveau_formation_complet']],
  ['documents', ['documents']],
  ['accès', ['compte_actif', 'profil_acces', 'role', 'statut_collaborateur', 'two_factor_enabled']],
];
const CATEGORY_OF = new Map(FIELD_CATEGORIES.flatMap(([category, fields]) => fields.map(field => [field, category])));
// Champs techniques ou de suivi RGPD : jamais comptés ni affichés.
const TECHNICAL = /^(anonymise_|archive_|updated|created|adminUpdated|id$|managerName$)/;

/** Nombre et catégories (dans l'ordre métier) d'une liste de champs. */
export function fieldStats(fields) {
  const kept = [...new Set(fields)].filter(field => !TECHNICAL.test(field));
  const found = new Set(kept.map(field => CATEGORY_OF.get(field) || 'autres informations'));
  const categories = [...FIELD_CATEGORIES.map(([category]) => category), 'autres informations'].filter(category => found.has(category));
  return { count: kept.length, categories };
}

const plural = (n, one, many) => `${n} ${n > 1 ? many : one}`;
/** Ligne de synthèse homogène d'un effacement : méthode · motif · champs traités · e-mail. */
export function erasureSummary({ method, reason, count, categories = [], email = 'non' }) {
  const fields = count ? `${plural(count, 'champ', 'champs')} : ${categories.join(', ')}` : 'aucun champ';
  const mail = { sent: 'oui', simulated: 'simulé (aucun envoi réel)', none: 'non' }[email] || email;
  return [METHOD_LABELS[method] || method, `motif : ${reason || 'non précisé'}`, fields, `e-mail envoyé : ${mail}`].join(' · ');
}
