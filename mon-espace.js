import { buildPersonalSpace, formatSeniority } from './personal-space.js';
import { renderNavigation } from './navigation.js';
import { formatIndicator } from './adp-rules.js';

// Mon espace — self-service collaborator page
const icons = {
  user:'<circle cx="12" cy="7" r="4"/><path d="M4 22v-3a8 8 0 0 1 16 0v3"/>',
  document:'<path d="M14 2H5v20h14V7zM14 2v5h5M8 11h8m-8 4h8m-8 4h4"/>',
  upload:'<path d="M12 21V9m0 0 4 4m-4-4-4 4M5 3h14"/>',
  check:'<path d="m5 12 4 4L19 6"/>',
  clock:'<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  home:'<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
  eye:'<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  download:'<path d="M12 3v12m0 0 4-4m-4 4-4-4M5 21h14"/>',
  mail:'<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m3 5 9 7 9-7"/>',
  lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V6a4 4 0 0 1 8 0v4"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 2v6m10-6v6M3 11h18"/>',
  users:'<circle cx="9" cy="7" r="3"/><path d="M2 21v-3a7 7 0 0 1 14 0v3M16 4a3 3 0 0 1 0 6M19 13a6 6 0 0 1 3 5v3"/>',
  layers:'<path d="m12 2 10 6-10 6L2 8zM2 12l10 6 10-6M2 16l10 6 10-6"/>',
  chart:'<path d="M5 20v-7m7 7V4m7 16V9" stroke-width="3"/>',
  bell:'<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>',
  chevron:'<path d="m9 5 7 7-7 7"/>',
  info:'<circle cx="12" cy="12" r="10"/><path d="M12 11v6m0-10h.01"/>',
  help:'<circle cx="12" cy="12" r="10"/><path d="M9 8a3 3 0 0 1 6 0c0 2-3 3-3 5m0 4h.01"/>',
  x:'<path d="M6 6l12 12M18 6 6 18"/>',
  phone:'<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92Z"/>',
  zap:'<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>'
};
function icon(name){return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]||icons.info}</svg>`;}
document.querySelectorAll('[data-icon]').forEach(el=>{el.innerHTML=icon(el.dataset.icon);});
const escape=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let CONNECTED_ID;
let toastTimeout;
function toast(text){const t=document.querySelector('#toast');t.textContent=text;t.hidden=false;clearTimeout(toastTimeout);toastTimeout=setTimeout(()=>{t.hidden=true;},6000);}
const fmt=d=>{if(!d||d==='Non renseigné')return'—';const dt=new Date(d);if(isNaN(dt))return d;return dt.toLocaleDateString(globalThis.SynapseI18n?.locale||'fr-FR');};
let collData=null;

document.addEventListener('click',e=>{const b=e.target.closest('[data-demo]');if(b)toast(b.dataset.demo);});

async function init(){
  try{
    const collRes=await fetch('/api/core/context');
    if (collRes.status === 401) { window.location.replace('index.html'); return; }
    if (!collRes.ok) throw new Error('Données indisponibles');
    collData=await collRes.json();
    CONNECTED_ID=collData.connectedUserId;
    const connected=collData.collaborateurs.find(e=>e.id===CONNECTED_ID);
    if(!connected)throw new Error('Utilisateur connecté introuvable');
    renderNavigation('profile', connected.role, collData);

    const [ssRes,collecteRes,demandeRes]=await Promise.all([
      fetch('/api/ged/self-service',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({empId:CONNECTED_ID,userId:CONNECTED_ID})}),
      fetch('/api/ged/collecte-get',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({empId:CONNECTED_ID,userId:CONNECTED_ID})}),
      fetch('/api/ged/demandes-list',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({userId:CONNECTED_ID})})
    ]);
    const ssData=await ssRes.json();
    if(!ssRes.ok)throw new Error(ssData.error||'Accès refusé');
    const collecteData=collecteRes.ok?await collecteRes.json():{collecte:null};
    const demandeData=demandeRes.ok?await demandeRes.json():{demandes:[]};

    document.querySelector('#ss-loading').hidden=true;
    document.querySelector('#ss-content').hidden=false;
    renderContent(ssData.info,ssData.workplace,connected,collecteData.collecte,demandeData.demandes||[]);
  }catch(err){
    document.querySelector('#ss-loading').hidden=true;
    document.querySelector('#ss-error').hidden=false;
    document.querySelector('#ss-error').textContent='Impossible de charger vos informations. Vérifiez que le serveur est lancé.';
  }
}

const coordonneeFieldNames={
  nom:'Nom',prenom:'Prénom',email:'E-mail professionnel',date_naissance:'Date de naissance',
  telephone_professionnel:'Téléphone professionnel',email_personnel:'E-mail personnel',
  telephone_personnel:'Téléphone personnel',adresse_personnelle:'Adresse personnelle',
  code_postal_personnel:'Code postal',ville_personnelle:'Ville',pays_personnel:'Pays'
};
const requestFieldNames={...coordonneeFieldNames};

function renderContent(info,workplace,connected,collecte,demandes){
  const container=document.querySelector('#ss-content');
  const myDemande=demandes.find(d=>d.empId===connected.id);
  const pendingMine=myDemande?.status==='pending';
  const demandeStatusHtml=myDemande?`<div class="ss-demande-status ${escape(myDemande.status||myDemande.statut)}">${(myDemande.status||myDemande.statut)==='pending'?'Votre demande de correction est en attente de traitement par le service RH.':(myDemande.status||myDemande.statut)==='approved'?'Votre demande a été approuvée et les informations ont été mises à jour.':(myDemande.status||myDemande.statut)==='rejected'?'Votre demande a été refusée par le service RH.':''}${myDemande.reviewMessage?`<p data-i18n-ignore>${escape(myDemande.reviewMessage)}</p>`:''}</div>`:'';

  const personal=buildPersonalSpace(collData);
  const canEdit=collData.role==='RH_ADMIN'&&!collData.proxy&&!collData.demo;
  const canRequest=['COLLABORATEUR','MANAGER'].includes(collData.role)&&!collData.proxy&&!collData.demo;
  const pendingRequests=demandes.filter(d=>d.status==='pending');
  const gtaDisabled=collData.proxy||collData.demo;
  const val=v=>(!v||v==='Non renseigné')?'—':v;
  const fullAddress=(street,zip,city,country)=>{
    const parts=[street,zip,city,country].filter(p=>p&&p!=='Non renseigné');
    return parts.length?parts.join(', '):'—';
  };
  const reviewQueue=canEdit?`<section class="card ss-card" id="ss-review-requests">
      <h2>${icon('bell')} Demandes de correction à traiter <span class="ss-request-count">${pendingRequests.length}</span></h2>
      ${pendingRequests.length?pendingRequests.map(d=>`<article class="ss-review-request">
        <h3 data-i18n-ignore>${escape(d.targetName||d.empId)} <small>· ${escape(d.empId)}</small></h3>
        <p class="muted">Reçue le ${fmt(d.submittedDate?.slice(0,10))}</p>
        <ul>${Object.entries(d.fields||{}).map(([key,value])=>`<li><strong>${escape(requestFieldNames[key]||key)} :</strong> <span data-i18n-ignore>${escape(d.previousFields?.[key]||"Non renseigné")} → ${escape(value)}</span></li>`).join('')}</ul>
        ${d.message?`<p><strong>Précision :</strong> <span data-i18n-ignore>${escape(d.message)}</span></p>`:''}
        <div class="ss-review-actions"><button type="button" class="primary" data-review-id="${escape(d.id)}" data-review-decision="approved">Approuver et mettre à jour</button><button type="button" class="secondary" data-review-id="${escape(d.id)}" data-review-decision="rejected">Refuser</button></div>
      </article>`).join(''):'<p class="muted">Aucune demande en attente.</p>'}
    </section>`:'';

  const money=value=>value==null?'Non renseigné':new Intl.NumberFormat(globalThis.SynapseI18n?.locale||'fr-FR',{style:'currency',currency:'EUR'}).format(value);
  const photoHtml=info.hasPhoto?`<img class="ss-photo" id="ss-photo-img" alt="Photo">`:`<div class="ss-photo-placeholder">${escape((info.prenom||'')[0]||'')}${escape((info.nom||'')[0]||'')}</div>`;
  const hour=new Date().getHours();
  const greeting=hour<18?'Bonjour':'Bonsoir';
  const gtaLink='modules.html?module=gta';
  const gtaNote=gtaDisabled?'<span class="ss-quick-note">Module en cours de construction</span>':'';
  const coordonneesForm=canEdit||canRequest?`<div class="ss-edit-form">
        ${canRequest?'<h3>Demander une correction</h3><p class="muted">Le service RH vérifiera les informations avant leur mise à jour.</p>':''}
        <form id="ss-demande-form">
          <label for="ss-nom">Nom</label>
          <div class="input-wrap"><span>${icon('user')}</span><input id="ss-nom" type="text" value="${escape(info.nom||'')}" placeholder="Nom" required ${pendingMine?'disabled':''}></div>
          <label for="ss-prenom">Prénom</label>
          <div class="input-wrap"><span>${icon('user')}</span><input id="ss-prenom" type="text" value="${escape(info.prenom||'')}" placeholder="Prénom" required ${pendingMine?'disabled':''}></div>
          <label for="ss-email">E-mail professionnel</label>
          <div class="input-wrap"><span>${icon('mail')}</span><input id="ss-email" type="email" value="${escape(info.email&&info.email!=='Non renseigné'?info.email:'')}" placeholder="Email professionnel" required ${pendingMine?'disabled':''}></div>
          <label for="ss-naissance">Date de naissance</label>
          <div class="input-wrap"><span>${icon('calendar')}</span><input id="ss-naissance" type="date" value="${escape(info.date_naissance&&info.date_naissance!=='Non renseigné'?info.date_naissance:'')}" ${pendingMine?'disabled':''}></div>
          <label for="ss-tel-pro">Téléphone professionnel</label>
          <div class="input-wrap"><span>${icon('phone')}</span><input id="ss-tel-pro" type="tel" value="${escape(info.telephone_professionnel||'')}" placeholder="Téléphone professionnel" ${pendingMine?'disabled':''}></div>
          <label for="ss-email-perso">E-mail personnel</label>
          <div class="input-wrap"><span>${icon('mail')}</span><input id="ss-email-perso" type="email" value="${escape(info.email_personnel||'')}" placeholder="Email personnel" ${pendingMine?'disabled':''}></div>
          <label for="ss-tel-perso">Téléphone personnel</label>
          <div class="input-wrap"><span>${icon('phone')}</span><input id="ss-tel-perso" type="tel" value="${escape(info.telephone_personnel||'')}" placeholder="Téléphone personnel" ${pendingMine?'disabled':''}></div>
          <label for="ss-adr">Adresse personnelle</label>
          <div class="input-wrap"><span>${icon('home')}</span><input id="ss-adr" type="text" value="${escape(info.adresse_personnelle||'')}" placeholder="Adresse personnelle" ${pendingMine?'disabled':''}></div>
          <div class="ss-form-row">
            <div><label for="ss-cp">Code postal</label><div class="input-wrap"><input id="ss-cp" type="text" value="${escape(info.code_postal_personnel||'')}" placeholder="Code postal" ${pendingMine?'disabled':''}></div></div>
            <div><label for="ss-ville">Ville</label><div class="input-wrap"><input id="ss-ville" type="text" value="${escape(info.ville_personnelle||'')}" placeholder="Ville" ${pendingMine?'disabled':''}></div></div>
          </div>
          <label for="ss-pays">Pays</label>
          <div class="input-wrap"><input id="ss-pays" type="text" value="${escape(info.pays_personnel||'')}" placeholder="Pays" ${pendingMine?'disabled':''}></div>
          ${canRequest?`<label for="ss-request-message">Précision (facultatif)</label><textarea id="ss-request-message" maxlength="1000" rows="3" placeholder="Ajoutez un contexte utile au service RH" ${pendingMine?'disabled':''}></textarea>`:''}
          <button type="submit" class="primary" ${pendingMine?'disabled':''}>${canEdit?'Enregistrer les modifications':'Envoyer ma demande au RH'}</button>
        </form>
        ${demandeStatusHtml}
      </div>`:'';

  container.innerHTML=`
    <div class="ss-greeting" id="ss-greeting">
      <div class="ss-greeting-identity">${photoHtml}<div><h1>${greeting}, ${escape(info.prenom)}</h1><p>${escape(connected.intitule_poste)} · ${escape(collData?.services?.[connected.code_service]||connected.code_service)}</p></div></div>
    </div>
    <section class="card ss-card ss-quick-actions" id="ss-quick-actions">
      <h2>${icon('zap')} Accès rapides</h2>
      <div class="ss-quick-grid">
        <a class="ss-quick-action${gtaDisabled?' disabled':''}" href="${gtaDisabled?'#':gtaLink}" ${gtaDisabled?'data-demo="Le module Temps & activités est en cours de construction."':''}><span class="ss-quick-icon">${icon('calendar')}</span><span class="ss-quick-label">Poser un congé</span></a>
        <a class="ss-quick-action${gtaDisabled?' disabled':''}" href="${gtaDisabled?'#':gtaLink}" ${gtaDisabled?'data-demo="Le module Temps & activités est en cours de construction."':''}><span class="ss-quick-icon">${icon('clock')}</span><span class="ss-quick-label">Signaler une absence</span></a>
        <a class="ss-quick-action" href="#ss-docs"><span class="ss-quick-icon">${icon('document')}</span><span class="ss-quick-label">Consulter mes bulletins</span></a>
        <a class="ss-quick-action" href="#ss-coordonnees"><span class="ss-quick-icon">${icon('mail')}</span><span class="ss-quick-label">Mettre à jour mes coordonnées</span></a>
      </div>
      ${gtaNote}
    </section>
    <section class="card ss-card ss-demarches" id="ss-demarches">
      <h2>${icon('check')} Mes démarches</h2>
      ${pendingMine?`<div class="ss-demarche-item"><span class="ged-statut en_attente">En attente</span><div><strong>Demande de correction de fiche</strong><p class="muted">Soumise le ${fmt(myDemande.submittedDate?.slice(0,10))} — en attente de traitement par le service RH.</p></div></div>`:'<p class="muted ss-demarches-empty">Aucune démarche en cours. Les demandes de congés et d’absences seront disponibles avec le module Temps & activités.</p>'}
    </section>
    <section class="card ss-card" id="ss-info">
      <h2>${icon('user')} Mes informations personnelles</h2>
      <div class="ss-photo-row">${photoHtml}<div><h3 style="font-size:18px;margin:0">${escape(info.prenom)} ${escape(info.nom)}</h3><p style="font-size:13px;color:var(--muted);margin:4px 0 0">${escape(connected.intitule_poste)} · ${escape(collData?.services?.[connected.code_service]||connected.code_service)}</p></div></div>
      <dl class="ss-info-grid">
        <div><dt>Email professionnel</dt><dd>${escape(info.email||'—')}</dd></div>
        <div><dt>Date de naissance</dt><dd>${fmt(info.date_naissance)}</dd></div>
      </dl>
      ${coordonneesForm}
    </section>
