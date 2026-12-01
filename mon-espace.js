// Mon espace (maquettes L2-03 à L2-05, proposition principale) : identité valorisée,
// 4 accès rapides regroupant les actions existantes, informations en deux colonnes,
// documents filtrés. Mêmes champs et mêmes droits qu'auparavant.
import { buildPersonalSpace, formatSeniority } from './personal-space.js';
import { renderNavigation } from './navigation.js';
import { formatIndicator } from './adp-rules.js';
import { withPriority, compareTasks, standardDue, addDaysIso, earliest, PRIORITY_LABELS, PRIORITY_LABELS_EN } from './task-priority.js';
import { icon, fillIcons } from './ui-icons.js';
import { setupModal, toast as showToast, escapeHtml as escape, tr, formatPill } from './ui-kit.js';
import { avatarSvg, loadAvatar, openAvatarStudio } from './avatar.js';
import { mountBoard } from './board.js';
import { openRequestDialog, myRequestsWidget, teamLifeWidget, setupTeamLife, openCv, welcomeWidget } from './me-extras.js';
// Nom de fichier téléchargé sans accents : Chrome ignore un nom accentué et enregistre « download », sans extension.
const safeFileName=name=>String(name||'document').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[’'«»]/g,'-').replace(/[^\x20-\x7E]/g,'-');

fillIcons();
// Accueil en tuiles : Mon espace est monté dans la tuile « Moi » de l'Accueil (accueil-tuiles.js).
// Le contenu est le même ; l'Accueil choisit la rubrique affichée et lit les événements « mon-espace:* ».
const EMBEDDED = document.body?.dataset.embedMonEspace === '1';
const emit = (name, detail) => document.dispatchEvent(new CustomEvent(`mon-espace:${name}`, { detail }));
let CONNECTED_ID;
let collData = null;
const toast = text => showToast(text, { tone: 'info' });
let attestationRequests = [];
let board = null;
let skillProposals = { mine: [], toReview: [] };
let myOnboarding = null;
let myHistory = [];
const ATTESTATIONS = {
  'attestation-emploi': () => tr('Attestation d’emploi', 'Employment certificate'),
  'attestation-salaire': () => tr('Attestation de salaire', 'Salary certificate'),
};
const fmt = d => { if (!d || d === 'Non renseigné') return '—'; const dt = new Date(d); if (isNaN(dt)) return d; return dt.toLocaleDateString(globalThis.SynapseI18n?.locale || 'fr-FR'); };
const isEmpty = v => !v || v === 'Non renseigné' || v === 'Non renseignée';
const value = v => isEmpty(v) ? `<span class="value-empty">${tr('Non renseigné', 'Not provided')}</span>` : escape(v);
// Téléphones français affichés par paires (01 00 00 10 34), comme dans l'Annuaire.
const phone = v => { const d = String(v ?? '').replace(/\D/g, ''); return /^0\d{9}$/.test(d) ? escape(d.replace(/(\d{2})(?=\d)/g, '$1 ')) : value(v); };

async function init() {
  try {
    const collRes = await fetch('/api/core/context');
    if (collRes.status === 401) { window.location.replace('index.html'); return; }
    if (!collRes.ok) throw new Error('Données indisponibles');
    collData = await collRes.json();
    CONNECTED_ID = collData.connectedUserId;
    const connected = collData.collaborateurs.find(e => e.id === CONNECTED_ID);
    if (!connected) throw new Error('Utilisateur connecté introuvable');
    if (!EMBEDDED) renderNavigation('profile', connected.role, collData);

    const post = (url, body) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const [ssRes, collecteRes, demandeRes, attestationRes, skillsRes, onboardingRes, historyRes, twoFaRes] = await Promise.all([
      post('/api/ged/self-service', { empId: CONNECTED_ID, userId: CONNECTED_ID }),
      post('/api/ged/collecte-get', { empId: CONNECTED_ID, userId: CONNECTED_ID }),
      post('/api/ged/demandes-list', { userId: CONNECTED_ID }),
      post('/api/ged/attestations-list', {}).catch(() => null),
      post('/api/skills/list', {}).catch(() => null),
      post('/api/onboarding/get', {}).catch(() => null),
      fetch('/api/core/my-history', { cache: 'no-store' }).catch(() => null),
      fetch('/api/auth/2fa/status', { cache: 'no-store' }).catch(() => null),
    ]);
    const ssData = await ssRes.json();
    if (!ssRes.ok) throw new Error(ssData.error || 'Accès refusé');
    const collecteData = collecteRes.ok ? await collecteRes.json() : { collecte: null };
    const demandeData = demandeRes.ok ? await demandeRes.json() : { demandes: [] };
    attestationRequests = attestationRes?.ok ? (await attestationRes.json()).requests || [] : [];
    skillProposals = skillsRes?.ok ? await skillsRes.json() : { mine: [], toReview: [] };
    myOnboarding = onboardingRes?.ok ? (await onboardingRes.json()).onboarding : null;
    myHistory = historyRes?.ok ? (await historyRes.json()).entries || [] : [];
    const twoFaData = twoFaRes?.ok ? await twoFaRes.json() : { enabled: false, available: false };

    document.querySelector('#ss-loading').hidden = true;
    document.querySelector('#ss-content').hidden = false;
    renderContent(ssData.info, ssData.workplace, connected, collecteData.collecte, demandeData.demandes || [], twoFaData);
    emit('ready', { context: collData, info: ssData.info, connected, collecte: collecteData.collecte, history: myHistory, onboarding: myOnboarding, skills: skillProposals, attestations: attestationRequests, corrections: (demandeData.demandes || []).filter(d => d.status === 'pending').length, canEdit: collData.role === 'RH_ADMIN' && !collData.proxy && (!collData.demo || Boolean(collData.sandboxSource?.isolated)) });
  } catch {
    document.querySelector('#ss-loading').hidden = true;
    const error = document.querySelector('#ss-error');
    error.hidden = false;
    error.textContent = tr('Impossible de charger vos informations. Vérifiez que le serveur est lancé.', 'Unable to load your information. Check that the server is running.');
  }
}

const coordonneeFieldNames = {
  nom: 'Nom', prenom: 'Prénom', email: 'E-mail professionnel', date_naissance: 'Date de naissance',
  telephone_professionnel: 'Téléphone professionnel', email_personnel: 'E-mail personnel',
  telephone_personnel: 'Téléphone personnel', adresse_personnelle: 'Adresse personnelle',
  code_postal_personnel: 'Code postal', ville_personnelle: 'Ville', pays_personnel: 'Pays',
};

const card = (id, iconName, title, body, extra = '') => `<section class="card me-card" id="${id}"><header class="me-card-head"><span class="card-icon">${icon(iconName)}</span><h2>${title}</h2>${extra}</header>${body}</section>`;
const fields = (pairs, columns = 2) => `<dl class="me-fields cols-${columns}">${pairs.map(([label, html]) => `<div><dt>${escape(label)}</dt><dd>${html}</dd></div>`).join('')}</dl>`;

function renderContent(info, workplace, connected, collecte, demandes, twoFa) {
  const container = document.querySelector('#ss-content');
  const myDemande = demandes.find(d => d.empId === connected.id);
  const myStatus = myDemande?.status || myDemande?.statut;
  const pendingMine = myStatus === 'pending';
  const personal = buildPersonalSpace(collData);
  const canEdit = collData.role === 'RH_ADMIN' && (!collData.demo || Boolean(collData.sandboxSource?.isolated));
  const sandboxWritable = Boolean(collData.demo && collData.sandboxSource?.isolated);
  const canRequest = ['COLLABORATEUR', 'MANAGER'].includes(collData.role) && (!collData.demo || sandboxWritable);
  const readOnly = !canEdit && !canRequest;
  const pendingRequests = demandes.filter(d => d.status === 'pending');
  // Le libellé suit le droit réel : seul le service RH modifie ; les autres demandent une correction.
  const editLabel = canEdit
    ? { card: tr('Modifier', 'Edit'), quick: tr('Mettre à jour mes coordonnées', 'Update my contact details') }
    : readOnly ? { card: '', quick: '' }
      : { card: tr('Demander une mise à jour', 'Request an update'), quick: tr('Demander une mise à jour', 'Request an update') };
  const money = v => v == null ? `<span class="value-empty">${tr('Non renseigné', 'Not provided')}</span>` : escape(new Intl.NumberFormat(globalThis.SynapseI18n?.locale || 'fr-FR', { style: 'currency', currency: 'EUR' }).format(v));
  const hour = new Date().getHours();
  const greeting = hour < 18 ? tr('Bonjour', 'Hello') : tr('Bonsoir', 'Good evening');
  const seniority = formatSeniority(connected.date_embauche);
  const service = collData?.services?.[connected.code_service] || connected.code_service || '';
  const initials = `${(info.prenom || '')[0] || ''}${(info.nom || '')[0] || ''}`;
  const pills = [
    connected.type_contrat ? ['document', connected.type_contrat] : null,
    !personal.provider && connected.classification ? ['shield', connected.classification] : null,
    /\d/.test(seniority) ? ['star', tr(`${seniority} d’ancienneté`, `${seniority} of service`)] : null,
  ].filter(Boolean);

  const demandeBanner = myDemande ? `<p class="form-banner ${pendingMine ? 'is-info' : myStatus === 'approved' ? 'is-success' : 'is-error'}">${icon(pendingMine ? 'clock' : myStatus === 'approved' ? 'checkCircle' : 'alertCircle')}<span>${pendingMine
    ? tr(`Votre demande de correction du ${fmt(myDemande.submittedDate?.slice(0, 10))} est en attente de traitement par le service RH.`, `Your correction request of ${fmt(myDemande.submittedDate?.slice(0, 10))} is awaiting HR review.`)
    : myStatus === 'approved' ? tr('Votre dernière demande de correction a été approuvée.', 'Your last correction request was approved.') : tr('Votre dernière demande de correction a été refusée par le service RH.', 'Your last correction request was declined by HR.')}</span></p>` : '';

  const reviewQueue = canEdit ? card('ss-review-requests', 'bell', `${tr('Demandes de correction à traiter', 'Correction requests to review')} <span class="count-pill">${pendingRequests.length}</span>`,
    pendingRequests.length ? pendingRequests.map(d => `<article class="me-review">
        <h3 data-i18n-ignore>${escape(d.targetName || d.empId)} <small>· ${escape(d.empId)}</small></h3>
        <p class="field-help">${tr('Reçue le', 'Received on')} ${fmt(d.submittedDate?.slice(0, 10))}</p>
        <ul>${Object.entries(d.fields || {}).map(([key, val]) => `<li><strong>${escape(coordonneeFieldNames[key] || key)} :</strong> <span data-i18n-ignore>${escape(d.previousFields?.[key] || 'Non renseigné')} → ${escape(val)}</span></li>`).join('')}</ul>
        ${d.message ? `<p><strong>${tr('Précision', 'Note')} :</strong> <span data-i18n-ignore>${escape(d.message)}</span></p>` : ''}
        <div class="me-review-actions"><button type="button" class="button-primary" data-review-id="${escape(d.id)}" data-review-decision="approved">${tr('Approuver et mettre à jour', 'Approve and update')}</button><button type="button" class="button-secondary" data-review-id="${escape(d.id)}" data-review-decision="rejected">${tr('Refuser', 'Decline')}</button></div>
      </article>`).join('') : `<p class="field-help">${tr('Aucune demande en attente.', 'No pending request.')}</p>`) : '';

  // F1 : demandes d'attestation. Le salarié demande, le service RH génère le PDF dans ses documents.
  const attestationModeles = Object.keys(ATTESTATIONS).filter(modele => !(modele === 'attestation-salaire' && personal.provider));
  const myAttestations = attestationRequests.filter(item => item.empId === connected.id);
  const pendingAttestation = modele => myAttestations.some(item => item.modele === modele && item.status === 'pending');
  // En démo, la demande n'est possible que dans le bac à sable isolé (écritures autorisées côté serveur).
  const attestationBlocked = (collData.demo && !collData.sandboxSource?.isolated);
  const statusText = { pending: tr('en attente du service RH', 'awaiting HR'), approved: tr('disponible dans vos documents', 'available in your documents'), rejected: tr('refusée', 'declined') };
  const attestationStatus = myAttestations.length ? `<ul class="me-attestations" aria-label="${tr('Mes demandes d’attestation', 'My certificate requests')}">${myAttestations.slice(0, 4).map(item => `<li class="is-${escape(item.status)}">${icon(item.status === 'approved' ? 'checkCircle' : item.status === 'rejected' ? 'alertCircle' : 'clock')}<span><strong>${escape(ATTESTATIONS[item.modele]?.() || item.title)}</strong> · ${tr('demandée le', 'requested on')} ${fmt(item.submittedDate?.slice(0, 10))} · ${statusText[item.status] || ''}${item.status === 'rejected' && item.reviewMessage ? ` <span data-i18n-ignore>(${escape(item.reviewMessage)})</span>` : ''}</span></li>`).join('')}</ul>` : '';
  const pendingAttestationsRH = canEdit || (collData.role === 'RH_ADMIN' && collData.demo && collData.sandboxSource?.isolated) ? attestationRequests.filter(item => item.status === 'pending') : [];
  const attestationQueue = pendingAttestationsRH.length ? card('ss-review-attestations', 'document', `${tr('Attestations à générer', 'Certificates to generate')} <span class="count-pill">${pendingAttestationsRH.length}</span>`,
    pendingAttestationsRH.length ? pendingAttestationsRH.map(item => `<article class="me-review">
        <h3 data-i18n-ignore>${escape(item.targetName || item.empId)} <small>· ${escape(item.empId)}</small></h3>
        <p class="field-help">${escape(ATTESTATIONS[item.modele]?.() || item.title)} · ${tr('reçue le', 'received on')} ${fmt(item.submittedDate?.slice(0, 10))}</p>
        <div class="me-review-actions"><button type="button" class="button-primary" data-attestation-review="${escape(item.id)}" data-decision="approved">${tr('Générer et archiver', 'Generate and file')}</button><button type="button" class="button-secondary" data-attestation-review="${escape(item.id)}" data-decision="rejected">${tr('Refuser', 'Decline')}</button></div>
      </article>`).join('') : `<p class="field-help">${tr('Aucune attestation à générer.', 'No certificate to generate.')}</p>`) : '';
  // F2 · Mes compétences : proposer, suivre ; le manager direct valide celles de son équipe.
  const mySkills = String(connected.competences_cles || '').split('|').map(x => x.trim()).filter(Boolean);
  const pendingSkills = (skillProposals.mine || []).filter(item => item.status === 'pending');
  const lastRejected = (skillProposals.mine || []).find(item => item.status === 'rejected');
  const skillsCard = card('ss-skills', 'graduation', tr('Mes compétences', 'My skills'), `
    <div class="me-skill-list">${mySkills.length ? mySkills.map(skill => `<a class="me-skill" href="core-rh.html?view=collaborateurs&q=${encodeURIComponent(skill)}" title="${tr('Voir qui d’autre la maîtrise', 'See who else has it')}">${escape(skill)}</a>`).join('') : `<p class="field-help">${tr('Aucune compétence renseignée.', 'No skill yet.')}</p>`}</div>
    ${pendingSkills.length ? `<ul class="me-attestations">${pendingSkills.map(item => `<li class="is-pending">${icon('clock')}<span><strong data-i18n-ignore>${escape(item.skill)}</strong> · ${tr('en attente de validation par', 'awaiting approval by')} <span data-i18n-ignore>${escape(item.reviewerName)}</span></span></li>`).join('')}</ul>` : ''}
    ${lastRejected && !pendingSkills.length ? `<p class="field-help">${tr('Dernière proposition refusée', 'Last proposal declined')} : <span data-i18n-ignore>${escape(lastRejected.skill)} (${escape(lastRejected.reviewMessage || '')})</span></p>` : ''}
    ${attestationBlocked ? '' : `<form class="me-skill-form" id="skill-propose-form" novalidate><label class="visually-hidden" for="skill-input">${tr('Compétence à proposer', 'Skill to propose')}</label><input id="skill-input" maxlength="60" required placeholder="${tr('Ex. : Power BI, anglais courant…', 'e.g. Power BI, fluent English…')}"><button type="submit" class="button-secondary">${icon('plus')}<span class="button-label">${tr('Proposer', 'Propose')}</span></button></form><p class="field-help">${tr('Votre manager valide chaque proposition ; elle apparaît ensuite dans l’annuaire et dans vos entretiens.', 'Your manager approves each proposal; it then appears in the directory and in your reviews.')}</p>`}`);
  const skillQueue = (skillProposals.toReview || []).length ? card('ss-review-skills', 'graduation', `${tr('Compétences à valider', 'Skills to approve')} <span class="count-pill">${skillProposals.toReview.length}</span>`,
    skillProposals.toReview.map(item => `<article class="me-review">
        <h3 data-i18n-ignore>${escape(item.empName)} <small>· ${escape(item.skill)}</small></h3>
        <p class="field-help">${tr('Proposée le', 'Proposed on')} ${fmt(item.submittedDate?.slice(0, 10))}${item.comment ? ` · <span data-i18n-ignore>${escape(item.comment)}</span>` : ''}</p>
        <div class="me-review-actions"><button type="button" class="button-primary" data-skill-review="${escape(item.id)}" data-decision="approved">${tr('Valider', 'Approve')}</button><button type="button" class="button-secondary" data-skill-review="${escape(item.id)}" data-decision="rejected">${tr('Refuser', 'Decline')}</button></div>
      </article>`).join('')) : '';
  // F3 · Mon parcours d'arrivée (lecture : le manager coche les étapes).
  const onboardingCard = myOnboarding ? card('ss-onboarding', 'star', `${tr('Mon parcours d’arrivée', 'My onboarding')} <span class="count-pill">${myOnboarding.done} / ${myOnboarding.total}</span>`, `
    <div class="onboarding-progress" role="progressbar" aria-valuemin="0" aria-valuemax="${myOnboarding.total}" aria-valuenow="${myOnboarding.done}" aria-label="${tr('Étapes réalisées', 'Completed steps')}"><span style="width:${Math.round(100 * myOnboarding.done / myOnboarding.total)}%"></span></div>
    ${myOnboarding.finEssai ? `<p class="field-help">${tr('Fin de votre période d’essai le', 'Your probation ends on')} ${fmt(myOnboarding.finEssai)}</p>` : ''}
    <ul class="onboarding-steps">${myOnboarding.steps.map(step => `<li><label><input type="checkbox" disabled ${step.done ? 'checked' : ''}><span><strong>${escape(step.label)}</strong><small>${step.done && step.by ? `${tr('Fait par', 'Done by')} <span data-i18n-ignore>${escape(step.by)}</span>` : escape(step.hint)}</small></span></label></li>`).join('')}</ul>
    <p class="field-help">${tr('Votre manager coche les étapes au fur et à mesure.', 'Your manager ticks the steps as you go.')}</p>`) : '';
  // F5 · Historique de mon dossier : qui a modifié quoi.
  const historyItem = entry => `<li><span class="me-history-date">${fmt(String(entry.at).slice(0, 10))}</span><span><strong>${escape(entry.label)}</strong><small>${tr('par', 'by')} <span data-i18n-ignore>${escape(entry.actorName)}</span>${entry.actorRole && !entry.self ? ` (${escape(entry.actorRole)})` : ''}</small>${(entry.changes || []).slice(0, 3).map(change => `<small class="me-history-change" data-i18n-ignore>${escape(change.label)} : ${escape(String(change.before ?? '—').replaceAll('|', ', '))} → ${escape(String(change.after ?? '—').replaceAll('|', ', '))}</small>`).join('')}</span></li>`;
  const historyCard = card('ss-history', 'clock', tr('Historique de mon dossier', 'My file history'), myHistory.length
    ? `<ol class="me-history">${myHistory.slice(0, 5).map(historyItem).join('')}</ol>${myHistory.length > 5 ? `<details class="me-history-more"><summary>${tr('Voir tout l’historique', 'See full history')} (${myHistory.length})</summary><ol class="me-history">${myHistory.slice(5).map(historyItem).join('')}</ol></details>` : ''}`
    : `<p class="field-help">${tr('Aucune modification enregistrée sur votre dossier.', 'No change recorded on your file.')}</p>`);
  const myDataCard = card('ss-my-data', 'shield', tr('Mes données personnelles', 'My personal data'), `<p class="me-text">${tr('Téléchargez en PDF tout ce que Synapse 360 conserve sur vous : dossier, documents et demandes (droit d’accès, RGPD).', 'Download as PDF everything Synapse 360 keeps about you: file, documents and requests (GDPR right of access).')}</p><button type="button" class="button-secondary" data-my-data>${icon('download')}<span class="button-label">${tr('Télécharger mes données', 'Download my data')}</span></button>`);

  const securityCard = (collData.proxy || collData.demo) ? '' : card('ss-security', 'shield', tr('Sécurité de mon compte', 'My account security'), `
    <label class="check-row" for="two-factor-toggle">
      <input type="checkbox" id="two-factor-toggle" ${twoFa?.enabled ? 'checked' : ''} ${twoFa?.available ? '' : 'disabled'}>
      <span>${tr('Activer la double authentification par code e-mail unique', 'Enable email one-time code two-factor authentication')}</span>
    </label>
    <p class="field-help">${tr('À chaque connexion avec votre mot de passe, un code à usage unique vous sera envoyé par e-mail. Vous pouvez aussi vous connecter uniquement par code via l’onglet « Code par e-mail ».', 'Each time you sign in with your password, a one-time code will be emailed to you. You can also sign in with just a code via the “Email code” tab.')}</p>
  `);

  const gtaBlocked = false;
  const myAvatar = loadAvatar(connected.id);
  const contactCard = card('ss-info', 'user', tr('Coordonnées', 'Contact details'), `
          ${demandeBanner}
          ${fields([
            [tr('E-mail professionnel', 'Work email'), value(info.email)],
            [tr('Téléphone professionnel', 'Work phone'), phone(info.telephone_professionnel)],
            [tr('E-mail personnel', 'Personal email'), value(info.email_personnel)],
            [tr('Téléphone personnel', 'Personal phone'), phone(info.telephone_personnel)],
            [tr('Adresse personnelle', 'Home address'), value(info.adresse_personnelle)],
            [tr('Code postal', 'Postcode'), value(info.code_postal_personnel)],
            [tr('Ville', 'City'), value(info.ville_personnelle)],
            [tr('Pays', 'Country'), value(info.pays_personnel)],
          ])}
          <p class="me-privacy-note">${icon('lock')}${tr('Visibles uniquement par vous et le service RH.', 'Visible only to you and HR.')}</p>`, editLabel.card ? `<button type="button" class="button-tertiary me-card-action" data-edit-contact>${icon(canEdit ? 'edit' : 'mail')}<span>${editLabel.card}</span></button>` : '');
  const organizationCard = card('ss-organization', 'hierarchy', tr('Ma place dans l’organisation', 'My place in the organisation'), `${fields([
          [tr('Entité juridique', 'Legal entity'), value(personal.legalEntity)],
          [tr('Direction de rattachement', 'Division'), value(personal.direction)],
          [tr('Service', 'Department'), value(personal.department)],
          [tr('Équipe / responsable direct', 'Team / direct manager'), value(personal.team)],
        ], 1)}<a class="link-button" href="core-rh.html?view=organigramme&mine=1">${tr('Voir mon équipe dans l’organigramme', 'See my team in the org chart')}${icon('arrowRight')}</a>`);
  const reportingCard = card('ss-reporting', 'users', tr('Ma ligne hiérarchique', 'My reporting line'), `<ol class="me-chain">${personal.chain.map(person => `<li class="${person.id === connected.id ? 'is-current' : ''}"><span class="person-avatar ${person.id === connected.id ? 'is-clay' : ''}" aria-hidden="true">${avatarSvg(person.id === connected.id ? myAvatar : loadAvatar(person.id), { size: 36 })}</span><span><span class="me-chain-name"><strong data-i18n-ignore>${escape([person.prenom, person.nom].filter(Boolean).join(' '))}</strong>${person.id === connected.id ? `<span class="you-pill">${tr('Vous', 'You')}</span>` : ''}</span><small>${escape(person.intitule_poste || '')}</small></span></li>`).join('')}</ol>`);
  const workplaceCard = card('ss-workplace', 'map', tr('Lieu de travail', 'Workplace'), fields([
          [tr('Établissement', 'Site'), value(workplace?.libelle_etablissement)],
          [tr('Code établissement', 'Site code'), value(workplace?.code_etablissement)],
          [tr('Adresse professionnelle', 'Work address'), value(workplace?.adresse_professionnelle)],
          [tr('Code postal', 'Postcode'), value(workplace?.code_postal_professionnel)],
          [tr('Ville', 'City'), value(workplace?.ville_professionnelle)],
          [tr('Pays', 'Country'), value(workplace?.pays_professionnel)],
        ], 3));
  const contractCard = card('ss-contract', 'clipboard', tr('Mon contrat', 'My contract'), fields([
          [tr('Matricule', 'Employee ID'), escape(connected.id)],
          [tr('Poste', 'Position'), value(connected.intitule_poste)],
          [tr('Type de contrat', 'Contract type'), value(connected.type_contrat)],
          [tr('Date d’entrée', 'Start date'), isEmpty(connected.date_embauche) ? value('') : escape(fmt(connected.date_embauche))],
          [tr('Ancienneté', 'Length of service'), escape(seniority)],
          [tr('Date de fin', 'End date'), connected.date_fin_contrat ? escape(fmt(connected.date_fin_contrat)) : escape(tr('Sans échéance', 'Open-ended'))],
          [tr('Temps de travail', 'Working time'), connected.taux_temps_travail != null ? escape(formatIndicator(connected.taux_temps_travail * 100, '%')) : value('')],
          [tr('Classification', 'Grade'), personal.provider ? escape(tr('Non applicable', 'Not applicable')) : connected.type_contrat === 'Stage' ? escape(tr('Sans objet (stage)', 'Not applicable (internship)')) : value(connected.classification)],
          [personal.provider ? tr('Honoraires mensuels', 'Monthly fees') : tr('Salaire brut mensuel', 'Gross monthly salary'), money(personal.provider ? connected.honoraires_mensuels : connected.salaire_brut_mensuel)],
        ], 3));
  const performanceCard = card('ss-performance', 'clipboard', tr('Mes entretiens et performances', 'My reviews and performance'), `<p class="me-text">${tr('Vos entretiens, objectifs et évaluations.', 'Your reviews, goals and assessments.')}</p><a class="button-secondary button-block" href="entretiens.html"><span class="button-label">${tr('Ouvrir', 'Open')}</span>${icon('arrowRight')}</a>`);

  container.innerHTML = `
    <section class="me-identity" id="ss-greeting">
      <svg class="home-orbit" viewBox="0 0 48 48" aria-hidden="true" focusable="false"><path d="M 38.77 21.40 A 15 15 0 1 1 26.60 9.23" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round"/><circle class="home-orbit-dot" cx="34.61" cy="13.39" r="4.5"/></svg>
      <span class="me-avatar-wrap"><span class="me-avatar">${info.hasPhoto ? `<img class="ss-photo" alt="">` : ''}<span class="me-avatar-art">${avatarSvg(myAvatar, { size: 88, title: tr('Mon avatar', 'My avatar') })}</span></span><button type="button" class="me-avatar-edit" data-avatar-studio aria-label="${tr('Personnaliser mon avatar', 'Customise my avatar')}" title="${tr('Personnaliser mon avatar', 'Customise my avatar')}">${icon('edit')}</button></span>
      <div class="me-identity-text">
        <h2 class="me-greeting">${greeting}, ${escape(info.prenom)}</h2>
        <p>${escape([connected.intitule_poste, service].filter(Boolean).join(' · '))}</p>
        <ul class="me-pills">${pills.map(([name, text]) => `<li>${icon(name)}${escape(text)}</li>`).join('')}</ul>
      </div>
      <div class="me-identity-actions"><button type="button" class="button-primary" data-request-open>${icon('plus')}<span class="button-label">${tr('Faire une demande RH', 'Make an HR request')}</span></button><button type="button" class="button-secondary" data-cv>${icon('user')}<span class="button-label">${tr('Mon CV', 'My CV')}</span></button></div>
    </section>
    ${newcomerBanner(connected, collData, collecte)}
    <section class="me-fiche" aria-labelledby="me-fiche-title">
      <header class="me-section-head"><h2 id="me-fiche-title">${tr('Ma fiche', 'My file')}</h2></header>
      <div class="me-fiche-grid">
        ${contactCard}
        ${organizationCard}
        ${workplaceCard}
        ${reportingCard}
        <div class="me-fiche-wide">${contractCard}</div>
      </div>
    </section>
    <section class="me-board" id="ss-dashboard" aria-busy="true"></section>
    ${card('ss-docs', 'document', tr('Documents', 'Documents'), `
      <div class="chip-group" role="group" aria-label="${tr('Catégories de documents', 'Document categories')}"><button type="button" class="chip" data-doc-filter="all" aria-pressed="true">${tr('Tous', 'All')}</button><button type="button" class="chip" data-doc-filter="pay" aria-pressed="false">${tr('Bulletins de paie', 'Payslips')}</button><button type="button" class="chip" data-doc-filter="contract" aria-pressed="false">${tr('Contrats et attestations', 'Contracts and certificates')}</button><button type="button" class="chip" data-doc-filter="career" aria-pressed="false">${tr('Entretiens et formation', 'Reviews and training')}</button><button type="button" class="chip" data-doc-filter="social" aria-pressed="false">${tr('Mutuelle et avantages', 'Benefits')}</button><button type="button" class="chip" data-doc-filter="embauche" aria-pressed="false">${tr('Pièces d’embauche', 'Onboarding documents')}</button></div>
      ${attestationStatus}
      <div id="ss-collecte-status"></div>
      <div id="ss-docs-list" class="me-docs"><p class="field-help">${tr('Chargement des documents…', 'Loading documents…')}</p></div>`)}
    ${contactDialog(info, canEdit, canRequest, readOnly, pendingMine)}
  `;
  const attestationChoices = attestationModeles.map(modele => ({ modele, label: tr(`Attestation : ${ATTESTATIONS[modele]().replace(/^Attestation d[e’'] ?/i, '')}`, ATTESTATIONS[modele]()), pending: pendingAttestation(modele), disabled: canEdit || attestationBlocked || pendingAttestation(modele) }));
  const optionalStr = html => html || '';
  board = mountBoard(container.querySelector('#ss-dashboard'), {
    key: `synapse-board-me-${collData.demo ? 'demo' : 'accounts'}-${connected.id}`,
    title: tr('Mon tableau de bord', 'My dashboard'),
    items: [
      { id: 'todo', title: tr('Mes actions à traiter', 'My actions to handle'), size: 'm', essential: true, html: `<section class="card me-card me-todo" id="me-w-todo"><p class="field-help">${tr('Chargement de vos actions…', 'Loading your actions…')}</p></section>` },
      // Files de traitement (bloc moyen) juste après « Mes actions » : la colonne large se remplit d'abord, sans trou dans la grille.
      { id: 'hr-queue', title: tr('Demandes RH à traiter', 'HR requests to handle'), size: 'm', html: '<div id="me-w-hr-queue"></div>' },
      { id: 'corrections', title: tr('Demandes de correction', 'Correction requests'), size: 'm', html: optionalStr(reviewQueue) },
      { id: 'attestations', title: tr('Attestations à générer', 'Certificates to generate'), size: 'm', html: optionalStr(attestationQueue) },
      { id: 'skills-review', title: tr('Compétences à valider', 'Skills to approve'), size: 'm', html: optionalStr(skillQueue) },
      { id: 'leave', title: tr('Mes congés', 'My leave'), size: 's', html: '<div id="me-w-leave"></div>' },
      { id: 'goals', title: tr('Mes objectifs', 'My goals'), size: 's', html: '<div id="me-w-goals"></div>' },
      { id: 'welcome', title: tr('Mes mots de bienvenue', 'My welcome messages'), size: 's', html: '<div id="me-w-welcome"></div>' },
      { id: 'team', title: tr('Vie d’équipe', 'Team life'), size: 's', html: teamLifeWidget(collData) },
      { id: 'requests', title: tr('Mes demandes RH', 'My HR requests'), size: 's', html: '<div id="me-w-requests"></div>' },
      { id: 'onboarding', title: tr('Mon parcours d’arrivée', 'My onboarding'), size: 's', html: optionalStr(onboardingCard) },
      { id: 'skills', title: tr('Mes compétences', 'My skills'), size: 's', html: skillsCard },
      // Lot 4 : doublon du raccourci « Accéder à mes entretiens » ; proposé dans « Personnaliser ».
      { id: 'performance', title: tr('Mes entretiens', 'My reviews'), size: 's', html: performanceCard, optional: true },
      // Historique et « Mes données » (droit d'accès RGPD) visibles par défaut : promesses à tenir sans passer par « Personnaliser ».
      { id: 'history', title: tr('Historique de mon dossier', 'My file history'), size: 's', html: historyCard },
      { id: 'data', title: tr('Mes données personnelles', 'My personal data'), size: 's', html: optionalStr(myDataCard) },
      { id: 'security', title: tr('Sécurité de mon compte', 'My account security'), size: 's', html: optionalStr(securityCard) },
    ],
  });
  welcomeWidget().then(html => { const el = container.querySelector('#me-w-welcome'); if (el && html) { el.innerHTML = html; fillIcons(el); board?.relayout(); } });
  const jumpToDocuments = () => document.querySelector('#ss-docs')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  const refreshRequests = async () => {
    const { mineCard, queueCard, mine: mineItems, queue: queueItems } = await myRequestsWidget();
    const mine = container.querySelector('#me-w-requests'); if (mine) mine.innerHTML = mineCard;
    const queue = container.querySelector('#me-w-hr-queue'); if (queue) queue.innerHTML = queueCard;
    fillIcons(container); board?.relayout();
    emit('requests', { mineCard, mine: mineItems, queue: queueItems });
  };
  const showCv = () => openCv({ info, connected, service, direction: personal.direction, seniority: /\d/.test(seniority) ? seniority : '', avatarHtml: avatarSvg(loadAvatar(connected.id), { size: 96 }), skills: mySkills });
  const openRequest = () => openRequestDialog({ gtaBlocked, canRequestContact: canRequest || canEdit, openContact: () => container.querySelector('[data-edit-contact]')?.click(), attestations: attestationChoices, requestAttestation: modele => { const proxyButton = document.createElement('button'); proxyButton.dataset.attestation = modele; requestAttestation(proxyButton); }, onSubmitted: refreshRequests });
  container.querySelector('[data-request-open]')?.addEventListener('click', openRequest);
  container.querySelector('[data-cv]')?.addEventListener('click', showCv);
  // Liens de l'Accueil : ouvrir directement la demande RH, le CV ou une rubrique de Mon espace (#ss-docs, #ss-info…).
  const hash = EMBEDDED ? '' : location.hash;
  if (hash === '#demande') setTimeout(openRequest, 300);
  else if (hash === '#cv') setTimeout(showCv, 300);
  else if (hash === '#ss-docs') setTimeout(jumpToDocuments, 600);
  else if (/^#[\w-]+$/.test(hash)) setTimeout(() => document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }), 600);
  container.querySelector('[data-avatar-studio]')?.addEventListener('click', () => openAvatarStudio({ id: connected.id, name: `${info.prenom} ${info.nom}`, escape, onSave: config => {
    document.querySelectorAll('.me-avatar-art').forEach(el => { el.innerHTML = avatarSvg(config, { size: 88, title: tr('Mon avatar', 'My avatar') }); });
    document.querySelectorAll('.me-chain .is-current .person-avatar, .account-avatar-art').forEach(el => { el.innerHTML = avatarSvg(config, { size: el.classList.contains('account-avatar-art') ? 40 : 36 }); });
    showToast(tr('Votre avatar est enregistré.', 'Your avatar is saved.'), { tone: 'success' });
  } }));
  setupTeamLife(container);
  container.addEventListener('click', async event => {
    const button = event.target.closest('[data-hr-review]');
    if (!button) return;
    button.disabled = true;
    const res = await fetch('/api/ged/hr-request-review', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: button.dataset.hrReview, decision: button.dataset.decision }) }).catch(() => null);
    if (res?.ok) { showToast(tr('Demande mise à jour.', 'Request updated.'), { tone: 'success' }); refreshRequests(); } else { button.disabled = false; toast(tr('Action impossible pour le moment.', 'Action unavailable right now.')); }
  });
  refreshRequests();
  fillIcons(container);
  if (info.hasPhoto) loadPhoto(connected.id);
  const dialog = setupModal(document.querySelector('#contact-dialog'));
  container.querySelectorAll('[data-edit-contact]').forEach(button => button.addEventListener('click', () => dialog.openModal(button)));
  document.querySelector('#ss-demande-form')?.addEventListener('submit', e => submitDemande(e, connected, canEdit, info));
  document.querySelectorAll('[data-review-id]').forEach(button => button.addEventListener('click', () => reviewDemande(button)));
  container.querySelectorAll('[data-attestation]').forEach(button => button.addEventListener('click', () => requestAttestation(button)));
  container.querySelectorAll('[data-attestation-review]').forEach(button => button.addEventListener('click', () => reviewAttestation(button)));
  container.querySelector('[data-my-data]')?.addEventListener('click', event => downloadMyData(event.currentTarget));
  container.querySelector('#skill-propose-form')?.addEventListener('submit', proposeSkill);
  // Lien direct vers une carte (ex. depuis la recherche universelle : mon-espace.html#ss-skills).
  if (location.hash && !EMBEDDED) requestAnimationFrame(() => document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView({ block: 'start' }));
  loadDashboard(connected, { canEdit, pendingCorrections: canEdit ? pendingRequests.length : 0, attestationsToGenerate: pendingAttestationsRH.length });
  container.querySelectorAll('[data-skill-review]').forEach(button => button.addEventListener('click', () => reviewSkill(button)));
  document.querySelectorAll('[data-doc-jump]').forEach(btn => btn.addEventListener('click', () => {
    document.querySelector(`[data-doc-filter="${btn.dataset.docJump}"]`)?.click();
    document.querySelector('#ss-docs')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    closeQuickMenus();
  }));
  renderCollecte(collecte, connected);
  loadEmbaucheDocs(connected);
  fillNewcomerEvent();
  setupTwoFactorToggle(container);
}

