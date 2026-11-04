import { dataFile as DATA_FILE, runtimeDirectory } from './core-data.mjs';
// ged-api.mjs — GED : gestion électronique des documents, photos, collectes d'embauche,
// demandes de modification, contrôle d'accès par rôle, journal d'audit.
// Stockage privé : fichiers dans data/ged/ et data/photos/, métadonnées en JSON.
import { readFile, writeFile, mkdir, access, unlink } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';

const root = fileURLToPath(new URL('.', import.meta.url));

const GED_META_FILE = path.resolve(runtimeDirectory, 'ged-metadata.json');
const AUDIT_FILE = path.resolve(runtimeDirectory, 'ged-audit.json');
const COLLECTES_FILE = path.resolve(runtimeDirectory, 'ged-collectes.json');
const DEMANDES_FILE = path.resolve(runtimeDirectory, 'ged-demandes.json');
const GED_DIR = path.resolve(root, 'data/ged');
const PHOTOS_DIR = path.resolve(root, 'data/photos');

// Configuration
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 Mo
const ALLOWED_MIME = ['application/pdf', 'image/jpeg', 'image/png'];
const ALLOWED_EXTENSIONS = ['.pdf', '.jpg', '.jpeg', '.png'];

// Catégories GED
const CATEGORIES_EMBAUCHE = [
  'Identité et droit au travail',
  'Diplômes et qualifications',
  'Autres pièces d\'embauche'
];
const CATEGORIES_INTERNES = [
  'Contrats et avenants',
  'Attestations et courriers',
  'Autres documents internes'
];
const ALL_CATEGORIES = [...CATEGORIES_EMBAUCHE, ...CATEGORIES_INTERNES];

// ---- Chargement/sauvegarde ----
async function loadData() {
  return JSON.parse(await readFile(DATA_FILE, 'utf8'));
}
async function saveData(data) {
  await writeFile(DATA_FILE, JSON.stringify(data, null, 2), 'utf8');
}
async function loadGEDMeta() {
  if (!existsSync(GED_META_FILE)) return { documents: [] };
  return JSON.parse(await readFile(GED_META_FILE, 'utf8'));
}
async function saveGEDMeta(meta) {
  await writeFile(GED_META_FILE, JSON.stringify(meta, null, 2), 'utf8');
}
async function loadAudit() {
  if (!existsSync(AUDIT_FILE)) return [];
  return JSON.parse(await readFile(AUDIT_FILE, 'utf8'));
}
async function saveAudit(audit) {
  await writeFile(AUDIT_FILE, JSON.stringify(audit, null, 2), 'utf8');
}
async function loadCollectes() {
  if (!existsSync(COLLECTES_FILE)) return [];
  return JSON.parse(await readFile(COLLECTES_FILE, 'utf8'));
}
async function saveCollectes(collectes) {
  await writeFile(COLLECTES_FILE, JSON.stringify(collectes, null, 2), 'utf8');
}
async function loadDemandes() {
  if (!existsSync(DEMANDES_FILE)) return [];
  return JSON.parse(await readFile(DEMANDES_FILE, 'utf8'));
}
async function saveDemandes(demandes) {
  await writeFile(DEMANDES_FILE, JSON.stringify(demandes, null, 2), 'utf8');
}

// ---- Audit ----
async function logAudit(action, detail) {
  const audit = await loadAudit();
  audit.push({
    id: randomUUID().slice(0, 8),
    date: new Date().toISOString(),
    action, // 'deposit', 'consult', 'download', 'replace', 'visibility_change', 'photo_upload', 'photo_replace', 'collecte_open', 'collecte_close', 'demande_submit', 'statut_change', 'embauche_confirm'
    ...detail // { userId, empId, docId, filename, category, auteur, origin }
  });
  if (audit.length > 500) audit.length = 500;
  await saveAudit(audit);
}

// ---- Contrôle d'accès ----
function getConnectedUser(data, userId) {
  return data.collaborateurs.find(e => e.id === userId);
}

// Vérifie si un utilisateur peut accéder au dossier complet d'un collaborateur
function canAccessDossier(user, targetEmp, allEmps) {
  if (user.role === 'RH_ADMIN') return true;
  if (user.role === 'MANAGER') {
    // Manager voit son équipe, mais pas la GED ni les infos personnelles d'embauche
    // Maintien des accès professionnels déjà autorisés ailleurs
    return allEmps.some(e => e.id_manager === user.id && e.id === targetEmp.id) || user.id === targetEmp.id;
  }
  return user.id === targetEmp.id;
}

