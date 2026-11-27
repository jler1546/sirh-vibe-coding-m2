// entretiens-labels.js — Libellés communs du module Entretiens & performance (RH, manager, collaborateur).
// Les valeurs techniques (Brouillon, En cours, Soumis, Signé) restent celles des données ;
// seul l'affichage passe par ces libellés, identiques sur tous les écrans.

/** Statut d'un entretien → libellé affiché partout. */
export const STATUT_LABEL = {
  'Brouillon': 'À préparer',
  'En cours': 'En rédaction',
  'Soumis': 'En attente de signature',
  'Signé': 'Signé'
};
export const statutLabel = statut => STATUT_LABEL[statut] || statut || '—';

/** Matrice 9-box : une seule définition pour la vue RH et la vue manager.
 * Ligne = potentiel (3 en haut), colonne = performance (1 faible → 3 élevée). */
export const NINE_BOX = [
  { potentiel: 3, performance: 1, nom: 'Énigme', aide: 'Potentiel élevé, performance faible : comprendre les freins.' },
  { potentiel: 3, performance: 2, nom: 'Futur talent', aide: 'Potentiel élevé, performance moyenne : accompagner la montée en puissance.' },
  { potentiel: 3, performance: 3, nom: 'Star', aide: 'Potentiel et performance élevés : fidéliser et faire évoluer.' },
  { potentiel: 2, performance: 1, nom: 'Professionnel à accompagner', aide: 'Potentiel moyen, performance faible : plan de progrès.' },
  { potentiel: 2, performance: 2, nom: 'Contributeur solide', aide: 'Potentiel et performance moyens : développer.' },
  { potentiel: 2, performance: 3, nom: 'Talent à fort impact', aide: 'Potentiel moyen, performance élevée : élargir le rôle.' },
  { potentiel: 1, performance: 1, nom: 'Performance insuffisante', aide: 'Potentiel limité, performance faible : clarifier les attendus.' },
  { potentiel: 1, performance: 2, nom: 'Professionnel efficace', aide: 'Potentiel limité, performance moyenne : maintenir l’engagement.' },
  { potentiel: 1, performance: 3, nom: 'Expert fiable', aide: 'Potentiel limité, performance élevée : reconnaître l’expertise.' }
];

/** Titre de la section 1 selon le type d'entretien (un mi-année n'est pas un bilan annuel). */
export const bilanTitle = type => type === 'Mi-année' ? 'Point d’étape à mi-année' : 'Bilan de l’année écoulée';

/** Campagne présélectionnée dans « Entretiens de mon équipe » : la campagne annuelle en cours la plus récente.
 * Une campagne clôturée peut figurer dans la liste (entretien encore à signer) ; elle n'est retenue qu'à défaut. */
export function defaultCampaign(campagnes = []) {
  const recent = (a, b) => Number(b.annee || 0) - Number(a.annee || 0) || String(b.date_debut || '').localeCompare(String(a.date_debut || ''));
  const annual = campagnes.filter(c => c && c.type === 'Annuel').sort(recent);
  return annual.find(c => c.statut === 'En cours') || annual[0] || null;
}
