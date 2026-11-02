// Core RH — logique du module. Données fictives, aucune base, aucune authentification réelle.
const iconPaths = {
  home:'<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
  user:'<circle cx="12" cy="7" r="4"/><path d="M4 22v-3a8 8 0 0 1 16 0v3"/>',
  users:'<circle cx="9" cy="7" r="3"/><path d="M2 21v-3a7 7 0 0 1 14 0v3M16 4a3 3 0 0 1 0 6M19 13a6 6 0 0 1 3 5v3"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 2v6m10-6v6M3 11h18"/>',
  chart:'<path d="M5 20v-7m7 7V4m7 16V9" stroke-width="3"/>',
  layers:'<path d="m12 2 10 6-10 6L2 8zM2 12l10 6 10-6M2 16l10 6 10-6"/>',
  lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V6a4 4 0 0 1 8 0v4m-4 4v3"/>',
  mail:'<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m3 5 9 7 9-7"/>',
  eye:'<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  help:'<circle cx="12" cy="12" r="10"/><path d="M9 8a3 3 0 0 1 6 0c0 2-3 3-3 5m0 4h.01"/>',
  info:'<circle cx="12" cy="12" r="10"/><path d="M12 11v6m0-10h.01"/>',
  bell:'<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>',
  chevron:'<path d="m9 5 7 7-7 7"/>',
  check:'<path d="m5 12 4 4L19 6"/>',
  clock:'<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  document:'<path d="M14 2H5v20h14V7zM14 2v5h5M8 11h8m-8 4h8m-8 4h4"/>',
  download:'<path d="M12 3v12m0 0 4-4m-4 4-4-4M5 21h14"/>',
  upload:'<path d="M12 21V9m0 0 4 4m-4-4-4 4M5 3h14"/>',
  warning:'<path d="M12 3 2 20h20L12 3zM12 9v5m0 4h.01"/>',
  briefcase:'<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  heart:'<path d="M12 21s-7-4.5-9.5-9A5 5 0 0 1 12 6a5 5 0 0 1 9.5 6c-2.5 4.5-9.5 9-9.5 9z"/>',
  folder:'<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>'
};
function icon(name){return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${iconPaths[name]||iconPaths.document}</svg>`;}
document.querySelectorAll('[data-icon]').forEach(el=>{el.innerHTML=icon(el.dataset.icon);});

const escape=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let toastTimeout;
function message(text){const toast=document.querySelector('#toast');toast.textContent=text;toast.hidden=false;clearTimeout(toastTimeout);toastTimeout=setTimeout(()=>{toast.hidden=true;},7000);}
document.addEventListener('click',e=>{const b=e.target.closest('[data-demo]');if(b)message(b.dataset.demo);});

const TODAY=new Date('2026-11-02');
const MS_DAY=86400000;
function daysBetween(a,b){return Math.round((new Date(b)-new Date(a))/MS_DAY);}
function fmt(date){if(!date)return '—';const d=new Date(date);return d.toLocaleDateString('fr-FR');}
function periodeEssaiMois(classification){return classification==='Cadre'?4:classification==='TAM'?3:2;}
function addMonths(date,months){const d=new Date(date);d.setMonth(d.getMonth()+months);return d.toISOString().slice(0,10);}

// Périmètre visible selon le rôle (démo : RH_ADMIN voit tout, MANAGER son équipe, COLLABORATEUR lui-même).
function scopeEmployees(all,connected){
  if(connected.role==='RH_ADMIN')return all;
  if(connected.role==='MANAGER')return all.filter(e=>e.id_manager===connected.id||e.id===connected.id);
  return all.filter(e=>e.id===connected.id);
}

let DATA=null,SCOPE=null,SELECTED_ID=null,ARCHIVES={};
let generatedDocs=[];

async function init(){
  try{
    const res=await fetch('data/collaborateurs.json');
    if(!res.ok)throw new Error('Données indisponibles');
    DATA=await res.json();
    const connected=DATA.collaborateurs.find(e=>e.id===DATA.connectedUserId);
    SCOPE=scopeEmployees(DATA.collaborateurs,connected);
    document.querySelector('#user-role').textContent=connected.role==='RH_ADMIN'?'RH_ADMIN — Tous les dossiers':connected.role==='MANAGER'?'MANAGER — Mon équipe':'COLLABORATEUR — Mon dossier';
    buildNavigation();
    buildDossiers();
    buildAlertes();
    buildDocuments();
    buildOrganigramme();
    buildAnalytics();
    buildMedicales();
    setupTabs();
    setupSearch();
  }catch(err){document.querySelector('#core-load-error').hidden=false;console.error(err);}
}

function buildNavigation(){
  const nav=document.querySelector('#navigation');
  const items=[
    {label:'Accueil',href:'accueil.html',icon:'home',active:false},
    {label:'Core RH',href:'core-rh.html',icon:'layers',active:true},
    {label:'Mon tableau de bord',demo:'Le tableau de bord personnel reste à développer.',icon:'user'},
    {label:'Annuaires & Organigrammes',demo:"L'organigramme est disponible dans l'onglet dédié de Core RH.",icon:'users'},
    {label:'Temps et activités',demo:'Temps et activités est un socle obligatoire. Ses fonctions restent à développer.',icon:'calendar'},
    {label:'Entretien & performance',demo:'Module à venir · Étape 2.',icon:'chart'}
  ];
  nav.innerHTML=items.map(it=>{
    const body=`${icon(it.icon)}<span>${escape(it.label)}</span>`;
    if(it.href)return `<a href="${it.href}" class="nav-item ${it.active?'active':''}" ${it.active?'aria-current="page"':''}>${body}</a>`;
    return `<button class="nav-item" data-demo="${escape(it.demo)}">${body}</button>`;
  }).join('');
  nav.querySelectorAll('[data-icon]').forEach(el=>{el.innerHTML=icon(el.dataset.icon);});
}

// ---- Onglets ----
function setupTabs(){
  document.querySelectorAll('.core-tabs [role="tab"]').forEach(tab=>{
    tab.addEventListener('click',()=>{
      document.querySelectorAll('.core-tabs [role="tab"]').forEach(t=>{t.classList.remove('active');t.setAttribute('aria-selected','false');});
      tab.classList.add('active');tab.setAttribute('aria-selected','true');
      document.querySelectorAll('.tab-panel').forEach(p=>p.hidden=true);
      document.querySelector(`#tab-${tab.dataset.tab}`).hidden=false;
    });
  });
}