// Vérifie si un utilisateur peut gérer les documents (upload, statut, visibilité)
function canManageDocs(user, targetEmp, allEmps) {
  if (user.role === 'RH_ADMIN') return true;
  // MANAGER n'a aucun nouvel accès à la GED
  // COLLABORATEUR ne peut déposer que ses propres pièces d'embauche pendant une collecte ouverte
  return false;
}

// Vérifie si un collaborateur peut voir un document en self-service
function canCollaboratorSeeDoc(doc, userId) {
  if (doc.collaborateurId !== userId) return false;
  // Uniquement les pièces d'embauche avec provenance confirmée
  if (doc.space !== 'embauche') return false;
  if (!doc.embaucheConfirmed) return false;
  if (!doc.visible) return false;
  return true;
}

// ---- Validation des fichiers ----
function validateFile(filename, mimeType, size) {
  if (size > MAX_FILE_SIZE) {
    return { valid: false, error: `Le fichier dépasse la taille maximale de ${MAX_FILE_SIZE / 1024 / 1024} Mo.` };
  }
  const ext = path.extname(filename).toLowerCase();
  if (!ALLOWED_EXTENSIONS.includes(ext)) {
    return { valid: false, error: `Format non autorisé. Formats acceptés : ${ALLOWED_EXTENSIONS.join(', ')}.` };
  }
  // Vérification du type réel par extension (le mimeType du navigateur n'est pas fiable)
  return { valid: true };
}

// ---- Upload d'un document ----
export async function uploadDocument({ empId, filename, category, space, base64Content, mimeType, userId, origine }) {
  const data = await loadData();
  const user = getConnectedUser(data, userId);
  if (!user) return { error: 'Utilisateur non trouvé.', code: 403 };

  const target = data.collaborateurs.find(e => e.id === empId);
  if (!target) return { error: 'Collaborateur non trouvé.', code: 404 };

  // Contrôle d'accès
  if (user.role === 'COLLABORATEUR' && user.id !== empId) {
    return { error: 'Accès refusé : vous ne pouvez déposer des documents que dans votre propre dossier.', code: 403 };
  }
  if (user.role === 'MANAGER') {
    return { error: 'Accès refusé : les managers ne peuvent pas déposer de documents dans la GED.', code: 403 };
  }

  // Si collaborateur : vérifier qu'une collecte est ouverte
  if (user.role === 'COLLABORATEUR') {
    const collectes = await loadCollectes();
    const collecte = collectes.find(c => c.empId === empId && c.status === 'open');
    if (!collecte) {
      return { error: 'Aucune collecte d\'embauche ouverte. Contactez les RH pour déposer des pièces.', code: 403 };
    }
    // Le collaborateur ne peut déposer que dans l'espace embauche
    if (space !== 'embauche') {
      return { error: 'Vous ne pouvez déposer que des pièces d\'embauche.', code: 403 };
    }
  }

  // Valider le fichier
  const buffer = Buffer.from(base64Content, 'base64');
  const validation = validateFile(filename, mimeType, buffer.length);
  if (!validation.valid) return { error: validation.error, code: 400 };

  // Valider la catégorie
  if (space === 'embauche' && !CATEGORIES_EMBAUCHE.includes(category)) {
    return { error: 'Catégorie non valide pour les pièces d\'embauche.', code: 400 };
  }
  if (space === 'internes' && !CATEGORIES_INTERNES.includes(category)) {
    return { error: 'Catégorie non valide pour les documents internes.', code: 400 };
  }

  // Sauvegarder le fichier
  await mkdir(path.resolve(GED_DIR, empId), { recursive: true });
  const docId = `DOC-${Date.now()}-${randomUUID().slice(0, 6)}`;
  const safeExt = path.extname(filename).toLowerCase();
  const storedFilename = `${docId}${safeExt}`;
  const filePath = path.resolve(GED_DIR, empId, storedFilename);
  await writeFile(filePath, buffer);

  // Métadonnées
  const meta = await loadGEDMeta();
  const doc = {
    docId,
    collaborateurId: empId,
    filename,
    storedFilename,
    category,
    space, // 'embauche' ou 'internes'
    dateDepot: new Date().toISOString().slice(0, 10),
    auteur: userId,
    auteurName: user ? `${user.prenom} ${user.nom}` : userId,
    origine: origine || (user.role === 'COLLABORATEUR' ? 'collaborateur' : 'RH'),
    embaucheConfirmed: false,
    visible: user.role === 'RH_ADMIN', // Le statut « accepté » ne rend jamais un document visible automatiquement
    statut: 'a_verifier', // 'a_verifier', 'accepte', 'a_remplacer'
    versions: []
  };
  meta.documents.push(doc);
  await saveGEDMeta(meta);

  // Audit
  await logAudit('deposit', { userId, empId, docId, filename, category, auteur: userId, origine: doc.origine });

  return { success: true, doc };
}