function setupTwoFactorToggle(container) {
  const toggle = container.querySelector('#two-factor-toggle');
  if (!toggle || toggle.disabled) return;
  toggle.addEventListener('change', async () => {
    const enabled = toggle.checked;
    toggle.disabled = true;
    try {
      const res = await fetch('/api/auth/2fa/toggle', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ enabled }) });
      const data = await res.json();
      if (res.ok) showToast(enabled ? tr('Double authentification activée.', 'Two-factor authentication enabled.') : tr('Double authentification désactivée.', 'Two-factor authentication disabled.'), { tone: 'success' });
      else { toggle.checked = !enabled; showToast(data.error || tr('Impossible de modifier le paramètre.', 'Unable to change the setting.')); }
    } catch { toggle.checked = !enabled; showToast(tr('Connexion au serveur impossible.', 'Unable to reach the server.')); }
    finally { toggle.disabled = false; }
  });
}

function contactDialog(info, canEdit, canRequest, readOnly, pendingMine) {
  const frozen = readOnly || pendingMine;
  const disabled = frozen ? 'readonly tabindex="-1" aria-readonly="true"' : '';
  const input = (id, label, type, val, iconName, extra = '') => `<div class="field"><label for="${id}">${label}</label><div class="input-wrap">${iconName ? `<span>${icon(iconName)}</span>` : ''}<input id="${id}" type="${type}" value="${escape(isEmpty(val) ? '' : val)}" ${disabled} ${extra}></div></div>`;
  const note = readOnly
    ? tr('En démonstration, les coordonnées viennent du fichier collaborateurs partagé : elles ne sont pas modifiées ici.', 'In the demo, contact details come from the shared employee file: they are not changed here.')
    : pendingMine ? tr('Une demande de correction est déjà en attente de traitement par le service RH.', 'A correction request is already awaiting HR review.')
    : canRequest ? tr('Le service RH vérifiera les informations avant leur mise à jour.', 'HR will check the information before updating it.') : '';
  return `<dialog class="modal modal-wide" id="contact-dialog" aria-labelledby="contact-title">
    <form class="modal-box ${frozen ? 'is-frozen' : ''}" id="ss-demande-form" novalidate>
      <header class="modal-header"><span class="modal-icon">${icon('mail')}</span><div><h2 id="contact-title">${canEdit ? tr('Mettre à jour mes coordonnées', 'Update my contact details') : canRequest ? tr('Demander une mise à jour', 'Request an update') : tr('Mes coordonnées', 'My contact details')}</h2>${readOnly ? '' : `<p class="modal-subtitle">${canEdit ? tr('Vos modifications sont enregistrées directement.', 'Your changes are saved immediately.') : tr('Modifiez les champs à corriger : le service RH valide avant la mise à jour.', 'Change the fields to correct: HR approves before the update.')}</p>`}</div><button type="button" class="modal-close" data-close aria-label="${tr('Fermer', 'Close')}">${icon('close')}</button></header>
      <div class="modal-body">
        ${note ? `<p class="info-note">${icon('info')}<span>${note}</span></p>` : ''}
        <div class="me-form-grid">
          ${input('ss-nom', tr('Nom', 'Last name'), 'text', info.nom, 'user', 'required')}
          ${input('ss-prenom', tr('Prénom', 'First name'), 'text', info.prenom, 'user', 'required')}
          ${input('ss-email', tr('E-mail professionnel', 'Work email'), 'email', info.email, 'mail', 'required')}
          <input type="hidden" id="ss-naissance" value="${escape(isEmpty(info.date_naissance) ? '' : info.date_naissance)}">
          ${input('ss-tel-pro', tr('Téléphone professionnel', 'Work phone'), 'tel', info.telephone_professionnel, 'phone')}
          ${input('ss-email-perso', tr('E-mail personnel', 'Personal email'), 'email', info.email_personnel, 'mail')}
          ${input('ss-tel-perso', tr('Téléphone personnel', 'Personal phone'), 'tel', info.telephone_personnel, 'phone')}
          ${input('ss-adr', tr('Adresse personnelle', 'Home address'), 'text', info.adresse_personnelle, 'home')}
          ${input('ss-cp', tr('Code postal', 'Postcode'), 'text', info.code_postal_personnel, '')}
          ${input('ss-ville', tr('Ville', 'City'), 'text', info.ville_personnelle, '')}
          ${input('ss-pays', tr('Pays', 'Country'), 'text', info.pays_personnel, '')}
        </div>
        ${canRequest ? `<div class="field"><label for="ss-request-message">${tr('Précision (facultatif)', 'Note (optional)')}</label><textarea id="ss-request-message" maxlength="1000" rows="3" placeholder="${tr('Ajoutez un contexte utile au service RH', 'Add useful context for HR')}" ${disabled}></textarea></div>` : ''}
      </div>
      <footer class="modal-footer"><span></span><span class="modal-footer-actions"><button type="button" class="button-tertiary" data-close>${tr('Annuler', 'Cancel')}</button>${readOnly ? '' : `<button type="submit" class="button-primary" ${pendingMine ? 'disabled' : ''}>${icon('check')}<span class="button-label">${canEdit ? tr('Enregistrer les modifications', 'Save changes') : tr('Envoyer ma demande au RH', 'Send my request to HR')}</span></button>`}</span></footer>
    </form>
  </dialog>`;
}

