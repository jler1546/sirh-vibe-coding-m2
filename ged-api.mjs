import { DOSSIER_FIELDS, projectDossier } from './dossier-fields.js';
import { canLogin, canReadDossier, isFormer } from './staff-policy.mjs';
import { dataFile as DATA_FILE, runtimeDirectory, storageDirectory } from './core-data.mjs';
import { CATEGORIES_EMBAUCHE, CATEGORIES_INTERNES, COLLABORATOR_INTERNAL_CATEGORIES, MEDICAL_DOCUMENT, civilToday, isCivilDate, managerDocumentCategory, requiredDocuments, dossierCompletion, postalCodeValid } from './adp-rules.js';
import { applyReviewedProfile } from './self-profile.mjs';
import { rosterFromSupabase } from './data-source.mjs';
// ged-api.mjs — GED : gestion électronique des documents, photos, collectes d'embauche,
// demandes de modification, contrôle d'accès par rôle, journal d'audit.
// Stockage privé : fichiers dans data/ged/ et data/photos/, métadonnées en JSON.
import { readFile, writeFile, mkdir, access, rename, unlink } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash, randomUUID } from 'node:crypto';

const root = fileURLToPath(new URL('.', import.meta.url));

const GED_META_FILE = path.resolve(runtimeDirectory, 'ged-metadata.json');
const AUDIT_FILE = path.resolve(runtimeDirectory, 'ged-audit.json');
const COLLECTES_FILE = path.resolve(runtimeDirectory, 'ged-collectes.json');
const DEMANDES_FILE = path.resolve(runtimeDirectory, 'ged-demandes.json');
const ATTESTATIONS_FILE = path.resolve(runtimeDirectory, 'ged-attestations.json');
const GED_DIR = path.resolve(storageDirectory, 'ged');
const PHOTOS_DIR = path.resolve(storageDirectory, 'photos');

// Configuration
// Sur Vercel, un envoi est limité à 4,5 Mo (fichier encodé compris) : 3 Mo par fichier (décision de l'équipe, option A).
const ONLINE = rosterFromSupabase();
const MAX_FILE_SIZE = (ONLINE ? 3 : 10) * 1024 * 1024;
const MAX_PHOTO_SIZE = (ONLINE ? 3 : 5) * 1024 * 1024;
export const GED_MAX_MB = MAX_FILE_SIZE / 1024 / 1024;
// Formats acceptés (lot 3) : PDF, images, et documents Word / Excel (contrats, avenants, tableaux).
const ALLOWED_MIME = ['application/pdf', 'image/jpeg', 'image/png',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'];
const ALLOWED_EXTENSIONS = ['.pdf', '.jpg', '.jpeg', '.png', '.docx', '.xlsx'];
const MIME_BY_EXTENSION = { '.pdf': 'application/pdf', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
export const mimeOf = ext => MIME_BY_EXTENSION[String(ext).toLowerCase()] || 'application/octet-stream';
// Word et Excel (OOXML) sont des archives ZIP qui contiennent [Content_Types].xml et leur dossier propre.
const ooxml = (buffer, folder) => buffer.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04]))
  && buffer.includes('[Content_Types].xml') && buffer.includes(folder);

// Catégories GED
const ALL_CATEGORIES = [...CATEGORIES_EMBAUCHE, ...CATEGORIES_INTERNES];

// ---- Chargement/sauvegarde ----
// Référentiel : fichier en local, Supabase sur Vercel (roster-store.mjs).
async function loadData() {
  return (await import('./roster-store.mjs')).readRoster();
}
async function saveData(data) {
  const { rosterFromSupabase, writeRoster } = await import('./roster-store.mjs');
  if (rosterFromSupabase()) return writeRoster(data);
  await writeFile(DATA_FILE, JSON.stringify(data, null, 2), 'utf8');
}
// Sur Vercel (référentiel Supabase) : fiches, journal et fichiers dans Supabase (ged-db.mjs, étape 12e).
const gedDb = () => import('./ged-db.mjs');
const jsonStore = () => import('./roster-store.mjs');
async function loadGEDMeta() {
  if (ONLINE) return (await gedDb()).loadDocumentsDb();
  if (!existsSync(GED_META_FILE)) return { documents: [] };
  return JSON.parse(await readFile(GED_META_FILE, 'utf8'));
}
async function saveGEDMeta(meta) {
  if (ONLINE) return (await gedDb()).saveDocumentsDb(meta);
  await saveJson(GED_META_FILE, meta);
}
/** Fiches de tous les documents (lecture seule, pour les notifications et les analyses). */
export const readGedMetadata = () => loadGEDMeta();
async function storeDocumentFile(empId, storedFilename, buffer) {
  if (ONLINE) { const db = await gedDb(); return db.putObject(db.DOCUMENTS_BUCKET, `${empId}/${storedFilename}`, buffer, mimeOf(path.extname(storedFilename))); }
  await mkdir(path.resolve(GED_DIR, empId), { recursive: true });
  await writeFile(path.resolve(GED_DIR, empId, storedFilename), buffer);
}
async function readDocumentFile(empId, storedFilename) {
  if (ONLINE) { const db = await gedDb(); return db.getObject(db.DOCUMENTS_BUCKET, `${empId}/${storedFilename}`); }
  const filePath = path.resolve(GED_DIR, empId, storedFilename);
  return existsSync(filePath) ? readFile(filePath) : null;
}
async function removeDocumentFile(empId, storedFilename) {
  if (ONLINE) { const db = await gedDb(); return db.deleteObject(db.DOCUMENTS_BUCKET, `${empId}/${storedFilename}`); }
  await unlink(path.resolve(GED_DIR, empId, storedFilename)).catch(() => {});
}

async function saveJson(file, value) {
  const temporary = file + '.' + randomUUID() + '.tmp';
  await mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
  try {
    await writeFile(temporary, JSON.stringify(value, null, 2), { flag: 'wx', mode: 0o600 });
    await rename(temporary, file);
  } finally {
    await unlink(temporary).catch(error => { if (error.code !== 'ENOENT') throw error; });
  }
}
async function loadAudit() {
  if (ONLINE) return (await gedDb()).loadAuditDb();
  if (!existsSync(AUDIT_FILE)) return [];
  return JSON.parse(await readFile(AUDIT_FILE, 'utf8'));
}
async function saveAudit(audit) {
  await saveJson(AUDIT_FILE, audit);
}
// Collectes, demandes de correction et d'attestation : fichiers en local, Supabase sur Vercel.
const loadCollectes = async () => (await jsonStore()).loadJsonStore(COLLECTES_FILE, []);
const saveCollectes = async collectes => (await jsonStore()).saveJsonStore(COLLECTES_FILE, collectes);
const loadDemandes = async () => (await jsonStore()).loadJsonStore(DEMANDES_FILE, []);
const saveDemandes = async demandes => (await jsonStore()).saveJsonStore(DEMANDES_FILE, demandes);
const loadAttestationRequests = async () => (await jsonStore()).loadJsonStore(ATTESTATIONS_FILE, []);
const saveAttestationRequests = async requests => (await jsonStore()).saveJsonStore(ATTESTATIONS_FILE, requests);

// ---- Audit ----
let auditQueue = Promise.resolve();
function logAudit(action, detail) {
  const operation = auditQueue.then(async () => {
    const entry = { id: randomUUID().slice(0, 8), date: new Date().toISOString(), action, ...detail };
    if (ONLINE) return (await gedDb()).appendAuditDb(entry);
    const audit = await loadAudit();
    audit.push(entry);
    await saveAudit(audit.slice(-500));
  });
  auditQueue = operation.catch(() => { console.error('Journal GED indisponible.'); });
  return auditQueue;
}

// ---- Contrôle d'accès ----
function getConnectedUser(data, userId) {
  return data.collaborateurs.find(e => e.id === userId && canLogin(e));
}

// Vérifie si un utilisateur peut accéder au dossier complet d'un collaborateur
function canAccessDossier(user, targetEmp, allEmps) {
  return canReadDossier(user, targetEmp, allEmps);
}

function isDirectManager(user, employee) {
  return user.role === 'MANAGER' && employee?.id_manager === user.id && !isFormer(employee);
}

function canSeeDocument(user, target, doc) {
  if (doc.deleted) return false;
  if (user.role === 'RH_ADMIN') return true;
  if (isDirectManager(user, target)) {
    return managerDocumentCategory(doc.category) && doc.generatedModele !== 'attestation-salaire'
      && (doc.visible || doc.auteur === user.id);
  }
  return canCollaboratorSeeDoc(doc, user.id);
}

// Vérifie si un collaborateur peut voir un document en self-service
function canCollaboratorSeeDoc(doc, userId) {
  if (doc.collaborateurId !== userId || doc.deleted || !doc.visible) return false;
  if (doc.space === 'embauche') return Boolean(doc.embaucheConfirmed);
  return doc.space === 'internes' && COLLABORATOR_INTERNAL_CATEGORIES.includes(doc.category);
}

// ---- Validation des fichiers ----
function validateFile(filename, buffer) {
  const size = buffer.length;
  if (typeof filename !== 'string' || !filename || /[\\/\r\n]/.test(filename) || !size) {
    return { valid: false, error: 'Choisissez un fichier non vide avec un nom valide.' };
  }
  if (size > MAX_FILE_SIZE) {
    return { valid: false, error: `Le fichier dépasse la taille maximale de ${MAX_FILE_SIZE / 1024 / 1024} Mo.` };
  }
  const ext = path.extname(filename).toLowerCase();
  if (!ALLOWED_EXTENSIONS.includes(ext)) {
    return { valid: false, error: `Format non autorisé. Formats acceptés : ${ALLOWED_EXTENSIONS.join(', ')}.` };
  }
  const signature = ext === '.pdf' ? buffer.subarray(0, 5).equals(Buffer.from('%PDF-'))
    : ext === '.png' ? buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    : ext === '.docx' ? ooxml(buffer, 'word/')
    : ext === '.xlsx' ? ooxml(buffer, 'xl/')
    : buffer.subarray(0, 3).equals(Buffer.from([255, 216, 255]));
  if (!signature) return { valid: false, error: 'Le contenu du fichier ne correspond pas à son format.' };
  return { valid: true };
}

