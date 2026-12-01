// Cloche de notifications (option A) : un seul panneau, les mêmes règles sur toutes les pages.
// Les éléments viennent des modules existants (congés, entretiens, dossiers/GED, contrats).
// « À faire » = action attendue de la personne connectée (disparaît quand l'action est faite) ;
// « Pour information » = événement à lire (peut être marqué comme lu).
// Si un profil n'a aucune notification, des exemples fictifs, clairement signalés, sont proposés.
import { readFile, writeFile, rename, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { runtimeDirectory } from './core-data.mjs';
import { collectePieces } from './ged-api.mjs';
import { alertPeople, civilToday } from './adp-rules.js';
import { computeAllAlerts } from './alert-services.js';
import { alertKey, stateOf, decisionDeadline, isLate as isDecisionLate, reminderLevel } from './alert-decision-rules.js';
import { loadRequests, loadLeaveNotifications } from './leave-store.mjs';
import { STATUS, leaveTypeLabel, formatPeriod } from './leave-rules.js';
import { loadStore, isLate } from './entretiens-store.mjs';

const READ_FILE = path.resolve(runtimeDirectory, 'notifications-lues.json');
const fullName = p => p ? [p.prenom, p.nom].filter(Boolean).join(' ') : '';
const plural = (n, one, many) => `${n} ${n > 1 ? many : one}`;
// Fichiers en local ; sur Vercel, enregistrements Supabase (roster-store.mjs).
const readJson = async (file, fallback) => { try { return await (await import('./roster-store.mjs')).loadJsonStore(file, fallback); } catch { return fallback; } };

// Liens absolus : la cloche est aussi affichée dans les pages du dossier views/.
const LINKS = {
  gta: { COLLABORATEUR: '/views/collaborateur.html', MANAGER: '/views/manager.html', RH_ADMIN: '/views/rh.html' },
  ep: { COLLABORATEUR: '/entretiens.html', MANAGER: '/entretiens-equipe.html', RH_ADMIN: '/rh-entretiens.html#campagnes' },
  contrats: '/core-rh.html?view=adp',
  dossier: '/core-rh.html?view=adp',
  corrections: '/core-rh.html?view=adp#dossiers',
  monEspace: '/mon-espace.html'
};

function leaveItems(user, people, requests, unread) {
  const items = [];
  const byId = new Map(people.map(p => [p.id, p]));
  if (user.role === 'MANAGER' || user.role === 'RH_ADMIN') {
    const team = new Set(people.filter(p => p.id_manager === user.id).map(p => p.id));
    const toValidate = requests.filter(r => team.has(r.employee_id) && r.status === STATUS.PENDING_MANAGER);
    const toCancel = requests.filter(r => team.has(r.employee_id) && r.status === STATUS.CANCEL_REQUESTED);
    const soon = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
    const pressing = toValidate.filter(r => r.start_date <= soon);
    if (toValidate.length) items.push({ id: 'gta-a-valider', kind: 'todo', module: 'Temps & activités', icon: 'calendar', action: 'Valider',
      urgent: pressing.length > 0, due: pressing.length ? `${plural(pressing.length, 'départ', 'départs')} dans moins de 3 jours` : '',
      title: `${plural(toValidate.length, 'demande de congé', 'demandes de congé')} de votre équipe à valider`,
      detail: [...pressing, ...toValidate.filter(r => !pressing.includes(r))].slice(0, 3).map(r => `${fullName(byId.get(r.employee_id))} · ${leaveTypeLabel(r.leave_type)} ${formatPeriod(r.start_date, r.end_date)}`).join(' ; '),
      href: LINKS.gta[user.role] });
    if (toCancel.length) items.push({ id: 'gta-annulations', kind: 'todo', module: 'Temps & activités', icon: 'calendar',
      action: 'Traiter', title: `${plural(toCancel.length, 'demande d’annulation', 'demandes d’annulation')} de congé à traiter`, href: LINKS.gta[user.role] });
  }
  if (user.role === 'RH_ADMIN') {
    const pendingRh = requests.filter(r => r.status === STATUS.PENDING_RH);
    if (pendingRh.length) items.push({ id: 'gta-rh', kind: 'todo', module: 'Temps & activités', icon: 'calendar',
      action: 'Valider', title: `${plural(pendingRh.length, 'absence', 'absences')} en attente de validation RH`, detail: 'Types d’absence soumis à l’accord des RH.', href: LINKS.gta.RH_ADMIN });
  }
  for (const n of unread.slice(0, 5)) items.push({ id: `gta-info-${n.id}`, kind: 'info', module: 'Temps & activités', icon: 'calendar', action: 'Voir', title: n.message, at: n.created_at, href: LINKS.gta[user.role] });
  return items;
}

function entretienItems(user, people, ep) {
  const items = [];
  const byId = new Map(people.map(p => [p.id, p]));
  const open = new Set(ep.campagnes.filter(c => c.statut === 'En cours').map(c => c.id));
  if (user.role === 'MANAGER' || user.role === 'RH_ADMIN') {
    const mine = ep.entretiens.filter(e => e.evaluateur_id === user.id && open.has(e.campagne_id) && ['Brouillon', 'En cours'].includes(e.statut));
    const late = mine.filter(e => isLate(ep, e));
    if (mine.length) items.push({ id: 'ep-a-mener', kind: 'todo', module: 'Entretiens & performance', icon: 'chart', action: 'Ouvrir', urgent: late.length > 0,
      title: `${plural(mine.length, 'entretien', 'entretiens')} à mener ou finaliser`,
      detail: late.length ? `dont ${plural(late.length, 'en retard', 'en retard')} sur la date prévue` : mine.slice(0, 3).map(e => fullName(byId.get(e.collaborateur_id))).filter(Boolean).join(', '),
      href: LINKS.ep[user.role] });
  }
  if (user.role === 'RH_ADMIN') {
    const late = ep.entretiens.filter(e => isLate(ep, e));
    if (late.length) items.push({ id: 'ep-retards', kind: 'todo', module: 'Entretiens & performance', icon: 'chart', action: 'Relancer',
      title: `${plural(late.length, 'entretien en retard', 'entretiens en retard')} dans les campagnes en cours`, detail: 'Date prévue dépassée, entretien non soumis.', href: LINKS.ep.RH_ADMIN });
  }
  const toSign = ep.entretiens.filter(e => e.collaborateur_id === user.id && e.statut === 'Soumis');
  for (const e of toSign) items.push({ id: `ep-signer-${e.id}`, kind: 'todo', module: 'Entretiens & performance', icon: 'chart', action: 'Signer', at: e.date_soumission || e.date_entretien || '',
    title: `Votre entretien ${e.type.toLocaleLowerCase('fr')} ${e.annee} est à commenter et signer`, detail: `Soumis par ${fullName(byId.get(e.evaluateur_id)) || 'votre manager'}.`, href: LINKS.ep[user.role] || LINKS.ep.COLLABORATEUR });
  const unread = ep.notifications.filter(n => n.destinataire_id === user.id && !n.lu_at).sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 5);
  for (const n of unread) items.push({ id: `ep-info-${n.id}`, kind: 'info', module: 'Entretiens & performance', icon: 'chart', action: 'Voir', title: n.message, at: n.created_at, href: LINKS.ep[user.role] || LINKS.ep.COLLABORATEUR });
  return items;
}