const quickControls = [];
function closeQuickMenus() { quickControls.forEach(c => c.set(false)); }
function setupQuickMenus(root) {
  quickControls.length = 0;
  root.querySelectorAll('.me-quick-menu').forEach(menu => {
    const trigger = menu.querySelector('.me-quick-button'), panel = menu.querySelector('.me-quick-panel');
    const control = {
      set(open) {
        trigger.setAttribute('aria-expanded', String(open)); panel.hidden = !open; menu.classList.toggle('is-open', open);
        if (open) quickControls.forEach(other => other !== control && other.set(false));
      },
    };
    quickControls.push(control);
    trigger.addEventListener('click', () => control.set(panel.hidden));
    menu.addEventListener('keydown', event => {
      const items = [...panel.querySelectorAll('[role="menuitem"]:not([aria-disabled="true"])')];
      if (event.key === 'Escape' && !panel.hidden) { event.preventDefault(); control.set(false); trigger.focus(); }
      else if (['ArrowDown', 'ArrowUp'].includes(event.key)) {
        event.preventDefault(); if (panel.hidden) control.set(true);
        const index = items.indexOf(document.activeElement);
        items[(index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
      }
    });
    panel.querySelectorAll('[aria-disabled="true"]').forEach(link => link.addEventListener('click', event => event.preventDefault()));
  });
  document.addEventListener('click', event => { if (!event.target.closest('.me-quick-menu')) closeQuickMenus(); });
}

async function loadPhoto(empId) {
  try {
    const res = await fetch('/api/ged/photo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ empId, userId: CONNECTED_ID }) });
    if (res.ok) {
      const url = URL.createObjectURL(await res.blob());
      document.querySelectorAll('#ss-greeting img.ss-photo').forEach(img => { img.src = url; img.closest('.me-avatar')?.classList.add('has-photo'); });
    }
  } catch { /* pas de photo */ }
}

// Collecte d'embauche (lot 3, validé le 30/11) : le salarié dépose lui-même les pièces demandées,
// dans son dossier, tant que la collecte est ouverte ; le service RH vérifie chaque pièce.
const COLLECTE_FORMATS = '.pdf,.jpg,.jpeg,.png,.docx,.xlsx';
// Lot 4 · Accueil du nouvel arrivant (trois premiers mois) : où en est le parcours, ce qu'il reste
// à déposer, qui est son manager, et le prochain rendez-vous (événement d'intégration ou fin d'essai).
function newcomerBanner(connected, collData, collecte) {
  if (!myOnboarding) return '';
  const start = connected.date_embauche ? new Date(`${connected.date_embauche}T12:00:00`) : null;
  const day = start ? Math.floor((Date.now() - start.getTime()) / 86400000) + 1 : null;
  const longDate = iso => new Date(`${String(iso).slice(0, 10)}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
  const people = new Map([...(collData.annuaire || []), ...(collData.organigramme || [])].map(person => [person.id, person]));
  const managerId = connected.id_manager || people.get(connected.id)?.id_manager;
  const manager = managerId ? people.get(managerId) : null;
  const pieces = (collecte?.piecesDemandees || []).length;
  const percent = Math.round(100 * myOnboarding.done / Math.max(1, myOnboarding.total));
  return `<section class="me-newcomer" aria-labelledby="me-newcomer-title">
      <div class="me-newcomer-head"><span class="me-newcomer-icon" aria-hidden="true">${icon('sparkle')}</span><div><h2 id="me-newcomer-title">${tr(`Bienvenue chez Synapse, ${escape(connected.prenom || '')} !`, `Welcome to Synapse, ${escape(connected.prenom || '')}!`)}</h2>
        <p>${day ? tr(`Jour ${day} de votre arrivée`, `Day ${day} since you joined`) : ''}${myOnboarding.finEssai ? ` · ${tr('fin de période d’essai le', 'probation ends on')} ${escape(longDate(myOnboarding.finEssai))}` : ''}</p></div></div>
      <div class="me-newcomer-grid">
        <a class="me-newcomer-step" href="#ss-onboarding"><span>${icon('star')}${tr('Votre parcours d’arrivée', 'Your onboarding')}</span><strong>${myOnboarding.done} / ${myOnboarding.total} ${tr('étapes', 'steps')}</strong><i class="me-newcomer-bar" aria-hidden="true"><b style="width:${percent}%"></b></i></a>
        <a class="me-newcomer-step${pieces ? ' is-todo' : ''}" href="#ss-docs"><span>${icon('upload')}${tr('Vos pièces d’embauche', 'Your hiring documents')}</span><strong>${pieces ? tr(`${pieces} pièce${pieces > 1 ? 's' : ''} demandée${pieces > 1 ? 's' : ''}`, `${pieces} requested`) : tr('Rien à déposer', 'Nothing to upload')}</strong><small>${pieces ? tr('À déposer dans vos documents', 'Upload them in your documents') : tr('Le service RH vous préviendra', 'HR will let you know')}</small></a>
        ${manager ? `<a class="me-newcomer-step" href="core-rh.html?view=collaborateurs&amp;person=${encodeURIComponent(manager.id)}"><span>${icon('user')}${tr('Votre manager', 'Your manager')}</span><strong>${escape(`${manager.prenom || ''} ${manager.nom || ''}`.trim())}</strong><small>${escape(manager.intitule_poste || '')}</small></a>` : ''}
        <div class="me-newcomer-step" data-newcomer-event><span>${icon('calendar')}${tr('Prochain rendez-vous', 'Next event')}</span><strong>${myOnboarding.finEssai ? `${tr('Point de fin d’essai', 'End of probation review')}` : tr('À venir', 'Coming soon')}</strong><small>${myOnboarding.finEssai ? escape(longDate(myOnboarding.finEssai)) : ''}</small></div>
      </div>
    </section>`;
}
async function fillNewcomerEvent() {
  const holder = document.querySelector('[data-newcomer-event]');
  if (!holder) return;
  try {
    const res = await fetch('/api/directory/portal', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    if (!res.ok) return;
    const today = new Date().toISOString().slice(0, 10);
    const events = ((await res.json()).evenements || []).filter(event => event.date >= today);
    const next = events.find(event => event.type === 'INTEGRATION') || events[0];
    if (!next) return;
    const when = new Date(`${next.date}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
    holder.querySelector('strong').textContent = next.titre;
    const [h, m] = String(next.heure || '').split(':');
    const hour = h ? `${Number(h)}\u00a0h${m && m !== '00' ? `\u00a0${m}` : ''}` : '';
    holder.querySelector('small').textContent = [when, hour, next.lieu].filter(Boolean).join(' · ');
  } catch {}
}

// Collecte d'embauche : l'état de chaque pièce vient du serveur (collecte.pieces), y compris après
// rechargement. Le salarié ne voit que SES dépôts (nom, statut, motif d'un remplacement), jamais les pièces internes.
const COLLECTE_STATES = {
  a_verifier: ['is-warning', 'clock', () => tr('Déposée · en vérification', 'Uploaded · being checked')],
  accepte: ['is-success', 'checkCircle', () => tr('Acceptée', 'Accepted')],
  recue: ['is-info', 'checkCircle', () => tr('Reçue par le service RH', 'Received by HR')],
};
async function refreshCollecte(connected) {
  try {
    const res = await fetch('/api/ged/collecte-get', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ empId: connected.id, userId: connected.id }) });
    if (res.ok) return renderCollecte((await res.json()).collecte, connected);
  } catch {}
}
async function renderCollecte(collecte, connected) {
  const holder = document.querySelector('#ss-collecte-status');
  if (!holder) return;
  const requested = collecte?.piecesDemandees || [];
  if (!requested.length) { holder.innerHTML = ''; return; }
  const pieces = collecte.pieces || requested.map(category => ({ category, statut: 'manquante' }));
  const limitMb = collData?.uploadLimitMb || 10;
  const when = iso => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
  const reminder = (collecte.relances || []).at(-1);
  const done = pieces.filter(piece => COLLECTE_STATES[piece.statut]).length;
  const label = category => category.replace(/'/g, '’');
  holder.innerHTML = `<section class="me-collecte" aria-labelledby="me-collecte-title">
      <header><span class="card-icon">${icon('upload')}</span><div><h3 id="me-collecte-title">${tr('Pièces demandées par le service RH', 'Documents requested by HR')} <span class="count-pill" aria-label="${done} ${tr('sur', 'of')} ${pieces.length}">${done} / ${pieces.length}</span></h3>
        <small>${tr('Demande du', 'Requested on')} ${escape(when(collecte.openedDate))}${reminder ? ` · <strong>${tr('relance du', 'reminder on')} ${escape(when(reminder.at))}</strong>` : ''}</small></div></header>
      <ul class="me-collecte-list">${pieces.map(piece => {
        const known = COLLECTE_STATES[piece.statut];
        const action = piece.statut === 'a_remplacer' ? tr('Remplacer', 'Replace') : tr('Déposer', 'Upload');
        const state = known ? `<span class="status-pill ${known[0]}">${icon(known[1])}${known[2]()}</span>`
          : `<button type="button" class="button-secondary" data-collecte-upload="${escape(piece.category)}" data-label="${escape(action)}">${icon('upload')}<span>${action}</span></button>`;
        const file = piece.filename ? `<small>${formatPill(piece.filename)}${escape(piece.filename)}${piece.dateDepot ? ` · ${tr('déposé le', 'uploaded on')} ${escape(fmt(piece.dateDepot))}` : ''}</small>` : '';
        const motif = piece.statut === 'a_remplacer' ? `<small class="is-late">${icon('alertCircle')}${tr('Nouvelle version demandée', 'New version requested')}${piece.motif ? ` : ${escape(piece.motif)}` : ''}</small>` : '';
        return `<li${piece.statut === 'a_remplacer' ? ' class="is-replace"' : ''}><span class="me-collecte-name"><strong>${escape(label(piece.category))}</strong>${file}${motif}</span>${state}</li>`;
      }).join('')}</ul>
      <p class="field-help">${tr(`PDF, Word, Excel, JPG ou PNG · ${limitMb} Mo maximum. Le service RH vérifie chaque pièce avant de la classer.`, `PDF, Word, Excel, JPG or PNG · ${limitMb} MB max. HR checks each document.`)}</p>
      <input type="file" accept="${COLLECTE_FORMATS}" hidden data-collecte-file>
    </section>`;
  fillIcons(holder);
  const input = holder.querySelector('[data-collecte-file]');
  let category = '';
  holder.querySelectorAll('[data-collecte-upload]').forEach(button => button.addEventListener('click', () => { category = button.dataset.collecteUpload; input.value = ''; input.click(); }));
  input.addEventListener('change', () => {
    const file = input.files[0];
    if (!file || !category) return;
    if (file.size > limitMb * 1024 * 1024) { showToast(tr(`Le fichier dépasse ${limitMb} Mo.`, `The file is larger than ${limitMb} MB.`), { tone: 'error' }); return; }
    const button = holder.querySelector(`[data-collecte-upload="${CSS.escape(category)}"]`);
    if (button?.disabled) return;
    if (button) { button.disabled = true; button.querySelector('span').textContent = tr('Envoi…', 'Sending…'); }
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const res = await fetch('/api/ged/upload', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ empId: connected.id, userId: connected.id, filename: file.name, category, space: 'embauche', base64Content: String(reader.result).split(',')[1] }) });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || tr('Dépôt impossible.', 'Upload failed.'));
        toast(data.replaced ? tr(`Nouvelle version de « ${category} » envoyée : le service RH va la vérifier.`, `New version of “${category}” sent: HR will check it.`) : tr(`« ${category} » déposée : le service RH va la vérifier.`, `“${category}” uploaded: HR will check it.`));
        await refreshCollecte(connected);
      } catch (error) {
        showToast(error.message, { tone: 'error' });
        if (button) { button.disabled = false; button.querySelector('span').textContent = button.dataset.label; }
      }
    };
    reader.readAsDataURL(file);
  });
}