// ---- Upload d'un document ----
export async function uploadDocument({ empId, filename, category, space, base64Content, userId, dateDocument = civilToday() }) {
  const data = await loadData();
  const user = getConnectedUser(data, userId);
  if (!user) return { error: 'Utilisateur non trouvé.', code: 403 };

  const target = data.collaborateurs.find(e => e.id === empId);
  if (!target) return { error: 'Collaborateur non trouvé.', code: 404 };

  if (user.role === 'MANAGER' && !(isDirectManager(user, target) && managerDocumentCategory(category))) {
    return { error: 'Dépôt réservé à votre équipe directe et aux catégories autorisées.', code: 403 };
  }
  // Collecte d'embauche (lot 3, validé le 30/11) : le salarié dépose dans SON dossier, pendant une collecte
  // ouverte, et seulement les pièces demandées. Le RH vérifie ensuite chaque pièce (statut « à vérifier »).
  if (!['RH_ADMIN', 'MANAGER'].includes(user.role)) {
    if (user.id !== empId || space !== 'embauche') return { error: 'Dépôt réservé aux RH et managers autorisés.', code: 403 };
    const collecte = (await loadCollectes()).find(c => c.empId === empId && c.status === 'open');
    if (!collecte) return { error: 'Aucune collecte de pièces n’est ouverte pour votre dossier.', code: 403 };
    if (!(collecte.piecesDemandees || []).includes(category)) return { error: 'Cette pièce n’est pas demandée par le service RH.', code: 403 };
    const previous = ownCollectePiece((await loadGEDMeta()).documents, empId, category, collecte.openedDate);
    if (previous?.statut === 'a_remplacer') return replaceCollectePiece({ docId: previous.docId, filename, base64Content, user });
    if (previous) return { error: previous.statut === 'accepte' ? 'Cette pièce a déjà été acceptée par le service RH.' : 'Cette pièce est déjà déposée : le service RH la vérifie.', code: 409 };
  }

  // Valider le fichier
  if (!isCivilDate(dateDocument) || dateDocument > civilToday()) return { error: 'La date du document doit être valide et au plus tard aujourd’hui.', code: 400 };
  const buffer = Buffer.from(typeof base64Content === 'string' ? base64Content : '', 'base64');
  const validation = validateFile(filename, buffer);
  if (!validation.valid) return { error: validation.error, code: 400 };

  // Valider la catégorie
  if (space === 'embauche' && !CATEGORIES_EMBAUCHE.includes(category)) {
    return { error: 'Catégorie non valide pour les pièces d\'embauche.', code: 400 };
  }
  if (space !== 'embauche' && (space !== 'internes' || !CATEGORIES_INTERNES.includes(category))) {
    return { error: 'Catégorie non valide pour les documents internes.', code: 400 };
  }

  const meta = await loadGEDMeta();
  // Sauvegarder le fichier
  const docId = `DOC-${Date.now()}-${randomUUID().slice(0, 6)}`;
  const safeExt = path.extname(filename).toLowerCase();
  const storedFilename = `${docId}${safeExt}`;
  await storeDocumentFile(empId, storedFilename, buffer);

  // Métadonnées
  const doc = {
    docId,
    collaborateurId: empId,
    filename,
    storedFilename,
    category,
    space, // 'embauche' ou 'internes'
    dateDepot: civilToday(),
    deposeLe: new Date().toISOString(),
    dateDocument,
    auteur: userId,
    auteurName: user ? `${user.prenom} ${user.nom}` : userId,
    origine: user.role === 'RH_ADMIN' ? 'RH' : user.role === 'MANAGER' ? 'manager' : 'collaborateur',
    embaucheConfirmed: false,
    visible: user.role === 'RH_ADMIN' && category !== MEDICAL_DOCUMENT,
    statut: 'a_verifier', // 'a_verifier', 'accepte', 'a_remplacer'
    versions: []
  };
  meta.documents.push(doc);
  try { await saveGEDMeta(meta); }
  catch (error) { await removeDocumentFile(empId, storedFilename); throw error; }

  // Audit
  await logAudit('deposit', { userId, empId, docId, filename, category, auteur: userId, origine: doc.origine });

  return { success: true, doc };
}

// ---- Complétude des dossiers (RH) : pièces obligatoires présentes / attendues ----
export async function dossierCompleteness({ userId }) {
  const data = await loadData();
  const user = getConnectedUser(data, userId);
  if (user?.role !== 'RH_ADMIN') return { error: 'Vue réservée aux RH.', code: 403 };
  const meta = await loadGEDMeta();
  const byPerson = new Map();
  for (const doc of meta.documents) {
    if (doc.deleted) continue;
    if (!byPerson.has(doc.collaborateurId)) byPerson.set(doc.collaborateurId, []);
    byPerson.get(doc.collaborateurId).push(doc);
  }
  const byId = {};
  for (const person of data.collaborateurs) {
    const documents = byPerson.get(person.id) || [];
    const { missing, percent } = dossierCompletion(person, documents);
    byId[person.id] = { percent, missing: missing.map(([, label]) => label), documents: documents.length };
  }
  const pending = meta.documents.filter(doc => !doc.deleted && doc.statut === 'a_verifier')
    .map(doc => ({ docId: doc.docId, empId: doc.collaborateurId, filename: doc.filename, category: doc.category, date: doc.dateDepot, origine: doc.origine, space: doc.space, versions: (doc.versions || []).length }));
  return { byId, pending };
}

// ---- Reclassement d'un document (RH) ----
export async function recategorizeDocument({ docId, category, userId }) {
  const data = await loadData();
  const user = getConnectedUser(data, userId);
  if (user?.role !== 'RH_ADMIN') return { error: 'Reclassement réservé aux RH.', code: 403 };
  const space = CATEGORIES_EMBAUCHE.includes(category) ? 'embauche' : CATEGORIES_INTERNES.includes(category) ? 'internes' : null;
  if (!space) return { error: 'Type de document inconnu.', code: 400 };
  const meta = await loadGEDMeta();
  const doc = meta.documents.find(item => item.docId === docId && !item.deleted);
  if (!doc) return { error: 'Document introuvable.', code: 404 };
  const before = doc.category;
  if (before === category) return { success: true, doc };
  Object.assign(doc, { category, space, visible: category === MEDICAL_DOCUMENT ? false : doc.visible });
  await saveGEDMeta(meta);
  await logAudit('recategorize', { userId, empId: doc.collaborateurId, docId, filename: doc.filename, before, category });
  return { success: true, doc };
}

// ---- Archivage automatique (système) de PDF produits par d'autres modules ----
// Exemple : comptes rendus d'entretiens signés. Idempotent grâce à sourceKey (un document par source).
export async function archiveSystemDocuments(items, { label = 'Synapse 360 · archivage automatique' } = {}) {
  const meta = await loadGEDMeta();
  const known = new Set(meta.documents.filter(doc => doc.sourceKey && !doc.deleted).map(doc => doc.sourceKey));
  const added = [];
  for (const item of items) {
    if (!item?.empId || !item.sourceKey || known.has(item.sourceKey) || !ALL_CATEGORIES.includes(item.category)) continue;
    const space = CATEGORIES_EMBAUCHE.includes(item.category) ? 'embauche' : 'internes';
    const buffer = typeof item.buffer === 'function' ? item.buffer() : item.buffer;
    if (!buffer?.length) continue;
    const docId = `DOC-${Date.now()}-${randomUUID().slice(0, 6)}`;
    const storedFilename = `${docId}.pdf`;
    await storeDocumentFile(item.empId, storedFilename, buffer);
    const day = isCivilDate(item.dateDocument) && item.dateDocument <= civilToday() ? item.dateDocument : civilToday();
    const doc = { docId, collaborateurId: item.empId, filename: item.filename, storedFilename, category: item.category, space,
      dateDepot: civilToday(), dateDocument: day, auteur: 'system', auteurName: item.label || label, origine: 'RH', generated: true,
      sourceKey: item.sourceKey, embaucheConfirmed: space === 'embauche', visible: item.visible !== false, statut: 'accepte', versions: [] };
    known.add(item.sourceKey); added.push(doc);
  }
  if (!added.length) return { added: 0 };
  // Relire la liste juste avant d'enregistrer : l'archivage de centaines de PDF prend du temps, et une liste lue
  // au début écraserait les documents déposés entre-temps (dépôts RH, dossiers de démonstration).
  const fresh = await loadGEDMeta();
  const present = new Set(fresh.documents.filter(doc => doc.sourceKey && !doc.deleted).map(doc => doc.sourceKey));
  const kept = added.filter(doc => !present.has(doc.sourceKey));
  if (!kept.length) return { added: 0 };
  fresh.documents.push(...kept);
  await saveGEDMeta(fresh);
  added.splice(0, added.length, ...kept);
  await logAudit('auto-archive', { userId: 'system', count: added.length, sources: added.slice(0, 20).map(doc => doc.sourceKey) });
  return { added: added.length };
}