// ---- 8.1 Dossiers & GED ----
function buildDossiers(){
  const services=[...new Set(SCOPE.map(e=>e.code_service))];
  const sel=document.querySelector('#dossier-filter-service');
  sel.innerHTML='<option value="">Tous les services</option>'+services.map(s=>`<option value="${escape(s)}">${escape(DATA.services[s]||s)}</option>`).join('');
  renderDossiers();
  sel.addEventListener('change',renderDossiers);
}
function renderDossiers(){
  const q=(document.querySelector('#dossier-search').value||'').toLowerCase();
  const svc=document.querySelector('#dossier-filter-service').value;
  const rows=SCOPE.filter(e=>{
    const matchQ=!q||(`${e.prenom} ${e.nom} ${e.intitule_poste}`.toLowerCase().includes(q));
    const matchS=!svc||e.code_service===svc;
    return matchQ&&matchS;
  });
  document.querySelector('#dossier-rows').innerHTML=rows.length?rows.map(e=>`<tr data-id="${escape(e.id)}" class="${SELECTED_ID===e.id?'sel':''}"><td><span class="person"><span class="initials">${escape(e.id)}</span>${escape(e.prenom)} ${escape(e.nom)}</span></td><td>${escape(e.intitule_poste)}</td><td>${escape(e.type_contrat)}</td><td>${escape(DATA.services[e.code_service]||e.code_service)}</td></tr>`).join(''):'<tr><td colspan="4" class="muted">Aucun dossier.</td></tr>';
  document.querySelectorAll('#dossier-rows tr[data-id]').forEach(r=>r.addEventListener('click',()=>{SELECTED_ID=r.dataset.id;renderDossiers();renderDetail();}));
  if(!SELECTED_ID&&rows[0]){SELECTED_ID=rows[0].id;renderDossiers();renderDetail();}
  else if(SELECTED_ID&&!rows.find(r=>r.dataset.id===SELECTED_ID)){SELECTED_ID=rows[0]?.id||null;renderDossiers();renderDetail();}
}
function renderDetail(){
  const box=document.querySelector('#dossier-detail');
  if(!SELECTED_ID){box.innerHTML='<p class="muted">Sélectionnez un collaborateur pour afficher son dossier.</p>';return;}
  const e=DATA.collaborateurs.find(c=>c.id===SELECTED_ID);
  const manager=e.id_manager?DATA.collaborateurs.find(c=>c.id===e.id_manager):null;
  const connected=DATA.collaborateurs.find(c=>c.id===DATA.connectedUserId);
  const canUpload=connected.role==='RH_ADMIN'||(connected.role==='MANAGER'&&DATA.collaborateurs.filter(x=>x.id_manager===connected.id).some(x=>x.id===e.id));
  const docsByCat={};
  (e.documents||[]).forEach(d=>{docsByCat[d.type]=docsByCat[d.type]||[];docsByCat[d.type].push(d);});
  const docsHtml=Object.keys(docsByCat).length?Object.entries(docsByCat).map(([cat,docs])=>`<div class="doc-cat"><h4>${escape(cat)}</h4>${docs.map(d=>`<div class="doc-row">${icon('document')}<span>${escape(d.nom)}</span><small>${fmt(d.date)}</small></div>`).join('')}</div>`).join(''):'<p class="muted small">Aucun document.</p>';
  box.innerHTML=`
    <div class="detail-head"><span class="initials lg">${escape(e.id)}</span><div><h3>${escape(e.prenom)} ${escape(e.nom)}</h3><p>${escape(e.intitule_poste)} · ${escape(DATA.services[e.code_service]||e.code_service)}</p></div></div>
    <dl class="detail-grid">
      <div><dt>Matricule</dt><dd>${escape(e.id)}</dd></div>
      <div><dt>Type de contrat</dt><dd>${escape(e.type_contrat)}</dd></div>
      <div><dt>Date d'embauche</dt><dd>${fmt(e.date_embauche)}</dd></div>
      <div><dt>Fin de contrat</dt><dd>${fmt(e.date_fin_contrat)}</dd></div>
      <div><dt>Manager</dt><dd>${manager?escape(manager.prenom+' '+manager.nom):'—'}</dd></div>
      <div><dt>Salaire brut mensuel</dt><dd>${e.salaire_brut_mensuel?escape(e.salaire_brut_mensuel)+' €':'—'}</dd></div>
      <div><dt>Date de naissance</dt><dd>${fmt(e.date_naissance)}</dd></div>
      <div><dt>Classification</dt><dd>${escape(e.classification)}</dd></div>
      <div><dt>Service</dt><dd>${escape(DATA.services[e.code_service]||e.code_service)}</dd></div>
      <div><dt>Rôle</dt><dd>${escape(e.role)}</dd></div>
    </dl>
    <div class="detail-docs">
      <div class="doc-head"><h4>Documents</h4>${canUpload?'<button class="text-button" id="upload-trigger">Ajouter un document</button>':''}</div>
      <div id="upload-form" hidden><div class="upload-form"><select id="up-type"><option>Contrat</option><option>Avenant</option><option>Attestation</option><option>Justificatif médical</option></select><input id="up-date" type="date" aria-label="Date d'ajout"><input id="up-file" type="file" aria-label="Fichier"><button class="primary" id="up-save">Enregistrer</button></div></div>
      ${docsHtml}
    </div>`;
  if(canUpload){
    document.querySelector('#upload-trigger').addEventListener('click',()=>{document.querySelector('#upload-form').hidden=false;});
    document.querySelector('#up-save').addEventListener('click',()=>{
      const type=document.querySelector('#up-type').value;
      const date=document.querySelector('#up-date').value||TODAY.toISOString().slice(0,10);
      const fileInput=document.querySelector('#up-file');
      const name=fileInput.files[0]?.name||`${type}_${e.nom}.pdf`;
      e.documents.push({type,nom:name,date});
      message(`Document « ${name} » archivé dans le dossier de ${e.prenom} ${e.nom}.`);
      renderDetail();
    });
  }
}
function setupSearch(){document.querySelector('#dossier-search').addEventListener('input',renderDossiers);}