// « Nouveau » : document récent (daté de moins de 30 jours) pas encore ouvert sur cet appareil.
const SEEN_KEY = id => `synapse-documents-vus-${id}`;
function seenDocuments(userId) { try { return new Set(JSON.parse(localStorage.getItem(SEEN_KEY(userId)) || '[]')); } catch { return new Set(); } }
function markDocumentSeen(docId, userId) { const seen = seenDocuments(userId); seen.add(docId); try { localStorage.setItem(SEEN_KEY(userId), JSON.stringify([...seen].slice(-300))); } catch {} }
function isNewDocument(doc, userId) {
  const date = String(doc.dateDocument || doc.dateDepot || '').slice(0, 10);
  const cutoff = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
  return Boolean(date) && date >= cutoff && !seenDocuments(userId).has(doc.docId);
}

async function loadEmbaucheDocs(connected) {
  const box = () => document.querySelector('#ss-docs-list');
  const empty = `<div class="me-empty">${icon('document')}<div><strong>${tr('Aucun document visible pour le moment.', 'No documents to show yet.')}</strong><p>${tr('Les documents que le service RH rend visibles apparaissent ici. Quand il vous demande des pièces, vous les déposez juste au-dessus.', 'Documents HR makes visible appear here. When HR requests documents, you upload them just above.')}</p></div></div>`;
  try {
    const res = await fetch('/api/ged/list', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ empId: connected.id, userId: connected.id }) });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Documents indisponibles');
    const allDocs = (data.documents || []).filter(d => !d.deleted);
    const renderDocuments = (filter = 'all') => {
      const docs = allDocs.filter(d => filter === 'all' || filter === 'pay' && d.category === 'Bulletins de paie' || filter === 'embauche' && d.space === 'embauche' || filter === 'contract' && ['Contrats et avenants', 'Attestations et courriers', 'DPAE et déclarations d’embauche', 'Fiche de poste', 'Règlement et chartes signés', 'Rupture et fin de contrat'].includes(d.category) || filter === 'career' && ['Entretiens et évaluations', 'Formation et habilitations', 'Mobilité et promotion'].includes(d.category) || filter === 'social' && ['Mutuelle et prévoyance', 'Épargne salariale et avantages'].includes(d.category));
      if (!docs.length) { box().innerHTML = empty; return; }
      box().innerHTML = `<ul class="me-doc-list">${docs.map(d => {
        // Lot 4 : un statut n'a de sens que pour les pièces que la personne a déposées elle-même ;
        // les documents du service RH portent seulement « Nouveau » tant qu'ils n'ont pas été ouverts.
        const own = d.auteur === connected.id;
        const statut = own ? (d.statut === 'a_verifier' ? ['is-warning', 'clock', tr('En vérification', 'Being checked')] : d.statut === 'accepte' ? ['is-success', 'checkCircle', tr('Validée par les RH', 'Approved by HR')] : d.statut === 'a_remplacer' ? ['is-error', 'alertCircle', tr('À remplacer', 'To replace')] : null)
          : isNewDocument(d, connected.id) ? ['is-new', 'sparkle', tr('Nouveau', 'New')] : null;
        const shown = d.dateDocument || d.uploadDate || d.dateDepot;
        return `<li class="${statut?.[0] === 'is-new' ? 'is-new' : ''}"><span class="card-icon">${icon('file')}</span><span class="me-doc-name"><strong>${escape(String(d.filename).replace(/\.[a-z0-9]+$/i, '').replaceAll('_', ' '))}</strong><small>${formatPill(d.filename)}${escape(d.category || 'Document')}${shown ? ' · ' + escape(fmt(String(shown).slice(0, 10))) : ''}${own ? ` · ${tr('déposé par vous', 'uploaded by you')}` : ''}</small></span>${statut ? `<span class="status-pill ${statut[0]}">${icon(statut[1])}${escape(statut[2])}</span>` : ''}<button type="button" class="tile-tool" data-doc-download="${escape(d.docId)}" aria-label="${tr('Télécharger', 'Download')} ${escape(d.filename)}" title="${tr('Télécharger', 'Download')}">${icon('download')}</button></li>`;
      }).join('')}</ul>`;
      box().querySelectorAll('[data-doc-download]').forEach(b => b.addEventListener('click', async () => {
        markDocumentSeen(b.dataset.docDownload, connected.id);
        b.closest('li')?.classList.remove('is-new'); b.closest('li')?.querySelector('.status-pill.is-new')?.remove();
        const download = await fetch('/api/ged/download', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ docId: b.dataset.docDownload, userId: connected.id }) });
        if (download.ok) { const url = URL.createObjectURL(await download.blob()); const a = document.createElement('a'); a.href = url; a.download = safeFileName(docs.find(doc => doc.docId === b.dataset.docDownload)?.filename || 'document'); a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
        else { const err = await download.json().catch(() => ({})); toast(err.error || tr('Téléchargement impossible.', 'Download failed.')); }
      }));
    };
    renderDocuments();
    emit('documents', { documents: allDocs });
    document.querySelectorAll('[data-doc-filter]').forEach(button => button.onclick = () => { document.querySelectorAll('[data-doc-filter]').forEach(item => item.setAttribute('aria-pressed', String(item === button))); renderDocuments(button.dataset.docFilter); });
  } catch { if (box()) box().innerHTML = `<p class="form-banner is-error">${icon('alertCircle')}<span>${tr('Impossible de charger vos documents.', 'Unable to load your documents.')}</span></p>`; }
}