// ---- Liste des documents d'un collaborateur ----
export async function listDocuments({ empId, userId }) {
  const data = await loadData();
  const user = getConnectedUser(data, userId);
  if (!user) return { error: 'Utilisateur non trouvé.', code: 403 };

  const target = data.collaborateurs.find(e => e.id === empId);
  if (!target) return { error: 'Collaborateur non trouvé.', code: 404 };

  const meta = await loadGEDMeta();
  if (user.role !== 'RH_ADMIN' && user.id !== empId && !isDirectManager(user, target)) {
    return { error: 'Accès refusé à ce dossier documentaire.', code: 403 };
  }
  const docs = meta.documents.filter(doc => doc.collaborateurId === empId && canSeeDocument(user, target, doc));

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

  const target = data.collaborateurs.find(person => person.id === doc.collaborateurId);
  if (!target || !canSeeDocument(user, target, doc)) {
    return { error: 'Accès refusé à ce document.', code: 403 };
  }

  const buffer = await readDocumentFile(doc.collaborateurId, doc.storedFilename);
  if (!buffer) return { error: 'Fichier introuvable sur le serveur.', code: 404 };
  const ext = path.extname(doc.storedFilename).toLowerCase();
  const mime = mimeOf(ext);

  // Audit
  await logAudit('download', { userId, empId: doc.collaborateurId, docId, filename: doc.filename });

  return { buffer, filename: doc.filename, mime };
}

// ---- Remplacement d'un document (conserve les versions) ----
export async function replaceDocument({ docId, filename, base64Content, userId }) {
  const data = await loadData();
  const user = getConnectedUser(data, userId);
  if (!user) return { error: 'Utilisateur non trouvé.', code: 403 };

  const meta = await loadGEDMeta();
  const doc = meta.documents.find(d => d.docId === docId);
  if (!doc || doc.deleted) return { error: 'Document non trouvé.', code: 404 };

  // Contrôle d'accès
  if (user.role !== 'RH_ADMIN') return { error: 'Remplacement réservé aux RH.', code: 403 };

  // Valider le fichier
  const buffer = Buffer.from(typeof base64Content === 'string' ? base64Content : '', 'base64');
  const validation = validateFile(filename, buffer);
  if (!validation.valid) return { error: validation.error, code: 400 };

  await storeNewVersion(meta, doc, filename, buffer, user);
  await logAudit('replace', { userId, empId: doc.collaborateurId, docId, filename });

  return { success: true, doc };
}

// Nouvelle version d'un document : l'ancienne reste dans l'historique (fichier, statut et motif éventuel).
async function storeNewVersion(meta, doc, filename, buffer, user) {
  doc.versions = doc.versions || [];
  doc.versions.push({
    version: doc.versions.length + 1,
    filename: doc.filename,
    storedFilename: doc.storedFilename,
    date: new Date().toISOString(),
    auteur: doc.auteur,
    statut: doc.statut,
    ...(doc.motifRemplacement ? { motif: doc.motifRemplacement } : {})
  });
  const newStored = `${doc.docId}_v${doc.versions.length + 1}${path.extname(filename).toLowerCase()}`;
  await storeDocumentFile(doc.collaborateurId, newStored, buffer);
  doc.filename = filename;
  doc.storedFilename = newStored;
  doc.dateDepot = civilToday();
  doc.deposeLe = new Date().toISOString();
  doc.auteur = user.id;
  doc.auteurName = `${user.prenom} ${user.nom}`;
  doc.statut = 'a_verifier'; // Remis à vérifier après remplacement
  delete doc.motifRemplacement;
  try { await saveGEDMeta(meta); }
  catch (error) { await removeDocumentFile(doc.collaborateurId, newStored); throw error; }
}

// ---- Collecte d'embauche : pièce déposée par le salarié ----
// Dernier dépôt du salarié lui-même pour une pièce demandée, depuis l'ouverture de la collecte
// (une pièce acceptée puis redemandée peut être redéposée ; une pièce en vérification ou à remplacer reste en cours).
// Horodatage précis (deposeLe) ; pour un document plus ancien sans horodatage, seul un jour postérieur compte.
const sinceOpening = (doc, openedDate) => !openedDate || (doc.deposeLe ? doc.deposeLe >= openedDate : String(doc.dateDepot || '') > String(openedDate).slice(0, 10));
function ownCollectePiece(documents, empId, category, openedDate) {
  return documents.filter(d => d.collaborateurId === empId && d.space === 'embauche' && d.category === category
    && !d.deleted && d.origine === 'collaborateur' && (['a_remplacer', 'a_verifier'].includes(d.statut) || sinceOpening(d, openedDate))).at(-1) || null;
}
// Le salarié remplace la pièce dont le service RH a demandé une nouvelle version.
async function replaceCollectePiece({ docId, filename, base64Content, user }) {
  const buffer = Buffer.from(typeof base64Content === 'string' ? base64Content : '', 'base64');
  const validation = validateFile(filename, buffer);
  if (!validation.valid) return { error: validation.error, code: 400 };
  const meta = await loadGEDMeta();
  const doc = meta.documents.find(d => d.docId === docId && !d.deleted);
  if (!doc || doc.collaborateurId !== user.id || doc.statut !== 'a_remplacer') return { error: 'Cette pièce n’attend pas de nouvelle version.', code: 409 };
  const motif = doc.motifRemplacement || '';
  await storeNewVersion(meta, doc, filename, buffer, user);
  await logAudit('replace', { userId: user.id, empId: user.id, docId, filename, origine: 'collaborateur', motif });
  return { success: true, doc, replaced: true };
}
// État de chaque pièce demandée, pour le salarié et pour le RH. Le salarié ne reçoit ni les pièces
// internes ni les fichiers du service RH : seulement le nom de SON dépôt, son statut et le motif éventuel.
export function collectePieces(collecte, documents, empId) {
  return (collecte?.piecesDemandees || []).map(category => {
    const own = ownCollectePiece(documents, empId, category, collecte.openedDate);
    if (own) {
      return { category, statut: own.statut || 'a_verifier', filename: own.filename, dateDepot: own.dateDepot,
        versions: (own.versions || []).length, ...(own.statut === 'a_remplacer' && own.motifRemplacement ? { motif: own.motifRemplacement } : {}),
        ...(own.revue?.at ? { revueLe: own.revue.at } : {}) };
    }
    // Pièce ajoutée par le service RH pendant la collecte (une pièce plus ancienne peut être redemandée).
    const fromHr = documents.some(d => d.collaborateurId === empId && d.space === 'embauche' && d.category === category && !d.deleted && d.origine !== 'collaborateur' && sinceOpening(d, collecte.openedDate));
    return { category, statut: fromHr ? 'recue' : 'manquante' };
  });
}

// ---- Changer le statut d'un document (RH_ADMIN uniquement) ----
export async function changeDocStatut({ docId, statut, motif, userId }) {
  const data = await loadData();
  const user = getConnectedUser(data, userId);
  if (!user || user.role !== 'RH_ADMIN') return { error: 'Accès refusé : réservé au RH_ADMIN.', code: 403 };

  if (!['a_verifier', 'accepte', 'a_remplacer'].includes(statut)) {
    return { error: 'Statut non valide.', code: 400 };
  }
  const reason = String(motif || '').trim();
  if (statut === 'a_remplacer' && reason.length < 3) return { error: 'Indiquez le motif de la demande de remplacement.', code: 400 };
  if (reason.length > 500) return { error: 'Le motif dépasse 500 caractères.', code: 400 };

  const meta = await loadGEDMeta();
  const doc = meta.documents.find(d => d.docId === docId);
  if (!doc || doc.deleted) return { error: 'Document non trouvé.', code: 404 };

  const oldStatut = doc.statut;
  doc.statut = statut;
  if (statut === 'a_remplacer') doc.motifRemplacement = reason; else delete doc.motifRemplacement;
  doc.revue = { statut, at: new Date().toISOString(), by: user.id, byName: `${user.prenom} ${user.nom}`, ...(reason ? { motif: reason } : {}) };
  doc.revues = [...(doc.revues || []), doc.revue];
  // Le statut « accepté » ne rend jamais un document visible automatiquement
  await saveGEDMeta(meta);
  await logAudit('statut_change', { userId, empId: doc.collaborateurId, docId, oldStatut, newStatut: statut, ...(reason ? { motif: reason } : {}) });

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

  if (typeof visible !== 'boolean') return { error: 'Visibilité non valide.', code: 400 };
  if (visible && doc.category === MEDICAL_DOCUMENT) return { error: 'Les pièces médicales ne sont jamais visibles du salarié dans Mon espace.', code: 409 };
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
  if (buffer.length > MAX_PHOTO_SIZE) return { error: `La photo ne doit pas dépasser ${MAX_PHOTO_SIZE / 1024 / 1024} Mo.`, code: 400 };

  const photoFilename = `${empId}${ext}`;
  if (ONLINE) {
    // Sur Vercel : espace « photos » et index des photos (relu avec le référentiel, voir supabase-roster.mjs).
    const db = await gedDb(), store = await jsonStore();
    await db.putObject(db.PHOTOS_BUCKET, photoFilename, buffer, mimeType === 'image/png' ? 'image/png' : 'image/jpeg');
    const index = (await store.readAppRecord('photos', 'index')) || {};
    const action = index[empId] ? 'photo_replace' : 'photo_upload';
    index[empId] = { photo: `photos/${photoFilename}`, photoMime: mimeType, at: new Date().toISOString(), by: user.id };
    await store.writeAppRecord('photos', 'index', index);
    await store.writeAppRecord('referentiel', 'version', { version: randomUUID(), at: new Date().toISOString() });
    (await import('./core-auth.mjs')).invalidateRoster();
    await logAudit(action, { userId, empId, filename: photoFilename });
    return { success: true, photo: index[empId].photo };
  }

  // Sauvegarder
  await mkdir(PHOTOS_DIR, { recursive: true });
  const filePath = path.resolve(PHOTOS_DIR, photoFilename);
  await writeFile(filePath, buffer);

  // Mettre à jour les métadonnées
  const action = target.photo ? 'photo_replace' : 'photo_upload';
  target.photo = path.relative(root, filePath);
  target.photoMime = mimeType;
  target.adminUpdatedAt = new Date().toISOString();
  target.adminUpdatedBy = { id: user.id, name: [user.prenom, user.nom].filter(Boolean).join(' ') };
  await saveData(data);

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
    const inTeam = canReadDossier(user, target, data.collaborateurs);
    if (!inTeam && user.id !== empId) return { error: 'Accès refusé.', code: 403 };
  }

  if (!target.photo) return { error: 'Aucune photo.', code: 404 };

  let buffer;
  if (ONLINE) {
    const db = await gedDb();
    buffer = await db.getObject(db.PHOTOS_BUCKET, path.basename(target.photo));
    if (!buffer) return { error: 'Fichier photo introuvable.', code: 404 };
  } else {
    const filePath = path.resolve(root, target.photo);
    if (!existsSync(filePath)) return { error: 'Fichier photo introuvable.', code: 404 };
    buffer = await readFile(filePath);
  }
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