${reviewQueue}
    <section class="card ss-card" id="ss-coordonnees">
      <h2>${icon('mail')} Coordonnées</h2>
      <p class="muted small" style="margin-bottom:14px">Ces informations sont visibles uniquement par vous.</p>
      <dl class="ss-info-grid">
        <div><dt>Email professionnel</dt><dd>${escape(val(info.email))}</dd></div>
        <div><dt>Téléphone professionnel</dt><dd>${escape(val(info.telephone_professionnel))}</dd></div>
        <div><dt>Email personnel</dt><dd>${escape(val(info.email_personnel))}</dd></div>
        <div><dt>Téléphone personnel</dt><dd>${escape(val(info.telephone_personnel))}</dd></div>
        <div><dt>Adresse personnelle</dt><dd>${escape(val(info.adresse_personnelle))}</dd></div>
        <div><dt>Code postal</dt><dd>${escape(val(info.code_postal_personnel))}</dd></div>
        <div><dt>Ville</dt><dd>${escape(val(info.ville_personnelle))}</dd></div>
        <div><dt>Pays</dt><dd>${escape(val(info.pays_personnel))}</dd></div>
      </dl>
      ${(canEdit||canRequest)?`<button type="button" class="secondary personal-section-link" data-scroll-to="ss-info">${canEdit?'Modifier mes coordonnées':'Demander une correction de mes coordonnées'} →</button>`:''}
    </section>
    <section class="card ss-card" id="ss-workplace">
      <h2>${icon('home')} Lieu de travail</h2>
      <dl class="ss-info-grid">
        <div><dt>Établissement</dt><dd>${escape(val(workplace?.libelle_etablissement))}</dd></div>
        <div><dt>Code établissement</dt><dd>${escape(val(workplace?.code_etablissement))}</dd></div>
        <div><dt>Adresse professionnelle</dt><dd>${escape(val(workplace?.adresse_professionnelle))}</dd></div>
        <div><dt>Code postal</dt><dd>${escape(val(workplace?.code_postal_professionnel))}</dd></div>
        <div><dt>Ville</dt><dd>${escape(val(workplace?.ville_professionnelle))}</dd></div>
        <div><dt>Pays</dt><dd>${escape(val(workplace?.pays_professionnel))}</dd></div>
      </dl>
    </section>
    <section class="card ss-card" id="ss-contract">
      <h2>${icon('document')} Mon contrat</h2>
      <dl class="ss-info-grid">
        <div><dt>Matricule</dt><dd>${escape(connected.id)}</dd></div>
        <div><dt>Poste</dt><dd>${escape(connected.intitule_poste||'Non renseigné')}</dd></div>
        <div><dt>Type de contrat</dt><dd>${escape(connected.type_contrat||'Non renseigné')}</dd></div>
        <div><dt>Date d’entrée</dt><dd>${fmt(connected.date_embauche)}</dd></div>
        <div><dt>Ancienneté</dt><dd>${formatSeniority(connected.date_embauche)}</dd></div>
        <div><dt>Date de fin</dt><dd>${connected.date_fin_contrat?fmt(connected.date_fin_contrat):'Non renseignée / sans échéance'}</dd></div>
        <div><dt>Temps de travail</dt><dd>${connected.taux_temps_travail!=null?formatIndicator(connected.taux_temps_travail*100,'%'):'Non renseigné'}</dd></div>
        <div><dt>Classification</dt><dd>${personal.provider?'Non applicable':escape(connected.classification||'Non renseignée')}</dd></div>
        <div><dt>${personal.provider?'Honoraires mensuels':'Salaire brut mensuel'}</dt><dd>${escape(money(personal.provider?connected.honoraires_mensuels:connected.salaire_brut_mensuel))}</dd></div>
      </dl>
    </section>
    <section class="card ss-card" id="ss-organization">
      <h2>${icon('layers')} Ma place dans l’organisation</h2>
      <dl class="ss-info-grid">
        <div><dt>Entité juridique</dt><dd>${escape(personal.legalEntity)}</dd></div>
        <div><dt>Direction de rattachement</dt><dd>${escape(personal.direction||'Non renseignée')}</dd></div>
        <div><dt>Service</dt><dd>${escape(personal.department)}</dd></div>
        <div><dt>Équipe / responsable direct</dt><dd>${escape(personal.team)}</dd></div>
      </dl>
      <a class="text-button" href="core-rh.html?view=collaborateurs#organigramme">Voir mon équipe dans l’organigramme →</a>
    </section>
    <section class="card ss-card ss-reporting" id="ss-reporting">
      <h2>${icon('users')} Ma ligne hiérarchique</h2>
      <ol class="personal-reporting-line">${personal.chain.map(person=>`<li class="${person.id===connected.id?'is-current':''}"><span class="reporting-avatar" aria-hidden="true">${escape((person.prenom||'')[0]||'')}${escape((person.nom||'')[0]||'')}</span><div><strong>${escape(person.prenom||'')} ${escape(person.nom||'')}${person.id===connected.id?' <span class="reporting-you">Vous</span>':''}</strong><p>${escape(person.intitule_poste||'Poste non renseigné')}</p></div></li>`).join('')}</ol>
    </section>
    <section class="card ss-card" id="ss-docs">
      <h2>${icon('document')} Documents</h2>
      <div class="personal-doc-tabs" role="group" aria-label="Catégories de documents"><button type="button" data-doc-filter="all" aria-pressed="true">Tous</button><button type="button" data-doc-filter="pay" aria-pressed="false">Bulletins de paie</button><button type="button" data-doc-filter="contract" aria-pressed="false">Contrats et attestations</button><button type="button" data-doc-filter="embauche" aria-pressed="false">Pièces d’embauche</button></div>
      <div id="ss-collecte-status"></div>
      <div id="ss-docs-list" class="ss-docs-list"><p class="muted">Chargement des documents…</p></div>
      <div id="ss-upload-area"></div>
    </section>
    <section class="card ss-card" id="ss-performance">
      <h2>${icon('chart')} Mes entretiens et performances</h2>
      <p class="muted">Retrouvez l’espace consacré à vos entretiens, objectifs et évaluations.</p>
      <a class="secondary personal-section-link" href="modules.html?module=performance">Ouvrir mes entretiens et performances →</a>
    </section>
  `;

  if(info.hasPhoto)loadPhoto(connected.id,true);
  const requestForm = document.querySelector('#ss-demande-form');
  if(requestForm)requestForm.addEventListener('submit',e=>submitDemande(e,connected,canEdit,info));
  document.querySelectorAll('[data-review-id]').forEach(button=>button.addEventListener('click',()=>reviewDemande(button)));
  document.querySelectorAll('[data-scroll-to]').forEach(btn=>btn.addEventListener('click',()=>{const el=document.getElementById(btn.dataset.scrollTo);if(el)el.scrollIntoView({behavior:'smooth',block:'start'});}));
  renderCollecte(collecte,connected);
  loadEmbaucheDocs(connected);
}

async function loadPhoto(empId,greeting){
  try{
    const res=await fetch('/api/ged/photo',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({empId,userId:CONNECTED_ID})});
    if(res.ok){const blob=await res.blob();const url=URL.createObjectURL(blob);const sel=greeting?'#ss-greeting img.ss-photo':'#ss-photo-img';document.querySelectorAll(sel).forEach(img=>img.src=url);}
  }catch{/* pas de photo */}
}

function renderCollecte(collecte,connected){
  const box=document.querySelector('#ss-collecte-status');
  if(!collecte){
    box.innerHTML=`<div class="ss-demande-notice">Aucune collecte de pièces d'embauche n'est ouverte actuellement. Le service RH vous notifiera lorsqu'une collecte sera disponible.</div>`;
    document.querySelector('#ss-upload-area').innerHTML='';
    return;
  }
  const pieces=collecte.piecesDemandees||[];
  const piecesHtml=pieces.length?pieces.map(p=>`<div class="collecte-piece"><span>${icon('document')}</span>${escape(p)}<span class="ged-statut non_confirme">À fournir</span></div>`).join(''):'';
  box.innerHTML=`
    <div class="collecte-info open">${icon('check')}<div><strong>Collecte ouverte</strong> — Vous pouvez déposer vos pièces d'embauche.</div></div>
    ${piecesHtml?`<div class="collecte-pieces">${piecesHtml}</div>`:''}
  `;
  if (collData.proxy || collData.demo) return;
  document.querySelector('#ss-upload-area').innerHTML=`
    <div class="ss-upload-cta">
      <div class="ged-drop-zone" id="ss-drop-zone">
        ${icon('upload')}
        <p><strong>Déposez vos fichiers ici</strong> ou cliquez pour parcourir</p>
        <p class="muted">PDF, JPG, PNG — 10 Mo max par fichier</p>
        <input type="file" id="ss-file-input" accept=".pdf,.jpg,.jpeg,.png" multiple hidden>
      </div>
      <div id="ss-upload-list" class="ged-upload-list"></div>
    </div>
  `;
  const dz=document.querySelector('#ss-drop-zone');
  const fi=document.querySelector('#ss-file-input');
  if(dz&&fi){
    dz.addEventListener('click',()=>fi.click());
    dz.addEventListener('dragover',e=>{e.preventDefault();dz.classList.add('dragover');});
    dz.addEventListener('dragleave',()=>dz.classList.remove('dragover'));
    dz.addEventListener('drop',e=>{e.preventDefault();dz.classList.remove('dragover');handleFiles(e.dataTransfer.files,connected);});
    fi.addEventListener('change',()=>handleFiles(fi.files,connected));
  }
}