// ---- 8.2 Alertes & Échéances ----
function computeAlertes(){
  const alerts=[];
  SCOPE.forEach(e=>{
    // Fin de CDD / stage : J-60, J-30, J-15
    if(e.date_fin_contrat&&['CDD','Stage','Alternance'].includes(e.type_contrat)){
      const days=daysBetween(TODAY,e.date_fin_contrat);
      [60,30,15].forEach(thr=>{
        if(days<=thr&&days>=-1){
          alerts.push({emp:e,type:'Fin de '+e.type_contrat,days,typeKey:'fin',threshold:thr,date:e.date_fin_contrat});
        }
      });
    }
    // Fin de période d'essai
    if(['CDI'].includes(e.type_contrat)){
      const pe=addMonths(e.date_embauche,periodeEssaiMois(e.classification));
      const days=daysBetween(TODAY,pe);
      if(days<=60&&days>=-1)alerts.push({emp:e,type:'Fin de période d\'essai',days,typeKey:'essai',date:pe});
    }
    // Anniversaire d'ancienneté : 1,5,10,15,20 ans
    [1,5,10,15,20].forEach(yrs=>{
      const anniv=new Date(e.date_embauche);anniv.setFullYear(anniv.getFullYear()+yrs);
      const days=Math.round((anniv-TODAY)/MS_DAY);
      if(days<=60&&days>=-15)alerts.push({emp:e,type:`Ancienneté ${yrs} ans`,days,typeKey:'anciennete',date:anniv.toISOString().slice(0,10)});
    });
  });
  return alerts;
}
function urgency(days){return days<15?'red':days<30?'orange':'green';}
function buildAlertes(){
  const alerts=computeAlertes();
  // Bandeau d'alertes visibles dès la connexion
  const red=alerts.filter(a=>urgency(a.days)==='red');
  const banner=document.querySelector('#alert-banner');
  if(red.length){
    banner.hidden=false;
    banner.className='alert-banner red';
    banner.innerHTML=`${icon('warning')} <span><strong>${red.length} alerte(s) critique(s)</strong> — échéance(s) à moins de 15 jours. Voir l'onglet « Alertes & Échéances ».</span>`;
  }else if(alerts.length){
    banner.hidden=false;
    banner.className='alert-banner orange';
    banner.innerHTML=`${icon('bell')} <span><strong>${alerts.length} alerte(s) active(s)</strong> à surveiller. Voir l'onglet « Alertes & Échéances ».</span>`;
  }
  const typeSel=document.querySelector('#alert-filter-type');
  const types=[...new Set(alerts.map(a=>a.type))];
  typeSel.innerHTML='<option value="">Tous les types</option>'+types.map(t=>`<option value="${escape(t)}">${escape(t)}</option>`).join('');
  typeSel.onchange=renderAlertes;
  document.querySelector('#alert-filter-urgence').onchange=renderAlertes;
  renderAlertes();
}
function renderAlertes(){
  const alerts=computeAlertes().sort((a,b)=>a.days-b.days);
  const fType=document.querySelector('#alert-filter-type').value;
  const fUrg=document.querySelector('#alert-filter-urgence').value;
  const filtered=alerts.filter(a=>(!fType||a.type===fType)&&(!fUrg||urgency(a.days)===fUrg));
  document.querySelector('#alert-center').innerHTML=filtered.length?filtered.map(a=>{
    const cls=urgency(a.days);
    return `<article class="card alert-card ${cls}"><div class="alert-top"><span class="urg-dot ${cls}"></span><strong>${escape(a.emp.prenom)} ${escape(a.emp.nom)}</strong></div><p>${escape(a.type)}</p><p class="muted small">Échéance : ${fmt(a.date)} — ${a.days<0?'dépassée':`dans ${a.days} jour(s)`}</p><button class="text-button" data-open="${escape(a.emp.id)}">Ouvrir le dossier</button></article>`;
  }).join(''):'<p class="muted">Aucune alerte active pour ce périmètre.</p>';
  document.querySelectorAll('#alert-center [data-open]').forEach(b=>b.addEventListener('click',()=>{SELECTED_ID=b.dataset.open;document.querySelector('[data-tab="dossiers"]').click();renderDossiers();renderDetail();}));
}