// ---- Liste des documents d'un collaborateur ----
export async function listDocuments({ empId, userId }) {
  const data = await loadData();
  const user = getConnectedUser(data, userId);
  if (!user) return { error: 'Utilisateur non trouvé.', code: 403 };

  const target = data.collaborateurs.find(e => e.id === empId);
  if (!target) return { error: 'Collaborateur non trouvé.', code: 404 };

  const meta = await loadGEDMeta();
  let docs = meta.documents.filter(d => d.collaborateurId === empId);

  // Filtrer selon le rôle
  if (user.role === 'COLLABORATEUR') {
    if (user.id !== empId) return { error: 'Accès refusé.', code: 403 };
    // Le collaborateur ne voit que ses pièces d'embauche admissibles
    docs = docs.filter(d => canCollaboratorSeeDoc(d, userId));
  } else if (user.role === 'MANAGER') {
    // Le manager n'a aucun accès à la GED
    return { error: 'Accès refusé : les managers n\'ont pas accès à la GED.', code: 403 };
  }
  // RH_ADMIN voit tout

  // Audit (consultation)
  await logAudit('consult', { userId, empId, docCount: docs.length });

  return { documents: docs };
}

// ---- Téléchargement d'un document ----
export async function downloadDocument({ docId, userId }) {
  const data = await loadData();
  const user = getConnectedUser(data, userId);
  if (!user) return { error: 'Utilisateur non trouvé.', code: 403 };

  const meta = await loadGEDMeta();
  const doc = meta.documents.find(d => d.docId === docId);
  if (!doc) return { error: 'Document non trouvé.', code: 404 };

  // Contrôle d'accès
  if (user.role === 'COLLABORATEUR') {
    if (!canCollaboratorSeeDoc(doc, userId)) {
      return { error: 'Accès refusé : vous n\'avez pas accès à ce document.', code: 403 };
    }
  } else if (user.role === 'MANAGER') {
    return { error: 'Accès refusé : les managers n\'ont pas accès à la GED.', code: 403 };
  }
  // RH_ADMIN : accès complet

  const filePath = path.resolve(GED_DIR, doc.collaborateurId, doc.storedFilename);
  if (!existsSync(filePath)) return { error: 'Fichier introuvable sur le serveur.', code: 404 };

  const buffer = await readFile(filePath);
  const ext = path.extname(doc.storedFilename).toLowerCase();
  const mime = ext === '.pdf' ? 'application/pdf' : ext === '.png' ? 'image/png' : 'image/jpeg';

  // Audit
  await logAudit('download', { userId, empId: doc.collaborateurId, docId, filename: doc.filename });

  return { buffer, filename: doc.filename, mime };
}

// ---- Remplacement d'un document (conserve les versions) ----
export async function replaceDocument({ docId, filename, base64Content, mimeType, userId }) {
  const data = await loadData();
  const user = getConnectedUser(data, userId);
  if (!user) return { error: 'Utilisateur non trouvé.', code: 403 };

  const meta = await loadGEDMeta();
  const doc = meta.documents.find(d => d.docId === docId);
  if (!doc) return { error: 'Document non trouvé.', code: 404 };

  // Contrôle d'accès
  if (user.role === 'COLLABORATEUR') {
    if (doc.collaborateurId !== userId) return { error: 'Accès refusé.', code: 403 };
    // Vérifier collecte ouverte
    const collectes = await loadCollectes();
    const collecte = collectes.find(c => c.empId === userId && c.status === 'open');
    if (!collecte) return { error: 'Aucune collecte ouverte. Contactez les RH.', code: 403 };
  } else if (user.role === 'MANAGER') {
    return { error: 'Accès refusé.', code: 403 };
  }

  // Valider le fichier
  const buffer = Buffer.from(base64Content, 'base64');
  const validation = validateFile(filename, mimeType, buffer.length);
  if (!validation.valid) return { error: validation.error, code: 400 };

  // Conserver la version précédente
  const oldVersion = {
    version: doc.versions.length + 1,
    filename: doc.filename,
    storedFilename: doc.storedFilename,
    date: new Date().toISOString(),
    auteur: userId
  };
  doc.versions.push(oldVersion);

  // Sauvegarder le nouveau fichier
  await mkdir(path.resolve(GED_DIR, doc.collaborateurId), { recursive: true });
  const safeExt = path.extname(filename).toLowerCase();
  const newStored = `${docId}_v${doc.versions.length + 1}${safeExt}`;
  const filePath = path.resolve(GED_DIR, doc.collaborateurId, newStored);
  await writeFile(filePath, buffer);

  doc.filename = filename;
  doc.storedFilename = newStored;
  doc.dateDepot = new Date().toISOString().slice(0, 10);
  doc.auteur = userId;
  doc.auteurName = `${user.prenom} ${user.nom}`;
  doc.statut = 'a_verifier'; // Remis à vérifier après remplacement

  await saveGEDMeta(meta);
  await logAudit('replace', { userId, empId: doc.collaborateurId, docId, filename });

  return { success: true, doc };
}

