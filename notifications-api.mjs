// Cloche de notifications (option A) : un seul panneau, les mêmes règles sur toutes les pages.
// Les éléments viennent des modules existants (congés, entretiens, dossiers/GED, contrats).
// « À faire » = action attendue de la personne connectée (disparaît quand l'action est faite) ;
//   chaque tâche porte une échéance (dueDate) et une priorité commune à l'Accueil (task-priority.js) :
//   « À faire » (5 jours ou plus), « Urgent » (moins de 5 jours), « En retard » (échéance dépassée) ;
// « Pour information » = événement à lire (peut être marqué comme lu).
// Si un profil n'a aucune notification, des exemples fictifs, clairement signalés, sont proposés.
import { readFile, writeFile, rename, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { runtimeDirectory } from './core-data.mjs';
import { collectePieces } from './ged-api.mjs';
import { alertPeople, civilToday, addCalendarMonths } from './adp-rules.js';
import { trialApplies, suiviHref } from './adp-essai.mjs';
import { computeAllAlerts } from './alert-services.js';
import { alertKey, stateOf, decisionDeadline, isLate as isDecisionLate, reminderLevel } from './alert-decision-rules.js';
import { loadRequests, loadLeaveNotifications } from './leave-store.mjs';
import { STATUS, leaveTypeLabel, formatPeriod } from './leave-rules.js';
import { loadStore, isLate } from './entretiens-store.mjs';
import { withPriority, compareTasks, standardDue, addDaysIso, earliest, URGENT_DAYS } from './task-priority.js';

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
    // Échéance : le premier jour d'absence demandé (la demande doit être validée avant le départ).
    const byStart = [...toValidate].sort((a, b) => String(a.start_date).localeCompare(String(b.start_date)));
    if (toValidate.length) items.push({ id: 'gta-a-valider', kind: 'todo', module: 'Temps & activités', icon: 'calendar', action: 'Valider',
      dueDate: earliest(toValidate.map(r => r.start_date)),
      title: `${plural(toValidate.length, 'demande de congé', 'demandes de congé')} de votre équipe à valider`,
      detail: byStart.slice(0, 3).map(r => `${fullName(byId.get(r.employee_id))} · ${leaveTypeLabel(r.leave_type)} ${formatPeriod(r.start_date, r.end_date)}`).join(' ; '),
      href: LINKS.gta[user.role] });
    if (toCancel.length) items.push({ id: 'gta-annulations', kind: 'todo', module: 'Temps & activités', icon: 'calendar',
      action: 'Traiter', dueDate: earliest(toCancel.map(r => r.start_date)), title: `${plural(toCancel.length, 'demande d’annulation', 'demandes d’annulation')} de congé à traiter`, href: LINKS.gta[user.role] });
  }
  if (user.role === 'RH_ADMIN') {
    const pendingRh = requests.filter(r => r.status === STATUS.PENDING_RH);
    if (pendingRh.length) items.push({ id: 'gta-rh', kind: 'todo', module: 'Temps & activités', icon: 'calendar',
      action: 'Valider', dueDate: earliest(pendingRh.map(r => r.start_date)), title: `${plural(pendingRh.length, 'absence', 'absences')} en attente de validation RH`, detail: 'Types d’absence soumis à l’accord des RH.', href: LINKS.gta.RH_ADMIN });
  }
  for (const n of unread.slice(0, 5)) items.push({ id: `gta-info-${n.id}`, kind: 'info', module: 'Temps & activités', icon: 'calendar', action: 'Voir', title: n.message, at: n.created_at, href: LINKS.gta[user.role] });
  return items;
}

// ---- Entretiens et performance (annuel, mi-année, professionnel) ----
// « À faire » : calculées à partir des données, elles disparaissent dès que l'action est faite (seules comptées dans le badge).
// « Pour information » : seulement quand quelqu'un d'autre a agi, jamais en doublon d'une « À faire » ; jamais pour un manager ou un RH.
// Chaque alerte nomme la personne, le type et l'année de l'entretien, avec un lien direct ; jamais de note ni de commentaire.
const EP_TYPES = { Annuel: 'annuel', 'Mi-année': 'de mi-année', Professionnel: 'professionnel' };
const epKind = e => `entretien ${EP_TYPES[e.type] || String(e.type || '').toLocaleLowerCase('fr')} ${e.annee}`;
const epLink = (e, asCollaborator) => `${asCollaborator ? '/entretien.html' : '/entretien-manager.html'}?id=${encodeURIComponent(e.id)}`;
const frDate = iso => { const [y, m, d] = String(iso || '').slice(0, 10).split('-'); return d ? `${d}/${m}/${y}` : ''; };
const daysBetween = (from, to) => Math.floor((Date.parse(String(to).slice(0, 10)) - Date.parse(String(from).slice(0, 10))) / 86400000);
// Libellé d'une ligne de détail : « Ha TRUONG · entretien annuel 2026 ».
const epLine = (byId, e) => `${fullName(byId.get(e.collaborateur_id)) || 'Collaborateur'} · ${epKind(e)}`;
// Six liens directs au plus, puis « … et N autres » vers la liste complète.
const epLinks = (byId, list, moreHref = LINKS.ep.MANAGER) => [...list.slice(0, 6).map(e => ({ label: epLine(byId, e), href: epLink(e, false) })),
  ...(list.length > 6 ? [{ label: `… et ${list.length - 6} ${list.length - 6 > 1 ? 'autres' : 'autre'}`, href: moreHref }] : [])];