// ---- 8.3 Documents types ----
function buildDocuments(){
  const sel=document.querySelector('#doc-collab');
  sel.innerHTML='<option value="">— Collaborateur —</option>'+SCOPE.map(e=>`<option value="${escape(e.id)}">${escape(e.prenom)} ${escape(e.nom)} — ${escape(e.intitule_poste)}</option>`).join('');
  document.querySelector('#doc-generate').addEventListener('click',generateDoc);
  renderArchives();
}
function generateDoc(){
  const id=document.querySelector('#doc-collab').value;
  const modele=document.querySelector('#doc-modele').value;
  if(!id){message('Sélectionnez un collaborateur.');return;}
  const e=DATA.collaborateurs.find(c=>c.id===id);
  const manager=e.id_manager?DATA.collaborateurs.find(c=>c.id===e.id_manager):null;
  const today=TODAY.toLocaleDateString('fr-FR');
  let title,body;
  if(modele==='attestation-emploi'){title='ATTESTATION D\'EMPLOI';body=`Je soussigné(e) Thomas Lemaire, Directeur RH de Synapse 360, certifie que ${e.prenom} ${e.nom} est employé(e) au sein de notre entreprise depuis le ${fmt(e.date_embauche)}.\n\nFonction : ${e.intitule_poste}\nService : ${DATA.services[e.code_service]||e.code_service}\nType de contrat : ${e.type_contrat}\n\nEn foi de quoi, la présente attestation est délivrée à l'intéressé(e) pour servir et valoir ce que de droit.\n\nFait à Paris, le ${today}.`;}
  else if(modele==='attestation-salaire'){title='ATTESTATION DE SALAIRE';body=`Je soussigné(e) Thomas Lemaire, Directeur RH de Synapse 360, certifie que ${e.prenom} ${e.nom} perçoit un salaire brut mensuel de ${e.salaire_brut_mensuel} €.\n\nFonction : ${e.intitule_poste}\nService : ${DATA.services[e.code_service]||e.code_service}\nEmbauché(e) le : ${fmt(e.date_embauche)}\n\nEn foi de quoi, la présente attestation est délivrée à l'intéressé(e) pour servir et valoir ce que de droit.\n\nFait à Paris, le ${today}.`;}
  else if(modele==='avenant'){title='AVENANT AU CONTRAT DE TRAVAIL';body=`Entre Synapse 360 et ${e.prenom} ${e.nom}.\n\nPoste actuel : ${e.intitule_poste}\nService : ${DATA.services[e.code_service]||e.code_service}\nManager : ${manager?manager.prenom+' '+manager.nom:'—'}\n\nObjet de l'avenant : ________________\nNouvelle rémunération : ________________\nDate d'effet : ________________\n\nFait à Paris, le ${today}.`;}
  else{title='LETTRE DE CONVOCATION À ENTRETIEN PRÉALABLE';body=`À l'attention de ${e.prenom} ${e.nom}, ${e.intitule_poste}.\n\nObjet : Convocation à entretien préalable à une éventuelle sanction disciplinaire.\n\nMadame, Monsieur,\n\nJe vous convoque à un entretien préalable avec ${manager?manager.prenom+' '+manager.nom:'votre manager'}, le ________________ à ________________, dans les locaux de Synapse 360.\n\nVous pouvez vous faire assister par une personne de votre choix appartenant au personnel de l'entreprise.\n\nVeuillez agréer, Madame, Monsieur, l'expression de mes salutations distinguées.\n\nFait à Paris, le ${today}.`;}
  const preview=document.querySelector('#doc-preview');
  preview.hidden=false;
  preview.innerHTML=`<div class="doc-page"><h3>${title}</h3><pre>${escape(body)}</pre></div>`;
  const docName=`${title.replace(/ /g,'_')}_${e.nom}_${e.prenom}.pdf`;
  e.documents.push({type:'Document généré',nom:docName,date:TODAY.toISOString().slice(0,10)});
  generatedDocs.push({id,nom:docName,modele});
  renderArchives();
  message(`« ${docName} » généré et archivé dans le dossier de ${e.prenom} ${e.nom}.`);
}
function renderArchives(){
  const box=document.querySelector('#doc-archives');
  box.innerHTML=generatedDocs.length?`<h4>Documents générés cette session</h4>`+generatedDocs.map(d=>`<div class="doc-row">${icon('document')}<span>${escape(d.nom)}</span><small>${fmt(TODAY.toISOString().slice(0,10))}</small></div>`).join(''):'';
}