// Relance d'une collecte ouverte (lot 3) : tracée dans la collecte et dans le journal,
// visible du salarié dans Mon espace (« Relance du … »). Aucun e-mail n'est envoyé en démonstration.
export async function remindCollecte({ empId, userId, now = new Date() }) {
  const data = await loadData();
  const user = getConnectedUser(data, userId);
  if (!user || user.role !== 'RH_ADMIN') return { error: 'Accès refusé : réservé au RH_ADMIN.', code: 403 };
  const collectes = await loadCollectes();
  const collecte = collectes.find(c => c.empId === empId && c.status === 'open');
  if (!collecte) return { error: 'Ouvrez d’abord la collecte des pièces d’embauche.', code: 409 };
  const last = (collecte.relances || []).at(-1);
  if (last && now - new Date(last.at) < 60 * 60 * 1000) return { error: 'Une relance a déjà été faite il y a moins d’une heure.', code: 409 };
  collecte.relances = [...(collecte.relances || []), { at: now.toISOString(), by: userId, byName: `${user.prenom} ${user.nom}` }];
  await saveCollectes(collectes);
  await logAudit('collecte_relance', { userId, empId, count: collecte.relances.length });
  return { success: true, collecte };
}

export async function getCollecte({ empId, userId }) {
  const data = await loadData();
  const user = getConnectedUser(data, userId);
  if (!user) return { error: 'Utilisateur non trouvé.', code: 403 };

  // Le collaborateur ne voit que sa propre collecte
  if (user.role !== 'RH_ADMIN' && user.id !== empId) return { error: 'Accès refusé.', code: 403 };

  const collectes = await loadCollectes();
  const collecte = collectes.find(c => c.empId === empId && c.status === 'open');
  if (!collecte) return { collecte: null };
  return { collecte: { ...collecte, pieces: collectePieces(collecte, (await loadGEDMeta()).documents, empId) } };
}

