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
  x:'<path d="M6 6l12 12M18 6 6 18"/>'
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
    renderContent(ssData.info,connected,collecteData.collecte,demandeData.demandes||[]);
  }catch(err){
    document.querySelector('#ss-loading').hidden=true;
    document.querySelector('#ss-error').hidden=false;
    document.querySelector('#ss-error').textContent='Impossible de charger vos informations. Vérifiez que le serveur est lancé.';
  }
}

function renderContent(info,connected,collecte,demandes){
  const container=document.querySelector('#ss-content');
  const myDemande=demandes.find(d=>d.empId===connected.id);
  const pendingMine=myDemande?.status==='pending';
  const demandeStatusHtml=myDemande?`<div class="ss-demande-status ${escape(myDemande.status||myDemande.statut)}">${(myDemande.status||myDemande.statut)==='pending'?'Votre demande de correction est en attente de traitement par le service RH.':(myDemande.status||myDemande.statut)==='approved'?'Votre demande a été approuvée et les informations ont été mises à jour.':(myDemande.status||myDemande.statut)==='rejected'?'Votre demande a été refusée par le service RH.':''}${myDemande.reviewMessage?`<p data-i18n-ignore>${escape(myDemande.reviewMessage)}</p>`:''}</div>`:'';

  const personal=buildPersonalSpace(collData);
  const canEdit=collData.role==='RH_ADMIN'&&!collData.proxy&&!collData.demo;
  const canRequest=['COLLABORATEUR','MANAGER'].includes(collData.role)&&!collData.proxy&&!collData.demo;
  const pendingRequests=demandes.filter(d=>d.status==='pending');
  const requestFieldNames={nom:'Nom',prenom:'Prénom',email:'E-mail',date_naissance:'Date de naissance'};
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

  container.innerHTML=`
    <section class="card ss-card" id="ss-info">
      <h2>${icon('user')} Mes informations personnelles</h2>
      <div class="ss-photo-row">${photoHtml}<div><h3 style="font-size:18px;margin:0">${escape(info.prenom)} ${escape(info.nom)}</h3><p style="font-size:13px;color:var(--muted);margin:4px 0 0">${escape(connected.intitule_poste)} · ${escape(collData?.services?.[connected.code_service]||connected.code_service)}</p></div></div>
      <dl class="ss-info-grid">
        <div><dt>Email</dt><dd>${escape(info.email||'—')}</dd></div>
        <div><dt>Date de naissance</dt><dd>${fmt(info.date_naissance)}</dd></div>
      </dl>
      ${canEdit||canRequest?`<div class="ss-edit-form">
        ${canRequest?'<h3>Demander une correction</h3><p class="muted">Le service RH vérifiera les informations avant leur mise à jour.</p>':''}
        <form id="ss-demande-form">
          <label for="ss-nom">Nom</label>
          <div class="input-wrap"><span>${icon('user')}</span><input id="ss-nom" type="text" value="${escape(info.nom||'')}" placeholder="Nom" required ${pendingMine?'disabled':''}></div>
          <label for="ss-prenom">Prénom</label>
          <div class="input-wrap"><span>${icon('user')}</span><input id="ss-prenom" type="text" value="${escape(info.prenom||'')}" placeholder="Prénom" required ${pendingMine?'disabled':''}></div>
          <label for="ss-email">Email</label>
          <div class="input-wrap"><span>${icon('mail')}</span><input id="ss-email" type="email" value="${escape(info.email&&info.email!=='Non renseigné'?info.email:'')}" placeholder="Email" required ${pendingMine?'disabled':''}></div>
          <label for="ss-naissance">Date de naissance</label>
          <div class="input-wrap"><span>${icon('calendar')}</span><input id="ss-naissance" type="date" value="${escape(info.date_naissance&&info.date_naissance!=='Non renseigné'?info.date_naissance:'')}" ${pendingMine?'disabled':''}></div>
          ${canRequest?`<label for="ss-request-message">Précision (facultatif)</label><textarea id="ss-request-message" maxlength="1000" rows="3" placeholder="Ajoutez un contexte utile au service RH" ${pendingMine?'disabled':''}></textarea>`:''}
          <button type="submit" class="primary" ${pendingMine?'disabled':''}>${canEdit?'Enregistrer les modifications':'Envoyer ma demande au RH'}</button>
        </form>
        ${demandeStatusHtml}
      </div>`:''}
    </section>
${reviewQueue}
    <section class="card ss-card" id="ss-embauche">
      <h2>${icon('document')} Mes documents</h2>
      <div class="personal-doc-tabs" role="group" aria-label="Catégories de documents"><button type="button" data-doc-filter="all" aria-pressed="true">Tous</button><button type="button" data-doc-filter="pay" aria-pressed="false">Bulletins de paie</button><button type="button" data-doc-filter="contract" aria-pressed="false">Contrats et attestations</button><button type="button" data-doc-filter="embauche" aria-pressed="false">Pièces d’embauche</button></div>
      <div id="ss-collecte-status"></div>
      <div id="ss-docs" class="ss-docs-list"><p class="muted">Chargement des documents…</p></div>
      <div id="ss-upload-area"></div>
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
    <section class="card ss-card" id="ss-performance">
      <h2>${icon('chart')} Mes entretiens et performances</h2>
      <p class="muted">Retrouvez l’espace consacré à vos entretiens, objectifs et évaluations.</p>
      <a class="secondary personal-section-link" href="modules.html?module=performance">Ouvrir mes entretiens et performances →</a>
    </section>
  `;

  if(info.hasPhoto)loadPhoto(connected.id);
  const requestForm = document.querySelector('#ss-demande-form');
  if(requestForm)requestForm.addEventListener('submit',e=>submitDemande(e,connected,canEdit,info));
  document.querySelectorAll('[data-review-id]').forEach(button=>button.addEventListener('click',()=>reviewDemande(button)));
  renderCollecte(collecte,connected);
  loadEmbaucheDocs(connected);
}

async function loadPhoto(empId){
  try{
    const res=await fetch('/api/ged/photo',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({empId,userId:CONNECTED_ID})});
    if(res.ok){const blob=await res.blob();const url=URL.createObjectURL(blob);const img=document.querySelector('#ss-photo-img');if(img)img.src=url;}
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
    const box=document.querySelector('#ss-docs');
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
  }catch{document.querySelector('#ss-docs').innerHTML='<p class="muted">Impossible de charger vos documents.</p>';}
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
    date_naissance:document.querySelector('#ss-naissance').value
  };
  const fields=canEdit?proposed:Object.fromEntries(Object.entries(proposed).filter(([key,value])=>{
    const raw=info[key]&&info[key]!=='Non renseigné'?String(info[key]).trim():'';
    const original=key==='email'?raw.toLocaleLowerCase('fr-FR'):raw;
    const next=key==='email'?String(value).trim().toLocaleLowerCase('fr-FR'):String(value).trim();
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