async function loadEmbaucheDocs(connected){
  try{
    const res=await fetch('/api/ged/list',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({empId:connected.id,userId:connected.id})});
    const data=await res.json();
    if(!res.ok)throw new Error(data.error||'Documents indisponibles');
    const allDocs=(data.documents||[]).filter(d=>!d.deleted);
    function renderDocuments(filter='all'){
    const docs=allDocs.filter(d=>filter==='all'||filter==='pay'&&d.category==='Bulletins de paie'||filter==='embauche'&&d.space==='embauche'||filter==='contract'&&['Contrats et avenants','Attestations et courriers'].includes(d.category));
    const box=document.querySelector('#ss-docs-list');
    if(!docs.length){box.innerHTML='<p class="muted">Aucun document visible pour le moment.</p>';return;}
    box.innerHTML=docs.map(d=>{
      const statutLabel=d.statut==='a_verifier'?'En attente':d.statut==='accepte'?'Accepté':d.statut==='a_remplacer'?'À remplacer':'—';
      const statutClass=d.statut==='a_verifier'?'en_attente':d.statut==='accepte'?'accepte':d.statut==='a_remplacer'?'rejete':'non_confirme';
      const confBadge=d.space!=='embauche'?'':d.embaucheConfirmed?`<span class="ged-statut confirme">Provenance confirmée</span>`:`<span class="ged-statut non_confirme">Non confirmée</span>`;
      return `<div class="ged-doc-card"><div class="ged-doc-top">${icon('document')}<span class="ged-doc-name">${escape(d.filename)}</span></div><p class="muted small">${escape(d.category||'Document')}</p><div class="ged-doc-badges"><span class="ged-statut ${statutClass}">${statutLabel}</span>${confBadge}</div><div class="ged-doc-actions"><button data-doc-download="${escape(d.docId)}">${icon('download')} Télécharger</button></div></div>`;
    }).join('');
    document.querySelectorAll('[data-doc-download]').forEach(b=>b.addEventListener('click',async()=>{
      const res=await fetch('/api/ged/download',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({docId:b.dataset.docDownload,userId:connected.id})});
      if(res.ok){const blob=await res.blob();const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=docs.find(doc=>doc.docId===b.dataset.docDownload)?.filename||'document';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
      else{const err=await res.json();toast(err.error||'Téléchargement impossible.');}
    }));
    }
    renderDocuments();
    document.querySelectorAll('[data-doc-filter]').forEach(button=>button.onclick=()=>{document.querySelectorAll('[data-doc-filter]').forEach(item=>item.setAttribute('aria-pressed',String(item===button)));renderDocuments(button.dataset.docFilter);});
  }catch{const box=document.querySelector('#ss-docs-list');if(box)box.innerHTML='<p class="muted">Impossible de charger vos documents.</p>';}
}

