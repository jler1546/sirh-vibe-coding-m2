// ep-api.mjs — Routes HTTP du module Entretiens & performance (RH_ADMIN, MANAGER, COLLABORATEUR).
// Toutes les vues lisent la même source : entretiens-store.mjs.
import { archiveSignedInterview } from './entretiens-ged.mjs';
import {
  EpError, loadStore, detail, managerSave, managerFinalize, managerRelance, rhRelanceManager, managerRelances, lateFor, collaboratorSave, collaboratorApprove, updateObjective, addObjective,
  setPotential, createCampaign, changeCampaignStatus, managerReopen, eligiblePopulation, entretienPdf, objectifsAnnee, objectifsContexte, canReadPerson, teamOf, isLate,
  lastSignedAnnual, notificationsFor, markRead, canSeeAll, today, submissionProblems
} from './entretiens-store.mjs';

const fullName = p => p ? `${p.prenom || ''} ${p.nom || ''}`.trim() : '';
const json = async readBody => { try { return JSON.parse(await readBody()); } catch { throw new EpError(400, 'Données invalides.'); } };

function peopleMap(roster) {
  return Object.fromEntries((roster.collaborateurs || []).map(p => [p.id, {
    prenom: p.prenom, nom: p.nom, poste: p.intitule_poste || '', service: p.code_service || '',
    serviceLabel: roster.services?.[p.code_service] || p.code_service || '', contrat: p.type_contrat || '',
    sorti: p.statut_collaborateur === 'SORTI' || Boolean(p.date_sortie), manager: p.id_manager || '', classification: p.classification || p.niveau_classification || ''
  }]));
}

// ---------------------------------------------------------------- vues de lecture
/** Compétences par personne (rubrique Compétences, RH et manager) : compétences clés du profil
 * et notes du dernier entretien annuel signé (avec l'année), dans une forme commune aux deux vues. */
function competencePeople(data, roster, ids) {
  const byId = new Map((roster.collaborateurs || []).map(p => [p.id, p]));
  const fullNameOf = id => { const p = byId.get(id); return p ? `${p.prenom || ''} ${p.nom || ''}`.trim() : ''; };
  return ids.map(id => byId.get(id)).filter(p => p && p.statut_collaborateur !== 'SORTI' && !p.date_sortie).map(p => {
    const last = lastSignedAnnual(data, p.id);
    const notes = last ? Object.fromEntries(data.competences.filter(c => c.entretien_id === last.id && c.note).map(c => [c.competence, Number(c.note)])) : {};
    return {
      id: p.id, prenom: p.prenom, nom: p.nom, poste: p.intitule_poste || '', service: p.code_service || '', serviceLabel: roster.services?.[p.code_service] || p.code_service || '',
      manager: p.id_manager || '', managerName: fullNameOf(p.id_manager), classification: p.classification || p.niveau_classification || '',
      competences: String(p.competences_cles || '').split('|').map(s => s.trim()).filter(Boolean),
      notes, annee_notes: last?.annee || null, entretien_id: last?.id || null,
      ...(Object.keys(notes).length ? {} : noNoteReason(data, p))
    };
  });
}

/** Pourquoi un collaborateur n'a pas (encore) de notes de compétences : aucun entretien annuel signé. */
function noNoteReason(data, p) {
  const STATUT = { Brouillon: 'à préparer', 'En cours': 'en rédaction', Soumis: 'en attente de signature' };
  const annual = data.entretiens.filter(e => e.collaborateur_id === p.id && e.type === 'Annuel').sort((a, b) => b.annee - a.annee)[0];
  if (annual) return { raison_sans_note: `Entretien annuel ${annual.annee} ${STATUT[annual.statut] || 'non signé'}`, raison_type: 'pending', entretien_sans_note: annual.id };
  if (/stage/i.test(p.type_contrat || '')) return { raison_sans_note: 'Stagiaire : hors campagnes annuelles', raison_type: 'stage' };
  if (!p.id_manager) return { raison_sans_note: 'Pas de manager pour conduire l’entretien', raison_type: 'nomanager' };
  return { raison_sans_note: 'Aucun entretien annuel', raison_type: 'none' };
}

/** Motif d'un entretien en retard (campagne en cours, date prévue dépassée, non soumis) et éléments
 * qui empêchent encore la soumission par le manager. */
