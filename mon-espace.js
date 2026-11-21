// Mon espace (maquettes L2-03 à L2-05, proposition principale) : identité valorisée,
// 4 accès rapides regroupant les actions existantes, informations en deux colonnes,
// documents filtrés. Mêmes champs et mêmes droits qu'auparavant.
import { buildPersonalSpace, formatSeniority } from './personal-space.js';
import { renderNavigation } from './navigation.js';
import { formatIndicator } from './adp-rules.js';
import { icon, fillIcons } from './ui-icons.js';
import { setupModal, toast as showToast, escapeHtml as escape, tr } from './ui-kit.js';

fillIcons();
let CONNECTED_ID;
let collData = null;
const toast = text => showToast(text, { tone: 'info' });
let attestationRequests = [];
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
    renderNavigation('profile', connected.role, collData);

    const post = (url, body) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const [ssRes, collecteRes, demandeRes, attestationRes, skillsRes, onboardingRes, historyRes] = await Promise.all([
      post('/api/ged/self-service', { empId: CONNECTED_ID, userId: CONNECTED_ID }),
      post('/api/ged/collecte-get', { empId: CONNECTED_ID, userId: CONNECTED_ID }),
      post('/api/ged/demandes-list', { userId: CONNECTED_ID }),
      post('/api/ged/attestations-list', {}).catch(() => null),
      post('/api/skills/list', {}).catch(() => null),
      post('/api/onboarding/get', {}).catch(() => null),
      fetch('/api/core/my-history', { cache: 'no-store' }).catch(() => null),
    ]);
    const ssData = await ssRes.json();
    if (!ssRes.ok) throw new Error(ssData.error || 'Accès refusé');
    const collecteData = collecteRes.ok ? await collecteRes.json() : { collecte: null };
    const demandeData = demandeRes.ok ? await demandeRes.json() : { demandes: [] };
    attestationRequests = attestationRes?.ok ? (await attestationRes.json()).requests || [] : [];
    skillProposals = skillsRes?.ok ? await skillsRes.json() : { mine: [], toReview: [] };
    myOnboarding = onboardingRes?.ok ? (await onboardingRes.json()).onboarding : null;
    myHistory = historyRes?.ok ? (await historyRes.json()).entries || [] : [];

    document.querySelector('#ss-loading').hidden = true;
    document.querySelector('#ss-content').hidden = false;
    renderContent(ssData.info, ssData.workplace, connected, collecteData.collecte, demandeData.demandes || []);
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