// ---- Changer le statut d'un document (RH_ADMIN uniquement) ----
export async function changeDocStatut({ docId, statut, userId }) {
  const data = await loadData();
  const user = getConnectedUser(data, userId);
  if (!user || user.role !== 'RH_ADMIN') return { error: 'Accès refusé : réservé au RH_ADMIN.', code: 403 };

  if (!['a_verifier', 'accepte', 'a_remplacer'].includes(statut)) {
    return { error: 'Statut non valide.', code: 400 };
  }

  const meta = await loadGEDMeta();
  const doc = meta.documents.find(d => d.docId === docId);
  if (!doc) return { error: 'Document non trouvé.', code: 404 };

  const oldStatut = doc.statut;
  doc.statut = statut;
  // Le statut « accepté » ne rend jamais un document visible automatiquement
  await saveGEDMeta(meta);
  await logAudit('statut_change', { userId, empId: doc.collaborateurId, docId, oldStatut, newStatut: statut });

  return { success: true, doc };
}

// ---- Changer la visibilité d'un document (RH_ADMIN uniquement) ----
export async function changeDocVisibility({ docId, visible, userId }) {
  const data = await loadData();
  const user = getConnectedUser(data, userId);
  if (!user || user.role !== 'RH_ADMIN') return { error: 'Accès refusé : réservé au RH_ADMIN.', code: 403 };

  const meta = await loadGEDMeta();
  const doc = meta.documents.find(d => d.docId === docId);
  if (!doc) return { error: 'Document non trouvé.', code: 404 };

  const oldVisible = doc.visible;
  doc.visible = visible;
  await saveGEDMeta(meta);
  await logAudit('visibility_change', { userId, empId: doc.collaborateurId, docId, oldVisible, newVisible: visible });

  return { success: true, doc };
}

// ---- Confirmer la provenance d'embauche (RH_ADMIN uniquement) ----
export async function confirmEmbaucheProvenance({ docId, userId }) {
  const data = await loadData();
  const user = getConnectedUser(data, userId);
  if (!user || user.role !== 'RH_ADMIN') return { error: 'Accès refusé : réservé au RH_ADMIN.', code: 403 };

  const meta = await loadGEDMeta();
  const doc = meta.documents.find(d => d.docId === docId);
  if (!doc) return { error: 'Document non trouvé.', code: 404 };
  if (doc.space !== 'embauche') return { error: 'Ce document n\'est pas une pièce d\'embauche.', code: 400 };

  doc.embaucheConfirmed = true;
  doc.visible = true;
  await saveGEDMeta(meta);
  await logAudit('embauche_confirm', { userId, empId: doc.collaborateurId, docId, filename: doc.filename });

  return { success: true, doc };
}