export function lateReason(data, e, people) {
  const evaluateur = people[e.evaluateur_id];
  const manquants = e.statut === 'Brouillon' ? [] : submissionProblems(data, e).map(p => p.replace(/^Section \d+ : /, '').replace(/\.$/, '')).map(p => p[0].toUpperCase() + p.slice(1));
  let motif;
  if (!evaluateur || evaluateur.sorti) motif = 'Évaluateur sorti ou absent du référentiel : entretien à réaffecter';
  else if (e.statut === 'Brouillon') motif = 'Entretien non démarré par le manager';
  else if (!e.date_entretien) motif = 'Formulaire commencé, entretien pas encore tenu (aucune date d’entretien saisie)';
  else if (manquants.length) motif = 'Entretien tenu, compte rendu incomplet';
  else motif = 'Compte rendu complet, en attente de soumission par le manager';
  return { motif, manquants };
}

function rhOverview(data, roster, user) {
  // Confidentialité : un RH ne voit jamais son propre potentiel (ni dans Potentiels, ni dans la 9-box, ni dans l'historique).
  const potentiels = data.potentiels.filter(p => String(p.collaborateur_id) !== String(user?.id));
  const people = peopleMap(roster);
  const latest = new Map();
  for (const e of data.entretiens) {
    if (e.type !== 'Annuel' || e.statut !== 'Signé') continue;
    const current = latest.get(e.collaborateur_id);
    if (!current || e.annee > current.annee) latest.set(e.collaborateur_id, e);
  }
  const latestIds = new Map([...latest.values()].map(e => [e.id, e]));
  const parCompetence = {}, parPersonne = {};
  for (const c of data.competences) {
    const e = latestIds.get(c.entretien_id);
    if (!e || !c.note) continue;
    (parCompetence[c.competence] ||= { total: 0, nb: 0 }); parCompetence[c.competence].total += c.note; parCompetence[c.competence].nb++;
    (parPersonne[e.collaborateur_id] ||= { total: 0, nb: 0, annee: e.annee }); parPersonne[e.collaborateur_id].total += c.note; parPersonne[e.collaborateur_id].nb++;
  }
  const average = map => Object.fromEntries(Object.entries(map).map(([k, v]) => [k, { moyenne: Math.round(10 * v.total / v.nb) / 10, nb: v.nb, ...(v.annee ? { annee: v.annee } : {}) }]));
  return {
    today: today(),
    campagnes: data.campagnes,
    entretiens: data.entretiens.map(e => ({
      id: e.id, campagne_id: e.campagne_id, collaborateur_id: e.collaborateur_id, evaluateur_id: e.evaluateur_id, type: e.type, annee: e.annee,
      statut: e.statut, date_prevue: e.date_prevue, date_soumission: e.date_soumission || '', date_signature: e.date_signature, evaluation_globale: e.evaluation_globale,
      approuve: e.approuve_par_collaborateur, finalise: e.finalise_par_manager,
      ...(isLate(data, e) ? { retard: lateReason(data, e, people) } : {})
    })),
    objectifs: data.objectifs.map(o => ({ id: o.id, entretien_id: o.entretien_id, collaborateur_id: o.collaborateur_id || '', annee: o.annee || '', a_valider: Boolean(o.a_valider), libelle: o.libelle, indicateur: o.indicateur, echeance: o.echeance, poids: o.poids, statut_suivi: o.statut_suivi, commentaire_suivi: o.commentaire_suivi || '', date_derniere_maj: o.date_derniere_maj })),
    suivis: data.suivis.map(x => ({ objectif_id: x.objectif_id, ancien_statut: x.ancien_statut, nouveau_statut: x.nouveau_statut, commentaire: x.commentaire, auteur_role: x.auteur_role, date_maj: x.date_maj })),
    potentiels: Object.fromEntries(potentiels.map(p => [p.collaborateur_id, p.potentiel])),
    potentielsDetail: potentiels,
    relancesManagers: managerRelances(data),
    selfId: user?.id || '',
    echelle: data.echelle,
    people,
    services: roster.services || {},
    collaborateursHorsReferentiel: new Set(data.entretiens.map(e => e.collaborateur_id).filter(id => !people[id])).size,
    notesParCompetence: average(parCompetence),
    notesParPersonne: average(parPersonne),
    competencesPeople: competencePeople(data, roster, (roster.collaborateurs || []).map(p => p.id))
  };
}

/** Équipe d'un manager pour les pages Historique, 9-box et Compétences.
 * L'équipe suit l'organigramme (collaborateurs actifs rattachés au manager), pas l'évaluateur
 * du dernier entretien : un nouvel arrivant ou un collaborateur évalué par quelqu'un d'autre reste visible. */