// ---- 8.4 Organigramme dynamique ----
function buildOrganigramme(){
  const sel=document.querySelector('#orga-filter-service');
  const services=[...new Set(DATA.collaborateurs.map(e=>e.code_service))];
  sel.innerHTML='<option value="">Toute l\'entreprise</option>'+services.map(s=>`<option value="${escape(s)}">${escape(DATA.services[s]||s)}</option>`).join('');
  sel.onchange=renderOrganigramme;
  renderOrganigramme();
}
function renderOrganigramme(){
  const svc=document.querySelector('#orga-filter-service').value;
  const emp=DATA.collaborateurs;
  const roots=emp.filter(e=>!e.id_manager||e.id_manager===e.id);
  const alerts=computeAlertes();
  const alertMap={};alerts.forEach(a=>{alertMap[a.emp.id]=a;});
  function children(parent){
    return emp.filter(e=>e.id_manager===parent.id&&e.id!==parent.id).sort((a,b)=>a.nom.localeCompare(b.nom));
  }
  function node(e,depth){
    const ch=children(e);
    const inSvc=!svc||e.code_service===svc;
    const a=alertMap[e.id];
    const urg=a?urgency(a.days):'none';
    const card=`<div class="orga-node ${inSvc?'':'out'}" style="margin-left:${depth*24}px">
      <button class="orga-card ${urg}" data-open="${escape(e.id)}"><span class="orga-name">${escape(e.prenom)} ${escape(e.nom)}</span><span class="orga-meta">${escape(e.intitule_poste)} · ${escape(DATA.services[e.code_service]||e.code_service)}</span>${a?`<span class="orga-alert ${urg}">${icon('bell')} ${a.days}j</span>`:''}</button>
      ${ch.map(c=>node(c,depth+1)).join('')}
    </div>`;
    return card;
  }
  const tree=roots.map(r=>node(r,0)).join('');
  document.querySelector('#orga-tree').innerHTML=tree||'<p class="muted">Aucun collaborateur.</p>';
  document.querySelectorAll('#orga-tree [data-open]').forEach(b=>b.addEventListener('click',()=>{SELECTED_ID=b.dataset.open;document.querySelector('[data-tab="dossiers"]').click();renderDossiers();renderDetail();}));
}

