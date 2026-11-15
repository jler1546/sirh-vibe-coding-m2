import { supabaseRest } from './supabase-rest.mjs';
import {
  EntretienError, afterCollaboratorSignature, canSign, cleanOwnPayload, isEditable, isVisibleToCollaborateur
} from './entretiens-rules.mjs';

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const enc = encodeURIComponent;

function requireId(value) {
  if (typeof value !== 'string' || !uuidPattern.test(value)) throw new EntretienError(400, 'Identifiant d’entretien invalide.');
  return value;
}

async function findOwnEntretien(userId, entretienId) {
  const [entretien] = await supabaseRest('entretiens', {
    query: `?id=eq.${enc(requireId(entretienId))}&select=*`
  });
  if (!entretien || !isVisibleToCollaborateur(entretien, userId)) throw new EntretienError(404, 'Entretien introuvable.');
  return entretien;
}

async function unreadEntretienIds(userId) {
  const rows = await supabaseRest('entretien_notifications', {
    query: `?destinataire_id=eq.${enc(userId)}&lu_at=is.null&select=entretien_id`
  });
  return new Set(rows.map(row => row.entretien_id));
}

export async function listOwnEntretiens(userId) {
  const rows = await supabaseRest('entretiens', {
    query: `?collaborateur_id=eq.${enc(userId)}&statut=neq.Brouillon&select=id,type,annee,statut,date_soumission,date_signature,approuve_par_collaborateur,finalise_par_manager&order=annee.desc,date_creation.desc`
  });
  const unread = await unreadEntretienIds(userId);
  const entretiens = rows.map(row => ({ ...row, nouveau: unread.has(row.id) }));
  return { entretiens, nouvelles: entretiens.filter(row => row.nouveau).length };
}

export async function getOwnEntretien(userId, entretienId) {
  const entretien = await findOwnEntretien(userId, entretienId);
  const [competences, objectifs] = await Promise.all([
    supabaseRest('entretien_competences', {
      query: `?entretien_id=eq.${enc(entretien.id)}&select=id,ordre,competence,note,commentaire_manager,commentaire_collaborateur&order=ordre.asc`
    }),
    supabaseRest('entretien_objectifs', {
      query: `?entretien_id=eq.${enc(entretien.id)}&select=id,ordre,libelle,indicateur,echeance,poids&order=ordre.asc`
    })
  ]);
  await supabaseRest('entretien_notifications', {
    method: 'PATCH',
    query: `?entretien_id=eq.${enc(entretien.id)}&destinataire_id=eq.${enc(userId)}&lu_at=is.null`,
    body: { lu_at: new Date().toISOString() }
  });
  return { entretien, competences, objectifs, editable: isEditable(entretien) };
}

export async function saveOwnEntretien(userId, entretienId, payload) {
  const entretien = await findOwnEntretien(userId, entretienId);
  if (!isEditable(entretien)) throw new EntretienError(409, 'Cet entretien est signé et ne peut plus être modifié.');
  const { fields, competences } = cleanOwnPayload(payload);
  const updates = Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined));
  if (Object.keys(updates).length) {
    await supabaseRest('entretiens', {
      method: 'PATCH',
      query: `?id=eq.${enc(entretien.id)}`,
      body: updates
    });
  }
  for (const competence of competences) {
    await supabaseRest('entretien_competences', {
      method: 'PATCH',
      query: `?id=eq.${enc(requireId(competence.id))}&entretien_id=eq.${enc(entretien.id)}`,
      body: { commentaire_collaborateur: competence.commentaire_collaborateur }
    });
  }
  return getOwnEntretien(userId, entretien.id);
}

export async function signOwnEntretien(userId, entretienId) {
  const entretien = await findOwnEntretien(userId, entretienId);
  if (!canSign(entretien)) throw new EntretienError(409, 'Cet entretien ne peut pas être validé pour le moment.');
  const changes = afterCollaboratorSignature(entretien, new Date().toISOString());
  await supabaseRest('entretiens', {
    method: 'PATCH',
    query: `?id=eq.${enc(entretien.id)}`,
    body: changes
  });
  return getOwnEntretien(userId, entretien.id);
}

export async function handleEntretiensRequest(method, pathname, searchParams, user, body) {
  if (method === 'GET' && pathname === '/api/entretiens/list') return listOwnEntretiens(user.id);
  if (method === 'GET' && pathname === '/api/entretiens/detail') return getOwnEntretien(user.id, searchParams.get('id'));
  if (method === 'POST' && pathname === '/api/entretiens/save') return saveOwnEntretien(user.id, body?.id, body);
  if (method === 'POST' && pathname === '/api/entretiens/sign') return signOwnEntretien(user.id, body?.id);
  throw new EntretienError(404, 'Action introuvable.');
}