function dossierItems(user, demandes, documents) {
  const items = [];
  if (user.role === 'RH_ADMIN') {
    const pending = demandes.filter(d => d.status === 'pending');
    if (pending.length) items.push({ id: 'ged-demandes', kind: 'todo', module: 'Dossier collaborateur', icon: 'user', action: 'Traiter',
      title: `${plural(pending.length, 'demande de correction', 'demandes de correction')} de dossier à traiter`,
      detail: pending.slice(0, 3).map(d => d.targetName).filter(Boolean).join(', '), href: LINKS.corrections });
    const toCheck = documents.filter(d => d.statut === 'a_verifier' && !d.deleted);
    if (toCheck.length) items.push({ id: 'ged-a-verifier', kind: 'todo', module: 'Dossier collaborateur', icon: 'document', action: 'Vérifier',
      title: `${plural(toCheck.length, 'document', 'documents')} à vérifier dans le dossier salarié et GED`, href: LINKS.dossier });
  }
  const month = Date.now() - 30 * 86400000;
  for (const d of demandes.filter(d => d.empId === user.id && d.status !== 'pending' && Date.parse(d.reviewedDate || '') > month))
    items.push({ id: `ged-info-${d.id}`, kind: 'info', module: 'Dossier collaborateur', icon: 'user', action: 'Voir', at: d.reviewedDate, href: LINKS.monEspace,
      title: `Votre demande de correction a été ${['approved', 'approve', 'accepte'].includes(d.status) ? 'acceptée' : 'refusée'}` });
  // La GED enregistre la personne dans collaborateurId (empId gardé pour les anciennes données).
  const mine = documents.filter(d => (d.collaborateurId || d.empId) === user.id && !d.deleted && d.statut === 'a_remplacer');
  if (mine.length) items.push({ id: 'ged-a-remplacer', kind: 'todo', module: 'Dossier collaborateur', icon: 'document', action: 'Remplacer', title: `${plural(mine.length, 'document', 'documents')} de votre dossier à remplacer`, href: LINKS.monEspace });
  return items;
}

