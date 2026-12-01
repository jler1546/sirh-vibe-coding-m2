// Journal des modifications : toute action réussie qui modifie des données (dossier, poste,
// document, congé, entretien, visite médicale, accès…) est enregistrée avec son auteur,
// la personne concernée et le détail « avant → après » des champs du dossier modifiés.
// Fichier : <runtime>/journal-modifications.jsonl (une ligne JSON par modification, jamais versionné).
import { appendFile, readFile, mkdir } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { runtimeDirectory } from './core-data.mjs';
import { DOSSIER_FIELDS } from './dossier-fields.js';
import { rosterFromSupabase } from './data-source.mjs';
import { supabaseUrl, supabaseSecretKey } from './server-env.mjs';
import { fieldStats, erasureSummary, GDPR_REASONS } from './rgpd-policy.js';
import { pseudonymOf } from './rgpd-pseudonym.mjs';

const FILE = path.resolve(runtimeDirectory, 'journal-modifications.jsonl');
const C = 'COLLABORATEUR', M = 'MANAGER', RH = 'RH_ADMIN', SIRH = 'SIRH_ADMIN';

export const ROLE_LABELS = Object.freeze({ COLLABORATEUR: 'Collaborateur', MANAGER: 'Manager', RH_ADMIN: 'Administrateur RH', SIRH_ADMIN: 'Administrateur SIRH', COMEX: 'COMEX' });