function teamReviews(data, user, roster) {
  const reports = (roster.collaborateurs || []).filter(p => String(p.id_manager) === String(user.id)).map(p => p.id);
  const team = reports.length ? new Set(reports) : teamOf(data, user.id);
  const people = new Map((roster.collaborateurs || []).map(p => [p.id, p]));
  const scale = new Map(data.echelle.map(s => [s.libelle, s]));
  const potentials = new Map(data.potentiels.map(p => [p.collaborateur_id, p.potentiel]));
  const members = [...team].map(id => people.get(id)).filter(p => p && p.statut_collaborateur !== 'SORTI' && !p.date_sortie);
  return {
    team: members.map(p => {
      const reviews = data.entretiens.filter(e => e.collaborateur_id === p.id && e.type === 'Annuel' && e.statut === 'Signé')
        .sort((a, b) => b.annee - a.annee).slice(0, 3)
        .map(e => ({ id: e.id, date_entretien: e.date_entretien || e.date_prevue, annee: e.annee, type: e.type, evaluation_globale: e.evaluation_globale,
          note_globale: scale.get(e.evaluation_globale)?.valeur ?? null, evaluateur: fullName(people.get(e.evaluateur_id)), synthese: e.bilan_manager }));
      const last = reviews[0];
      const col = last ? scale.get(last.evaluation_globale)?.colonne_9box : null;
      const potentiel = potentials.get(p.id) ?? null;
      return {
        id: p.id, nom: p.nom, prenom: p.prenom, intitule_poste: p.intitule_poste, code_service: p.code_service, classification: p.classification || p.niveau_classification || '', competences_cles: p.competences_cles || '',
        potentiel, performance: last?.note_globale ?? null, evaluation_globale: last?.evaluation_globale || '', perfBucket: col ? col - 1 : null,
        box: potentiel && col ? { row: 3 - potentiel, col: col - 1 } : null, reviews,
        raison_non_positionne: !last ? 'Pas encore d’entretien annuel signé' : !col ? 'Évaluation globale non renseignée' : !potentiel ? 'Potentiel pas encore défini par les RH' : ''
      };
    }),
    services: Object.fromEntries(members.map(p => [p.code_service, roster.services?.[p.code_service] || p.code_service])),
    competencesPeople: competencePeople(data, roster, members.map(p => p.id))
  };
}

function managerBoard(data, user, roster) {
  const people = peopleMap(roster);
  const campaigns = new Map(data.campagnes.map(c => [c.id, c]));
  // Campagne clôturée : seuls les entretiens soumis restent à signer ; les autres ne sont plus réalisables.
  const entretiens = data.entretiens.filter(e => e.evaluateur_id === user.id && (campaigns.get(e.campagne_id)?.statut !== 'Clôturée' || e.statut === 'Soumis' || (e.rouvert_le && e.statut === 'En cours')))
    .map(e => ({
      id: e.id, campagne_id: e.campagne_id, campagne: campaigns.get(e.campagne_id)?.nom || '', type: e.type, annee: e.annee, statut: e.statut,
      date_prevue: e.date_prevue, collaborateur_id: e.collaborateur_id, collaborateur: people[e.collaborateur_id] || null,
      approuve: e.approuve_par_collaborateur, finalise: e.finalise_par_manager, retard: isLate(data, e),
      date_soumission: e.date_soumission || '', date_signature: e.date_signature || '', evaluation_globale: e.evaluation_globale || ''
    }));
  return {
    today: today(),
    campagnes: [...new Set(entretiens.map(e => e.campagne_id))].map(id => campaigns.get(id)),
    entretiens,
    // Notifications liées au rôle d'évaluateur uniquement (pas celles reçues en tant que collaborateur).
    notifications: notificationsFor(data, user.id).filter(n => !n.lu_at && ['relance_campagne', 'finalisation_attendue', 'relance_rh'].includes(n.type)).slice(0, 20)
  };
}

/** Objectifs de l'année de l'équipe, regroupés par collaborateur. L'équipe suit l'organigramme (comme la 9-box),
 * et les collaborateurs sans objectifs restent listés avec la raison. */
