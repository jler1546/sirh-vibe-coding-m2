// Règles communes à la connexion, aux API et aux imports.
export function isFormer(person, today = new Date().toISOString().slice(0, 10)) {
  return ['Ancien collaborateur', 'Anonymisé', 'Archivé'].includes(person?.statut_collaborateur) ||
    Boolean(person?.date_fin_contrat && person.date_fin_contrat < today);
}
export function canLogin(person) {
  return Boolean(person && !isFormer(person) && person.compte_actif !== 'Non' && person.compte_actif !== false);
}
export function teamIds(managerId, employees) {
  const found = new Set([managerId]);
  const pending = [managerId];
  while (pending.length) {
    const parent = pending.pop();
    for (const person of employees) {
      if (person.id_manager === parent && !found.has(person.id)) {
        found.add(person.id); pending.push(person.id);
      }
    }
  }
  return found;
}
export function canReadDossier(user, target, employees) {
  if (!user || !target) return false;
  if (user.role === 'RH_ADMIN') return true;
  if (isFormer(target)) return false;
  return target.id === user.id || (user.role === 'MANAGER' && teamIds(user.id, employees).has(target.id));
}
// Hors de tous les indicateurs (effectifs, entrées, sorties, turnover, BDESE, bilan social) :
//   - une fiche effacée comme « Doublon ou fiche créée par erreur » (elle n'a jamais existé) ;
//   - une fiche anonymisée : ses dates sont ramenées à l'année, sa sortie n'a plus de date réelle.
// Une fiche archivée reste comptée : sa sortie l'est à sa date de sortie réelle, jamais à la date d'archivage.
export function isExcludedFromIndicators(person) {
  return person?.statut_collaborateur === 'Anonymisé' || [person?.anonymise_motif, person?.archive_motif].includes('Doublon ou fiche créée par erreur');
}
// Fiches archivées ou anonymisées (RGPD) : hors des listes d'anciens (« tous » les garde pour les indicateurs).
const isErased = person => ['Anonymisé', 'Archivé'].includes(person?.statut_collaborateur);
export function population(employees, selection = 'courants') {
  return employees.filter(person => selection === 'tous' || (selection === 'anciens' ? isFormer(person) && !isErased(person) : !isFormer(person)));
}
export function validatePersonnel(person) {
  const errors = [];
  if (person.sexe && !['Homme', 'Femme'].includes(person.sexe)) errors.push('sexe : Homme ou Femme attendu.');
  if (person.compte_actif && !['Oui', 'Non'].includes(person.compte_actif)) errors.push('compte_actif : Oui ou Non attendu.');
  if (person.statut_collaborateur && !['Courant', 'Ancien collaborateur'].includes(person.statut_collaborateur)) errors.push('statut_collaborateur invalide.');
  if (isFormer(person) && person.compte_actif === 'Oui') errors.push('compte_actif : un ancien collaborateur ne peut pas avoir un compte actif.');
  if (person.type_contrat === 'Freelance') {
    if (person.categorie_personnel && person.categorie_personnel !== 'Prestataire') errors.push('categorie_personnel : Freelance attendu comme Prestataire.');
    for (const field of ['salaire_brut_mensuel', 'classification', 'solde_cp', 'solde_rtt']) {
      if (person[field] !== undefined && person[field] !== null && person[field] !== '') errors.push(`${field} : laisser vide pour un prestataire.`);
    }
  }
  return errors;
}