// ---- Demandes de modification (self-service) ----
export async function submitDemande({ empId, userId, fields, message: userMessage }) {
  const data = await loadData();
  const user = getConnectedUser(data, userId);
  if (!user) return { error: 'Utilisateur non trouvé.', code: 403 };
  if (user.id !== empId && user.role !== 'RH_ADMIN') return { error: 'Vous pouvez demander la correction uniquement de vos propres informations.', code: 403 };
  const target = data.collaborateurs.find(person => person.id === empId);
  if (!target) return { error: 'Collaborateur non trouvé.', code: 404 };

  const allowedFields = ['nom', 'prenom', 'email', 'date_naissance',
    'telephone_professionnel', 'email_personnel', 'telephone_personnel',
    'adresse_personnelle', 'code_postal_personnel', 'ville_personnelle', 'pays_personnel'];
  if (!fields || typeof fields !== 'object' || Array.isArray(fields)) return { error: 'Aucune information à corriger.', code: 400 };
  const filteredFields = {};
  for (const [key, value] of Object.entries(fields)) {
    if (!allowedFields.includes(key) || typeof value !== 'string' || value.length > 200) return { error: 'Les champs de la demande sont invalides.', code: 400 };
    const normalized = value.trim();
    if (normalized) filteredFields[key] = normalized;
  }
  if ('email_personnel' in filteredFields && filteredFields.email_personnel && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(filteredFields.email_personnel)) return { error: 'Adresse e-mail personnelle invalide.', code: 400 };
  if ('telephone_professionnel' in filteredFields && filteredFields.telephone_professionnel && !/^[\d\s+().-]{4,20}$/.test(filteredFields.telephone_professionnel)) return { error: 'Téléphone professionnel invalide.', code: 400 };
  if ('telephone_personnel' in filteredFields && filteredFields.telephone_personnel && !/^[\d\s+().-]{4,20}$/.test(filteredFields.telephone_personnel)) return { error: 'Téléphone personnel invalide.', code: 400 };
  if ('code_postal_personnel' in filteredFields && !postalCodeValid(filteredFields.code_postal_personnel, filteredFields.pays_personnel ?? target.pays_personnel)) return { error: 'Code postal personnel invalide (5 chiffres en France).', code: 400 };
  if (!Object.keys(filteredFields).length) return { error: 'Renseignez au moins une information à corriger.', code: 400 };

  const demandes = await loadDemandes();
  if (demandes.some(item => item.empId === empId && item.status === 'pending')) return { error: 'Une demande est déjà en attente pour ce dossier.', code: 409 };
  const demande = {
    id: `DEM-${Date.now()}`,
    empId,
    submittedBy: userId,
    submittedDate: new Date().toISOString(),
    status: 'pending',
    fields: filteredFields,
    previousFields: Object.fromEntries(Object.keys(filteredFields).map(key => [key, target[key] || 'Non renseigné'])),
    message: typeof userMessage === 'string' ? userMessage.trim().slice(0, 1000) : '',
    targetName: `${target.prenom} ${target.nom}`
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
  const demandes = await loadDemandes();
  if (user.role !== 'RH_ADMIN') return { demandes: demandes.filter(item => item.empId === userId) };
  return { demandes };
}

export async function reviewDemande({ id, decision, message: reviewMessage, userId }) {
  const data = await loadData();
  const user = getConnectedUser(data, userId);
  if (!user || user.role !== 'RH_ADMIN') return { error: 'Accès refusé : réservé au RH_ADMIN.', code: 403 };
  if (!['approved', 'rejected'].includes(decision)) return { error: 'Décision invalide.', code: 400 };
  const demandes = await loadDemandes();
  const demande = demandes.find(item => item.id === id);
  if (!demande) return { error: 'Demande introuvable.', code: 404 };
  if (demande.status !== 'pending') return { error: 'Cette demande a déjà été traitée.', code: 409 };

  if (decision === 'approved') {
    try { await applyReviewedProfile(userId, demande.empId, demande.fields); }
    catch (error) { return { error: error.message || 'Impossible de mettre à jour la fiche.', code: error.status || 400 }; }
  }
  demande.status = decision;
  demande.reviewedBy = userId;
  demande.reviewedDate = new Date().toISOString();
  demande.reviewMessage = typeof reviewMessage === 'string' ? reviewMessage.trim().slice(0, 1000) : '';
  await saveDemandes(demandes);
  await logAudit('demande_review', { userId, empId: demande.empId, demandeId: demande.id, decision });
  return { success: true, demande };
}

// ---- Demandes d'attestation (self-service, F1) ----
// Le salarié demande une attestation pour lui-même ; le service RH la génère avec le
// modèle existant, et le PDF est archivé dans ses documents (catégorie « Attestations et courriers »).
export const ATTESTATION_MODELES = Object.freeze(['attestation-emploi', 'attestation-salaire']);

export async function requestAttestation({ userId, modele, message: userMessage }) {
  const data = await loadData();
  const user = getConnectedUser(data, userId);
  if (!user) return { error: 'Utilisateur non trouvé.', code: 403 };
  if (!ATTESTATION_MODELES.includes(modele)) return { error: 'Type d’attestation inconnu.', code: 400 };
  const target = data.collaborateurs.find(person => person.id === user.id);
  if (!target || isFormer(target)) return { error: 'Demande possible uniquement pour un salarié présent.', code: 403 };
  if (!DOC_TEMPLATES[modele].build(target, data.services || {}, '')) return { error: 'Cette attestation ne s’applique pas à votre contrat.', code: 400 };
  const requests = await loadAttestationRequests();
  if (requests.some(item => item.empId === user.id && item.modele === modele && item.status === 'pending')) {
    return { error: 'Une demande de ce type est déjà en attente.', code: 409 };
  }
  const request = {
    id: `ATT-${Date.now()}-${randomUUID().slice(0, 6)}`,
    empId: user.id,
    modele,
    title: DOC_TEMPLATES[modele].title,
    status: 'pending',
    submittedDate: new Date().toISOString(),
    message: typeof userMessage === 'string' ? userMessage.trim().slice(0, 500) : '',
    targetName: `${target.prenom} ${target.nom}`,
  };
  requests.unshift(request);
  if (requests.length > 200) requests.length = 200;
  await saveAttestationRequests(requests);
  await logAudit('attestation_request', { userId, empId: user.id, modele });
  return { success: true, request };
}

export async function listAttestationRequests({ userId }) {
  const data = await loadData();
  const user = getConnectedUser(data, userId);
  if (!user) return { error: 'Utilisateur non trouvé.', code: 403 };
  const requests = await loadAttestationRequests();
  return { requests: user.role === 'RH_ADMIN' ? requests : requests.filter(item => item.empId === user.id) };
}

export async function reviewAttestationRequest({ id, decision, message: reviewMessage, userId }) {
  const data = await loadData();
  const user = getConnectedUser(data, userId);
  if (!user || user.role !== 'RH_ADMIN') return { error: 'Accès refusé : réservé au RH_ADMIN.', code: 403 };
  if (!['approved', 'rejected'].includes(decision)) return { error: 'Décision invalide.', code: 400 };
  const requests = await loadAttestationRequests();
  const request = requests.find(item => item.id === id);
  if (!request) return { error: 'Demande introuvable.', code: 404 };
  if (request.status !== 'pending') return { error: 'Cette demande a déjà été traitée.', code: 409 };
  const note = typeof reviewMessage === 'string' ? reviewMessage.trim().slice(0, 500) : '';
  if (decision === 'rejected' && !note) return { error: 'Indiquez le motif du refus.', code: 400 };
  if (decision === 'approved') {
    const generated = await generateDocument({ empId: request.empId, modele: request.modele, userId });
    if (generated.error) return generated;
    request.docId = generated.doc.docId;
  }
  request.status = decision;
  request.reviewedBy = userId;
  request.reviewedDate = new Date().toISOString();
  request.reviewMessage = note;
  await saveAttestationRequests(requests);
  await logAudit('attestation_review', { userId, empId: request.empId, requestId: request.id, decision });
  return { success: true, request };
}

// ---- Télécharger mes données (droit d'accès RGPD, F4) ----
// PDF de tout ce que Synapse 360 conserve sur la personne connectée, et seulement sur elle.
function exportValue(value) {
  if (value == null || value === '') return null;
  if (typeof value === 'boolean') return value ? 'Oui' : 'Non';
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return fmtFR(value);
  return String(value).replaceAll('|', ', ');
}

// Libellés du référentiel écrits sans accents (« Prenom », « Libelle service ») : on les rend lisibles.
const LABEL_WORDS = { Prenom: 'Prénom', Competences: 'Compétences', cles: 'clés', acces: 'd’accès', Email: 'E-mail', Telephone: 'Téléphone',
  Libelle: 'Libellé', libelle: 'libellé', Intitule: 'Intitulé', Categorie: 'Catégorie', etablissement: 'établissement', Etablissement: 'Établissement',
  naissance: 'de naissance', embauche: 'd’embauche', contrat: 'de contrat', poste: 'du poste', Id: 'Matricule' };
export function readableLabel(label) {
  return String(label).split(' ').map(word => LABEL_WORDS[word] || word).join(' ')
    .replace('Date de naissance de naissance', 'Date de naissance').replace('Matricule collaborateur', 'Matricule').replace('Matricule manager', 'Matricule du manager');
}

export async function exportMyData({ userId }) {
  const data = await loadData();
  const user = getConnectedUser(data, userId);
  if (!user) return { error: 'Utilisateur non trouvé.', code: 403 };
  const person = data.collaborateurs.find(item => item.id === user.id);
  if (!person) return { error: 'Collaborateur non trouvé.', code: 404 };
  const visible = projectDossier(person, user);
  const blocks = [
    { type: 'paragraph', text: `Export établi le ${new Date().toLocaleDateString('fr-FR')} à la demande de ${person.prenom} ${person.nom}, au titre du droit d'accès (RGPD, article 15).` },
    { type: 'paragraph', text: 'Il reprend les informations de votre dossier, la liste de vos documents et vos demandes. Pour toute rectification, utilisez « Demander une correction » dans Mon espace.' },
  ];
  const groups = [...new Set(DOSSIER_FIELDS.map(field => field.group))];
  for (const group of groups) {
    const lines = DOSSIER_FIELDS.filter(field => field.group === group && field.field !== 'photo')
      .map(field => [readableLabel(field.label), exportValue(visible[field.field])]).filter(([, value]) => value);
    if (!lines.length) continue;
    blocks.push({ type: 'spacer' }, { type: 'subtitle', text: group });
    for (const [label, value] of lines) blocks.push({ type: 'paragraph', text: `${label} : ${value}` });
  }
  const meta = await loadGEDMeta();
  const docs = meta.documents.filter(doc => doc.collaborateurId === person.id && canSeeDocument(user, person, doc));
  blocks.push({ type: 'spacer' }, { type: 'subtitle', text: `Documents (${docs.length})` });
  if (!docs.length) blocks.push({ type: 'paragraph', text: 'Aucun document.' });
  for (const doc of docs) blocks.push({ type: 'paragraph', text: `${fmtFR(doc.dateDocument || doc.dateDepot)} · ${doc.category || 'Document'} · ${doc.filename}` });
  const demandes = (await loadDemandes()).filter(item => item.empId === person.id);
  const attestations = (await loadAttestationRequests()).filter(item => item.empId === person.id);
  const statusLabel = { pending: 'en attente', approved: 'acceptée', rejected: 'refusée' };
  blocks.push({ type: 'spacer' }, { type: 'subtitle', text: `Demandes (${demandes.length + attestations.length})` });
  if (!demandes.length && !attestations.length) blocks.push({ type: 'paragraph', text: 'Aucune demande.' });
  for (const item of demandes) blocks.push({ type: 'paragraph', text: `${fmtFR(item.submittedDate?.slice(0, 10))} · Correction (${Object.keys(item.fields || {}).length} information(s)) · ${statusLabel[item.status] || item.status}` });
  for (const item of attestations) blocks.push({ type: 'paragraph', text: `${fmtFR(item.submittedDate?.slice(0, 10))} · ${item.title} · ${statusLabel[item.status] || item.status}` });
  await logAudit('data_export', { userId, empId: person.id });
  return {
    buffer: generatePdf({ title: 'MES DONNÉES PERSONNELLES', blocks }),
    filename: `Mes_donnees_${person.nom}_${person.prenom}.pdf`.replace(/[^A-Za-z0-9_.-]/g, '_'),
  };
}

// ---- Informations self-service (collaborateur) ----
export async function getSelfServiceInfo({ empId, userId }) {
  const data = await loadData();
  const user = getConnectedUser(data, userId);
  if (!user) return { error: 'Utilisateur non trouvé.', code: 403 };

  // Le collaborateur ne voit que ses propres informations
  if (user.role === 'COLLABORATEUR' && user.id !== empId) return { error: 'Accès refusé.', code: 403 };

  const rawTarget = data.collaborateurs.find(e => e.id === empId);
  const target = rawTarget ? projectDossier(rawTarget, user) : null;
  if (!target) return { error: 'Collaborateur non trouvé.', code: 404 };

  if(!canAccessDossier(user,target,data.collaborateurs)) return {error:'Accès refusé.',code:403};

  // Uniquement les informations personnelles de base autorisées
  return {
    info: {
      id: target.id,
      nom: target.nom || 'Non renseigné',
      prenom: target.prenom || 'Non renseigné',
      email: target.email || 'Non renseigné',
      date_naissance: target.date_naissance || 'Non renseigné',
      hasPhoto: !!target.photo,
      telephone_professionnel: target.telephone_professionnel || null,
      email_personnel: target.email_personnel || null,
      telephone_personnel: target.telephone_personnel || null,
      adresse_personnelle: target.adresse_personnelle || null,
      code_postal_personnel: target.code_postal_personnel || null,
      ville_personnelle: target.ville_personnelle || null,
      pays_personnel: target.pays_personnel || null
    },
    workplace: {
      code_etablissement: target.code_etablissement || null,
      libelle_etablissement: target.libelle_etablissement || null,
      adresse_professionnelle: target.adresse_professionnelle || null,
      code_postal_professionnel: target.code_postal_professionnel || null,
      ville_professionnelle: target.ville_professionnelle || null,
      pays_professionnel: target.pays_professionnel || null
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

// ---- Génération d'un document type (attestation, avenant, convocation) ----
// Produit un véritable PDF côté serveur et l'archive dans la GED du salarié.
import { generatePdf } from './pdf-generator.mjs';

const salaryFormat = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });

// Accords selon la personne (colonne sexe du fichier collaborateurs) ; formule neutre si inconnue.
const isWoman = e => String(e.sexe || '').toUpperCase().startsWith('F');
const accord = (e, masculin, feminin, neutre) => e.sexe ? (isWoman(e) ? feminin : masculin) : neutre;
const civility = e => e.sexe ? (isWoman(e) ? 'Madame' : 'Monsieur') : 'Madame, Monsieur';
const SENDER = ['Synapse Services SAS', 'Service des ressources humaines', '18 avenue des Bureaux', '92000 Nanterre'];
const recipientOf = (e, service) => [`${civility(e) === 'Madame, Monsieur' ? '' : civility(e) + ' '}${e.prenom} ${e.nom}`.trim(), e.intitule_poste || '', service].filter(Boolean);
const summaryOf = (e, service, extra = []) => ({ type: 'summary', rows: [
  ['Matricule', e.id], ['Poste', e.intitule_poste || 'Non renseigné'], ['Service', service],
  ['Date d’entrée', fmtFR(e.date_embauche)], ['Contrat', e.type_contrat || 'Non renseigné'], ...extra,
] });

const DOC_TEMPLATES = {
  'attestation-emploi': {
    title: 'ATTESTATION D’EMPLOI',
    category: 'Attestations et courriers',
    build: (e, services, today) => {
      const service = services[e.code_service] || e.code_service || 'Non renseigné';
      const stage = e.type_contrat === 'Stage';
      return {
        title: stage ? 'ATTESTATION DE STAGE' : undefined,
        blocks: [
          { type: 'sender', lines: SENDER },
          { type: 'recipient', lines: recipientOf(e, service) },
          { type: 'paragraph', text: `Nous soussignés, Synapse Services SAS, attestons que ${civility(e) === 'Madame, Monsieur' ? '' : civility(e) + ' '}${e.prenom} ${e.nom} ${stage ? `effectue un stage au sein de notre entreprise depuis le ${fmtFR(e.date_embauche)}${e.date_fin_contrat ? `, jusqu’au ${fmtFR(e.date_fin_contrat)}` : ''}.` : `est ${accord(e, 'employé', 'employée', 'en poste')} au sein de notre entreprise depuis le ${fmtFR(e.date_embauche)}.`}` },
          summaryOf(e, service),
          { type: 'paragraph', text: `La présente attestation est délivrée ${accord(e, 'à l’intéressé', 'à l’intéressée', 'à la personne concernée')} pour servir et valoir ce que de droit.` },
          { type: 'spacer' },
          { type: 'paragraph', text: `Fait à Nanterre, le ${today}.`, muted: true },
        ]
      };
    }
  },
  'attestation-salaire': {
    title: 'ATTESTATION DE SALAIRE',
    category: 'Attestations et courriers',
    build: (e, services, today) => {
      if (e.type_contrat === 'Freelance') return null;
      const service = services[e.code_service] || e.code_service || 'Non renseigné';
      const amount = e.salaire_brut_mensuel == null ? 'Non renseigné' : salaryFormat.format(e.salaire_brut_mensuel);
      const stage = e.type_contrat === 'Stage';
      return {
        title: stage ? 'ATTESTATION DE GRATIFICATION DE STAGE' : undefined,
        blocks: [
          { type: 'sender', lines: SENDER },
          { type: 'recipient', lines: recipientOf(e, service) },
          { type: 'paragraph', text: stage
            ? `Nous soussignés, Synapse Services SAS, attestons que ${e.prenom} ${e.nom} perçoit, dans le cadre de son stage, une gratification mensuelle de ${amount}.`
            : `Nous soussignés, Synapse Services SAS, attestons que ${e.prenom} ${e.nom} perçoit un salaire brut mensuel de ${amount}.` },
          summaryOf(e, service, [[stage ? 'Gratification mensuelle' : 'Salaire brut mensuel', amount], ['Temps de travail', e.taux_temps_travail != null ? `${Math.round(Number(e.taux_temps_travail) * 100)} %` : '']]),
          { type: 'paragraph', text: `La présente attestation est délivrée ${accord(e, 'à l’intéressé', 'à l’intéressée', 'à la personne concernée')} pour servir et valoir ce que de droit.` },
          { type: 'spacer' },
          { type: 'paragraph', text: `Fait à Nanterre, le ${today}.`, muted: true },
        ]
      };
    }
  },
  'avenant': {
    title: 'AVENANT AU CONTRAT DE TRAVAIL',
    category: 'Contrats et avenants',
    build: (e, services, today) => {
      // Contrat de travail requis (comme le catalogue doc-templates.js) : pas de stagiaire ni de prestataire.
      if (['Stage', 'Freelance'].includes(e.type_contrat)) return null;
      const service = services[e.code_service] || e.code_service || 'Non renseigné';
      return {
        blocks: [
          { type: 'sender', lines: SENDER },
          { type: 'recipient', lines: recipientOf(e, service) },
          { type: 'paragraph', text: `Entre Synapse Services SAS, d’une part, et ${e.prenom} ${e.nom}, d’autre part, il est convenu de modifier le contrat de travail comme suit.` },
          summaryOf(e, service, [['Manager', e.managerName || 'Non renseigné']]),
          { type: 'field', label: 'Objet de l’avenant' },
          { type: 'field', label: 'Nouvelle rémunération' },
          { type: 'field', label: 'Date d’effet' },
          { type: 'paragraph', text: 'Les autres clauses du contrat de travail restent inchangées.', muted: true },
          { type: 'spacer' },
          { type: 'paragraph', text: `Fait à Nanterre, le ${today}, en deux exemplaires.`, muted: true },
        ]
      };
    }
  },
  'convocation': {
    title: 'LETTRE DE CONVOCATION À ENTRETIEN PRÉALABLE',
    category: 'Attestations et courriers',
    build: (e, services, today) => {
      // Contrat de travail requis (comme le catalogue doc-templates.js) : pas de stagiaire ni de prestataire.
      if (['Stage', 'Freelance'].includes(e.type_contrat)) return null;
      const service = services[e.code_service] || e.code_service || 'Non renseigné';
      return {
        blocks: [
          { type: 'sender', lines: SENDER },
          { type: 'recipient', lines: [...recipientOf(e, service), 'Remise en main propre contre décharge'] },
          { type: 'object', text: 'Convocation à un entretien préalable à une éventuelle sanction disciplinaire' },
          { type: 'paragraph', text: `${civility(e)},` },
          { type: 'paragraph', text: `Nous vous informons que nous envisageons de prendre à votre égard une sanction disciplinaire. Conformément à l’article L1332-2 du Code du travail, nous vous convoquons à un entretien préalable${e.managerName ? `, en présence de ${e.managerName}` : ''} :` },
          { type: 'field', label: 'Date' },
          { type: 'field', label: 'Heure' },
          { type: 'field', label: 'Lieu' },
          { type: 'paragraph', text: 'Lors de cet entretien, vous pourrez vous faire assister par une personne de votre choix appartenant au personnel de l’entreprise.' },
          { type: 'paragraph', text: `Nous vous prions d’agréer, ${civility(e)}, l’expression de nos salutations distinguées.` },
          { type: 'spacer' },
          { type: 'paragraph', text: `Fait à Nanterre, le ${today}.`, muted: true },
        ]
      };
    }
  },
};

// ---- Modèles supplémentaires (courriers et attestations du quotidien d'un service RH) ----
// Gabarit de lettre commun : expéditeur, destinataire, objet, paragraphes, récapitulatif, champs à compléter.
function letter(e, services, today, { object, intro, paragraphs = [], extra = [], fields = [], closing = true, recipientExtra = [], title }) {
  const service = services[e.code_service] || e.code_service || 'Non renseigné';
  return { title, blocks: [
    { type: 'sender', lines: SENDER },
    { type: 'recipient', lines: [...recipientOf(e, service), ...recipientExtra] },
    ...(object ? [{ type: 'object', text: object }] : []),
    ...(intro === false ? [] : [{ type: 'paragraph', text: `${civility(e)},` }]),
    ...paragraphs.map(text => ({ type: 'paragraph', text })),
    summaryOf(e, service, extra),
    ...fields.map(label => ({ type: 'field', label })),
    ...(closing ? [{ type: 'paragraph', text: `Nous vous prions d’agréer, ${civility(e)}, l’expression de nos salutations distinguées.` }] : []),
    { type: 'spacer' },
    { type: 'paragraph', text: `Fait à Nanterre, le ${today}.`, muted: true },
  ] };
}
const essaiEnd = e => { const months = /cadre/i.test(e.categorie_personnel || e.classification || '') ? 4 : /tam|technicien|agent de ma/i.test(e.categorie_personnel || e.classification || '') ? 3 : 2;
  const d = new Date(`${e.date_embauche}T00:00:00Z`); if (Number.isNaN(d.getTime())) return '—'; d.setUTCMonth(d.getUTCMonth() + months); d.setUTCDate(d.getUTCDate() - 1); return fmtFR(d.toISOString().slice(0, 10)); };
const salaried = e => !['Freelance'].includes(e.type_contrat);
const employee = e => salaried(e) && e.type_contrat !== 'Stage';

Object.assign(DOC_TEMPLATES, {
  'promesse-embauche': { title: 'PROMESSE D’EMBAUCHE', category: 'Contrats et avenants',
    build: (e, s, t) => employee(e) && letter(e, s, t, { object: 'Proposition d’engagement',
      paragraphs: ['Nous avons le plaisir de vous confirmer notre proposition d’engagement aux conditions suivantes. Cette promesse vaut engagement sous réserve de votre acceptation écrite.'],
      extra: [['Rémunération brute mensuelle', e.salaire_brut_mensuel != null ? salaryFormat.format(e.salaire_brut_mensuel) : 'À préciser'], ['Temps de travail', `${Math.round(Number(e.taux_temps_travail || 1) * 100)} %`]],
      fields: ['Date de prise de poste', 'Lieu de travail', 'Date limite de réponse'] }) },
  'fin-periode-essai': { title: 'CONFIRMATION À L’ISSUE DE LA PÉRIODE D’ESSAI', category: 'Contrats et avenants',
    build: (e, s, t) => employee(e) && letter(e, s, t, { object: 'Confirmation de votre engagement',
      paragraphs: [`Votre période d’essai prend fin le ${essaiEnd(e)}. Nous avons le plaisir de vous confirmer votre engagement définitif au sein de notre entreprise.`],
      extra: [['Fin de la période d’essai', essaiEnd(e)]] }) },
  'renouvellement-essai': { title: 'AVENANT DE RENOUVELLEMENT DE LA PÉRIODE D’ESSAI', category: 'Contrats et avenants',
    build: (e, s, t) => employee(e) && letter(e, s, t, { intro: false, closing: false,
      paragraphs: [`Entre Synapse Services SAS et ${e.prenom} ${e.nom}, il est convenu de renouveler la période d’essai, comme le prévoient le contrat de travail et la convention collective. Ce renouvellement nécessite l’accord exprès du salarié, donné avant la fin de la période initiale.`],
      extra: [['Fin de la période initiale', essaiEnd(e)]], fields: ['Durée du renouvellement', 'Nouvelle date de fin', 'Bon pour accord (signature du salarié)'] }) },
  'avenant-temps-partiel': { title: 'AVENANT · PASSAGE À TEMPS PARTIEL', category: 'Contrats et avenants',
    build: (e, s, t) => employee(e) && letter(e, s, t, { intro: false, closing: false,
      paragraphs: [`Entre Synapse Services SAS et ${e.prenom} ${e.nom}, il est convenu de modifier la durée du travail. Les autres clauses du contrat restent inchangées.`],
      extra: [['Temps de travail actuel', `${Math.round(Number(e.taux_temps_travail || 1) * 100)} %`]], fields: ['Nouveau temps de travail (%)', 'Répartition des jours travaillés', 'Nouvelle rémunération', 'Date d’effet'] }) },
  'avenant-teletravail': { title: 'AVENANT · TÉLÉTRAVAIL', category: 'Contrats et avenants',
    build: (e, s, t) => employee(e) && letter(e, s, t, { intro: false, closing: false,
      paragraphs: [`Entre Synapse Services SAS et ${e.prenom} ${e.nom}, il est convenu de mettre en place le télétravail régulier, dans le cadre de l’accord d’entreprise.`, 'Le télétravail est réversible à l’initiative de chacune des parties, moyennant un délai de prévenance d’un mois.'],
      fields: ['Jours de télétravail', 'Lieu du télétravail', 'Plages de disponibilité', 'Date d’effet'] }) },
  'attestation-mutuelle': { title: 'ATTESTATION D’AFFILIATION À LA MUTUELLE', category: 'Mutuelle et prévoyance',
    build: (e, s, t) => employee(e) && letter(e, s, t, { intro: false, closing: false,
      paragraphs: [`Nous attestons que ${e.prenom} ${e.nom} est affilié(e) au contrat collectif obligatoire de complémentaire santé de Synapse Services SAS depuis le ${fmtFR(e.date_embauche)}.`],
      extra: [['Organisme', 'Mutuelle fictive de démonstration'], ['Part salariale', '35,00 € par mois']] }) },
  'attestation-presence': { title: 'ATTESTATION DE PRÉSENCE', category: 'Attestations et courriers',
    build: (e, s, t) => salaried(e) && letter(e, s, t, { intro: false, closing: false,
      paragraphs: [`Nous attestons que ${e.prenom} ${e.nom} était présent(e) dans nos locaux aux dates indiquées ci-dessous.`],
      fields: ['Date(s) de présence', 'Horaires', 'Motif de la demande'] }) },
  'ordre-mission': { title: 'ORDRE DE MISSION', category: 'Attestations et courriers',
    build: (e, s, t) => letter(e, s, t, { intro: false, closing: false,
      paragraphs: [`${e.prenom} ${e.nom} est missionné(e) pour le compte de Synapse Services SAS. Les frais engagés sont remboursés sur justificatifs, selon la politique de l’entreprise.`],
      extra: [['Manager', e.managerName || 'Non renseigné']], fields: ['Objet de la mission', 'Lieu', 'Dates de départ et de retour', 'Moyen de transport'] }) },
  'convocation-entretien-annuel': { title: 'CONVOCATION À L’ENTRETIEN ANNUEL', category: 'Entretiens et évaluations',
    build: (e, s, t) => employee(e) && letter(e, s, t, { object: 'Votre entretien annuel d’évaluation',
      paragraphs: [`Dans le cadre de la campagne d’entretiens annuels, nous vous invitons à un entretien avec ${e.managerName || 'votre responsable'}. Il sera l’occasion de faire le bilan de l’année et de fixer vos objectifs.`, 'Vous pouvez préparer cet entretien en complétant votre partie dans Synapse 360 (Entretiens et performance).'],
      fields: ['Date', 'Heure', 'Lieu ou lien de visioconférence'] }) },
  'convocation-entretien-professionnel': { title: 'CONVOCATION À L’ENTRETIEN PROFESSIONNEL', category: 'Entretiens et évaluations',
    build: (e, s, t) => employee(e) && letter(e, s, t, { object: 'Votre entretien professionnel (article L6315-1 du Code du travail)',
      paragraphs: ['L’entretien professionnel est consacré à vos perspectives d’évolution, notamment en termes de qualification et d’emploi. Il ne porte pas sur l’évaluation de votre travail.', 'Il a lieu tous les deux ans, et un état des lieux récapitulatif est réalisé tous les six ans.'],
      fields: ['Date', 'Heure', 'Lieu'] }) },
  'attestation-formation': { title: 'ATTESTATION DE FORMATION', category: 'Formation et habilitations',
    build: (e, s, t) => letter(e, s, t, { intro: false, closing: false,
      paragraphs: [`Nous attestons que ${e.prenom} ${e.nom} a suivi la formation désignée ci-dessous.`],
      fields: ['Intitulé de la formation', 'Organisme', 'Dates', 'Durée (heures)', 'Résultat ou habilitation obtenue'] }) },
  'avertissement': { title: 'NOTIFICATION D’AVERTISSEMENT', category: 'Discipline et procédures',
    build: (e, s, t) => employee(e) && letter(e, s, t, { object: 'Notification d’un avertissement', recipientExtra: ['Lettre recommandée avec accusé de réception'],
      paragraphs: ['Nous avons constaté les faits suivants, qui constituent un manquement à vos obligations professionnelles. Nous vous notifions par la présente un avertissement, qui sera versé à votre dossier.', 'Nous espérons que ces faits ne se reproduiront pas.'],
      fields: ['Date des faits', 'Description des faits'] }) },
  'certificat-travail': { title: 'CERTIFICAT DE TRAVAIL', category: 'Rupture et fin de contrat',
    build: (e, s, t) => salaried(e) && letter(e, s, t, { intro: false, closing: false,
      paragraphs: [`Nous soussignés, Synapse Services SAS, certifions avoir employé ${e.prenom} ${e.nom} du ${fmtFR(e.date_embauche)} au ${fmtFR(e.date_sortie || e.date_fin_contrat) === '—' ? '…' : fmtFR(e.date_sortie || e.date_fin_contrat)}, en qualité de ${e.intitule_poste || '…'}.`,
        `${e.prenom} ${e.nom} nous quitte libre de tout engagement.`, 'Portabilité de la complémentaire santé et de la prévoyance : maintien possible des garanties, dans les conditions prévues par l’article L911-8 du Code de la sécurité sociale.'],
      fields: ['Date de fin de contrat'] }) },
  'solde-tout-compte': { title: 'REÇU POUR SOLDE DE TOUT COMPTE', category: 'Rupture et fin de contrat',
    build: (e, s, t) => employee(e) && letter(e, s, t, { intro: false, closing: false,
      paragraphs: [`Je soussigné(e) ${e.prenom} ${e.nom} reconnais avoir reçu de Synapse Services SAS la somme indiquée ci-dessous, en paiement des salaires, accessoires et indemnités dus au titre de l’exécution et de la cessation de mon contrat de travail.`,
        'Ce reçu peut être dénoncé dans les six mois qui suivent sa signature (article L1234-20 du Code du travail).'],
      fields: ['Dernier salaire', 'Indemnité compensatrice de congés payés', 'Indemnité de fin de contrat ou de licenciement', 'Total net versé', 'Signature du salarié'] }) },
  'fin-cdd': { title: 'INFORMATION DE FIN DE CONTRAT À DURÉE DÉTERMINÉE', category: 'Rupture et fin de contrat',
    build: (e, s, t) => e.type_contrat === 'CDD' && letter(e, s, t, { object: 'Échéance de votre contrat à durée déterminée',
      paragraphs: [`Votre contrat à durée déterminée arrive à son terme le ${fmtFR(e.date_fin_contrat)}. Vous percevrez l’indemnité de fin de contrat (10 % de la rémunération brute totale), sauf cas d’exclusion prévus par la loi, ainsi que l’indemnité compensatrice de congés payés.`, 'Votre certificat de travail, votre attestation France Travail et votre reçu pour solde de tout compte vous seront remis le dernier jour.'],
      extra: [['Fin du contrat', fmtFR(e.date_fin_contrat)]] }) },
  'attestation-fin-stage': { title: 'ATTESTATION DE FIN DE STAGE', category: 'Rupture et fin de contrat',
    build: (e, s, t) => e.type_contrat === 'Stage' && letter(e, s, t, { intro: false, closing: false,
      paragraphs: [`Nous attestons que ${e.prenom} ${e.nom} a effectué un stage au sein de Synapse Services SAS du ${fmtFR(e.date_embauche)} au ${fmtFR(e.date_fin_contrat)}.`, 'Cette attestation mentionne la durée effective du stage et le montant de la gratification versée (article L124-1 du Code de l’éducation).'],
      extra: [['Gratification mensuelle', e.salaire_brut_mensuel != null ? salaryFormat.format(e.salaire_brut_mensuel) : 'Non renseignée']], fields: ['Durée effective (heures)'] }) },
  'convocation-rupture-conventionnelle': { title: 'CONVOCATION · ENTRETIEN DE RUPTURE CONVENTIONNELLE', category: 'Rupture et fin de contrat',
    build: (e, s, t) => e.type_contrat === 'CDI' && letter(e, s, t, { object: 'Entretien préalable à une rupture conventionnelle',
      paragraphs: ['Suite à nos échanges, nous vous proposons un entretien afin d’envisager une rupture conventionnelle de votre contrat de travail (articles L1237-11 et suivants du Code du travail).', 'Vous pourrez vous faire assister par une personne de votre choix appartenant au personnel de l’entreprise.'],
      fields: ['Date', 'Heure', 'Lieu'] }) },
});
DOC_TEMPLATES.convocation.category = 'Discipline et procédures';

function fmtFR(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr + 'T00:00:00');
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('fr-FR');
}

function documentSignature(target, collaborateurs) {
  const visited = new Set([target.id]);
  let managerId = target.id_manager;

  while (managerId && !visited.has(managerId)) {
    visited.add(managerId);
    const matches = collaborateurs.filter(employee => employee.id === managerId);
    if (matches.length !== 1) break;

    const manager = matches[0];
    const role = manager.intitule_poste?.trim() || '';
    const normalizedRole = role.normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/g, ' ');
    const isHrLead = /^(?:DRH|(?:responsable|directeur|directrice) (?:RH|(?:des )?ressources humaines))$/i.test(normalizedRole);
    if (isHrLead && !isFormer(manager) && manager.prenom?.trim() && manager.nom?.trim()) {
      return { name: `${manager.prenom.trim()} ${manager.nom.trim()}`, role };
    }
    managerId = manager.id_manager;
  }

  // Lot 3 : hors de la filière RH (Finance, Ventes…), aucun responsable RH dans la chaîne.
  // C'est alors la direction des ressources humaines de l'entreprise qui signe le document.
  if (target.id_manager) {
    const drh = collaborateurs.find(employee => employee.id !== target.id && !isFormer(employee) && employee.prenom?.trim() && employee.nom?.trim()
      && /^(?:DRH|(?:directeur|directrice) (?:des )?ressources humaines)$/i.test((employee.intitule_poste || '').trim().normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/g, ' ')));
    if (drh) return { name: `${drh.prenom.trim()} ${drh.nom.trim()}`, role: drh.intitule_poste.trim() };
  }
  return { name: 'Signature RH à renseigner' };
}