function teamObjectives(data, user, roster) {
  const people = peopleMap(roster);
  const reports = (roster.collaborateurs || []).filter(p => String(p.id_manager) === String(user.id)).map(p => p.id);
  const ids = reports.length ? reports : [...teamOf(data, user.id)];
  const year = Number(today().slice(0, 4));
  return ids.filter(id => people[id] && !people[id].sorti).map(id => {
    const y = objectifsAnnee(data, id, year);
    const annuels = data.entretiens.filter(e => e.collaborateur_id === id && e.type === 'Annuel');
    const raison = y.objectifs.length ? '' : !annuels.length ? 'Aucun entretien annuel' : annuels.some(e => e.annee === year - 1) ? `Entretien annuel ${year - 1} pas encore signé` : `Pas d’entretien annuel ${year - 1}`;
    return { collaborateur_id: id, collaborateur: people[id], entretien_id: y.entretien_id, raison, objectifs: y.objectifs.map(o => ({ ...o, collaborateur_id: id })) };
  });
}

function collaboratorDashboard(data, user, roster) {
  const mine = data.entretiens.filter(e => e.collaborateur_id === user.id && e.statut !== 'Brouillon');
  const campaigns = new Map(data.campagnes.map(c => [c.id, c]));
  const people = peopleMap(roster), me = people[user.id];
  const start = e => campaigns.get(e.campagne_id)?.date_debut || `${e.annee}-01-01`;
  const current = mine.filter(e => e.statut !== 'Signé' && (campaigns.get(e.campagne_id)?.statut !== 'Clôturée' || e.statut === 'Soumis' || e.rouvert_le))
    .sort((a, b) => start(b).localeCompare(start(a)))[0] || null;
  // Entretien à venir : brouillon d'une campagne non clôturée (le collaborateur peut déjà le préparer).
  const upcoming = data.entretiens.filter(e => e.collaborateur_id === user.id && e.statut === 'Brouillon' && campaigns.get(e.campagne_id)?.statut !== 'Clôturée')
    .sort((a, b) => (a.date_prevue || '9999').localeCompare(b.date_prevue || '9999'))[0];
  const signedAnnual = data.entretiens.filter(e => e.collaborateur_id === user.id && e.type === 'Annuel' && e.statut === 'Signé').sort((a, b) => b.annee - a.annee);
  const [last, previous] = signedAnnual;
  const notesOf = e => e ? Object.fromEntries(data.competences.filter(c => c.entretien_id === e.id).map(c => [c.competence, c.note])) : {};
  const prevNotes = notesOf(previous), pointNotes = current && current.type !== 'Annuel' ? notesOf(current) : {};
  const lastCompetences = last ? data.competences.filter(c => c.entretien_id === last.id).sort((a, b) => a.ordre - b.ordre) : [];
  const currentComps = current ? data.competences.filter(c => c.entretien_id === current.id) : [];
  return {
    today: today(),
    profil: { prenom: me?.prenom || '', poste: me?.poste || '', service: me?.serviceLabel || '', manager: fullName(people[me?.manager]) },
    current: current && { ...current, campagne: campaigns.get(current.campagne_id)?.nom || '', manager: fullName(people[current.evaluateur_id]),
      commentaires: { faits: currentComps.filter(c => c.commentaire_collaborateur).length, total: currentComps.length } },
    upcoming: upcoming && { id: upcoming.id, campagne: campaigns.get(upcoming.campagne_id)?.nom || '', date_prevue: upcoming.date_prevue, manager: fullName(people[upcoming.evaluateur_id]),
      prepare: Boolean(upcoming.bilan_collaborateur || upcoming.souhaits_evolution) },
    historique: mine.sort((a, b) => start(b).localeCompare(start(a)))
      .map(e => ({ id: e.id, type: e.type, annee: e.annee, statut: e.statut, approuve: Boolean(e.approuve_par_collaborateur), campagne: campaigns.get(e.campagne_id)?.nom || '',
        campagne_close: campaigns.get(e.campagne_id)?.statut === 'Clôturée', evaluation_globale: e.evaluation_globale, date_signature: e.date_signature })),
    competences: lastCompetences.map(c => ({ competence: c.competence, note: c.note, note_precedente: prevNotes[c.competence] ?? null, note_point: pointNotes[c.competence] ?? null })),
    competences_source: { annee: last?.annee || null, precedente: previous?.annee || null, point: current && current.type !== 'Annuel' ? `${current.type.toLowerCase()} ${current.annee}` : null },
    objectifs: objectifsAnnee(data, user.id),
    situation: current || upcoming ? null : situationOf(data, user, roster, mine),
    notifications: notificationsFor(data, user.id).filter(n => !n.lu_at)
  };
}

/** Pourquoi un collaborateur n'a aucun entretien en cours ni à venir : stage, pas de manager rattaché,
 * arrivée après le lancement d'une campagne en cours, ou population non visée. */