// Catalogue des modifications suivies : module, libellé, profils autorisés (droits appliqués par le serveur).
// `route` = méthode + chemin ; `when` affine selon le contenu de la demande.
export const CHANGE_TYPES = Object.freeze([
  // Dossier collaborateur
  { key: 'profile-update', module: 'Dossier collaborateur', label: 'Modification de ses propres informations (administrateur RH)', roles: [RH], route: 'POST /api/core/self' },
  { key: 'access-link', module: 'Accès', label: 'Envoi d’un lien de connexion (création ou réinitialisation de l’accès)', roles: [RH], route: 'POST /api/core/access-link' },
  { key: 'access-activation', module: 'Accès', label: 'Activation de son compte avec un lien de connexion (choix du mot de passe)', roles: [C, M, RH], route: 'POST /api/access/activation' },
  { key: 'profile-hr-edit', module: 'Dossier collaborateur', label: 'Modification de la fiche d’un collaborateur par la RH (identité, coordonnées, poste, contrat, formation)', roles: [RH], route: 'POST /api/core/person' },
  { key: 'profile-revert', module: 'Dossier collaborateur', label: 'Annulation d’une modification de fiche (retour aux valeurs précédentes)', roles: [RH], route: 'POST /api/core/person/revert' },
  { key: 'roster-import', module: 'Dossier collaborateur', label: 'Import du fichier collaborateurs (créations et mises à jour de dossiers)', roles: [RH], route: 'POST /api/import/execute', when: q => q.type !== 'gta' },
  { key: 'correction-request', module: 'Dossier collaborateur', label: 'Demande de correction d’informations (les siennes ; la RH pour tout dossier)', roles: [C, M, RH], route: 'POST /api/ged/demande-submit' },
  { key: 'attestation-request', module: 'Dossier collaborateur', label: 'Demande d’attestation (emploi ou salaire) pour soi', roles: [C, M], route: 'POST /api/ged/attestation-request' },
  { key: 'attestation-review', module: 'Dossier collaborateur', label: 'Génération ou refus d’une attestation demandée', roles: [RH], route: 'POST /api/ged/attestation-review' },
  { key: 'skill-propose', module: 'Dossier collaborateur', label: 'Proposition d’une compétence pour son profil', roles: [C, M, RH], route: 'POST /api/skills/propose' },
  { key: 'skill-review', module: 'Dossier collaborateur', label: 'Validation ou refus d’une compétence proposée (ajoute la compétence)', roles: [M, RH], route: 'POST /api/skills/review' },
  { key: 'onboarding-step', module: 'Dossier collaborateur', label: 'Étape du parcours d’arrivée cochée ou décochée', roles: [M, RH], route: 'POST /api/onboarding/check' },
  { key: 'welcome-message', module: 'Dossier collaborateur', label: 'Message de bienvenue laissé à un nouvel arrivant (depuis l’Annuaire)', roles: [C, M, RH], route: 'POST /api/directory/welcome' },
  { key: 'correction-review', module: 'Dossier collaborateur', label: 'Validation ou refus d’une demande de correction (applique le changement)', roles: [RH], route: 'POST /api/ged/demande-review' },
  { key: 'photo', module: 'Dossier collaborateur', label: 'Changement de photo', roles: [RH], route: 'POST /api/ged/photo-upload' },
  { key: 'hire-confirm', module: 'Dossier collaborateur', label: 'Confirmation d’embauche', roles: [RH], route: 'POST /api/ged/confirm-embauche' },
  // Organisation et postes
  { key: 'position-create', module: 'Organisation et postes', label: 'Création de poste ou recrutement sur un poste vacant', roles: [RH], route: 'POST /api/positions', when: (q, b) => Boolean(b?.recruitment) },
  { key: 'position-capacity', module: 'Organisation et postes', label: 'Modification de la capacité d’un poste (ETP)', roles: [RH], route: 'POST /api/positions', when: (q, b) => b && Object.hasOwn(b, 'capacityFte') },
  { key: 'position-assignment', module: 'Organisation et postes', label: 'Modification des dates d’affectation à un poste', roles: [RH], route: 'POST /api/positions', when: (q, b) => Boolean(b?.assignment) },
  // Documents (GED)
  { key: 'doc-upload', module: 'Documents', label: 'Dépôt d’un document dans un dossier (pièces d’embauche demandées pour le salarié)', roles: [C, M, RH], route: 'POST /api/ged/upload' },
  { key: 'doc-replace', module: 'Documents', label: 'Remplacement d’un document', roles: [RH], route: 'POST /api/ged/replace' },
  { key: 'doc-status', module: 'Documents', label: 'Changement de statut d’un document', roles: [RH], route: 'POST /api/ged/statut' },
  { key: 'doc-visibility', module: 'Documents', label: 'Changement de visibilité d’un document', roles: [RH], route: 'POST /api/ged/visibility' },
  { key: 'doc-delete', module: 'Documents', label: 'Suppression d’un document', roles: [RH], route: 'POST /api/ged/delete' },
  { key: 'doc-generate', module: 'Documents', label: 'Génération d’un document (attestation, contrat…)', roles: [RH], route: 'POST /api/ged/generate' },
  { key: 'doc-email', module: 'Documents', label: 'Envoi d’un document par e-mail', roles: [RH], route: 'POST /api/ged/email' },
  { key: 'collect-open', module: 'Documents', label: 'Ouverture d’une collecte de pièces', roles: [RH], route: 'POST /api/ged/collecte-open' },
  { key: 'collect-remind', module: 'Documents', label: 'Relance d’une collecte de pièces', roles: [RH], route: 'POST /api/ged/collecte-relance' },
  { key: 'collect-close', module: 'Documents', label: 'Clôture d’une collecte de pièces', roles: [RH], route: 'POST /api/ged/collecte-close' },
  // Temps & activités
  { key: 'leave-request', module: 'Temps & activités', label: 'Demande de congé, RTT, télétravail ou déclaration d’arrêt', roles: [C, M, RH], route: 'POST /api/leave/requests' },
  { key: 'leave-justif', module: 'Temps & activités', label: 'Ajout d’un justificatif', roles: [C, M, RH], route: 'POST /api/leave/justificatif-add' },
  { key: 'leave-cancel', module: 'Temps & activités', label: 'Annulation de sa demande', roles: [C, M, RH], route: 'POST /api/leave/cancel' },
  { key: 'leave-cancel-request', module: 'Temps & activités', label: 'Demande d’annulation d’un congé validé', roles: [C, M, RH], route: 'POST /api/leave/cancel-request' },
  { key: 'leave-decision', module: 'Temps & activités', label: 'Validation ou refus d’une demande (ou de son annulation)', roles: [M, RH], route: 'POST /api/leave/decision' },
  { key: 'leave-import', module: 'Temps & activités', label: 'Import des absences par fichier (matrice GTA)', roles: [RH], route: 'POST /api/import/execute', when: q => q.type === 'gta' },
  // Entretiens & performance
  { key: 'ep-campaign', module: 'Entretiens & performance', label: 'Création ou modification d’une campagne d’entretiens (formulaire de performance)', roles: [RH], route: 'POST /api/ep/rh/campagne' },
  { key: 'ep-potential', module: 'Entretiens & performance', label: 'Évaluation du potentiel (grille 9 cases)', roles: [RH], route: 'POST /api/ep/rh/potentiel' },
  { key: 'ep-objective', module: 'Entretiens & performance', label: 'Création ou mise à jour d’un objectif', roles: [M, RH], route: 'POST /api/ep/objectif' },
  { key: 'ep-manager-save', module: 'Entretiens & performance', label: 'Saisie de l’entretien par le manager', roles: [M, RH], route: 'POST /api/ep/manager/save' },
  { key: 'ep-manager-finalize', module: 'Entretiens & performance', label: 'Finalisation de l’entretien par le manager', roles: [M, RH], route: 'POST /api/ep/manager/finalize' },
  { key: 'ep-self-save', module: 'Entretiens & performance', label: 'Préparation de son entretien (auto-évaluation)', roles: [C, M], route: ['POST /api/ep/collaborateur/save', 'POST /api/entretiens/save'] },
  { key: 'ep-self-approve', module: 'Entretiens & performance', label: 'Validation et signature de son compte rendu', roles: [C, M], route: ['POST /api/ep/collaborateur/approve', 'POST /api/entretiens/sign'] },
  // Administration
  { key: 'gdpr-erase', module: 'Dossier collaborateur', label: 'RGPD : archivage, anonymisation définitive ou suppression d’un profil, avec ou sans e-mail d’information', roles: [RH], route: 'POST /api/adp/settings/erase', private: true },
  { key: 'portal-save', module: 'Administration', label: 'Annuaire : publication ou modification d’un événement ou d’une actualité RH', roles: [RH], route: 'POST /api/adp/settings/portail', when: (q, b) => b?.action !== 'delete' },
  { key: 'portal-delete', module: 'Administration', label: 'Annuaire : suppression d’un événement ou d’une actualité RH', roles: [RH], route: 'POST /api/adp/settings/portail', when: (q, b) => b?.action === 'delete' },
  { key: 'gdpr-conservation', module: 'Administration', label: 'RGPD : modification des durées de conservation des données', roles: [RH], route: 'POST /api/adp/settings/conservation' },
  { key: 'service-create', module: 'Organisation et postes', label: 'Création d’un service', roles: [RH], route: 'POST /api/adp/settings/service' },
  { key: 'referential-add', module: 'Organisation et postes', label: 'Ajout d’une valeur de référentiel (structure juridique, direction, service, établissement, équipe)', roles: [RH], route: 'POST /api/adp/settings/referentiel', when: (q, b) => b?.action === 'add' },
  { key: 'referential-update', module: 'Organisation et postes', label: 'Modification du libellé d’une valeur de référentiel (recopié dans les fiches rattachées)', roles: [RH], route: 'POST /api/adp/settings/referentiel', when: (q, b) => b?.action === 'update' },
  { key: 'referential-delete', module: 'Organisation et postes', label: 'Suppression d’une valeur de référentiel non utilisée', roles: [RH], route: 'POST /api/adp/settings/referentiel', when: (q, b) => b?.action === 'delete' },
  { key: 'preview-toggle', module: 'Administration', label: 'Activation ou désactivation d’une nouveauté à tester (ou demande à être prévenu)', roles: [RH], route: 'POST /api/adp/preview', when: (q, b) => b?.action !== 'seen' },
  { key: 'preview-feedback', module: 'Administration', label: 'Avis sur une nouveauté à tester (note et commentaire)', roles: [RH], route: 'POST /api/adp/preview/feedback' },
  { key: 'analysis-run', module: 'Administration', label: 'Analyse lancée dans Analyses Synapse (question, tables utilisées, nombre de groupes ; jamais les résultats)', roles: [RH], route: 'POST /api/adp/analyses/ask' },
  { key: 'analysis-export', module: 'Administration', label: 'Export d’une analyse (image ou CSV des résultats agrégés)', roles: [RH], route: 'POST /api/adp/analyses/export-log' },
  { key: 'people-export', module: 'Dossier collaborateur', label: 'Export des données collaborateurs (Excel ou CSV) : population, nombre de personnes et colonnes, sans les données exportées', roles: [RH], route: 'POST /api/adp/export-log' },
  // Rôles, droits et habilitations : types prêts, activés quand les attributions de rôles seront réelles
  // (aujourd'hui le widget est une simulation gardée dans le navigateur, rien n'est envoyé au serveur).
  { key: 'role-request', module: 'Accès', label: 'Demande d’un rôle sensible (Administrateur RH, COMEX, Administrateur SIRH), avec motif', roles: [RH], planned: true },
  { key: 'role-decision', module: 'Accès', label: 'Validation ou refus d’une demande de rôle sensible, avec motif du refus', roles: [SIRH], planned: true },
  { key: 'role-revoke', module: 'Accès', label: 'Retrait d’un rôle sensible (revue des accès ou départ)', roles: [RH, SIRH], planned: true },
  { key: 'role-scope', module: 'Accès', label: 'Modification du périmètre d’un rôle dans la matrice des droits', roles: [SIRH], planned: true },
  // Administration du personnel
  { key: 'alert-decision-proposed', module: 'Administration du personnel', label: 'Proposition de décision sur une échéance (fin de CDD ou de stage, fin de période d’essai) transmise à la RH', roles: [M], route: 'POST /api/core/alerts/decision', when: (q, b) => b?.action === 'propose' },
  { key: 'alert-decision-reviewed', module: 'Administration du personnel', label: 'Décision sur une échéance : prise directement, validée ou refusée par la RH (ancienneté : prise en compte)', roles: [M, RH], route: 'POST /api/core/alerts/decision', when: (q, b) => ['decide', 'validate', 'reject'].includes(b?.action) },
  { key: 'offboarding-step', module: 'Administration du personnel', label: 'Démarche de sortie cochée ou décochée (certificat, solde de tout compte, matériel…)', roles: [M, RH], route: 'POST /api/offboarding/check' },
  { key: 'medical-visit', module: 'Administration du personnel', label: 'Enregistrement d’une visite médicale', roles: [RH], route: 'POST /api/adp/visites' },
  // Accès
  { key: 'proxy-start', module: 'Accès', label: 'Consultation en tant qu’un autre profil (proxy)', roles: [RH], route: 'POST /api/auth/proxy/start' },
  { key: 'proxy-stop', module: 'Accès', label: 'Fin de la consultation en tant qu’un autre profil', roles: [RH], route: 'POST /api/auth/proxy/stop' }
]);