export async function generateDocument({ empId, modele, userId, visible = true }) {
  const data = await loadData();
  const user = getConnectedUser(data, userId);
  if (!user || user.role !== 'RH_ADMIN') {
    return { error: 'Accès refusé : réservé au RH_ADMIN.', code: 403 };
  }

  if (typeof visible !== 'boolean') return { error: 'Visibilité non valide.', code: 400 };

  const target = data.collaborateurs.find(e => e.id === empId);
  if (!target) return { error: 'Collaborateur non trouvé.', code: 404 };

  const template = typeof modele === 'string' && Object.hasOwn(DOC_TEMPLATES, modele) ? DOC_TEMPLATES[modele] : null;
  if (!template) return { error: 'Modèle de document inconnu.', code: 400 };

  const today = new Date().toLocaleDateString('fr-FR');
  const manager = data.collaborateurs.find(e => e.id === target.id_manager);
  const built = template.build({ ...target, managerName: manager ? `${manager.prenom} ${manager.nom}` : '' }, data.services || {}, today);
  if (!built) return { error: 'Ce modèle ne s\'applique pas à ce collaborateur.', code: 400 };

  const documentTitle = built.title || template.title;
  const pdfBuffer = generatePdf({
    title: documentTitle,
    blocks: built.blocks,
    signature: documentSignature(target, data.collaborateurs),
  });
  const meta = await loadGEDMeta();

  // Préparer le nom du fichier
  const sentence = documentTitle.charAt(0) + documentTitle.slice(1).toLocaleLowerCase('fr-FR');
  const safeName = `${sentence.replace(/[^\p{L}0-9’']+/gu, '_').replace(/_+$/, '')}_${target.nom}_${target.prenom}.pdf`;

  // Archiver dans la GED (espace internes)
  const docId = `DOC-${Date.now()}-${randomUUID().slice(0, 6)}`;
  const storedFilename = `${docId}.pdf`;
  await storeDocumentFile(empId, storedFilename, pdfBuffer);

  const doc = {
    docId,
    collaborateurId: empId,
    filename: safeName,
    storedFilename,
    category: template.category,
    space: 'internes',
    dateDepot: civilToday(),
    dateDocument: civilToday(),
    auteur: userId,
    auteurName: `${user.prenom} ${user.nom}`,
    origine: 'RH',
    generated: true,
    generatedModele: modele,
    embaucheConfirmed: false,
    visible,
    statut: 'accepte',
    versions: []
  };
  meta.documents.push(doc);
  try { await saveGEDMeta(meta); }
  catch (error) { await removeDocumentFile(empId, storedFilename); throw error; }

  await logAudit('deposit', { userId, empId, docId, filename: safeName, category: template.category, auteur: userId, origine: 'RH' });

  return { success: true, doc };
}

