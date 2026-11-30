// Recherche et filtres de l'Annuaire (et de la liste de l'Administration du personnel) : règle pure,
// partagée par core-rh.js et testée (tests/recette-perimetre-elodie.test.mjs).
export const normalizeText = value => String(value || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleLowerCase('fr-FR');

/**
 * Vrai si la fiche correspond à la recherche (nom, prénom, matricule, e-mail, poste, service, direction, site,
 * plus `extra` : manager, compétences…) et à tous les filtres choisis (combinables).
 */
/** Libellé d'un site de travail avec sa ville : « Bureau commercial - Paris », « Siège social - Nanterre ». */
export function siteLabel(entry = {}) {
  const label = entry.libelle_etablissement || entry.code_etablissement || '';
  const city = entry.ville_professionnelle || '';
  return city && !normalizeText(label).includes(normalizeText(city)) ? `${label} - ${city}` : label;
}

export function directoryMatches(entry, { q = '', service = '', direction = '', site = '', contract = '', role = '' } = {}, { services = {}, directions = {}, extra = [] } = {}) {
  if (!entry) return false;
  if (q) {
    const searchable = normalizeText([entry.id, entry.prenom, entry.nom, entry.email, entry.intitule_poste, entry.code_service, services[entry.code_service], directions[entry.code_direction], entry.libelle_etablissement, entry.ville_professionnelle, ...extra].filter(Boolean).join(' '));
    if (!searchable.includes(normalizeText(q))) return false;
  }
  return (!service || entry.code_service === service) && (!direction || entry.code_direction === direction)
    && (!site || entry.code_etablissement === site) && (!contract || entry.type_contrat === contract) && (!role || entry.role === role);
}