/** Type de modification correspondant à une requête (null si ce n'est pas une modification suivie). */
export function changeTypeOf(method, pathname, query = {}, body = null) {
  const route = `${method} ${pathname}`;
  return CHANGE_TYPES.find(type => !type.planned && type.route && (Array.isArray(type.route) ? type.route.includes(route) : type.route === route)
    && (!type.when || type.when(query, body))) || null;
}

// Libellés des champs du dossier (nom du champ dans le référentiel → libellé affiché).
// Libellés lisibles (accents) pour les champs dont le libellé du référentiel est brut.
const READABLE_LABELS = { date_naissance: 'Date de naissance', telephone_professionnel: 'Téléphone professionnel', telephone_personnel: 'Téléphone personnel',
  profil_acces: 'Profil d’accès', libelle_direction: 'Direction', libelle_service: 'Service', intitule_poste: 'Intitulé de poste', id_manager: 'Manager',
  libelle_etablissement: 'Établissement', code_etablissement: 'Code établissement', type_contrat: 'Type de contrat', statut_collaborateur: 'Statut',
  date_embauche: 'Date d’embauche', date_fin_contrat: 'Date de fin de contrat', date_sortie: 'Date de sortie', motif_sortie: 'Motif de sortie',
  niveau_classification: 'Classification', categorie_professionnelle: 'Catégorie professionnelle', regime_temps_travail: 'Régime de temps de travail',
  taux_temps_travail: 'Taux de temps de travail', jours_travailles: 'Jours travaillés', eligible_rtt: 'Éligible RTT', solde_cp: 'Solde CP', solde_rtt: 'Solde RTT',
  email: 'E-mail professionnel', email_personnel: 'E-mail personnel', adresse_personnelle: 'Adresse personnelle', code_postal_personnel: 'Code postal',
  date_fin_essai_renouvelee: 'Fin de période d’essai renouvelée', date_confirmation_essai: 'Confirmation de la période d’essai',
  ville_personnelle: 'Ville', pays_personnel: 'Pays', niveau_formation: 'Niveau d’études', diplome: 'Diplôme', competences_cles: 'Compétences clés', nom: 'Nom', prenom: 'Prénom' };