// ---- Photo : upload/remplacement ----
export async function uploadPhoto({ empId, base64Content, mimeType, userId }) {
  const data = await loadData();
  const user = getConnectedUser(data, userId);
  if (!user) return { error: 'Utilisateur non trouvé.', code: 403 };

  const target = data.collaborateurs.find(e => e.id === empId);
  if (!target) return { error: 'Collaborateur non trouvé.', code: 404 };

  // Contrôle d'accès : RH_ADMIN ou le collaborateur lui-même
  if (user.role === 'COLLABORATEUR' && user.id !== empId) {
    return { error: 'Accès refusé : vous ne pouvez modifier que votre propre photo.', code: 403 };
  }
  if (user.role === 'MANAGER') {
    return { error: 'Accès refusé : les managers ne peuvent pas gérer les photos.', code: 403 };
  }

  // Valider le format (JPG ou PNG uniquement)
  const ext = mimeType === 'image/png' ? '.png' : '.jpg';
  const buffer = Buffer.from(base64Content, 'base64');
  if (buffer.length > 5 * 1024 * 1024) return { error: 'La photo ne doit pas dépasser 5 Mo.', code: 400 };

  // Sauvegarder
  await mkdir(PHOTOS_DIR, { recursive: true });
  const photoFilename = `${empId}${ext}`;
  const filePath = path.resolve(PHOTOS_DIR, photoFilename);
  await writeFile(filePath, buffer);

  // Mettre à jour les métadonnées
  target.photo = `data/photos/${photoFilename}`;
  target.photoMime = mimeType;
  await saveData(data);

  const action = target.photo ? 'photo_replace' : 'photo_upload';
  await logAudit(action, { userId, empId, filename: photoFilename });

  return { success: true, photo: target.photo };
}

// ---- Photo : récupération ----
export async function getPhoto({ empId, userId }) {
  const data = await loadData();
  const user = getConnectedUser(data, userId);
  if (!user) return { error: 'Utilisateur non trouvé.', code: 403 };

  const target = data.collaborateurs.find(e => e.id === empId);
  if (!target) return { error: 'Collaborateur non trouvé.', code: 404 };

  // Contrôle d'accès
  if (user.role === 'COLLABORATEUR' && user.id !== empId) {
    return { error: 'Accès refusé.', code: 403 };
  }
  // RH_ADMIN et MANAGER (pour son équipe) peuvent voir la photo
  if (user.role === 'MANAGER') {
    const inTeam = data.collaborateurs.some(e => e.id_manager === user.id && e.id === empId);
    if (!inTeam && user.id !== empId) return { error: 'Accès refusé.', code: 403 };
  }

  if (!target.photo) return { error: 'Aucune photo.', code: 404 };

  const filePath = path.resolve(root, target.photo);
  if (!existsSync(filePath)) return { error: 'Fichier photo introuvable.', code: 404 };

  const buffer = await readFile(filePath);
  const mime = target.photoMime || (target.photo.endsWith('.png') ? 'image/png' : 'image/jpeg');

  return { buffer, mime };
}

// ---- Collectes d'embauche ----
export async function openCollecte({ empId, userId, piecesDemandees }) {
  const data = await loadData();
  const user = getConnectedUser(data, userId);
  if (!user || user.role !== 'RH_ADMIN') return { error: 'Accès refusé : réservé au RH_ADMIN.', code: 403 };

  const target = data.collaborateurs.find(e => e.id === empId);
  if (!target) return { error: 'Collaborateur non trouvé.', code: 404 };

  const collectes = await loadCollectes();
  // Fermer toute collecte ouverte existante pour cet employé
  collectes.forEach(c => { if (c.empId === empId && c.status === 'open') c.status = 'closed'; });
  collectes.unshift({
    id: `COL-${Date.now()}`,
    empId,
    openedBy: userId,
    openedDate: new Date().toISOString(),
    status: 'open',
    piecesDemandees: piecesDemandees || CATEGORIES_EMBAUCHE
  });
  await saveCollectes(collectes);
  await logAudit('collecte_open', { userId, empId });

  return { success: true, collecte: collectes[0] };
}

export async function closeCollecte({ empId, userId }) {
  const data = await loadData();
  const user = getConnectedUser(data, userId);
  if (!user || user.role !== 'RH_ADMIN') return { error: 'Accès refusé : réservé au RH_ADMIN.', code: 403 };

  const collectes = await loadCollectes();
  const collecte = collectes.find(c => c.empId === empId && c.status === 'open');
  if (!collecte) return { error: 'Aucune collecte ouverte pour ce collaborateur.', code: 404 };

  collecte.status = 'closed';
  collecte.closedDate = new Date().toISOString();
  await saveCollectes(collectes);
  await logAudit('collecte_close', { userId, empId });

  return { success: true };
}