// ---- 8.5 Tableau de bord effectifs & analytics ----
function buildAnalytics(){
  const all=DATA.collaborateurs;
  document.querySelector('#kpi-effectif').textContent=all.length;
  const preca=all.filter(e=>['CDD','Stage','Alternance'].includes(e.type_contrat)).length;
  document.querySelector('#kpi-precaire').textContent=Math.round(preca/all.length*100)+' %';
  const avgAnciennete=Math.round(all.reduce((s,e)=>s+daysBetween(e.date_embauche,TODAY)/365.25,0)/all.length*10)/10;
  document.querySelector('#kpi-anciennete').textContent=avgAnciennete+' ans';
  // Répartition par type de contrat
  const byContrat={};all.forEach(e=>byContrat[e.type_contrat]=(byContrat[e.type_contrat]||0)+1);
  document.querySelector('#chart-contrats').innerHTML=barChart(byContrat);
  // Répartition par service
  const byService={};all.forEach(e=>{const s=DATA.services[e.code_service]||e.code_service;byService[s]=(byService[s]||0)+1;});
  document.querySelector('#chart-services').innerHTML=barChart(byService);
  // Pyramide des âges par tranche de 5 ans
  const ages={};all.forEach(e=>{const age=Math.floor((TODAY-new Date(e.date_naissance))/(365.25*24*3600*1000));const bucket=`${Math.floor(age/5)*5}-${Math.floor(age/5)*5+4}`;ages[bucket]=(ages[bucket]||0)+1;});
  document.querySelector('#chart-ages').innerHTML=barChart(ages);
  // Ancienneté moyenne par service
  const ancByService={};all.forEach(e=>{const s=DATA.services[e.code_service]||e.code_service;ancByService[s]=ancByService[s]||[];ancByService[s].push(daysBetween(e.date_embauche,TODAY)/365.25);});
  const ancAvg={};Object.keys(ancByService).forEach(s=>{ancAvg[s]=Math.round(ancByService[s].reduce((a,b)=>a+b,0)/ancByService[s].length*10)/10;});
  document.querySelector('#chart-anciennete').innerHTML=barChart(ancAvg,' ans');
  document.querySelector('#analytics-export').addEventListener('click',()=>message('Export PDF du tableau de bord : fonctionnalité de démonstration. Le fichier serait généré côté serveur dans la version complète.'));
}
function barChart(data,suffix=''){
  const max=Math.max(...Object.values(data),1);
  return Object.entries(data).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`<div class="bar-row"><span class="bar-label">${escape(k)}</span><div class="bar-track"><div class="bar-fill" style="width:${(v/max*100)}%"></div></div><span class="bar-val">${v}${escape(suffix)}</span></div>`).join('');
}