const FIELD_LABELS = { ...Object.fromEntries(DOSSIER_FIELDS.map(f => [f.field, f.label])), ...READABLE_LABELS };
const IGNORED = new Set(['photo', 'mot_de_passe', 'password', 'hash', 'updated_at', 'created_at', 'adminUpdatedAt', 'adminUpdatedBy', 'updatedAt', 'updatedBy']);
const show = value => value === null || value === undefined || value === '' ? '—' : typeof value === 'object' ? JSON.stringify(value) : String(value);

/** Champs modifiés entre deux versions d'un dossier : [{ field, label, before, after }]. */
/** Identifiant stable d'une ligne (les premières lignes n'avaient que leur date). */
export const entryKey = entry => entry.id || entry.at;
/** Valeur affichée dans le journal → valeur à réenregistrer (« — » = vide). */
export const storedValue = shown => shown === '—' ? '' : shown;
export const displayValue = value => show(value);

export function diffPerson(before = {}, after = {}) {
  const keys = new Set([...Object.keys(before || {}), ...Object.keys(after || {})]);
  const changes = [];
  for (const key of keys) {
    if (IGNORED.has(key)) continue;
    const a = show(before?.[key]), b = show(after?.[key]);
    if (a !== b) changes.push({ field: key, label: FIELD_LABELS[key] || key, before: a.slice(0, 200), after: b.slice(0, 200) });
  }
  return changes;
}