async function submitDemande(e, connected, canEdit, info) {
  e.preventDefault();
  const read = id => document.querySelector(id)?.value.trim() || '';
  const proposed = {
    nom: read('#ss-nom'), prenom: read('#ss-prenom'), email: read('#ss-email'), date_naissance: document.querySelector('#ss-naissance').value,
    telephone_professionnel: read('#ss-tel-pro'), email_personnel: read('#ss-email-perso'), telephone_personnel: read('#ss-tel-perso'),
    adresse_personnelle: read('#ss-adr'), code_postal_personnel: read('#ss-cp'), ville_personnelle: read('#ss-ville'), pays_personnel: read('#ss-pays'),
  };
  const fieldsToSend = canEdit ? proposed : Object.fromEntries(Object.entries(proposed).filter(([key, val]) => {
    const raw = info[key] && info[key] !== 'Non renseigné' ? String(info[key]).trim() : '';
    const original = key === 'email' || key === 'email_personnel' ? raw.toLocaleLowerCase('fr-FR') : raw;
    const next = key === 'email' || key === 'email_personnel' ? String(val).trim().toLocaleLowerCase('fr-FR') : String(val).trim();
    return next !== original && next !== '';
  }));
  if (!Object.keys(fieldsToSend).length) { toast(tr('Aucune information n’a été modifiée.', 'No information was changed.')); return; }
  const payload = { empId: connected.id, fields: fieldsToSend, message: read('#ss-request-message') };
  const button = e.currentTarget.querySelector('button[type=submit]'); button.disabled = true;
  try {
    const res = await fetch(canEdit ? '/api/core/self' : '/api/ged/demande-submit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    const result = await res.json();
    if (res.ok) { document.querySelector('#contact-dialog')?.closeModal?.(); showToast(canEdit ? tr('Vos informations ont été enregistrées.', 'Your information has been saved.') : tr('Votre demande a été transmise au service RH.', 'Your request has been sent to HR.')); await init(); }
    else toast(result.error || tr('Impossible d’enregistrer la demande.', 'Unable to save the request.'));
  } catch { toast(tr('Erreur réseau lors de l’enregistrement.', 'Network error while saving.')); } finally { button.disabled = false; }
}

async function reviewDemande(button) {
  const { reviewId: id, reviewDecision: decision } = button.dataset;
  const isApproval = decision === 'approved';
  if (isApproval && !window.confirm(tr('Approuver cette demande et mettre à jour les informations personnelles ?', 'Approve this request and update the personal information?'))) return;
  button.disabled = true;
  try {
    const res = await fetch('/api/ged/demande-review', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, decision }) });
    const result = await res.json();
    if (res.ok) { showToast(isApproval ? tr('Demande approuvée et fiche mise à jour.', 'Request approved and file updated.') : tr('Demande refusée.', 'Request declined.')); await init(); }
    else toast(result.error || tr('Impossible de traiter cette demande.', 'Unable to process this request.'));
  } catch { toast(tr('Erreur réseau lors du traitement de la demande.', 'Network error while processing the request.')); } finally { button.disabled = false; }
}