// Lots déjà traités (identifiant envoyé par l'écran) : un double clic ou un renvoi de la même requête
// renvoie le résultat déjà obtenu au lieu de régénérer les PDF. Mémoire de 10 minutes par instance.
const RECENT_BATCHES = new Map();
const BATCH_MEMORY_MS = 10 * 60 * 1000;

// Appelé sous le verrou GED du serveur : chaque PDF est archivé avant le suivant.
export async function generateDocumentBatch({ empIds, modele, userId, visible = true, batchId }) {
  const now = Date.now();
  for (const [key, entry] of RECENT_BATCHES) if (now - entry.at > BATCH_MEMORY_MS) RECENT_BATCHES.delete(key);
  const batchKey = typeof batchId === 'string' && /^[\w-]{6,80}$/.test(batchId) ? `${userId}:${batchId}` : null;
  if (batchKey && RECENT_BATCHES.has(batchKey)) return { ...RECENT_BATCHES.get(batchKey).result, replayed: true };
  const data = await loadData();
  if (getConnectedUser(data, userId)?.role !== 'RH_ADMIN') {
    return { error: 'Accès refusé : réservé au RH_ADMIN.', code: 403 };
  }
  if (!Array.isArray(empIds) || !empIds.length || empIds.length > 500
      || empIds.some(id => typeof id !== 'string' || !id.trim() || id.length > 100)) {
    return { error: 'Sélectionnez entre 1 et 500 collaborateurs valides.', code: 400 };
  }
  if (typeof visible !== 'boolean') return { error: 'Visibilité non valide.', code: 400 };
  if (typeof modele !== 'string' || !Object.hasOwn(DOC_TEMPLATES, modele)) {
    return { error: 'Modèle de document inconnu.', code: 400 };
  }
  const results = [];
  for (const empId of new Set(empIds)) {
    try {
      const result = await generateDocument({ empId, modele, userId, visible });
      results.push(result.error
        ? { empId, success: false, error: result.error, code: result.code }
        : { empId, success: true, doc: result.doc });
    } catch {
      results.push({ empId, success: false, error: 'Archivage non confirmé. Vérifiez le dossier avant de relancer.', code: 500 });
    }
  }
  const outcome = { success: true, total: results.length, saved: results.filter(item => item.success).length, results };
  if (batchKey) RECENT_BATCHES.set(batchKey, { at: Date.now(), result: outcome });
  return outcome;
}