const person = (data, id) => data?.collaborateurs?.find(p => p.id === String(id));
const fullName = p => p ? [p.prenom, p.nom].filter(Boolean).join(' ') : '';

// Identifiant de la personne concernée, lu dans la demande puis dans la réponse.
function targetOf(body = {}, response = {}) {
  const candidates = [body?.empId, body?.employeeId, body?.personId, body?.employee_id, body?.collaborateur_id, body?.targetId, body?.id_collaborateur,
    response?.employeeId, response?.request?.employee_id, response?.request?.empId, response?.proposal?.empId, response?.demande?.empId, response?.entretien?.collaborateur_id, response?.visit?.id_collaborateur];
  return candidates.find(value => value !== undefined && value !== null && value !== '') ?? null;
}

// Résumé lisible de la demande (sans contenu de fichier ni secret).
function summaryOf(type, body = {}, query = {}, response = null) {
  if (!body || typeof body !== 'object') return '';
  const parts = [];
  const position = Array.isArray(response?.positions) && body.id ? response.positions.find(p => p.id === body.id) : null;
  if (response?.revertedEntry) parts.push(`annule la modification du ${new Date(response.revertedEntry.at).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })} faite par ${response.revertedEntry.actorName || '—'}`);
  if (position) parts.push(`poste : ${position.title || position.intitule || position.id}`);
  if (response?.request?.leave_type && !body.leaveType) parts.push(`${response.request.leave_type} ${response.request.start_date || ''} → ${response.request.end_date || ''}`.trim());
  // Modification directe : le détail avant → après suffit ; demande de correction : champs demandés en clair.
  if (body.fields && typeof body.fields === 'object' && !['profile-hr-edit', 'profile-update'].includes(type?.key))
    parts.push(`champs demandés : ${Object.keys(body.fields).map(f => FIELD_LABELS[f] || f).join(', ')}`);
  if (body.leaveType) parts.push(body.leaveType);
  if (body.startDate || body.endDate) parts.push(`${body.startDate || '?'} → ${body.endDate || '?'}`);
  // Export : résumé préparé par export-log.mjs (comptes et noms de colonnes, aucune donnée exportée).
  if (type?.key === 'people-export') return String(response?.summary || '').slice(0, 400);
  // Analyses : résumé préparé par le serveur (question, tables, nombre de groupes ; aucun résultat).
  if (['analysis-run', 'analysis-export'].includes(type?.key)) return String(response?.journalSummary || '').slice(0, 400);
  // Suivi des échéances : résumé préparé par alert-decisions.mjs (échéance, décision, étape, commentaire).
  if (['alert-decision-proposed', 'alert-decision-reviewed', 'offboarding-step'].includes(type?.key)) return String(response?.journalSummary || '').slice(0, 400);
  if (['gdpr-conservation', 'portal-save', 'portal-delete'].includes(type?.key)) return String(response?.journalSummary || '').slice(0, 400);
  if (type?.key === 'preview-toggle') return [{ enable: 'Activée', disable: 'Désactivée', notify: 'Me prévenir' }[response?.action] || '', response?.name].filter(Boolean).join(' · ');
  if (type?.key === 'preview-feedback') return `${response?.name || ''} · note ${response?.note ?? '—'}/5${body.comment ? ` · « ${String(body.comment).slice(0, 160)} »` : ''}`;
  if (body.kind && type?.key?.startsWith('referential-')) {
    const kinds = { juridique: 'Structure juridique', direction: 'Direction', service: 'Service', etablissement: 'Établissement', equipe: 'Équipe' };
    parts.push(`${kinds[body.kind] || body.kind} ${String(response?.code || body.code || '').slice(0, 40)}`);
    if (response?.previousLabel && response.previousLabel !== response.label) parts.push(`« ${response.previousLabel} » → « ${response.label} »`);
    else if (response?.label) parts.push(`« ${String(response.label).slice(0, 80)} »`);
    return parts.join(' · ').slice(0, 400);
  }
  if (body.action) parts.push(String(body.action));
  if (body.decision) parts.push(String(body.decision));
  if (body.statut) parts.push(`statut : ${body.statut}`);
  if (body.visibility || body.visibilite) parts.push(`visibilité : ${body.visibility || body.visibilite}`);
  if (body.filename) parts.push(String(body.filename));
  if (body.modele) parts.push(`modèle : ${body.modele}`);
  if (body.nom || body.titre || body.name) parts.push(String(body.nom || body.titre || body.name));
  if (Object.hasOwn(body, 'capacityFte')) parts.push(`capacité : ${body.capacityFte ?? '—'} ETP`);
  if (body.assignment) parts.push(`affectation : ${body.assignment.startDate || '—'} → ${body.assignment.endDate || '—'}`);
  if (body.recruitment?.title || body.recruitment?.intitule) parts.push(String(body.recruitment.title || body.recruitment.intitule));
  if (body.comment) parts.push(`« ${String(body.comment).slice(0, 120)} »`);
  if (query.type) parts.push(`type : ${query.type}`);
  return parts.join(' · ').slice(0, 400);
}