const SIGNATURE_WAIT_DAYS = 15;
const RELANCE_DAYS = 7;
const CAMPAIGN_LABELS = { Annuel: 'campagne annuelle', 'Mi-année': 'campagne de mi-année', Professionnel: 'campagne des entretiens professionnels' };

export function entretienItems(user, people, ep, today = civilToday(), { skills = [] } = {}) {
  const items = [];
  const byId = new Map(people.map(p => [p.id, p]));
  const mine = ep.entretiens.filter(e => e.evaluateur_id === user.id && e.collaborateur_id !== user.id);
  // Campagne clôturée : plus de relance ni de blocage signalé (seuls les entretiens rouverts restent à traiter).
  const closed = e => !e.rouvert_le && ep.campagnes.find(c => c.id === e.campagne_id)?.statut === 'Clôturée';
  // Dernière relance (notification) : met en pause la tâche « Relancer » de son auteur pendant RELANCE_DAYS jours.
  const lastRelance = (type, to, entretienId = '') => (ep.notifications || []).filter(n => n.type === type && n.destinataire_id === to && (!entretienId || n.entretien_id === entretienId))
    .map(n => String(n.created_at || '')).sort().at(-1) || '';
  const paused = last => Boolean(last) && daysBetween(last, today) < RELANCE_DAYS;

  // -------- Bloc 3 · Signer (le collaborateur et le manager signent dans n'importe quel ordre)
  // Collaborateur : entretien soumis qu'il n'a pas encore signé (l'alerte disparaît dès sa signature).
  for (const e of ep.entretiens.filter(e => e.collaborateur_id === user.id && e.statut === 'Soumis' && !e.approuve_par_collaborateur)) {
    const manager = fullName(byId.get(e.evaluateur_id)) || 'votre manager';
    // Relancé par son manager : la tâche devient urgente (4 jours pour signer).
    const relance = lastRelance('relance_signature', user.id, e.id);
    items.push({ id: `ep-signer-${e.id}`, kind: 'todo', module: 'Entretiens & performance', icon: 'chart', action: 'Signer', at: e.date_soumission || '',
      dueDate: earliest([addDaysIso(e.date_soumission, SIGNATURE_WAIT_DAYS), relance ? addDaysIso(relance, URGENT_DAYS - 1) : '']),
      due: relance ? `Relancé par votre manager le ${frDate(relance)}` : '',
      title: e.finalise_par_manager ? `Votre manager a signé votre ${epKind(e)} : il ne manque plus que votre signature` : `Votre ${epKind(e)} est à relire et signer`,
      detail: e.finalise_par_manager ? `${manager} a signé le ${frDate(e.date_finalisation_manager)}.` : `Soumis par ${manager} le ${frDate(e.date_soumission)}.`,
      href: epLink(e, true) });
  }
  // Manager : entretiens signés par les collaborateurs, qu'il reste à signer (finaliser).
  const toFinalize = mine.filter(e => e.statut === 'Soumis' && e.approuve_par_collaborateur && !e.finalise_par_manager);
  if (toFinalize.length) items.push({ id: 'ep-a-finaliser', kind: 'todo', module: 'Entretiens & performance', icon: 'chart', action: toFinalize.length > 1 ? 'Voir' : 'Signer',
    dueDate: earliest(toFinalize.map(e => standardDue(e.date_approbation_collaborateur || e.date_soumission))),
    title: `${plural(toFinalize.length, 'entretien signé', 'entretiens signés')} par vos collaborateurs à finaliser`,
    detail: toFinalize.map(e => epLine(byId, e)).join(', '), links: epLinks(byId, toFinalize),
    href: toFinalize.length === 1 ? epLink(toFinalize[0], false) : LINKS.ep.MANAGER });
  // Manager : collaborateur qui n'a pas signé depuis 15 jours → relance (bouton « Relancer le collaborateur » sur l'entretien).
  // Après une relance, la tâche disparaît 7 jours puis revient si le collaborateur n'a toujours pas signé.
  for (const e of mine.filter(e => e.statut === 'Soumis' && !e.approuve_par_collaborateur && !closed(e) && e.date_soumission && daysBetween(e.date_soumission, today) >= SIGNATURE_WAIT_DAYS)) {
    const last = lastRelance('relance_signature', e.collaborateur_id, e.id);
    if (paused(last)) continue;
    items.push({ id: `ep-relancer-${e.id}${last ? `-${last.slice(0, 10)}` : ''}`, kind: 'todo', module: 'Entretiens & performance', icon: 'chart', action: 'Relancer',
      dueDate: last ? addDaysIso(last, RELANCE_DAYS) : addDaysIso(e.date_soumission, SIGNATURE_WAIT_DAYS),
      title: `${fullName(byId.get(e.collaborateur_id)) || 'Un collaborateur'} n’a pas signé son ${epKind(e)} depuis ${daysBetween(e.date_soumission, today)} jours : le relancer`,
      detail: `Soumis le ${frDate(e.date_soumission)}.${last ? ` Déjà relancé le ${frDate(last)}.` : ''}`, href: epLink(e, false),
      // Le bouton « Relancer » de la cloche envoie la relance sur place (le titre ouvre l'entretien).
      relance: { endpoint: '/api/ep/manager/relance', payload: { id: e.id }, done: `${fullName(byId.get(e.collaborateur_id)) || 'Le collaborateur'} a été relancé.` } });
  }

  // -------- Bloc 2 · Soumettre (les conditions de soumission restent sur la page de l'entretien : ce ne sont pas des alertes)
  const campaignOf = new Map(ep.campagnes.map(c => [c.id, c]));
  // Campagne clôturée : un entretien jamais soumis est perdu (rien à faire), sauf s'il a été rouvert par le manager.
  const actionable = e => ['Brouillon', 'En cours'].includes(e.statut) && (campaignOf.get(e.campagne_id)?.statut === 'En cours' || Boolean(e.rouvert_le));
  // Échéance d'un entretien : la clôture de sa campagne (sauf entretien rouvert, qui n'est plus lié à la clôture).
  const closureOf = e => e.rouvert_le ? '' : campaignOf.get(e.campagne_id)?.date_cloture || '';
  const reopened = mine.filter(e => actionable(e) && e.rouvert_le);
  for (const e of reopened)
    items.push({ id: `ep-rouvert-${e.id}`, kind: 'todo', module: 'Entretiens & performance', icon: 'chart', action: 'Corriger', at: e.rouvert_le,
      dueDate: standardDue(e.rouvert_le),
      title: `Entretien ${epKind(e).replace(/^entretien /, '')} de ${fullName(byId.get(e.collaborateur_id)) || 'votre collaborateur'} rouvert : à corriger et soumettre à nouveau`,
      detail: `Rouvert le ${frDate(e.rouvert_le)}.`, href: epLink(e, false) });
  const held = mine.filter(e => actionable(e) && !e.rouvert_le && e.date_entretien && e.date_entretien <= today);
  // Compte rendu à soumettre dans les 2 semaines qui suivent l'entretien (et au plus tard à la clôture).
  for (const e of held) {
    items.push({ id: `ep-a-soumettre-${e.id}`, kind: 'todo', module: 'Entretiens & performance', icon: 'chart', action: 'Soumettre',
      dueDate: earliest([standardDue(e.date_entretien), closureOf(e)]),
      title: `Entretien ${epKind(e).replace(/^entretien /, '')} de ${fullName(byId.get(e.collaborateur_id)) || 'votre collaborateur'} tenu le ${frDate(e.date_entretien)} : compte rendu à soumettre`,
      href: epLink(e, false) });
  }

  // -------- Bloc 1 · Planifier
  // Sans date prévue, un entretien ne passe jamais « en retard » : il faut donc le signaler à part.
  const toPlan = mine.filter(e => actionable(e) && !e.rouvert_le && !e.date_prevue && !e.date_entretien);
  if (toPlan.length) items.push({ id: 'ep-a-planifier', kind: 'todo', module: 'Entretiens & performance', icon: 'chart', action: toPlan.length > 1 ? 'Voir' : 'Planifier',
    dueDate: earliest(toPlan.map(closureOf)),
    title: `${plural(toPlan.length, 'entretien', 'entretiens')} à planifier`, detail: toPlan.map(e => epLine(byId, e)).join(', '), links: epLinks(byId, toPlan),
    href: toPlan.length === 1 ? epLink(toPlan[0], false) : LINKS.ep.MANAGER });
  // Entretiens planifiés, pas encore tenus : l'échéance est la date prévue (en retard une fois dépassée).
  const toHold = mine.filter(e => actionable(e) && !e.rouvert_le && e.date_prevue && !(e.date_entretien && e.date_entretien <= today));
  const overdue = toHold.filter(e => e.date_prevue < today);
  if (toHold.length) items.push({ id: 'ep-a-mener', kind: 'todo', module: 'Entretiens & performance', icon: 'chart', action: toHold.length > 1 ? 'Voir' : 'Ouvrir',
    dueDate: earliest(toHold.map(e => e.date_prevue)), due: overdue.length ? `dont ${plural(overdue.length, 'en retard', 'en retard')} sur la date prévue` : '',
    title: `${plural(toHold.length, 'entretien', 'entretiens')} à mener`,
    detail: [...overdue, ...toHold.filter(e => !overdue.includes(e))].map(e => `${epLine(byId, e)} (prévu le ${frDate(e.date_prevue)})`).join(', '),
    links: epLinks(byId, [...overdue, ...toHold.filter(e => !overdue.includes(e))]), href: toHold.length === 1 ? epLink(toHold[0], false) : LINKS.ep.MANAGER });

  // -------- Bloc 4 · Clôturer la campagne
  // Manager : à partir de J-15 (urgent à moins de 5 jours), entretiens non soumis de chaque campagne ; après la clôture, ils sont perdus.
  for (const c of ep.campagnes.filter(c => c.statut === 'En cours' && c.date_cloture && c.date_cloture >= today && daysBetween(today, c.date_cloture) <= 15)) {
    const left = mine.filter(e => e.campagne_id === c.id && ['Brouillon', 'En cours'].includes(e.statut) && !e.rouvert_le);
    if (!left.length) continue;
    const days = daysBetween(today, c.date_cloture);
    items.push({ id: `ep-cloture-${c.id}`, kind: 'todo', module: 'Entretiens & performance', icon: 'chart', action: 'Voir', dueDate: c.date_cloture,
      due: days ? `clôture dans ${plural(days, 'jour', 'jours')}` : 'clôture aujourd’hui',
      title: `Il vous reste ${plural(left.length, 'entretien', 'entretiens')} avant la clôture du ${frDate(c.date_cloture)} (${CAMPAIGN_LABELS[c.type] || 'campagne'} ${c.annee})`,
      detail: `Après la clôture, un entretien non soumis est perdu. ${left.map(e => fullName(byId.get(e.collaborateur_id))).filter(Boolean).join(', ')}`,
      links: epLinks(byId, left), href: left.length === 1 ? epLink(left[0], false) : LINKS.ep.MANAGER });
  }
  // RH : entretiens non soumis après la date prévue (campagnes en cours), regroupés par manager. Les signatures
  // manquantes n'y figurent pas : seul le collaborateur peut signer (son manager le relance).
  // Bouton « Relancer » dans la liste des retardataires ; après une relance, la tâche disparaît 7 jours.
  if (user.role === 'RH_ADMIN') {
    const byManager = new Map();
    // Ses propres entretiens d'évaluateur sont déjà dans ses tâches de manager : pas de doublon.
    for (const e of ep.entretiens.filter(e => actionable(e) && !e.rouvert_le && e.date_prevue && e.date_prevue < today && e.evaluateur_id !== user.id))
      byManager.set(e.evaluateur_id, [...(byManager.get(e.evaluateur_id) || []), e]);
    const rhLink = managerId => `/rh-entretiens.html?manager=${encodeURIComponent(managerId)}#campagnes`;
    for (const [managerId, late] of [...byManager].sort((a, b) => b[1].length - a[1].length)) {
      const last = lastRelance('relance_rh', managerId);
      if (paused(last)) continue;
      late.sort((a, b) => a.date_prevue.localeCompare(b.date_prevue));
      items.push({ id: `ep-bloques-${managerId}${last ? `-${last.slice(0, 10)}` : ''}`, kind: 'todo', module: 'Entretiens & performance', icon: 'chart', action: 'Relancer',
        dueDate: last ? addDaysIso(last, RELANCE_DAYS) : earliest(late.map(e => e.date_prevue)),
        title: `${fullName(byId.get(managerId)) || 'Manager inconnu'} : ${plural(late.length, 'entretien non soumis', 'entretiens non soumis')} après la date prévue`,
        detail: `${late.map(e => epLine(byId, e)).join(', ')}${last ? `. Déjà relancé le ${frDate(last)}.` : ''}`,
        links: [...late.slice(0, 6).map(e => ({ label: epLine(byId, e), href: `/rh-entretiens.html?entretien=${encodeURIComponent(e.id)}#campagnes` })),
          ...(late.length > 6 ? [{ label: `… et ${late.length - 6} ${late.length - 6 > 1 ? 'autres' : 'autre'}`, href: rhLink(managerId) }] : [])],
        href: rhLink(managerId),
        relance: { endpoint: '/api/ep/rh/relance', payload: { manager_id: managerId }, done: `${fullName(byId.get(managerId)) || 'Le manager'} a été relancé.` } });
    }
  }

  // Manager relancé par la RH : une information (exception à la règle « pas d'information pour un manager »),
  // car c'est quelqu'un d'autre qui a agi. Les entretiens concernés sont déjà dans ses tâches « à mener ».
  const cutoff = addDaysIso(today, -30);
  for (const n of (ep.notifications || []).filter(n => n.type === 'relance_rh' && n.destinataire_id === user.id && String(n.created_at).slice(0, 10) >= cutoff).slice(-3))
    items.push({ id: `ep-relance-rh-${n.id}`, kind: 'info', module: 'Entretiens & performance', icon: 'chart', action: 'Voir', at: n.created_at,
      title: n.message, href: LINKS.ep.MANAGER });

  // -------- Bloc 5 · Suivre après la signature
  const entretienById = new Map(ep.entretiens.map(e => [e.id, e]));
  const isTeam = id => byId.get(id)?.id_manager === user.id && id !== user.id;
  // Manager : objectifs déclarés « atteints » par ses collaborateurs, à valider.
  const reached = (ep.objectifs || []).filter(o => (o.a_valider === true || o.a_valider === 'true'))
    .map(o => ({ o, e: entretienById.get(o.entretien_id), who: o.collaborateur_id || entretienById.get(o.entretien_id)?.collaborateur_id }))
    .filter(({ who }) => isTeam(who));
  if (reached.length) items.push({ id: 'ep-objectifs-a-valider', kind: 'todo', module: 'Entretiens & performance', icon: 'chart', action: 'Valider',
    title: `${plural(reached.length, 'objectif déclaré atteint', 'objectifs déclarés atteints')} à valider`,
    detail: [...new Set(reached.map(({ e, who }) => e ? epLine(byId, e) : `${fullName(byId.get(who))} · objectifs de l’année`))].join(', '), href: '/objectifs-equipe.html' });
  // Manager : propositions de compétences de ses collaborateurs, à valider.
  const proposals = skills.filter(item => item.status === 'pending' && isTeam(item.empId));
  if (proposals.length) items.push({ id: 'ep-competences-a-valider', kind: 'todo', module: 'Entretiens & performance', icon: 'chart', action: 'Valider',
    dueDate: earliest(proposals.map(item => standardDue(item.submittedDate))),
    title: `${plural(proposals.length, 'proposition de compétence', 'propositions de compétences')} à valider`,
    detail: [...new Set(proposals.map(item => fullName(byId.get(item.empId))).filter(Boolean))].join(', '), href: '/mon-espace.html#ss-review-skills' });
  // RH : collaborateurs présents évalués (dernier entretien annuel signé) mais sans potentiel, donc absents de la 9-box.
  if (user.role === 'RH_ADMIN') {
    const scale = new Map((ep.echelle || []).map(row => [row.libelle, row]));
    const potentials = new Set((ep.potentiels || []).map(p => String(p.collaborateur_id)));
    const lastAnnual = new Map();
    for (const e of ep.entretiens.filter(e => e.type === 'Annuel' && e.statut === 'Signé')) if (!lastAnnual.has(e.collaborateur_id) || lastAnnual.get(e.collaborateur_id).annee < e.annee) lastAnnual.set(e.collaborateur_id, e);
    const missing = people.filter(p => p.id !== user.id && p.statut_collaborateur !== 'SORTI' && !['Ancien collaborateur', 'Archivé', 'Anonymisé'].includes(p.statut_collaborateur) && !p.date_sortie
      && lastAnnual.has(p.id) && scale.get(lastAnnual.get(p.id).evaluation_globale)?.colonne_9box && !potentials.has(String(p.id)));
    if (missing.length) items.push({ id: 'ep-potentiels', kind: 'todo', module: 'Entretiens & performance', icon: 'chart', action: 'Définir',
      title: `${plural(missing.length, 'collaborateur sans potentiel défini', 'collaborateurs sans potentiel défini')} pour la 9-box`,
      detail: missing.slice(0, 5).map(p => `${fullName(p)} · ${epKind(lastAnnual.get(p.id))}`).join(', ') + (missing.length > 5 ? `, et ${missing.length - 5} autres` : ''),
      href: '/rh-entretiens.html#9box' });
  }

  // -------- Informations du collaborateur (seulement quand quelqu'un d'autre a agi)
  if (user.role === 'COLLABORATEUR') {
    const entretiens = new Map(ep.entretiens.map(e => [e.id, e]));
    // Anciens types retirés : « soumis » (doublon de « à signer »), « finalisation attendue » et relances de campagne (managers).
    const SHOWN = { entretien_signe: e => `Votre ${epKind(e)} est signé : le compte rendu PDF est dans Mes documents`,
      entretien_rouvert: e => `Votre manager a rouvert votre ${epKind(e)} pour le corriger`,
      relance_signature: e => `${fullName(byId.get(e.evaluateur_id)) || 'Votre manager'} attend votre signature pour votre ${epKind(e)}` };
    const unread = ep.notifications.filter(n => n.destinataire_id === user.id && !n.lu_at && (!n.entretien_id || SHOWN[n.type]))
      .sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 5);
    // Entretien planifié par le manager : préparer son bilan (nouvelle information si la date change).
    for (const e of ep.entretiens.filter(e => e.collaborateur_id === user.id && actionable(e) && e.date_prevue && e.date_prevue >= today && !e.date_entretien))
      items.push({ id: `ep-prevu-${e.id}-${e.date_prevue}`, kind: 'info', module: 'Entretiens & performance', icon: 'chart', action: 'Préparer',
        title: `Votre ${epKind(e)} est prévu le ${frDate(e.date_prevue)} : préparez votre bilan`, href: epLink(e, true) });
    for (const n of unread) {
      const e = entretiens.get(n.entretien_id);
      items.push({ id: `ep-info-${n.id}`, kind: 'info', module: 'Entretiens & performance', icon: 'chart', action: 'Voir', at: n.created_at,
        title: e && SHOWN[n.type] ? SHOWN[n.type](e) : n.message,
        href: e && n.type === 'entretien_signe' ? '/mon-espace.html#ss-docs' : e ? epLink(e, true) : LINKS.ep.COLLABORATEUR });
    }
  }
  return items.map(item => item.kind === 'todo' ? withPriority(item, today) : item);
}