export function generatedDocumentEmailAvailable() {
  return process.env.SYNAPSE_ADP_DEMO !== '1'
    && process.env.SYNAPSE_SANDBOX_MODE !== '1'
    && Boolean(process.env.RESEND_API_KEY?.trim() && process.env.SYNAPSE_EMAIL_FROM?.trim());
}

export async function emailGeneratedDocument({ docId, userId }) {
  const data = await loadData();
  const user = getConnectedUser(data, userId);
  if (user?.role !== 'RH_ADMIN') return { error: 'Envoi réservé au service RH.', code: 403 };

  const meta = await loadGEDMeta();
  const doc = meta.documents.find(item => item.docId === docId);
  const target = doc && data.collaborateurs.find(person => person.id === doc.collaborateurId);
  if (!doc || doc.deleted || !target) return { error: 'Document introuvable.', code: 404 };
  if (!doc.generated || !Object.hasOwn(DOC_TEMPLATES, doc.generatedModele)
      || doc.storedFilename !== `${doc.docId}.pdf` || !canCollaboratorSeeDoc(doc, target.id)) {
    return { error: 'Seuls les PDF générés et visibles par le collaborateur peuvent être envoyés.', code: 409 };
  }

  const email = target.email?.trim();
  if (!email || !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email)) {
    return { error: 'Aucune adresse e-mail valide dans le dossier du collaborateur.', code: 422 };
  }
  if (!generatedDocumentEmailAvailable()) {
    return { error: 'L’envoi par e-mail est indisponible dans cet environnement.', code: 503 };
  }

  const pdf = await readDocumentFile(doc.collaborateurId, doc.storedFilename);
  if (!pdf) return { error: 'Fichier introuvable sur le serveur.', code: 404 };

  const key = createHash('sha256').update(JSON.stringify([docId, email])).digest('hex');
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY.trim()}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': `synapse-ged/${key}`,
      },
      body: JSON.stringify({
        from: process.env.SYNAPSE_EMAIL_FROM.trim(),
        to: [email],
        subject: 'Votre document RH – Synapse 360',
        text: 'Bonjour,\n\nVous trouverez votre document RH en pièce jointe.\n\nLe service des ressources humaines',
        attachments: [{ filename: doc.filename, content: pdf.toString('base64') }],
      }),
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok || !(await response.json()).id) {
      return { error: 'Le service de messagerie n’a pas confirmé l’envoi. Réessayez dans un instant.', code: 502 };
    }
  } catch {
    return { error: 'Le service de messagerie n’a pas confirmé l’envoi. Réessayez dans un instant.', code: 502 };
  }

  // Une panne du journal ne doit pas transformer un envoi accepté en échec.
  await logAudit('email', { userId, empId: target.id, docId, filename: doc.filename }).catch(() => {});
  return { success: true };
}

export { DOC_TEMPLATES };

export { CATEGORIES_EMBAUCHE, CATEGORIES_INTERNES, ALL_CATEGORIES, MAX_FILE_SIZE, ALLOWED_EXTENSIONS };