// Effacement RGPD : motif et information du collaborateur (envoyé, simulé ou non) ; jamais l'adresse ni le message.
function privateSummary(response) {
  const parts = [`motif : ${response?.reason || ''}`.trim()];
  const email = response?.email;
  const when = email?.at ? ` le ${new Date(email.at).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}` : '';
  if (email?.status === 'sent') parts.push(`collaborateur informé par e-mail${when}`);
  else if (email?.status === 'simulated') parts.push(`e-mail d’information simulé${when} (aucun envoi réel)`);
  else if (email) parts.push('collaborateur non informé par e-mail');
  return parts.join(' · ');
}

/**
 * Enregistre une modification réussie. `before` et `after` sont les référentiels avant et après
 * la requête : les champs du dossier modifiés sont calculés pour la personne concernée
 * (ou pour tout le référentiel lors d'un import).
 */
export async function recordChange({ type, identity, method, pathname, query = {}, body = null, response = null, before = null, after = null, status = 200 }) {
  const actor = identity?.actor || identity?.user;
  const target = targetOf(body, response);
  let changes = [];
  let affected = target ? [String(target)] : [];
  if (before && after) {
    if (target) changes = diffPerson(person(before, target), person(after, target));
    else {
      const ids = new Set([...(before.collaborateurs || []), ...(after.collaborateurs || [])].map(p => p.id));
      affected = [];
      for (const id of ids) {
        const diff = diffPerson(person(before, id), person(after, id));
        if (diff.length) { affected.push(id); if (changes.length < 200) changes.push(...diff.map(c => ({ ...c, personId: id, personName: fullName(person(after, id) || person(before, id)) }))); }
      }
    }
  }
  // Effacement RGPD : une ligne de synthèse (méthode, motif, champs traités, e-mail), jamais les données ni les noms de colonnes.
  if (type.private) changes = [];
  // Fiche enregistrée sans aucune valeur changée : rien à tracer.
  if (['profile-hr-edit', 'profile-update', 'profile-revert'].includes(type.key) && !changes.length) return null;
  const concerned = target && !type.private ? (person(after, target) || person(before, target) || person(identity?.data, target)) : null;
  const entry = {
    id: randomUUID(),
    at: new Date().toISOString(),
    ...(response?.revertOf ? { revertOf: String(response.revertOf) } : {}),
    ...(response?.decisionKey ? { decisionKey: String(response.decisionKey) } : {}),
    type: type.key, module: type.module, label: type.label,
    actorId: actor?.id || null, actorName: fullName(actor), actorRole: actor?.role || null,
    proxyFor: identity?.proxyId ? { id: identity.user?.id, name: fullName(identity.user) } : null,
    demo: Boolean(identity?.demo),
    targetId: target ? String(target) : null, targetName: type.private ? (response?.pseudonym || null) : concerned ? fullName(concerned) : null,
    affectedCount: affected.length,
    summary: type.private ? (response?.journalSummary || privateSummary(response)) : summaryOf(type, body, query, response),
    ...(type.private && response?.erasure ? { erasure: response.erasure } : {}),
    changes,
    route: `${method} ${pathname}`, status
  };
  if (rosterFromSupabase()) { await journalRequest('POST', {}, [{ id: entry.id, at: entry.at, module: entry.module, type: entry.type, actor_id: entry.actorId, target_id: entry.targetId, donnees: entry }]); return entry; }
  await mkdir(path.dirname(FILE), { recursive: true });
  await appendFile(FILE, JSON.stringify(entry) + '\n', { mode: 0o600 });
  return entry;
}