async function handleFiles(files,connected){
  const list=document.querySelector('#ss-upload-list');
  if(!list)return;
  for(const file of files){
    const item=document.createElement('div');
    item.className='ged-upload-item';
    item.innerHTML=`${icon('document')}<span style="min-width:120px;max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escape(file.name)}</span><div class="progress"><div class="progress-bar" style="width:0%"></div></div>`;
    list.appendChild(item);
    const bar=item.querySelector('.progress-bar');
    try{
      const base64=await fileToBase64(file);
      const res=await fetch('/api/ged/upload',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({empId:connected.id,filename:file.name,category:"Autres pièces d'embauche",space:'embauche',base64Content:base64,mimeType:file.type,userId:connected.id})});
      const result=await res.json();
      if(res.ok&&result.success!==false){bar.style.width='100%';bar.classList.add('done');}
      else{bar.classList.add('fail');item.insertAdjacentHTML('beforeend',`<span class="ss-upload-error">${escape(result.error||'Échec')}</span>`);}
    }catch{bar.classList.add('fail');item.insertAdjacentHTML('beforeend',`<span class="ss-upload-error">Erreur réseau</span>`);}
  }
  loadEmbaucheDocs(connected);
}

function fileToBase64(file){
  return new Promise((resolve,reject)=>{
    const r=new FileReader();
    r.onload=()=>{const s=r.result;const i=s.indexOf(',');resolve(i>=0?s.slice(i+1):s);};
    r.onerror=reject;
    r.readAsDataURL(file);
  });
}