export async function getCollecte({ empId, userId }) {
  const data = await loadData();
  const user = getConnectedUser(data, userId);
  if (!user) return { error: 'Utilisateur non trouvé.', code: 403 };

  // Le collaborateur ne voit que sa propre collecte
  if (user.role === 'COLLABORATEUR' && user.id !== empId) return { error: 'Accès refusé.', code: 403 };
  if (user.role === 'MANAGER') return { error: 'Accès refusé.', code: 403 };

  const collectes = await loadCollectes();
  const collecte = collectes.find(c => c.empId === empId && c.status === 'open');
  return { collecte: collecte || null };
}

// ---- Demandes de modification (self-service) ----
export async function submitDemande({ empId, userId, fields, message: userMessage }) {
  const data = await loadData();
  const user = getConnectedUser(data, userId);
  if (!user) return { error: 'Utilisateur non trouvé.', code: 403 };
  if (user.role === 'COLLABORATEUR' && user.id !== empId) return { error: 'Accès refusé.', code: 403 };

  // Seuls les champs autorisés du self-service peuvent faire l'objet d'une demande
  const allowedFields = ['nom', 'prenom', 'email', 'date_naissance'];
  const filteredFields = {};
  for (const f of allowedFields) {
    if (fields[f] !== undefined) filteredFields[f] = fields[f];
  }

  const demandes = await loadDemandes();
  const demande = {
    id: `DEM-${Date.now()}`,
    empId,
    submittedBy: userId,
    submittedDate: new Date().toISOString(),
    status: 'pending', // 'pending', 'accepted', 'rejected'
    fields: filteredFields,
    message: userMessage || '',
    targetName: `${user.prenom} ${user.nom}`
  };
  demandes.unshift(demande);
  if (demandes.length > 100) demandes.length = 100;
  await saveDemandes(demandes);
  await logAudit('demande_submit', { userId, empId, fields: Object.keys(filteredFields) });

  return { success: true, demande };
}

export async function listDemandes({ userId }) {
  const data = await loadData();
  const user = getConnectedUser(data, userId);
  if (!user) return { error: 'Utilisateur non trouvé.', code: 403 };
  if (user.role !== 'RH_ADMIN') return { error: 'Accès refusé : réservé au RH_ADMIN.', code: 403 };

  const demandes = await loadDemandes();
  return { demandes };
}

// ---- Informations self-service (collaborateur) ----
export async function getSelfServiceInfo({ empId, userId }) {
  const data = await loadData();
  const user = getConnectedUser(data, userId);
  if (!user) return { error: 'Utilisateur non trouvé.', code: 403 };

  // Le collaborateur ne voit que ses propres informations
  if (user.role === 'COLLABORATEUR' && user.id !== empId) return { error: 'Accès refusé.', code: 403 };

  const target = data.collaborateurs.find(e => e.id === empId);
  if (!target) return { error: 'Collaborateur non trouvé.', code: 404 };

  // Uniquement les informations personnelles de base autorisées
  return {
    info: {
      id: target.id,
      nom: target.nom || 'Non renseigné',
      prenom: target.prenom || 'Non renseigné',
      email: target.email || 'Non renseigné',
      date_naissance: target.date_naissance || 'Non renseigné',
      hasPhoto: !!target.photo
    }
  };
}

// ---- Audit log (RH_ADMIN uniquement) ----
export async function getAuditLog({ userId }) {
  const data = await loadData();
  const user = getConnectedUser(data, userId);
  if (!user || user.role !== 'RH_ADMIN') return { error: 'Accès refusé : réservé au RH_ADMIN.', code: 403 };

  const audit = await loadAudit();
  return { audit: audit.slice(-100).reverse() };
}

// ---- Suppression d'un document (RH_ADMIN uniquement, conserve les versions) ----
export async function deleteDocument({ docId, userId }) {
  const data = await loadData();
  const user = getConnectedUser(data, userId);
  if (!user || user.role !== 'RH_ADMIN') return { error: 'Accès refusé : réservé au RH_ADMIN.', code: 403 };

  const meta = await loadGEDMeta();
  const doc = meta.documents.find(d => d.docId === docId);
  if (!doc) return { error: 'Document non trouvé.', code: 404 };

  // Marquer comme supprimé sans effacer les versions
  doc.deleted = true;
  doc.deletedDate = new Date().toISOString();
  doc.deletedBy = userId;
  await saveGEDMeta(meta);
  await logAudit('delete', { userId, empId: doc.collaborateurId, docId, filename: doc.filename });

  return { success: true };
}

export { CATEGORIES_EMBAUCHE, CATEGORIES_INTERNES, ALL_CATEGORIES, MAX_FILE_SIZE, ALLOWED_EXTENSIONS };