async function requestAttestation(button) {
  if (button.getAttribute('aria-disabled') === 'true') return;
  const modele = button.dataset.attestation;
  button.setAttribute('aria-disabled', 'true');
  try {
    const res = await fetch('/api/ged/attestation-request', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ modele }) });
    const result = await res.json().catch(() => ({}));
    if (res.ok) { showToast(tr(`${ATTESTATIONS[modele]()} demandée : le service RH la déposera dans vos documents.`, `${ATTESTATIONS[modele]()} requested: HR will file it in your documents.`)); await init(); }
    else { toast(result.error || tr('Impossible d’envoyer la demande.', 'Unable to send the request.')); button.removeAttribute('aria-disabled'); }
  } catch { toast(tr('Erreur réseau lors de l’envoi.', 'Network error while sending.')); button.removeAttribute('aria-disabled'); }
}

async function reviewAttestation(button) {
  const id = button.dataset.attestationReview, decision = button.dataset.decision;
  let message = '';
  if (decision === 'rejected') {
    message = window.prompt(tr('Motif du refus (visible par le collaborateur) :', 'Reason for declining (visible to the employee):')) || '';
    if (!message.trim()) return;
  }
  button.disabled = true;
  try {
    const res = await fetch('/api/ged/attestation-review', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, decision, message }) });
    const result = await res.json().catch(() => ({}));
    if (res.ok) { showToast(decision === 'approved' ? tr('Attestation générée et archivée dans le dossier.', 'Certificate generated and filed.') : tr('Demande refusée.', 'Request declined.')); await init(); }
    else toast(result.error || tr('Impossible de traiter la demande.', 'Unable to process the request.'));
  } catch { toast(tr('Erreur réseau.', 'Network error.')); } finally { button.disabled = false; }
}