async function submitDemande(e,connected,canEdit,info){
  e.preventDefault();
  const proposed={
    nom:document.querySelector('#ss-nom').value.trim(),
    prenom:document.querySelector('#ss-prenom').value.trim(),
    email:document.querySelector('#ss-email').value.trim(),
    date_naissance:document.querySelector('#ss-naissance').value,
    telephone_professionnel:document.querySelector('#ss-tel-pro')?.value.trim()||'',
    email_personnel:document.querySelector('#ss-email-perso')?.value.trim()||'',
    telephone_personnel:document.querySelector('#ss-tel-perso')?.value.trim()||'',
    adresse_personnelle:document.querySelector('#ss-adr')?.value.trim()||'',
    code_postal_personnel:document.querySelector('#ss-cp')?.value.trim()||'',
    ville_personnelle:document.querySelector('#ss-ville')?.value.trim()||'',
    pays_personnel:document.querySelector('#ss-pays')?.value.trim()||''
  };
  const fields=canEdit?proposed:Object.fromEntries(Object.entries(proposed).filter(([key,value])=>{
    const raw=info[key]&&info[key]!=='Non renseigné'?String(info[key]).trim():'';
    const original=key==='email'||key==='email_personnel'?raw.toLocaleLowerCase('fr-FR'):raw;
    const next=key==='email'||key==='email_personnel'?String(value).trim().toLocaleLowerCase('fr-FR'):String(value).trim();
    return next!==original && next!=='';
  }));
  if(!Object.keys(fields).length){toast('Aucune information n’a été modifiée.');return;}
  const payload={
    empId:connected.id,
    fields,
    message:document.querySelector('#ss-request-message')?.value.trim()||''
  };
  const button=e.currentTarget.querySelector('button[type=submit]');button.disabled=true;
  try{
    const endpoint=canEdit?'/api/core/self':'/api/ged/demande-submit';
    const res=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
    const result=await res.json();
    if(res.ok){toast(canEdit?'Vos informations ont été enregistrées.':'Votre demande a été transmise au service RH.');await init();}
    else{toast(result.error||'Impossible d’enregistrer la demande.');}
  }catch{toast('Erreur réseau lors de l’enregistrement.');}finally{button.disabled=false;}
}

async function reviewDemande(button){
  const {reviewId:id,reviewDecision:decision}=button.dataset;
  const isApproval=decision==='approved';
  if(isApproval&&!window.confirm('Approuver cette demande et mettre à jour les informations personnelles ?'))return;
  button.disabled=true;
  try{
    const res=await fetch('/api/ged/demande-review',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,decision})});
    const result=await res.json();
    if(res.ok){toast(isApproval?'Demande approuvée et fiche mise à jour.':'Demande refusée.');await init();}
    else{toast(result.error||'Impossible de traiter cette demande.');}
  }catch{toast('Erreur réseau lors du traitement de la demande.');}finally{button.disabled=false;}
}

init();