/** Entrées du journal, les plus récentes d'abord. */
export async function readJournal(limit = 5000) {
  const entries = [];
  if (rosterFromSupabase()) {
    // Journal dans Supabase (sirh_audit_log), du plus ancien au plus récent, page par page.
    for (let from = 0; ; from += 1000) {
      const page = await journalRequest('GET', { select: 'donnees', order: 'at.asc,id.asc' }, undefined, `${from}-${from + 999}`);
      entries.push(...page.map(row => row.donnees));
      if (page.length < 1000) break;
    }
  } else {
    let text = '';
    try { text = await readFile(FILE, 'utf8'); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    for (const line of text.split('\n')) { if (!line.trim()) continue; try { entries.push(JSON.parse(line)); } catch { /* ligne tronquée ignorée */ } }
  }
  // Modifications annulées : chaque ligne d'origine garde la trace de son annulation (quand, par qui).
  const reverts = new Map(entries.filter(e => e.revertOf).map(e => [e.revertOf, { at: e.at, actorName: e.actorName, id: e.id }]));
  for (const entry of entries) { const revert = reverts.get(entry.id || entry.at); if (revert) entry.revertedBy = revert; }
  // Libellés recalculés à la lecture : les anciennes lignes profitent aussi des libellés lisibles.
  for (const entry of entries) for (const change of entry.changes || []) if (FIELD_LABELS[change.field]) change.label = FIELD_LABELS[change.field];
  return entries.reverse().slice(0, limit);
}

const ERASED_VALUE = '(effacé)';
const isScrubbed = change => change.before === ERASED_VALUE && change.after === ERASED_VALUE;
/** Ancienne ligne d'effacement (avant la synthèse) : méthode, motif et e-mail retrouvés dans le détail et le résumé. */
function legacyErasure(entry) {
  const fields = (entry.changes || []).map(change => change.field);
  const text = String(entry.summary || '');
  const reason = (/motif : ([^·]+)/.exec(text)?.[1] || '').trim();
  const email = /simulé/.test(text) ? 'simulated' : /informé par e-mail/.test(text) && !/non informé/.test(text) ? 'sent' : 'none';
  const method = fields.includes('anonymise_le') ? 'anonymize' : 'delete';
  return { method, reason, email, ...fieldStats(fields) };
}

/**
 * Journal présenté aux RH. Une fiche archivée, anonymisée ou supprimée n'apparaît que sous son code
 * pseudonyme (« Profil 77F168 »), jamais sous son nom ; un effacement tient en une ligne de synthèse homogène
 * (méthode · motif · champs traités · e-mail), sans liste « (effacé) → (effacé) » ni nom de colonne.
 */
export function presentJournal(entries, data) {
  const byId = new Map((data?.collaborateurs || []).map(person => [String(person.id), person]));
  const masked = id => { if (id === null || id === undefined || id === '') return false; const person = byId.get(String(id)); return !person || ['Archivé', 'Anonymisé'].includes(person.statut_collaborateur); };
  return entries.map(source => {
    const entry = { ...source, changes: (source.changes || []).map(change => ({ ...change })) };
    if (masked(entry.targetId)) entry.targetName = pseudonymOf(entry.targetId);
    for (const change of entry.changes) if (change.personId && masked(change.personId)) change.personName = pseudonymOf(change.personId);
    // Manager : matricule, nom et service (« 1006 — Amina HADDAD (Paie) »), code pseudonyme pour une fiche effacée.
    for (const change of entry.changes) if (change.field === 'id_manager') for (const side of ['before', 'after']) {
      const id = change[side];
      if (!id || id === '—' || id === ERASED_VALUE) continue;
      if (masked(id)) { change[side] = `${id} — ${pseudonymOf(id)}`; continue; }
      const manager = byId.get(String(id));
      const service = manager.code_service ? ` (${data?.services?.[manager.code_service] || manager.code_service})` : '';
      change[side] = `${id} — ${[manager.prenom, manager.nom].filter(Boolean).join(' ')}${service}`;
    }
    if (entry.type === 'gdpr-erase') {
      if (!entry.erasure) {
        const legacy = legacyErasure(entry);
        entry.summary = erasureSummary({ method: legacy.method, reason: legacy.reason || GDPR_REASONS[legacy.reasonKey] || '', count: legacy.count, categories: legacy.categories, email: legacy.email });
      }
      entry.changes = [];
      return entry;
    }
    // Lignes réécrites lors d'un effacement : plus de valeurs, seulement le nombre et les catégories de champs.
    const scrubbed = entry.changes.filter(isScrubbed);
    if (scrubbed.length) {
      const stats = fieldStats(scrubbed.map(change => change.field));
      const note = `Détail effacé (RGPD) : ${stats.count} ${stats.count > 1 ? 'champs' : 'champ'}${stats.categories.length ? ` : ${stats.categories.join(', ')}` : ''}`;
      entry.changes = entry.changes.filter(change => !isScrubbed(change));
      entry.summary = [entry.summary, note].filter(Boolean).join(' · ');
    }
    return entry;
  });
}

/** Catalogue public (sans les fonctions de filtrage) pour l'affichage. */
export const changeCatalogue = () => CHANGE_TYPES.map(({ key, module, label, roles, planned }) => ({ key, module, label, roles, ...(planned ? { planned: true } : {}) }));

// Journal sur Supabase (Vercel) : table sirh_audit_log, accessible au serveur seulement.
async function journalRequest(method, params, body, range) {
  const key = supabaseSecretKey();
  const url = new URL(String(supabaseUrl()).replace(/\/$/, '') + '/rest/v1/sirh_audit_log');
  for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value);
  const headers = { apikey: key, Accept: 'application/json', 'Content-Type': 'application/json' };
  if (!key.startsWith('sb_secret_')) headers.Authorization = 'Bearer ' + key;
  if (method === 'POST') headers.Prefer = 'return=minimal';
  if (range) headers.Range = range;
  const response = await fetch(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  if (!response.ok) throw new Error(`Journal des modifications indisponible (HTTP ${response.status}).`);
  return method === 'GET' ? response.json() : null;
}

/** RGPD sur Supabase : retire les valeurs d'une personne des entrées passées (mêmes règles que le fichier). */
export async function rewriteJournalEntries(transform) {
  if (!rosterFromSupabase()) return 0;
  const entries = [];
  for (let from = 0; ; from += 1000) {
    const page = await journalRequest('GET', { select: 'donnees', order: 'at.asc,id.asc' }, undefined, `${from}-${from + 999}`);
    entries.push(...page.map(row => row.donnees));
    if (page.length < 1000) break;
  }
  let changed = 0;
  for (const entry of entries) {
    const next = transform(structuredClone(entry));
    if (JSON.stringify(next) === JSON.stringify(entry)) continue;
    await journalRequest('PATCH', { id: 'eq.' + entry.id }, { donnees: next, target_id: next.targetId ?? null, actor_id: next.actorId ?? null });
    changed++;
  }
  return changed;
}