// Lot 4 · Mon dossier (salarié) : pièces demandées par le service RH (relance comprise),
// documents récents mis à disposition, mots de bienvenue reçus. Seuls les documents datés de
// moins de 30 jours sont « nouveaux » (les pièces anciennes reprises dans le dossier ne le sont pas).
const shortDate = iso => new Date(String(iso).length > 10 ? iso : `${iso}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
const docLabel = filename => String(filename || 'Document').replace(/\.[a-z0-9]+$/i, '').replaceAll('_', ' ');
function myFileItems(user, people, documents, collectes, welcomes) {
  const items = [];
  const byId = new Map(people.map(p => [p.id, p]));
  const mine = documents.filter(d => (d.collaborateurId || d.empId) === user.id && !d.deleted);
  const collecte = collectes.find(c => c.empId === user.id && c.status === 'open');
  if (collecte) {
    const pieces = collectePieces(collecte, documents, user.id);
    const missing = pieces.filter(piece => piece.statut === 'manquante').map(piece => piece.category);
    const last = (collecte.relances || []).at(-1);
    for (const piece of pieces.filter(item => item.statut === 'a_remplacer')) items.push({ id: `ged-remplacer-${collecte.id}-${piece.category}-${piece.revueLe || ''}`, kind: 'todo', module: 'Dossier collaborateur', icon: 'document', action: 'Remplacer',
      urgent: true, due: '', at: piece.revueLe || collecte.openedDate,
      title: `Nouvelle version demandée : ${piece.category}`, detail: piece.motif ? `Motif : ${piece.motif}` : '', href: '/mon-espace.html#ss-docs' });
    if (missing.length) items.push({ id: `ged-collecte-${collecte.id}-${(collecte.relances || []).length}`, kind: 'todo', module: 'Dossier collaborateur', icon: 'document', action: 'Déposer',
      urgent: Boolean(last), due: last ? `Relance du ${shortDate(last.at)}` : '', at: last?.at || collecte.openedDate,
      title: `${plural(missing.length, 'pièce demandée', 'pièces demandées')} par le service RH`, detail: missing.slice(0, 3).join(', '), href: '/mon-espace.html#ss-docs' });
  }
  const cutoff = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
  const fresh = mine.filter(d => d.visible && d.auteur !== user.id && String(d.dateDocument || d.dateDepot || '') >= cutoff)
    .sort((a, b) => String(b.dateDocument || b.dateDepot).localeCompare(String(a.dateDocument || a.dateDepot))).slice(0, 4);
  for (const d of fresh) items.push({ id: `ged-dispo-${d.docId}`, kind: 'info', module: 'Dossier collaborateur', icon: 'document', action: 'Ouvrir',
    title: `Nouveau document : ${docLabel(d.filename)}`, detail: d.category, at: d.dateDepot, href: '/mon-espace.html#ss-docs' });
  for (const w of welcomes.filter(entry => entry.to === user.id).slice(-3).reverse()) items.push({ id: `bienvenue-${w.from}-${w.at}`, kind: 'info', module: 'Dossier collaborateur', icon: 'user', action: 'Lire',
    title: `${fullName(byId.get(w.from)) || 'Un collègue'} vous souhaite la bienvenue`, detail: `« ${String(w.message || '').slice(0, 120)} »`, at: w.at, href: '/mon-espace.html' });
  return items;
}

// Suivi des échéances (lot 3) : relances à J-30, J-15 et J-7 pour la personne qui doit décider (le manager
// pour son équipe, la RH pour tout le périmètre), retards (date limite de décision dépassée), propositions
// en attente de la RH, et propositions refusées signalées au manager. Les échéances traitées ne sont plus signalées.
function contractItems(user, people, identity, decisions = {}) {
  if (!['RH_ADMIN', 'MANAGER'].includes(user.role) || (identity.demo && !identity.demoAdp)) return [];
  const today = civilToday();
  const byId = new Map(people.map(p => [p.id, p]));
  const alerts = computeAllAlerts(alertPeople(user, people, today), today).filter(a => a.type !== 'anciennete').map(a => {
    const record = decisions[alertKey(a)];
    const deadline = decisionDeadline(a.type, a.dateEcheance, { dateEmbauche: byId.get(a.salarieId)?.date_embauche });
    return { ...a, record, state: stateOf(record), late: isDecisionLate(record, deadline, today), reminder: reminderLevel(a.joursRestants), decideBy: deadline.decideBy };
  });
  const items = [];
  // À décider : sans décision (ou proposition refusée), à partir de la première relance (J-30).
  const toDecide = alerts.filter(a => a.state === 'todo' && (a.reminder || a.late)).sort((a, b) => Number(b.late) - Number(a.late) || a.joursRestants - b.joursRestants);
  if (toDecide.length) {
    const late = toDecide.filter(a => a.late).length;
    const level = Math.min(...toDecide.map(a => a.reminder ?? Infinity));
    items.push({ id: `contrats-${level}-${late}`.replace('Infinity', 'retard'), kind: 'todo', module: 'Administration du personnel', icon: 'clock', action: 'Décider',
      urgent: late > 0 || level <= 7, due: late ? `${plural(late, 'en retard', 'en retard')}` : level <= 7 ? 'Relance J-7' : `Relance J-${level}`,
      title: `${plural(toDecide.length, 'échéance à décider', 'échéances à décider')}${late ? `, dont ${late} en retard` : ''}`,
      detail: toDecide.slice(0, 3).map(a => `${fullName(a)} (${a.late ? 'à décider avant le ' + a.decideBy.split('-').reverse().join('/') : 'J-' + a.joursRestants})`).join(', '),
      href: LINKS.contrats });
  }
  // RH : propositions des managers en attente de validation.
  if (user.role === 'RH_ADMIN') {
    const waiting = alerts.filter(a => a.state === 'proposed');
    if (waiting.length) items.push({ id: `contrats-propositions-${waiting.length}`, kind: 'todo', module: 'Administration du personnel', icon: 'clock', action: 'Valider', urgent: waiting.some(a => a.late),
      title: `${plural(waiting.length, 'proposition de manager', 'propositions de managers')} à valider`, detail: waiting.slice(0, 3).map(a => `${fullName(a)} : ${a.record.decisionLabel}`).join(', '), href: LINKS.contrats });
  }
  // Manager : proposition refusée par la RH (motif visible en rouvrant l'échéance).
  if (user.role === 'MANAGER') for (const a of alerts.filter(item => item.record?.status === 'rejected')) {
    items.push({ id: `contrats-refus-${alertKey(a)}-${a.record.reviewedBy?.at || ''}`, kind: 'info', module: 'Administration du personnel', icon: 'alert',
      title: `Proposition refusée par la RH : ${fullName(a)}`, detail: `« ${String(a.record.reviewComment || '').slice(0, 140)} » · nouvelle décision à proposer`, href: LINKS.contrats });
  }
  return items;
}

// Exemples fictifs par profil : un par module, utilisé seulement si ce module n'a aucune notification réelle.
const EXAMPLES = {
  COLLABORATEUR: [
    { kind: 'todo', module: 'Entretiens & performance', icon: 'chart', action: 'Signer', title: 'Votre entretien annuel est à commenter et signer', href: LINKS.ep.COLLABORATEUR },
    { kind: 'info', module: 'Administration du personnel', icon: 'clock', title: 'Votre visite médicale est prévue le 08/12 à 10 h', href: LINKS.monEspace },
    { kind: 'info', module: 'Temps & activités', icon: 'calendar', title: 'Votre congé du 24/12 au 31/12 a été validé par votre manager', href: LINKS.gta.COLLABORATEUR },
    { kind: 'info', module: 'Dossier collaborateur', icon: 'document', title: 'Une attestation employeur a été déposée dans vos documents', href: LINKS.monEspace }
  ],
  MANAGER: [
    { kind: 'todo', module: 'Temps & activités', icon: 'calendar', action: 'Valider', urgent: true, due: '1 départ dans moins de 3 jours', title: '2 demandes de congé de votre équipe à valider', href: LINKS.gta.MANAGER },
    { kind: 'todo', module: 'Entretiens & performance', icon: 'chart', action: 'Ouvrir', title: '3 entretiens annuels à mener avant le 15/12', href: LINKS.ep.MANAGER },
    { kind: 'info', module: 'Administration du personnel', icon: 'clock', title: 'Fin de période d’essai d’un collaborateur dans 20 jours', href: LINKS.contrats },
    { kind: 'info', module: 'Dossier collaborateur', icon: 'document', title: 'Pièces d’embauche manquantes pour un nouvel arrivant de votre équipe', href: LINKS.dossier }
  ],
  RH_ADMIN: [
    { kind: 'todo', module: 'Dossier collaborateur', icon: 'user', action: 'Traiter', title: '1 demande de correction de dossier à traiter', detail: 'Changement d’adresse personnelle demandé par un collaborateur.', href: LINKS.corrections },
    { kind: 'todo', module: 'Administration du personnel', icon: 'clock', action: 'Voir les échéances', title: '2 échéances de contrat urgentes (moins de 15 jours)', href: LINKS.contrats },
    { kind: 'todo', module: 'Temps & activités', icon: 'calendar', action: 'Valider', title: '3 absences en attente de validation RH', href: LINKS.gta.RH_ADMIN },
    { kind: 'info', module: 'Entretiens & performance', icon: 'chart', title: 'Campagne d’entretiens 2026 : 62 % réalisés', href: LINKS.ep.RH_ADMIN }
  ]
};

export async function buildNotifications(identity) {
  const user = identity.user;
  const people = identity.data?.collaborateurs || [];
  const [requests, gtaNotifs, ep, demandes, ged, read, decisions, collectes, welcomes] = await Promise.all([
    loadRequests().catch(() => []),
    loadLeaveNotifications(user.id).catch(() => []),
    loadStore().catch(() => ({ campagnes: [], entretiens: [], notifications: [] })),
    readJson(path.resolve(runtimeDirectory, 'ged-demandes.json'), []),
    import('./ged-api.mjs').then(ged => ged.readGedMetadata()).catch(() => ({ documents: [] })),
    readJson(READ_FILE, {}),
    readJson(path.resolve(runtimeDirectory, 'alert-decisions.json'), {}),
    readJson(path.resolve(runtimeDirectory, 'ged-collectes.json'), []),
    readJson(path.resolve(runtimeDirectory, 'bienvenues.json'), [])
  ]);
  const unreadGta = gtaNotifs.filter(n => n.recipient_id === user.id && !n.read_at).sort((a, b) => b.created_at.localeCompare(a.created_at));
  let items = [
    ...contractItems(user, people, identity, decisions),
    ...leaveItems(user, people, requests, unreadGta),
    ...entretienItems(user, people, ep),
    ...dossierItems(user, demandes, ged.documents || []),
    ...myFileItems(user, people, ged.documents || [], collectes, welcomes)
  ];
  // Modules sans aucune notification réelle : un exemple fictif, signalé comme tel, montre ce qui s'y afficherait.
  const realModules = new Set(items.map(i => i.module));
  const examples = (EXAMPLES[user.role] || EXAMPLES.COLLABORATEUR).filter(e => !realModules.has(e.module));
  items.push(...examples.map(e => ({ ...e, id: `exemple-${user.role}-${e.module}-${e.kind}`, fictif: true })));
  const fictif = items.some(i => i.fictif);
  // Les exemples fictifs passent après les éléments réels de même nature.
  items.sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'todo' ? -1 : 1) || Number(Boolean(a.fictif)) - Number(Boolean(b.fictif)));
  const lus = new Set(read[user.id] || []);
  items = items.map(item => ({ ...item, read: item.kind === 'info' && lus.has(item.id) }));
  // Le badge ne compte que les notifications réelles.
  const real = items.filter(i => !i.fictif);
  return { items, fictif, todo: real.filter(i => i.kind === 'todo').length, unread: real.filter(i => i.kind === 'info' && !i.read).length };
}

/** Marque comme lues les notifications « pour information » indiquées. */
export async function markNotificationsRead(userId, ids) {
  const read = await readJson(READ_FILE, {});
  const set = new Set(read[userId] || []);
  for (const id of ids) if (typeof id === 'string' && id.length < 200) set.add(id);
  read[userId] = [...set].slice(-500);
  await (await import('./roster-store.mjs')).saveJsonStore(READ_FILE, read);
  return { ok: true };
}
