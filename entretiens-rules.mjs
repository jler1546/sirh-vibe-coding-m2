export const STATUTS_VISIBLES_COLLABORATEUR = ['En cours', 'Soumis', 'Signé'];

export class EntretienError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const isVisibleToCollaborateur = (entretien, userId) =>
  entretien.collaborateur_id === userId && STATUTS_VISIBLES_COLLABORATEUR.includes(entretien.statut);

export const isEditable = entretien => entretien.statut !== 'Signé';

export const canSign = entretien => entretien.statut === 'Soumis' && !entretien.approuve_par_collaborateur;

export function afterCollaboratorSignature(entretien, now) {
  const complete = entretien.finalise_par_manager;
  return {
    approuve_par_collaborateur: true,
    statut: complete ? 'Signé' : entretien.statut,
    date_signature: complete ? now : entretien.date_signature
  };
}

export function cleanText(value, max) {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value !== 'string' || value.length > max) throw new EntretienError(400, 'Texte invalide ou trop long.');
  return value.trim();
}

export function cleanOwnPayload(payload) {
  if (!payload || typeof payload !== 'object') throw new EntretienError(400, 'Données invalides.');
  const fields = {
    bilan_collaborateur: cleanText(payload.bilan_collaborateur, 5000),
    souhaits_evolution: cleanText(payload.souhaits_evolution, 5000)
  };
  const competences = Array.isArray(payload.competences) ? payload.competences : [];
  const cleanedCompetences = competences.map(item => {
    if (typeof item?.id !== 'string') throw new EntretienError(400, 'Compétence invalide.');
    return { id: item.id, commentaire_collaborateur: cleanText(item.commentaire_collaborateur, 2000) ?? null };
  });
  return { fields, competences: cleanedCompetences };
}