/* ---------- M1, M2, M3 · Mon tableau de bord : à faire, congés, objectifs ---------- */
const dayGap = (from, to) => Math.round((new Date(`${to}T12:00:00`) - new Date(`${from}T12:00:00`)) / 86400000);
const shortDate = iso => fmt(iso).slice(0, 5);
async function loadDashboard(connected, { canEdit, pendingCorrections, attestationsToGenerate }) {
  const box = document.querySelector('#ss-dashboard');
  if (!box) return;
  const getJson = url => fetch(url, { cache: 'no-store' }).then(res => res.ok ? res.json() : null).catch(() => null);
  const isManagerOrRh = ['MANAGER', 'RH_ADMIN'].includes(collData.role);
  const [leave, team, review, epBoard] = await Promise.all([
    getJson('/api/leave/me'),
    isManagerOrRh ? getJson('/api/leave/team') : null,
    getJson('/api/ep/collaborateur/dashboard'),
    isManagerOrRh ? getJson('/api/ep/manager/board') : null,
  ]);
  const today = leave?.today || review?.today || new Date().toISOString().slice(0, 10);
  const me = connected.id;
  const todo = [];
  // Chaque tâche porte une échéance : sa priorité (à faire, urgent, en retard) est la même que dans la cloche.
  const add = (iconName, title, detail, href, tone = '', verb = tr('Ouvrir', 'Open'), dueDate = '') => todo.push({ iconName, title, detail, href, tone, verb, dueDate });
  // Côté manager et RH : ce qui attend une décision.
  for (const request of (team?.pending || []).filter(item => item.manager_id === me && item.status === 'En attente manager').slice(0, 5)) {
    add('calendar', tr(`Valider : ${request.leave_label || request.leave_type} de ${request.employee_name}`, `Approve: ${request.leave_label || request.leave_type} for ${request.employee_name}`), `${shortDate(request.start_date)}${request.end_date !== request.start_date ? ` → ${shortDate(request.end_date)}` : ''} · ${request.days} ${request.days > 1 ? tr('jours', 'days') : tr('jour', 'day')}`, collData.role === 'RH_ADMIN' ? 'views/rh.html' : 'views/manager.html', '', tr('Valider', 'Approve'), request.start_date);
  }
  const rhPendingList = collData.role === 'RH_ADMIN' ? (team?.pending || []).filter(item => item.status === 'En attente RH') : [];
  const rhPending = rhPendingList.length;
  if (rhPending) add('calendar', tr(`${rhPending} demande${rhPending > 1 ? 's' : ''} d’absence à valider par les RH`, `${rhPending} leave request(s) awaiting HR`), tr('Temps et activités', 'Time and activities'), 'views/rh.html', '', tr('Valider', 'Approve'), earliest(rhPendingList.map(item => item.start_date)));
  // Le tableau du manager ne contient que son équipe ; « retard » est calculé par le module Entretiens.
  for (const interview of (epBoard?.entretiens || []).filter(item => item.retard === true)) {
    const late = dayGap(interview.date_prevue, today);
    add('clock', tr(`Entretien ${String(interview.type || '').toLocaleLowerCase('fr-FR')} à finaliser : ${interview.collaborateur?.prenom || ''} ${interview.collaborateur?.nom || ''}`, `Review to complete: ${interview.collaborateur?.prenom || ''} ${interview.collaborateur?.nom || ''}`), tr(`En retard de ${late} jour${late > 1 ? 's' : ''}`, `${late} day(s) late`), `entretien-manager.html?id=${encodeURIComponent(interview.id)}`, 'is-late', tr('Finaliser', 'Complete'), interview.date_prevue);
  }
  if ((skillProposals.toReview || []).length) add('graduation', tr(`${skillProposals.toReview.length} compétence${skillProposals.toReview.length > 1 ? 's' : ''} à valider`, `${skillProposals.toReview.length} skill(s) to approve`), tr('Proposées par votre équipe', 'Proposed by your team'), '#ss-review-skills', '', tr('Traiter', 'Handle'), earliest(skillProposals.toReview.map(item => standardDue(item.submittedDate))));
  if (attestationsToGenerate) add('document', tr(`${attestationsToGenerate} attestation${attestationsToGenerate > 1 ? 's' : ''} à générer`, `${attestationsToGenerate} certificate(s) to generate`), tr('Demandées par des salariés', 'Requested by employees'), '#ss-review-attestations', '', tr('Générer', 'Generate'));
  if (pendingCorrections) add('edit', tr(`${pendingCorrections} demande${pendingCorrections > 1 ? 's' : ''} de correction`, `${pendingCorrections} correction request(s)`), tr('À relire avant mise à jour', 'To review before update'), '#ss-review-requests', '', tr('Traiter', 'Handle'));
  // Côté salarié : ses propres démarches.
  if (review?.current?.statut === 'Soumis') add('clipboard', tr(`Relire et approuver votre entretien ${review.current.type} ${review.current.annee}`, `Review and approve your ${review.current.type} ${review.current.annee} review`), tr('Votre manager l’a soumis', 'Submitted by your manager'), `entretien.html?id=${encodeURIComponent(review.current.id)}`, '', tr('Relire', 'Review'), addDaysIso(review.current.date_soumission, 15));
  const missingList = (leave?.requests || []).filter(item => item.justificatif_missing);
  const missing = missingList.length;
  // Justificatif : 2 semaines à partir du premier jour d'absence.
  if (missing) add('upload', tr(`${missing} justificatif${missing > 1 ? 's' : ''} à fournir`, `${missing} supporting document(s) to provide`), tr('Pour vos absences', 'For your absences'), 'views/collaborateur.html', 'is-late', tr('Déposer', 'Upload'), earliest(missingList.map(item => standardDue(item.start_date))));
  todo.splice(0, todo.length, ...todo.map(item => { const task = withPriority(item, today); return { ...task, tone: task.priority === 'todo' ? '' : `is-${task.priority}` }; }).sort(compareTasks));
  const pill = priority => `<span class="task-pill ${priority}">${tr(PRIORITY_LABELS[priority], PRIORITY_LABELS_EN[priority])}</span>`;
  const todoCard = `<header class="me-card-head"><span class="card-icon">${icon('bell')}</span><h2>${tr('Mes actions à traiter', 'My actions to handle')} <span class="count-pill">${todo.length}</span></h2></header>
    ${todo.length ? `<ul class="me-todo-list">${todo.map(item => `<li class="${item.tone}"><a href="${escape(item.href)}"><span class="me-todo-icon">${icon(item.iconName)}</span><span><strong>${pill(item.priority)}<span data-i18n-ignore>${escape(item.title)}</span></strong><small>${escape(item.detail)}</small></span>${icon('chevronRight')}</a></li>`).join('')}</ul>` : `<p class="field-help">${tr('Tout est à jour : aucune action ne vous attend.', 'All clear: nothing is waiting for you.')}</p>`}`;
  // M2 · Soldes et prochaine absence.
  const balance = leave?.balance;
  const next = (leave?.requests || []).filter(item => item.start_date >= today && ['Validée', 'En attente manager', 'En attente RH'].includes(item.status) && item.leave_type !== 'TELETRAVAIL').sort((a, b) => a.start_date.localeCompare(b.start_date))[0];
  const days = value => `${formatIndicator(value ?? 0, '')} j`.replace(' j', ' j');
  const leaveCard = leave ? `<section class="card me-card me-leave"><header class="me-card-head"><span class="card-icon">${icon('calendar')}</span><h2>${tr('Mes congés', 'My leave')}</h2></header>
    <div class="me-balances"><div><span>${tr('Congés payés', 'Paid leave')}</span><strong>${escape(days(balance?.cp?.available))}</strong></div>${leave.user?.eligible_rtt ? `<div><span>RTT</span><strong>${escape(days(balance?.rtt?.available))}</strong></div>` : ''}</div>
    ${next ? `<p class="me-next"><span>${tr('Prochaine absence', 'Next absence')}</span><strong data-i18n-ignore>${escape(next.leave_label || next.leave_type)} ${tr('du', 'from')} ${fmt(next.start_date)}${next.end_date !== next.start_date ? ` ${tr('au', 'to')} ${fmt(next.end_date)}` : ''}</strong><em class="${next.status === 'Validée' ? 'is-ok' : 'is-wait'}">${next.status === 'Validée' ? tr('Validée', 'Approved') : tr('En attente', 'Pending')}</em></p>` : `<p class="field-help">${tr('Aucune absence prévue.', 'No upcoming absence.')}</p>`}
    ${`<a class="button-primary button-block" href="views/collaborateur.html?demande=conge">${icon('plus')}<span class="button-label">${tr('Poser un congé', 'Request leave')}</span></a>`}</section>` : '';
  // M3 · Mes objectifs de l'année.
  const goals = review?.objectifs?.objectifs || [];
  const goalsCard = goals.length ? `<section class="card me-card me-goals"><header class="me-card-head"><span class="card-icon">${icon('star')}</span><h2>${tr('Mes objectifs', 'My goals')} ${escape(String(review.objectifs.annee || ''))}</h2></header>
    <ul class="me-goal-list">${goals.map(goal => `<li><div><strong data-i18n-ignore>${escape(goal.libelle)}</strong><span class="me-goal-weight">${tr('poids', 'weight')} ${escape(String(goal.poids ?? ''))}\u202F%</span></div><small><span class="status-pill ${({ 'Atteint': 'is-success', 'Non atteint': 'is-error', 'En cours': 'is-info' })[goal.statut_suivi] || ''}">${escape(goal.statut_suivi || tr('Non démarré', 'Not started'))}</span>${goal.echeance ? ` · ${tr('échéance', 'due')} ${fmt(goal.echeance)}` : ''}</small></li>`).join('')}</ul>
    <a class="link-button" href="entretiens.html">${tr('Mettre à jour mes objectifs', 'Update my goals')}${icon('arrowRight')}</a></section>` : '';
  const place = (id, html) => { const el = box.querySelector(id); if (el) el.innerHTML = html; };
  box.querySelector('#me-w-todo').innerHTML = todoCard;
  place('#me-w-leave', leaveCard);
  place('#me-w-goals', goalsCard || `<section class="card me-card me-goals"><header class="me-card-head"><span class="card-icon">${icon('star')}</span><h2>${tr('Mes objectifs', 'My goals')}</h2></header><p class="field-help">${tr('Vos objectifs de l’année apparaîtront ici une fois fixés lors de votre entretien.', 'Your goals for the year will appear here once set in your review.')}</p></section>`);
  box.setAttribute('aria-busy', 'false');
  fillIcons(box);
  board?.relayout();
  emit('dashboard', { todo, leave, team, review, epBoard, goalsCard: box.querySelector('#me-w-goals')?.innerHTML || '' });
}