// ---- 8.6 Suivi des visites médicales ----
function buildMedicales(){
  const rows=SCOPE.map(e=>{
    const last=e.date_derniere_visite_medicale;
    let next='—';
    if(e.type_visite_medicale==='périodique'){const d=new Date(last);d.setFullYear(d.getFullYear()+5);next=d.toISOString().slice(0,10);}
    else if(e.type_visite_medicale==='embauche'){next='Selon planning médecine';}
    const days=next!=='Selon planning médecine'?daysBetween(TODAY,next):null;
    const status=days===null?'info':days<0?'overdue':days<=90?'soon':'ok';
    return {e,next,days,status};
  }).sort((a,b)=>(a.days??9999)-(b.days??9999));
  document.querySelector('#med-rows').innerHTML=rows.map(r=>{
    const statusLabel=r.status==='overdue'?'Dépassée':r.status==='soon'?'À planifier':r.status==='ok'?'À jour':'À définir';
    return `<tr><td><span class="person"><span class="initials">${escape(r.e.id)}</span>${escape(r.e.prenom)} ${escape(r.e.nom)}</span></td><td>${escape(r.e.intitule_poste)}</td><td>${fmt(r.e.date_derniere_visite_medicale)}</td><td>${escape(r.e.type_visite_medicale)}</td><td>${r.days===null?escape(r.next):fmt(r.next)+(r.days<0?` (${Math.abs(r.days)}j en retard)`:` (${r.days}j)`)}</td><td><span class="med-status ${r.status}">${escape(statusLabel)}</span></td><td><button class="text-button" data-med="${escape(r.e.id)}">Planifier</button></td></tr>`;
  }).join('');
  document.querySelectorAll('#med-rows [data-med]').forEach(b=>b.addEventListener('click',()=>message(`Visite médicale planifiée (démonstration) pour ${b.dataset.med}.`)));
  document.querySelector('#med-export').addEventListener('click',()=>message('Export de la liste des visites à planifier : démonstration. Le fichier serait envoyé à la médecine du travail.'));
}

init();