function dossierItems(user, demandes, documents) {
  const items = [];
  if (user.role === 'RH_ADMIN') {
    const pending = demandes.filter(d => d.status === 'pending');
    if (pending.length) items.push({ id: 'ged-demandes', kind: 'todo', module: 'Dossier collaborateur', icon: 'user', action: 'Traiter',
      dueDate: earliest(pending.map(d => standardDue(d.submittedDate))),
      title: `${plural(pending.length, 'demande de correction', 'demandes de correction')} de dossier à traiter`,
      detail: pending.slice(0, 3).map(d => d.targetName).filter(Boolean).join(', '), href: LINKS.corrections });
    const toCheck = documents.filter(d => d.statut === 'a_verifier' && !d.deleted);
    if (toCheck.length) items.push({ id: 'ged-a-verifier', kind: 'todo', module: 'Dossier collaborateur', icon: 'document', action: 'Vérifier',
      dueDate: earliest(toCheck.map(d => standardDue(d.dateDepot))),
      title: `${plural(toCheck.length, 'document', 'documents')} à vérifier dans le dossier salarié et GED`, href: LINKS.dossier });
  }
  const month = Date.now() - 30 * 86400000;
  for (const d of demandes.filter(d => d.empId === user.id && d.status !== 'pending' && Date.parse(d.reviewedDate || '') > month))
    items.push({ id: `ged-info-${d.id}`, kind: 'info', module: 'Dossier collaborateur', icon: 'user', action: 'Voir', at: d.reviewedDate, href: LINKS.monEspace,
      title: `Votre demande de correction a été ${['approved', 'approve', 'accepte'].includes(d.status) ? 'acceptée' : 'refusée'}` });
  // La GED enregistre la personne dans collaborateurId (empId gardé pour les anciennes données).
  const mine = documents.filter(d => (d.collaborateurId || d.empId) === user.id && !d.deleted && d.statut === 'a_remplacer');
  if (mine.length) items.push({ id: 'ged-a-remplacer', kind: 'todo', module: 'Dossier collaborateur', icon: 'document', action: 'Remplacer', dueDate: earliest(mine.map(d => standardDue(d.revueLe || d.dateDepot))), title: `${plural(mine.length, 'document', 'documents')} de votre dossier à remplacer`, href: LINKS.monEspace });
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
      dueDate: standardDue(piece.revueLe || collecte.openedDate), at: piece.revueLe || collecte.openedDate,
      title: `Nouvelle version demandée : ${piece.category}`, detail: piece.motif ? `Motif : ${piece.motif}` : '', href: '/mon-espace.html#ss-docs' });
    if (missing.length) items.push({ id: `ged-collecte-${collecte.id}-${(collecte.relances || []).length}`, kind: 'todo', module: 'Dossier collaborateur', icon: 'document', action: 'Déposer',
      // 2 semaines à partir de la demande ; une relance la rend urgente (4 jours pour déposer).
      dueDate: last ? earliest([standardDue(collecte.openedDate), addDaysIso(last.at, 4)]) : standardDue(collecte.openedDate),
      due: last ? `Relance du ${shortDate(last.at)}` : '', at: last?.at || collecte.openedDate,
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
      dueDate: earliest(toDecide.map(a => a.decideBy)), priority: late ? 'late' : undefined,
      title: `${plural(toDecide.length, 'échéance à décider', 'échéances à décider')}${late ? `, dont ${late} en retard` : ''}`,
      detail: toDecide.slice(0, 3).map(a => `${fullName(a)} (${a.late ? 'à décider avant le ' + a.decideBy.split('-').reverse().join('/') : 'J-' + a.joursRestants})`).join(', '),
      href: LINKS.contrats });
  }
  // RH : propositions des managers en attente de validation.
  if (user.role === 'RH_ADMIN') {
    const waiting = alerts.filter(a => a.state === 'proposed');
    if (waiting.length) items.push({ id: `contrats-propositions-${waiting.length}`, kind: 'todo', module: 'Administration du personnel', icon: 'clock', action: 'Valider',
      dueDate: earliest(waiting.map(a => a.decideBy)), priority: waiting.some(a => a.late) ? 'late' : undefined,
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
    { kind: 'todo', module: 'Temps & activités', icon: 'calendar', action: 'Valider', priority: 'urgent', due: '1 départ dans moins de 3 jours', title: '2 demandes de congé de votre équipe à valider', href: LINKS.gta.MANAGER },
    { kind: 'todo', module: 'Entretiens & performance', icon: 'chart', action: 'Ouvrir', title: '3 entretiens annuels à mener avant le 15/12', href: LINKS.ep.MANAGER },
    { kind: 'info', module: 'Administration du personnel', icon: 'clock', title: 'Fin de période d’essai d’un collaborateur dans 20 jours', href: LINKS.contrats },
    { kind: 'info', module: 'Dossier collaborateur', icon: 'document', title: 'Pièces d’embauche manquantes pour un nouvel arrivant de votre équipe', href: LINKS.dossier }
  ],
  RH_ADMIN: [
    { kind: 'todo', module: 'Dossier collaborateur', icon: 'user', action: 'Traiter', title: '1 demande de correction de dossier à traiter', detail: 'Changement d’adresse personnelle demandé par un collaborateur.', href: LINKS.corrections },
    { kind: 'todo', module: 'Administration du personnel', icon: 'clock', action: 'Voir les échéances', priority: 'urgent', title: '2 échéances de contrat urgentes (moins de 15 jours)', href: LINKS.contrats },
    { kind: 'todo', module: 'Temps & activités', icon: 'calendar', action: 'Valider', title: '3 absences en attente de validation RH', href: LINKS.gta.RH_ADMIN },
    { kind: 'todo', module: 'Entretiens & performance', icon: 'chart', action: 'Relancer', priority: 'late', title: '2 entretiens bloqués chez un manager', detail: 'Non soumis après la date prévue ou en attente de signature depuis plus de 15 jours.', href: LINKS.ep.RH_ADMIN }
  ]
};

// Parcours d'arrivée (RH) : pour chaque nouvel arrivant (90 premiers jours), visite d'information et de prévention
// et période d'essai à renseigner dans le dossier. Le bouton mène directement à la bonne rubrique ; la tâche
// disparaît dès que l'information est saisie (même règle que les étapes automatiques du parcours d'arrivée).
export function arrivalFollowItems(user, people, visits = [], trialEvents = [], identity = {}, today = civilToday()) {
  if (user.role !== 'RH_ADMIN' || (identity.demo && !identity.demoAdp)) return [];
  const visited = new Set(visits.filter(v => v.date).map(v => v.empId));
  const filled = new Set(trialEvents.map(e => e.empId));
  const items = [];
  for (const person of alertPeople(user, people, today)) {
    const since = person.date_embauche ? daysBetween(person.date_embauche, today) : null;
    if (since == null || since < 0 || since > 90 || !trialApplies(person)) continue;
    const needVisit = !visited.has(person.id) && !person.date_derniere_visite_medicale;
    const needTrial = !filled.has(person.id) && !person.date_confirmation_essai && !person.date_fin_essai_renouvelee;
    if (!needVisit && !needTrial) continue;
    const what = needVisit && needTrial ? 'visite médicale et période d’essai à renseigner' : needVisit ? 'visite médicale à organiser' : 'période d’essai à renseigner';
    items.push({ id: `arrivee-suivi-${person.id}-${Number(needVisit)}${Number(needTrial)}`, kind: 'todo', module: 'Administration du personnel', icon: 'user', action: 'Renseigner',
      dueDate: earliest([needVisit ? addCalendarMonths(person.date_embauche, 3) : '', needTrial ? standardDue(person.date_embauche) : '']),
      title: `Arrivée de ${fullName(person)} : ${what}`,
      detail: needVisit ? 'Visite d’information et de prévention dans les 3 mois suivant l’embauche.' : 'Fin prévue, renouvellement ou confirmation de l’essai.',
      href: suiviHref(person.id, needVisit ? 'medical' : 'essai') });
  }
  return items;
}

export async function buildNotifications(identity) {
  const user = identity.user;
  const people = identity.data?.collaborateurs || [];
  const [requests, gtaNotifs, ep, demandes, ged, read, decisions, collectes, welcomes, visits, trialEvents] = await Promise.all([
    loadRequests().catch(() => []),
    loadLeaveNotifications(user.id).catch(() => []),
    loadStore().catch(() => ({ campagnes: [], entretiens: [], notifications: [] })),
    readJson(path.resolve(runtimeDirectory, 'ged-demandes.json'), []),
    import('./ged-api.mjs').then(ged => ged.readGedMetadata()).catch(() => ({ documents: [] })),
    readJson(READ_FILE, {}),
    readJson(path.resolve(runtimeDirectory, 'alert-decisions.json'), {}),
    readJson(path.resolve(runtimeDirectory, 'ged-collectes.json'), []),
    readJson(path.resolve(runtimeDirectory, 'bienvenues.json'), []),
    user.role === 'RH_ADMIN' ? readJson(path.resolve(runtimeDirectory, 'adp-visites.json'), []) : [],
    user.role === 'RH_ADMIN' ? readJson(path.resolve(runtimeDirectory, 'adp-periodes-essai.json'), []) : []
  ]);
  // Propositions de compétences (validation par le manager direct).
  const skills = user.role === 'COLLABORATEUR' ? [] : await readJson(path.resolve(runtimeDirectory, 'competences-propositions.json'), []);
  const unreadGta = gtaNotifs.filter(n => n.recipient_id === user.id && !n.read_at).sort((a, b) => b.created_at.localeCompare(a.created_at));
  let items = [
    ...contractItems(user, people, identity, decisions),
    ...arrivalFollowItems(user, people, visits, trialEvents, identity),
    ...leaveItems(user, people, requests, unreadGta),
    ...entretienItems(user, people, ep, civilToday(), { skills }),
    ...dossierItems(user, demandes, ged.documents || []),
    ...myFileItems(user, people, ged.documents || [], collectes, welcomes)
  ];
  // Modules sans aucune notification réelle : un exemple fictif, signalé comme tel, montre ce qui s'y afficherait.
  const realModules = new Set(items.map(i => i.module));
  const examples = (EXAMPLES[user.role] || EXAMPLES.COLLABORATEUR).filter(e => !realModules.has(e.module));
  items.push(...examples.map(e => ({ ...e, id: `exemple-${user.role}-${e.module}-${e.kind}`, fictif: true })));
  const fictif = items.some(i => i.fictif);
  // Priorité commune à l'Accueil (« Mes tâches ») : en retard, urgent, à faire ; les exemples fictifs passent après les éléments réels.
  const today = civilToday();
  items = items.map(item => item.kind === 'todo' ? withPriority(item, today) : item);
  items.sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'todo' ? -1 : 1) || Number(Boolean(a.fictif)) - Number(Boolean(b.fictif)) || (a.kind === 'todo' ? compareTasks(a, b) : 0));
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
