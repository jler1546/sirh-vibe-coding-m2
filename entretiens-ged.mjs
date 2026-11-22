// Archivage des comptes rendus d'entretiens signés (annuel, professionnel, mi-année) dans la GED du salarié.
// Ce fichier ne modifie pas le module Entretiens : il lit ses données et dépose le PDF déjà produit par lui.
import { loadStore, entretienPdf } from './entretiens-store.mjs';
import { archiveSystemDocuments } from './ged-api.mjs';
import { INTERVIEW_CATEGORY } from './adp-rules.js';

// Lecteur « système » : même vue que la RH, uniquement pour produire le PDF à archiver.
const ARCHIVER = { id: '__archivage_ged__', role: 'RH_ADMIN' };

function item(data, roster, entretien) {
  const person = (roster.collaborateurs || []).find(p => p.id === entretien.collaborateur_id);
  if (!person) return null;
  const type = entretien.type || 'Entretien';
  const slug = `${type}_${entretien.annee}`.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '_');
  return {
    empId: person.id,
    sourceKey: `entretien:${entretien.id}`,
    category: INTERVIEW_CATEGORY,
    filename: `Compte_rendu_entretien_${slug}_${person.nom}_${person.prenom}.pdf`.replace(/\s+/g, '_'),
    dateDocument: String(entretien.date_signature || '').slice(0, 10),
    buffer: () => entretienPdf(data, ARCHIVER, entretien.id, roster).buffer,
  };
}

/** À appeler quand un entretien vient d'être signé. Sans effet s'il est déjà archivé. */
export async function archiveSignedInterview(roster, entretienId) {
  const data = await loadStore();
  const entretien = data.entretiens.find(e => e.id === entretienId && e.statut === 'Signé');
  const one = entretien && item(data, roster, entretien);
  return one ? archiveSystemDocuments([one], { label: 'Synapse 360 · entretien signé' }) : { added: 0 };
}

/** Rattrapage : archive tous les entretiens déjà signés qui ne sont pas encore dans la GED. */
export async function archiveAllSignedInterviews(roster) {
  const data = await loadStore();
  const items = data.entretiens.filter(e => e.statut === 'Signé').map(e => item(data, roster, e)).filter(Boolean);
  return archiveSystemDocuments(items, { label: 'Synapse 360 · entretien signé' });
}