async function proposeSkill(event) {
  event.preventDefault();
  const input = document.querySelector('#skill-input'), button = event.currentTarget.querySelector('button[type=submit]');
  // Lot 5 : champ vide = message de la charte sous le champ (plus de bulle du navigateur ni d'envoi muet).
  let hint = document.querySelector('#skill-input-error');
  if (!input.value.trim()) {
    if (!hint) { hint = Object.assign(document.createElement('p'), { id: 'skill-input-error', className: 'field-error' }); hint.setAttribute('role', 'alert'); event.currentTarget.after(hint); }
    hint.textContent = tr('Saisissez une compétence, par exemple « Power BI » ou « anglais courant ».', 'Type a skill, for example “Power BI” or “fluent English”.');
    hint.hidden = false; input.setAttribute('aria-invalid', 'true'); input.setAttribute('aria-describedby', 'skill-input-error'); input.focus();
    return;
  }
  if (hint) hint.hidden = true;
  input.removeAttribute('aria-invalid');
  button.disabled = true;
  try {
    const res = await fetch('/api/skills/propose', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ skill: input.value }) });
    const result = await res.json().catch(() => ({}));
    if (res.ok) { showToast(tr(`Compétence proposée à ${result.proposal.reviewerName}.`, `Skill sent to ${result.proposal.reviewerName}.`)); await init(); }
    else toast(result.error || tr('Impossible d’envoyer la proposition.', 'Unable to send the proposal.'));
  } catch { toast(tr('Erreur réseau.', 'Network error.')); } finally { button.disabled = false; }
}

async function reviewSkill(button) {
  const decision = button.dataset.decision;
  let message = '';
  if (decision === 'rejected') {
    message = window.prompt(tr('Motif du refus (visible par le collaborateur) :', 'Reason for declining (visible to the employee):')) || '';
    if (!message.trim()) return;
  }
  button.disabled = true;
  try {
    const res = await fetch('/api/skills/review', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: button.dataset.skillReview, decision, message }) });
    const result = await res.json().catch(() => ({}));
    if (res.ok) { showToast(decision === 'approved' ? tr('Compétence ajoutée au profil.', 'Skill added to the profile.') : tr('Proposition refusée.', 'Proposal declined.')); await init(); }
    else toast(result.error || tr('Impossible de traiter la proposition.', 'Unable to process the proposal.'));
  } catch { toast(tr('Erreur réseau.', 'Network error.')); } finally { button.disabled = false; }
}

async function downloadMyData(button) {
  button.disabled = true;
  try {
    const res = await fetch('/api/ged/my-data', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    if (!res.ok) { const err = await res.json().catch(() => ({})); toast(err.error || tr('Téléchargement impossible.', 'Download failed.')); return; }
    const name = /filename\*?=(?:UTF-8'')?"?([^";]+)/i.exec(res.headers.get('Content-Disposition') || '')?.[1];
    const url = URL.createObjectURL(await res.blob());
    const link = document.createElement('a'); link.href = url; link.download = safeFileName(name ? decodeURIComponent(name) : 'Mes_donnees.pdf'); link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch { toast(tr('Erreur réseau lors du téléchargement.', 'Network error while downloading.')); } finally { button.disabled = false; }
}

// Page Mon espace : chargement immédiat. Accueil en tuiles : montage à la demande (mountMonEspace).
if (!EMBEDDED) init();
export function mountMonEspace() { return init(); }