export function situationOf(data, user, roster, mine) {
  const me = (roster.collaborateurs || []).find(p => String(p.id) === String(user.id));
  if (!me) return null;
  const manager = fullName((roster.collaborateurs || []).find(p => String(p.id) === String(me.id_manager)));
  const base = { femme: String(me.sexe || '').toUpperCase() === 'FEMME', date_embauche: me.date_embauche || '', manager, aucun_entretien: !mine.length };
  if (/stage/i.test(me.type_contrat || '')) return { ...base, type: 'stage' };
  if (!me.id_manager) return { ...base, type: 'sans_manager' };
  const open = data.campagnes.filter(c => c.statut !== 'Clôturée' && !data.entretiens.some(e => e.campagne_id === c.id && e.collaborateur_id === user.id));
  const visee = c => eligiblePopulation(roster, { ...c, date_debut: '9999-12-31', population_valeurs: String(c.population_valeurs || '').split('|').filter(Boolean) })
    .some(p => String(p.id) === String(user.id));
  const after = open.filter(c => me.date_embauche && me.date_embauche > c.date_debut && visee(c)).sort((a, b) => b.date_debut.localeCompare(a.date_debut))[0];
  if (after) return { ...base, type: 'arrivee', campagne: after.nom, campagne_debut: after.date_debut };
  return { ...base, type: 'hors_campagne' };
}

// ---------------------------------------------------------------- routeur
const WRITE_FORBIDDEN_DEMO = 'Action indisponible dans cette démonstration (lecture seule). Utilisez « npm run dev » pour la démo modifiable.';

/**
 * Traite les routes du module. Renvoie true si la requête a été prise en charge.
 * ctx = { req, res, url, pathname, identity, sendJSON, readBody, headers }
 */
// Relance simulée en démo : vérifie les droits et l'état comme la vraie relance, sans écrire.
async function simulateRelance(pathname, user, roster, req, readBody) {
  if (!['/api/ep/manager/relance', '/api/ep/rh/relance'].includes(pathname)) return null;
  const payload = await json(() => readBody(req));
  const data = await loadStore();
  const at = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
  if (pathname === '/api/ep/manager/relance') {
    const result = detail(data, user, payload?.id, roster);
    if (!result.relance?.possible) throw new EpError(409, 'Le collaborateur n’a plus de signature en attente.');
    return { ...result, relance: { ...result.relance, derniere: at }, simulated: true };
  }
  if (!canSeeAll(user)) throw new EpError(403, 'Action réservée au profil RH_ADMIN.');
  if (!lateFor(data, String(payload?.manager_id || '')).length) throw new EpError(409, 'Ce manager n’a aucun entretien en retard.');
  return { ok: true, manager_id: payload.manager_id, relance: at, simulated: true };
}