function renderContent(info, workplace, connected, collecte, demandes) {
  const container = document.querySelector('#ss-content');
  const myDemande = demandes.find(d => d.empId === connected.id);
  const myStatus = myDemande?.status || myDemande?.statut;
  const pendingMine = myStatus === 'pending';
  const personal = buildPersonalSpace(collData);
  const canEdit = collData.role === 'RH_ADMIN' && !collData.proxy && !collData.demo;
  const canRequest = ['COLLABORATEUR', 'MANAGER'].includes(collData.role) && !collData.proxy && !collData.demo;
  const readOnly = !canEdit && !canRequest;
  const pendingRequests = demandes.filter(d => d.status === 'pending');
  // Le libellé suit le droit réel : seul le service RH modifie ; les autres demandent une correction.
  const editLabel = canEdit
    ? { card: tr('Modifier', 'Edit'), quick: tr('Mettre à jour mes coordonnées', 'Update my contact details') }
    : readOnly
      ? { card: tr('Consulter', 'View'), quick: tr('Consulter mes coordonnées', 'View my contact details') }
      : { card: tr('Demander une correction', 'Request a correction'), quick: tr('Signaler une erreur dans mes coordonnées', 'Report an error in my contact details') };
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
  const attestationBlocked = Boolean(collData.proxy) || (collData.demo && !collData.sandboxSource?.isolated);
  const attestationMenu = canEdit ? '' : `<p class="menu-group-label">${tr('Attestations', 'Certificates')}</p>${attestationModeles.map(modele => `<button type="button" role="menuitem" class="menu-row is-rich" data-attestation="${modele}" ${attestationBlocked || pendingAttestation(modele) ? 'aria-disabled="true"' : ''}><span class="role-pastille is-collab">${icon('document')}</span><span><strong>${tr('Demander une', 'Request a')} ${ATTESTATIONS[modele]().toLocaleLowerCase('fr-FR')}</strong><small>${pendingAttestation(modele) ? tr('Demande en attente', 'Request pending') : attestationBlocked ? tr('Indisponible en consultation', 'Unavailable in view-only mode') : tr('Générée par le service RH, rangée dans vos documents', 'Generated by HR, filed in your documents')}</small></span></button>`).join('')}`;
  const statusText = { pending: tr('en attente du service RH', 'awaiting HR'), approved: tr('disponible dans vos documents', 'available in your documents'), rejected: tr('refusée', 'declined') };
  const attestationStatus = myAttestations.length ? `<ul class="me-attestations" aria-label="${tr('Mes demandes d’attestation', 'My certificate requests')}">${myAttestations.slice(0, 4).map(item => `<li class="is-${escape(item.status)}">${icon(item.status === 'approved' ? 'checkCircle' : item.status === 'rejected' ? 'alertCircle' : 'clock')}<span><strong>${escape(ATTESTATIONS[item.modele]?.() || item.title)}</strong> · ${tr('demandée le', 'requested on')} ${fmt(item.submittedDate?.slice(0, 10))} · ${statusText[item.status] || ''}${item.status === 'rejected' && item.reviewMessage ? ` <span data-i18n-ignore>(${escape(item.reviewMessage)})</span>` : ''}</span></li>`).join('')}</ul>` : '';
  const pendingAttestationsRH = canEdit || (collData.role === 'RH_ADMIN' && collData.demo && collData.sandboxSource?.isolated) ? attestationRequests.filter(item => item.status === 'pending') : [];
  const attestationQueue = canEdit || (collData.role === 'RH_ADMIN' && collData.demo && collData.sandboxSource?.isolated) ? card('ss-review-attestations', 'document', `${tr('Attestations à générer', 'Certificates to generate')} <span class="count-pill">${pendingAttestationsRH.length}</span>`,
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
    ${attestationBlocked ? '' : `<form class="me-skill-form" id="skill-propose-form"><label class="visually-hidden" for="skill-input">${tr('Compétence à proposer', 'Skill to propose')}</label><input id="skill-input" maxlength="60" required placeholder="${tr('Ex. : Power BI, anglais courant…', 'e.g. Power BI, fluent English…')}"><button type="submit" class="button-secondary">${icon('plus')}<span class="button-label">${tr('Proposer', 'Propose')}</span></button></form><p class="field-help">${tr('Votre manager valide chaque proposition ; elle apparaît ensuite dans l’annuaire et dans vos entretiens.', 'Your manager approves each proposal; it then appears in the directory and in your reviews.')}</p>`}`);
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
  const historyCard = collData.proxy ? '' : card('ss-history', 'clock', tr('Historique de mon dossier', 'My file history'), myHistory.length
    ? `<ol class="me-history">${myHistory.slice(0, 5).map(historyItem).join('')}</ol>${myHistory.length > 5 ? `<details class="me-history-more"><summary>${tr('Voir tout l’historique', 'See full history')} (${myHistory.length})</summary><ol class="me-history">${myHistory.slice(5).map(historyItem).join('')}</ol></details>` : ''}`
    : `<p class="field-help">${tr('Aucune modification enregistrée sur votre dossier.', 'No change recorded on your file.')}</p>`);
  const myDataCard = collData.proxy ? '' : card('ss-my-data', 'shield', tr('Mes données personnelles', 'My personal data'), `<p class="me-text">${tr('Téléchargez en PDF tout ce que Synapse 360 conserve sur vous : dossier, documents et demandes (droit d’accès, RGPD).', 'Download as PDF everything Synapse 360 keeps about you: file, documents and requests (GDPR right of access).')}</p><button type="button" class="button-secondary" data-my-data>${icon('download')}<span class="button-label">${tr('Télécharger mes données', 'Download my data')}</span></button>`);

  const gtaHref = type => `views/collaborateur.html?demande=${type}`;
  const gtaBlocked = Boolean(collData.proxy);
  const quick = `<nav class="me-quick" aria-label="${tr('Accès rapides', 'Quick access')}">
      <div class="me-quick-menu" data-quick="request">
        <button type="button" class="me-quick-button" aria-haspopup="true" aria-expanded="false" aria-controls="quick-request"><span class="card-icon">${icon('plus')}</span><span>${tr('Faire une demande', 'Make a request')}</span>${icon('chevronDown')}</button>
        <div class="header-dropdown me-quick-panel" id="quick-request" role="menu" hidden>
          <a role="menuitem" class="menu-row is-rich" ${gtaBlocked ? 'aria-disabled="true"' : `href="${gtaHref('conge')}"`}><span class="role-pastille is-collab">${icon('calendar')}</span><span><strong>${tr('Poser un congé', 'Request leave')}</strong><small>${tr('Congés payés, RTT et autres congés', 'Paid leave, RTT and other leave')}</small></span></a>
          <a role="menuitem" class="menu-row is-rich" ${gtaBlocked ? 'aria-disabled="true"' : `href="${gtaHref('absence')}"`}><span class="role-pastille is-collab">${icon('medical')}</span><span><strong>${tr('Signaler une absence', 'Report an absence')}</strong><small>${tr('Maladie, absence imprévue', 'Sickness, unplanned absence')}</small></span></a>
          ${gtaBlocked ? `<p class="menu-status">${tr('Indisponible en consultation Proxy (lecture seule).', 'Unavailable in Proxy view (read-only).')}</p>` : ''}
          ${attestationMenu}
        </div>
      </div>
      <div class="me-quick-menu" data-quick="documents">
        <button type="button" class="me-quick-button" aria-haspopup="true" aria-expanded="false" aria-controls="quick-docs"><span class="card-icon">${icon('document')}</span><span>${tr('Consulter mes documents', 'View my documents')}</span>${icon('chevronDown')}</button>
        <div class="header-dropdown me-quick-panel" id="quick-docs" role="menu" hidden>
          <button type="button" role="menuitem" class="menu-row is-rich" data-doc-jump="pay"><span class="role-pastille is-collab">${icon('document')}</span><span><strong>${tr('Consulter mes bulletins', 'View my payslips')}</strong><small>${tr('Bulletins de paie', 'Payslips')}</small></span></button>
          <button type="button" role="menuitem" class="menu-row is-rich" data-doc-jump="contract"><span class="role-pastille is-collab">${icon('clipboard')}</span><span><strong>${tr('Contrats et attestations', 'Contracts and certificates')}</strong></span></button>
          <button type="button" role="menuitem" class="menu-row is-rich" data-doc-jump="embauche"><span class="role-pastille is-collab">${icon('upload')}</span><span><strong>${tr('Pièces d’embauche', 'Onboarding documents')}</strong></span></button>
        </div>
      </div>
      <button type="button" class="me-quick-button" data-edit-contact><span class="card-icon">${icon('mail')}</span><span>${editLabel.quick}</span>${icon('chevronRight')}</button>
      <a class="me-quick-button" href="entretiens.html"><span class="card-icon">${icon('clipboard')}</span><span>${tr('Entretiens et performance', 'Reviews and performance')}</span>${icon('chevronRight')}</a>
    </nav>`;

  container.innerHTML = `
    <section class="me-identity" id="ss-greeting">
      <svg class="home-orbit" viewBox="0 0 48 48" aria-hidden="true" focusable="false"><path d="M 38.77 21.40 A 15 15 0 1 1 26.60 9.23" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round"/><circle class="home-orbit-dot" cx="34.61" cy="13.39" r="4.5"/></svg>
      <span class="me-avatar">${info.hasPhoto ? `<img class="ss-photo" alt="">` : ''}<span class="me-initials">${escape(initials)}</span></span>
      <div class="me-identity-text">
        <h2 class="me-greeting">${greeting}, ${escape(info.prenom)}</h2>
        <p>${escape([connected.intitule_poste, service].filter(Boolean).join(' · '))}</p>
        <ul class="me-pills">${pills.map(([name, text]) => `<li>${icon(name)}${escape(text)}</li>`).join('')}</ul>
      </div>
    </section>
    ${quick}
    <section class="me-dashboard" id="ss-dashboard" aria-label="${tr('Mon tableau de bord', 'My dashboard')}" aria-busy="true"><p class="field-help">${tr('Chargement de vos actions…', 'Loading your actions…')}</p></section>
    <div class="me-columns">
      <div class="me-column">
        ${card('ss-info', 'user', tr('Coordonnées', 'Contact details'), `
          ${demandeBanner}
          <p class="me-privacy">${icon('lock')}${tr('Visibles uniquement par vous et le service RH.', 'Visible only to you and HR.')}</p>
          ${fields([
            [tr('E-mail professionnel', 'Work email'), value(info.email)],
            [tr('Téléphone professionnel', 'Work phone'), phone(info.telephone_professionnel)],
            [tr('E-mail personnel', 'Personal email'), value(info.email_personnel)],
            [tr('Téléphone personnel', 'Personal phone'), phone(info.telephone_personnel)],
            [tr('Adresse personnelle', 'Home address'), value(info.adresse_personnelle)],
            [tr('Code postal', 'Postcode'), value(info.code_postal_personnel)],
            [tr('Ville', 'City'), value(info.ville_personnelle)],
            [tr('Pays', 'Country'), value(info.pays_personnel)],
            [tr('Date de naissance', 'Date of birth'), isEmpty(info.date_naissance) ? value('') : escape(fmt(info.date_naissance))],
          ])}`, `<button type="button" class="button-tertiary me-card-action" data-edit-contact>${icon(canEdit ? 'edit' : readOnly ? 'eye' : 'mail')}<span>${editLabel.card}</span></button>`)}
        ${reviewQueue}
        ${attestationQueue}
        ${skillQueue}
        ${onboardingCard}
        ${card('ss-workplace', 'map', tr('Lieu de travail', 'Workplace'), fields([
          [tr('Établissement', 'Site'), value(workplace?.libelle_etablissement)],
          [tr('Code établissement', 'Site code'), value(workplace?.code_etablissement)],
          [tr('Adresse professionnelle', 'Work address'), value(workplace?.adresse_professionnelle)],
          [tr('Code postal', 'Postcode'), value(workplace?.code_postal_professionnel)],
          [tr('Ville', 'City'), value(workplace?.ville_professionnelle)],
          [tr('Pays', 'Country'), value(workplace?.pays_professionnel)],
        ], 3))}
        ${card('ss-contract', 'clipboard', tr('Mon contrat', 'My contract'), fields([
          [tr('Matricule', 'Employee ID'), escape(connected.id)],
          [tr('Poste', 'Position'), value(connected.intitule_poste)],
          [tr('Type de contrat', 'Contract type'), value(connected.type_contrat)],
          [tr('Date d’entrée', 'Start date'), isEmpty(connected.date_embauche) ? value('') : escape(fmt(connected.date_embauche))],
          [tr('Ancienneté', 'Length of service'), escape(seniority)],
          [tr('Date de fin', 'End date'), connected.date_fin_contrat ? escape(fmt(connected.date_fin_contrat)) : escape(tr('Non renseignée / sans échéance', 'Not set / open-ended'))],
          [tr('Temps de travail', 'Working time'), connected.taux_temps_travail != null ? escape(formatIndicator(connected.taux_temps_travail * 100, '%')) : value('')],
          [tr('Classification', 'Grade'), personal.provider ? escape(tr('Non applicable', 'Not applicable')) : value(connected.classification)],
          [personal.provider ? tr('Honoraires mensuels', 'Monthly fees') : tr('Salaire brut mensuel', 'Gross monthly salary'), money(personal.provider ? connected.honoraires_mensuels : connected.salaire_brut_mensuel)],
        ], 3))}
      </div>
      <div class="me-column is-side">
        ${card('ss-organization', 'hierarchy', tr('Ma place dans l’organisation', 'My place in the organisation'), `${fields([
          [tr('Entité juridique', 'Legal entity'), value(personal.legalEntity)],
          [tr('Direction de rattachement', 'Division'), value(personal.direction)],
          [tr('Service', 'Department'), value(personal.department)],
          [tr('Équipe / responsable direct', 'Team / direct manager'), value(personal.team)],
        ], 1)}<a class="link-button" href="core-rh.html?view=organigramme&mine=1">${tr('Voir mon équipe dans l’organigramme', 'See my team in the org chart')}${icon('arrowRight')}</a>`)}
        ${card('ss-reporting', 'users', tr('Ma ligne hiérarchique', 'My reporting line'), `<ol class="me-chain">${personal.chain.map(person => `<li class="${person.id === connected.id ? 'is-current' : ''}"><span class="person-avatar ${person.id === connected.id ? 'is-clay' : ''}" aria-hidden="true">${escape((person.prenom || '')[0] || '')}${escape((person.nom || '')[0] || '')}</span><span><span class="me-chain-name"><strong data-i18n-ignore>${escape([person.prenom, person.nom].filter(Boolean).join(' '))}</strong>${person.id === connected.id ? `<span class="you-pill">${tr('Vous', 'You')}</span>` : ''}</span><small>${escape(person.intitule_poste || '')}</small></span></li>`).join('')}</ol>`)}
        ${skillsCard}
        ${historyCard}
        ${myDataCard}
        ${card('ss-performance', 'clipboard', tr('Mes entretiens et performances', 'My reviews and performance'), `<p class="me-text">${tr('Retrouvez l’espace consacré à vos entretiens, objectifs et évaluations.', 'Find the space dedicated to your reviews, goals and assessments.')}</p><a class="button-secondary" href="entretiens.html"><span class="button-label">${tr('Ouvrir mes entretiens et performances', 'Open my reviews and performance')}</span>${icon('arrowRight')}</a>`)}
      </div>
    </div>
    ${card('ss-docs', 'document', tr('Documents', 'Documents'), `
      <div class="chip-group" role="group" aria-label="${tr('Catégories de documents', 'Document categories')}"><button type="button" class="chip" data-doc-filter="all" aria-pressed="true">${tr('Tous', 'All')}</button><button type="button" class="chip" data-doc-filter="pay" aria-pressed="false">${tr('Bulletins de paie', 'Payslips')}</button><button type="button" class="chip" data-doc-filter="contract" aria-pressed="false">${tr('Contrats et attestations', 'Contracts and certificates')}</button><button type="button" class="chip" data-doc-filter="embauche" aria-pressed="false">${tr('Pièces d’embauche', 'Onboarding documents')}</button></div>
      ${attestationStatus}
      <div id="ss-collecte-status"></div>
      <div id="ss-docs-list" class="me-docs"><p class="field-help">${tr('Chargement des documents…', 'Loading documents…')}</p></div>`)}
    ${contactDialog(info, canEdit, canRequest, readOnly, pendingMine)}
  `;
  fillIcons(container);
  if (info.hasPhoto) loadPhoto(connected.id);
  setupQuickMenus(container);
  const dialog = setupModal(document.querySelector('#contact-dialog'));
  container.querySelectorAll('[data-edit-contact]').forEach(button => button.addEventListener('click', () => dialog.openModal(button)));
  document.querySelector('#ss-demande-form')?.addEventListener('submit', e => submitDemande(e, connected, canEdit, info));
  document.querySelectorAll('[data-review-id]').forEach(button => button.addEventListener('click', () => reviewDemande(button)));
  container.querySelectorAll('[data-attestation]').forEach(button => button.addEventListener('click', () => requestAttestation(button)));
  container.querySelectorAll('[data-attestation-review]').forEach(button => button.addEventListener('click', () => reviewAttestation(button)));
  container.querySelector('[data-my-data]')?.addEventListener('click', event => downloadMyData(event.currentTarget));
  container.querySelector('#skill-propose-form')?.addEventListener('submit', proposeSkill);
  // Lien direct vers une carte (ex. depuis la recherche universelle : mon-espace.html#ss-skills).
  if (location.hash) requestAnimationFrame(() => document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView({ block: 'start' }));
  loadDashboard(connected, { canEdit, pendingCorrections: canEdit ? pendingRequests.length : 0, attestationsToGenerate: pendingAttestationsRH.length });
  container.querySelectorAll('[data-skill-review]').forEach(button => button.addEventListener('click', () => reviewSkill(button)));
  document.querySelectorAll('[data-doc-jump]').forEach(btn => btn.addEventListener('click', () => {
    document.querySelector(`[data-doc-filter="${btn.dataset.docJump}"]`)?.click();
    document.querySelector('#ss-docs')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    closeQuickMenus();
  }));
  renderCollecte(collecte);
  loadEmbaucheDocs(connected);
}

function contactDialog(info, canEdit, canRequest, readOnly, pendingMine) {
  const disabled = readOnly || pendingMine ? 'disabled' : '';
  const input = (id, label, type, val, iconName, extra = '') => `<div class="field"><label for="${id}">${label}</label><div class="input-wrap">${iconName ? `<span>${icon(iconName)}</span>` : ''}<input id="${id}" type="${type}" value="${escape(isEmpty(val) ? '' : val)}" ${disabled} ${extra}></div></div>`;
  const note = readOnly
    ? tr('Lecture seule : la modification n’est pas disponible en démonstration ni en consultation Proxy.', 'Read-only: editing is not available in the demo or in Proxy view.')
    : pendingMine ? tr('Une demande de correction est déjà en attente de traitement par le service RH.', 'A correction request is already awaiting HR review.')
    : canRequest ? tr('Le service RH vérifiera les informations avant leur mise à jour.', 'HR will check the information before updating it.') : '';
  return `<dialog class="modal modal-wide" id="contact-dialog" aria-labelledby="contact-title">
    <form class="modal-box" id="ss-demande-form" novalidate>
      <header class="modal-header"><span class="modal-icon">${icon('mail')}</span><div><h2 id="contact-title">${canEdit ? tr('Mettre à jour mes coordonnées', 'Update my contact details') : canRequest ? tr('Demander une correction', 'Request a correction') : tr('Mes coordonnées', 'My contact details')}</h2><p class="modal-subtitle">${canEdit ? tr('Vos modifications sont enregistrées directement.', 'Your changes are saved immediately.') : readOnly ? tr('Consultation seule.', 'View only.') : tr('Le service RH valide chaque correction avant la mise à jour.', 'HR approves each correction before the update.')}</p></div><button type="button" class="modal-close" data-close aria-label="${tr('Fermer', 'Close')}">${icon('close')}</button></header>
      <div class="modal-body">
        ${note ? `<p class="info-note">${icon('info')}<span>${note}</span></p>` : ''}
        <div class="me-form-grid">
          ${input('ss-nom', tr('Nom', 'Last name'), 'text', info.nom, 'user', 'required')}
          ${input('ss-prenom', tr('Prénom', 'First name'), 'text', info.prenom, 'user', 'required')}
          ${input('ss-email', tr('E-mail professionnel', 'Work email'), 'email', info.email, 'mail', 'required')}
          ${input('ss-naissance', tr('Date de naissance', 'Date of birth'), 'date', info.date_naissance, 'calendar')}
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

function renderCollecte(collecte) {
  const pieces = collecte?.piecesDemandees || [];
  document.querySelector('#ss-collecte-status').innerHTML = pieces.length
    ? `<p class="info-note">${icon('info')}<span>${tr('Pièces demandées par les RH :', 'Documents requested by HR:')} ${pieces.map(escape).join(', ')}</span></p>` : '';
}

async function loadEmbaucheDocs(connected) {
  const box = () => document.querySelector('#ss-docs-list');
  const empty = `<div class="me-empty">${icon('document')}<div><strong>${tr('Aucun document visible pour le moment.', 'No documents to show yet.')}</strong><p>${tr('Le dépôt et le remplacement des documents sont réservés aux RH et aux managers autorisés. Contactez-les pour transmettre vos pièces.', 'Only HR and authorised managers can upload or replace documents. Contact them to send your files.')}</p></div></div>`;
  try {
    const res = await fetch('/api/ged/list', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ empId: connected.id, userId: connected.id }) });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Documents indisponibles');
    const allDocs = (data.documents || []).filter(d => !d.deleted);
    const renderDocuments = (filter = 'all') => {
      const docs = allDocs.filter(d => filter === 'all' || filter === 'pay' && d.category === 'Bulletins de paie' || filter === 'embauche' && d.space === 'embauche' || filter === 'contract' && ['Contrats et avenants', 'Attestations et courriers'].includes(d.category));
      if (!docs.length) { box().innerHTML = empty; return; }
      box().innerHTML = `<ul class="me-doc-list">${docs.map(d => {
        const statut = d.statut === 'a_verifier' ? ['is-warning', tr('En attente', 'Pending')] : d.statut === 'accepte' ? ['is-success', tr('Accepté', 'Accepted')] : d.statut === 'a_remplacer' ? ['is-error', tr('À remplacer', 'To replace')] : null;
        return `<li><span class="card-icon">${icon('file')}</span><span class="me-doc-name"><strong>${escape(d.filename)}</strong><small>${escape(d.category || 'Document')}${d.uploadDate ? ' · ' + escape(fmt(String(d.uploadDate).slice(0, 10))) : ''}</small></span>${statut ? `<span class="status-pill ${statut[0]}">${escape(statut[1])}</span>` : ''}<button type="button" class="tile-tool" data-doc-download="${escape(d.docId)}" aria-label="${tr('Télécharger', 'Download')} ${escape(d.filename)}" title="${tr('Télécharger', 'Download')}">${icon('download')}</button></li>`;
      }).join('')}</ul>`;
      box().querySelectorAll('[data-doc-download]').forEach(b => b.addEventListener('click', async () => {
        const download = await fetch('/api/ged/download', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ docId: b.dataset.docDownload, userId: connected.id }) });
        if (download.ok) { const url = URL.createObjectURL(await download.blob()); const a = document.createElement('a'); a.href = url; a.download = docs.find(doc => doc.docId === b.dataset.docDownload)?.filename || 'document'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
        else { const err = await download.json().catch(() => ({})); toast(err.error || tr('Téléchargement impossible.', 'Download failed.')); }
      }));
    };
    renderDocuments();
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
  const [leave, team, review, board] = await Promise.all([
    getJson('/api/leave/me'),
    isManagerOrRh ? getJson('/api/leave/team') : null,
    getJson('/api/ep/collaborateur/dashboard'),
    isManagerOrRh ? getJson('/api/ep/manager/board') : null,
  ]);
  const today = leave?.today || review?.today || new Date().toISOString().slice(0, 10);
  const me = connected.id;
  const todo = [];
  const add = (iconName, title, detail, href, tone = '') => todo.push({ iconName, title, detail, href, tone });
  // Côté manager et RH : ce qui attend une décision.
  for (const request of (team?.pending || []).filter(item => item.manager_id === me && item.status === 'En attente manager').slice(0, 5)) {
    add('calendar', tr(`Valider : ${request.leave_label || request.leave_type} de ${request.employee_name}`, `Approve: ${request.leave_label || request.leave_type} for ${request.employee_name}`), `${shortDate(request.start_date)}${request.end_date !== request.start_date ? ` → ${shortDate(request.end_date)}` : ''} · ${request.days} ${request.days > 1 ? tr('jours', 'days') : tr('jour', 'day')}`, collData.role === 'RH_ADMIN' ? 'views/rh.html' : 'views/manager.html');
  }
  const rhPending = collData.role === 'RH_ADMIN' ? (team?.pending || []).filter(item => item.status === 'En attente RH').length : 0;
  if (rhPending) add('calendar', tr(`${rhPending} demande(s) d’absence à valider par les RH`, `${rhPending} leave request(s) awaiting HR`), tr('Temps et activités', 'Time and activities'), 'views/rh.html');
  // Le tableau du manager ne contient que son équipe ; « retard » est calculé par le module Entretiens.
  for (const interview of (board?.entretiens || []).filter(item => item.retard === true)) {
    const late = dayGap(interview.date_prevue, today);
    add('clock', tr(`${interview.type || 'Entretien'} à finaliser : ${interview.collaborateur?.prenom || ''} ${interview.collaborateur?.nom || ''}`, `Review to complete: ${interview.collaborateur?.prenom || ''} ${interview.collaborateur?.nom || ''}`), tr(`En retard de ${late} jour${late > 1 ? 's' : ''}`, `${late} day(s) late`), `entretien-manager.html?id=${encodeURIComponent(interview.id)}`, 'is-late');
  }
  if ((skillProposals.toReview || []).length) add('graduation', tr(`${skillProposals.toReview.length} compétence(s) à valider`, `${skillProposals.toReview.length} skill(s) to approve`), tr('Proposées par votre équipe', 'Proposed by your team'), '#ss-review-skills');
  if (attestationsToGenerate) add('document', tr(`${attestationsToGenerate} attestation(s) à générer`, `${attestationsToGenerate} certificate(s) to generate`), tr('Demandées par des salariés', 'Requested by employees'), '#ss-review-attestations');
  if (pendingCorrections) add('edit', tr(`${pendingCorrections} demande(s) de correction`, `${pendingCorrections} correction request(s)`), tr('À relire avant mise à jour', 'To review before update'), '#ss-review-requests');
  // Côté salarié : ses propres démarches.
  if (review?.current?.statut === 'Soumis') add('clipboard', tr(`Relire et approuver votre entretien ${review.current.type} ${review.current.annee}`, `Review and approve your ${review.current.type} ${review.current.annee} review`), tr('Votre manager l’a soumis', 'Submitted by your manager'), `entretien.html?id=${encodeURIComponent(review.current.id)}`);
  const missing = (leave?.requests || []).filter(item => item.justificatif_missing).length;
  if (missing) add('upload', tr(`${missing} justificatif${missing > 1 ? 's' : ''} à fournir`, `${missing} supporting document(s) to provide`), tr('Pour vos absences', 'For your absences'), 'views/collaborateur.html', 'is-late');
  const todoCard = `<section class="card me-card me-todo"><header class="me-card-head"><span class="card-icon">${icon('bell')}</span><h2>${tr('À faire pour moi', 'My to-do')} <span class="count-pill">${todo.length}</span></h2></header>
    ${todo.length ? `<ul class="me-todo-list">${todo.map(item => `<li class="${item.tone}"><a href="${escape(item.href)}"><span class="me-todo-icon">${icon(item.iconName)}</span><span><strong data-i18n-ignore>${escape(item.title)}</strong><small>${escape(item.detail)}</small></span>${icon('chevronRight')}</a></li>`).join('')}</ul>` : `<p class="field-help">${tr('Rien ne vous attend pour l’instant.', 'Nothing is waiting for you right now.')}</p>`}</section>`;
  // M2 · Soldes et prochaine absence.
  const balance = leave?.balance;
  const next = (leave?.requests || []).filter(item => item.start_date >= today && ['Validée', 'En attente manager', 'En attente RH'].includes(item.status) && item.leave_type !== 'TELETRAVAIL').sort((a, b) => a.start_date.localeCompare(b.start_date))[0];
  const days = value => `${formatIndicator(value ?? 0, '')} j`.replace(' j', ' j');
  const leaveCard = leave ? `<section class="card me-card me-leave"><header class="me-card-head"><span class="card-icon">${icon('calendar')}</span><h2>${tr('Mes congés', 'My leave')}</h2></header>
    <div class="me-balances"><div><span>${tr('Congés payés', 'Paid leave')}</span><strong>${escape(days(balance?.cp?.available))}</strong></div>${leave.user?.eligible_rtt ? `<div><span>RTT</span><strong>${escape(days(balance?.rtt?.available))}</strong></div>` : ''}</div>
    ${next ? `<p class="me-next"><span>${tr('Prochaine absence', 'Next absence')}</span><strong data-i18n-ignore>${escape(next.leave_label || next.leave_type)} ${tr('du', 'from')} ${fmt(next.start_date)}${next.end_date !== next.start_date ? ` ${tr('au', 'to')} ${fmt(next.end_date)}` : ''}</strong><em class="${next.status === 'Validée' ? 'is-ok' : 'is-wait'}">${next.status === 'Validée' ? tr('Validée', 'Approved') : tr('En attente', 'Pending')}</em></p>` : `<p class="field-help">${tr('Aucune absence prévue.', 'No upcoming absence.')}</p>`}
    ${collData.proxy ? '' : `<a class="button-primary button-block" href="views/collaborateur.html?demande=conge">${icon('plus')}<span class="button-label">${tr('Poser un congé', 'Request leave')}</span></a>`}</section>` : '';
  // M3 · Mes objectifs de l'année.
  const goals = review?.objectifs?.objectifs || [];
  const goalsCard = goals.length ? `<section class="card me-card me-goals"><header class="me-card-head"><span class="card-icon">${icon('star')}</span><h2>${tr('Mes objectifs', 'My goals')} ${escape(String(review.objectifs.annee || ''))}</h2></header>
    <ul class="me-goal-list">${goals.map(goal => `<li><div><strong data-i18n-ignore>${escape(goal.libelle)}</strong><span>${escape(String(goal.poids ?? ''))} %</span></div><div class="onboarding-progress" aria-hidden="true"><span style="width:${Number(goal.poids) || 0}%"></span></div><small>${escape(goal.statut_suivi || tr('Non démarré', 'Not started'))}${goal.echeance ? ` · ${tr('échéance', 'due')} ${fmt(goal.echeance)}` : ''}</small></li>`).join('')}</ul>
    <a class="link-button" href="entretiens.html">${tr('Mettre à jour mes objectifs', 'Update my goals')}${icon('arrowRight')}</a></section>` : '';
  box.innerHTML = todoCard + leaveCard + goalsCard;
  box.setAttribute('aria-busy', 'false');
  fillIcons(box);
}

async function proposeSkill(event) {
  event.preventDefault();
  const input = document.querySelector('#skill-input'), button = event.currentTarget.querySelector('button[type=submit]');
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
    const link = document.createElement('a'); link.href = url; link.download = name ? decodeURIComponent(name) : 'Mes_donnees.pdf'; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch { toast(tr('Erreur réseau lors du téléchargement.', 'Network error while downloading.')); } finally { button.disabled = false; }
}

init();