export async function handleEp({ req, res, pathname, url, identity, sendJSON, readBody, headers }) {
  const ours = pathname.startsWith('/api/ep/') || pathname.startsWith('/api/entretiens/') || pathname === '/api/rh/entretiens'
    || pathname === '/api/rh/entretiens/detail' || pathname === '/api/performance/team-reviews';
  if (!ours) return false;
  const user = identity.user, roster = identity.data;
  const write = req.method === 'POST';
  try {
    if (write) {
      if (identity.demo && !(identity.demoAdp && process.env.SYNAPSE_SANDBOX_MODE === '1')) {
        // Démo en lecture seule : la relance est simulée (mêmes contrôles, rien n'est enregistré ni envoyé),
        // pour que le bouton fonctionne aussi en démonstration. La page garde la relance pour la session.
        const simulated = await simulateRelance(pathname, user, roster, req, readBody);
        if (simulated) { sendJSON(res, 200, simulated); return true; }
        throw new EpError(403, WRITE_FORBIDDEN_DEMO);
      }
    }
    const data = await loadStore();
    const id = url.searchParams.get('id');
    const route = `${req.method} ${pathname}`;
    let result;
    switch (route) {
      // RH
      case 'GET /api/rh/entretiens':
      case 'GET /api/ep/rh/overview':
        if (!canSeeAll(user)) throw new EpError(403, 'Rubrique réservée au profil RH_ADMIN.');
        result = rhOverview(data, roster, user); break;
      case 'GET /api/ep/rh/population': {
        if (!canSeeAll(user)) throw new EpError(403, 'Rubrique réservée au profil RH_ADMIN.');
        const eligible = eligiblePopulation(roster, { date_debut: url.searchParams.get('debut') || today(), population_type: url.searchParams.get('population') || 'tous', population_valeurs: url.searchParams.getAll('valeur') });
        result = { entretiens: eligible.length, managers: new Set(eligible.map(p => p.id_manager)).size }; break;
      }
      case 'POST /api/ep/rh/campagne': result = await createCampaign(user, roster, await json(() => readBody(req))); break;
      case 'POST /api/ep/rh/campagne/statut': result = await changeCampaignStatus(user, await json(() => readBody(req))); break;
      case 'POST /api/ep/rh/potentiel': result = await setPotential(user, roster, await json(() => readBody(req))); break;
      // Détail et PDF (tous profils, selon leurs droits)
      case 'GET /api/rh/entretiens/detail':
      case 'GET /api/ep/entretien':
        result = detail(data, user, id, roster);
        if (data.notifications.some(n => n.destinataire_id === user.id && n.entretien_id === id && !n.lu_at) && !identity.proxyId) await markRead(user.id, id).catch(() => {});
        break;
      case 'GET /api/ep/pdf': {
        const { buffer, fileName } = entretienPdf(data, user, id, roster);
        res.writeHead(200, { ...headers, 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${fileName.replace(/[^\x20-\x7E]/g, '_').replace(/"/g, '')}"; filename*=UTF-8''${encodeURIComponent(fileName)}` });
        res.end(buffer);
        return true;
      }
      // Manager
      case 'GET /api/performance/team-reviews':
        if (user.role !== 'MANAGER' && user.role !== 'RH_ADMIN') throw new EpError(403, 'Accès réservé aux managers et aux RH.');
        result = teamReviews(data, user, roster); break;
      case 'GET /api/ep/manager/board': result = managerBoard(data, user, roster); break;
      case 'GET /api/ep/manager/objectifs': result = { annee: Number(today().slice(0, 4)), today: today(), membres: teamObjectives(data, user, roster) }; break;
      case 'POST /api/ep/objectif/ajouter': result = await addObjective(user, roster, await json(() => readBody(req))); break;
      case 'POST /api/ep/manager/save': result = await managerSave(user, roster, await json(() => readBody(req))); break;
      case 'POST /api/ep/manager/reopen': result = await managerReopen(user, roster, (await json(() => readBody(req)))?.id); break;
      case 'POST /api/ep/manager/relance': result = await managerRelance(user, roster, (await json(() => readBody(req)))?.id); break;
      case 'POST /api/ep/rh/relance': result = await rhRelanceManager(user, (await json(() => readBody(req)))?.manager_id); break;
      case 'POST /api/ep/manager/finalize': result = await managerFinalize(user, roster, (await json(() => readBody(req))).id); break;
      // Objectifs en cours d'année
      case 'GET /api/ep/objectifs': {
        const collaborateur = url.searchParams.get('collaborateur') || user.id;
        if (!canReadPerson(data, user, collaborateur)) throw new EpError(403, 'Objectifs non accessibles pour ce collaborateur.');
        result = objectifsAnnee(data, collaborateur);
        if (!result.objectifs.length) result = { ...result, ...objectifsContexte(data, collaborateur, result.annee) };
        break;
      }
      case 'POST /api/ep/objectif': result = await updateObjective(user, await json(() => readBody(req)), roster); break;
      // Collaborateur
      case 'GET /api/ep/collaborateur/dashboard':
      case 'GET /api/entretiens/list': result = collaboratorDashboard(data, user, roster); break;
      case 'GET /api/entretiens/detail': result = detail(data, user, id, roster); break;
      case 'POST /api/ep/collaborateur/save':
      case 'POST /api/entretiens/save': result = await collaboratorSave(user, roster, await json(() => readBody(req))); break;
      case 'POST /api/ep/collaborateur/approve':
      case 'POST /api/entretiens/sign': result = await collaboratorApprove(user, roster, (await json(() => readBody(req))).id); break;
      default: throw new EpError(404, 'Action introuvable.');
    }
    // Entretien signé : le compte rendu PDF est archivé dans la GED du salarié (Entretiens et évaluations).
    if (write && result?.entretien?.statut === 'Signé') {
      await archiveSignedInterview(roster, result.entretien.id).catch(error => console.error('Archivage GED de l’entretien impossible :', error.message));
    }
    sendJSON(res, 200, result);
  } catch (error) {
    if (!(error instanceof EpError)) throw error;
    sendJSON(res, error.status, { error: error.message });
  }
  return true;
}
