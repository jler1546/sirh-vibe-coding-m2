import { icon } from './ui-icons.js';

const sarah = '1032';
const sampleImage = 'assets/adp-attestation-specimen.png';
const pieces = ['RIB', 'Affiliation ou dispense mutuelle', 'Pièce d’identité'];
const queue = [
  ['rib','Pièces',sarah,'RIB déposé','Hier · Pièce d’embauche','À vérifier','warning'],
  ['attestation','Attestations','1034','Attestation d’emploi','Ce matin · Depuis Mon espace','À générer','info'],
  ['adresse','Demandes','1033','Correction d’adresse','22 nov. · Coordonnées','À valider','info'],
  ['formation','Demandes','1126','Demande de formation','21 nov. · Demande RH','À orienter','archived']
];

const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
})[char]);
const badge = (label, style = 'info') => `<span class="ap-badge ap-${style}">${icon({success:'checkCircle',warning:'clock',error:'alertCircle',archived:'file',info:'info'}[style],{size:14})}${escape(label)}</span>`;
const button = (label, action, glyph='', primary=false) => `<button type="button" class="${primary?'button-primary':'button-secondary'}" data-ap-action="${action}">${glyph?icon(glyph):''}${label}</button>`;
const sectionTitle = (title, subtitle) => `<header class="ap-heading"><h2>${title}</h2><p>${subtitle}</p></header>`;

export function mountAdpPreview({people, services, avatarOf, openDossier, openAttestation}){
  if(document.querySelector('#tab-bureau-rh')) return;
  const byId = new Map(people.map(person => [String(person.id),person]));
  const name = id => {const p=byId.get(String(id));return p?`${p.prenom} ${p.nom}`:'Collaborateur';};
  const sophie = byId.get('1035');
  const team = people.filter(p => String(p.id_manager) === '1035');
  const isAlternant = p => /altern|apprent|professionnalisation/i.test(p.type_contrat || '');
  const avatar = id => `<span class="ap-avatar" aria-hidden="true">${avatarOf(id)}</span>`;
  const check = (label, attrs='') => `<label class="ap-check"><input type="checkbox" ${attrs}><span>${label}</span></label>`;
  const topTabs = document.querySelector('.core-tabs');
  topTabs.insertAdjacentHTML('afterbegin','<button type="button" role="tab" aria-selected="false" aria-controls="tab-bureau-rh" data-tab="bureau-rh">'+icon('clipboard')+' Bureau RH</button>');
  const dossiers = document.querySelector('#tab-dossiers');
  dossiers.classList.add('ap-dossiers');
  const native = document.createElement('div');
  native.className = 'ap-native';
  native.append(...dossiers.children);
  dossiers.append(native);
  const bureau = document.createElement('section');
  bureau.id='tab-bureau-rh'; bureau.className='tab-panel ap-work'; bureau.hidden=true;
  dossiers.before(bureau);
  const ged = document.createElement('div');
  ged.className='ap-work';
  foldersNav();
  dossiers.append(ged);
  const dialog = document.createElement('dialog');
  dialog.className='ap-dialog ap-work';
  dialog.setAttribute('aria-labelledby','ap-dialog-title');
  document.body.append(dialog);
  const announce = text => {
    const el=document.querySelector('#ap-notice');
    el.textContent=text;
  };

  function foldersNav(){
    const nav=document.createElement('div');
    nav.className='ap-switch ap-work';
    nav.innerHTML=`${button('Dossiers collaborateurs','dossiers','folder')}${button('Envois groupés','batch','send')}`;
    dossiers.prepend(nav);
  }
  const notice=document.createElement('p');
  notice.id='ap-notice';notice.className='ap-notice';notice.setAttribute('role','status');
  topTabs.after(notice);
  const state = {page:'inbox',filter:'Tout',item:'rib',arrivee:sarah,checked:false,closed:new Set(),activity:'Collecte de Sarah ouverte le 20 nov.',recipientIds:new Set(team.map(p=>String(p.id))),target:'team',batch:[]};
  const activeQueue = () => queue.filter(row=>!state.closed.has(row[0]) && byId.has(row[2]));
  const arrivalIds = [sarah,...people.filter(p=>p.prenom==='Mai' && p.nom==='ZHANG').map(p=>String(p.id))].filter(id=>byId.has(id));

  function renderBureau(){
    const arriving = state.page==='arrivals';
    bureau.innerHTML = sectionTitle('Bureau RH','Collectes d’embauche, pièces à contrôler et demandes RH.')
      + `<nav class="ap-switch" aria-label="Bureau RH">${button('À traiter','inbox','clipboard')}${button('Arrivées','arrivals','users')}</nav>`
      + (arriving ? renderArrivals() : renderInbox());
    bureau.querySelector('.ap-main-left').insertAdjacentHTML('beforeend',`<div class="ap-overview"><section class="card ap-card"><h3>Ma journée RH</h3><div class="ap-priority"><span>RIB de ${escape(name(sarah))}</span>${state.closed.has('rib')?badge('Traité','success'):button('Vérifier','verify')}</div><div class="ap-priority"><span>Attestation d’emploi · ${escape(name('1034'))}</span>${button('Générer','attestation')}</div><div class="ap-priority"><span>Collectes d’embauche</span>${button('Relancer','reminder')}</div></section><section class="card ap-card"><h3>Dernières activités</h3><p class="ap-activity">${icon('clock')}${escape(state.activity)}</p></section></div>`);
    bureau.querySelector(`[data-ap-action="${state.page}"]`).setAttribute('aria-current','page');
  }

  function renderInbox(){
    const rows = activeQueue();
    const visible = rows.filter(row => state.filter==='Tout' || state.filter===row[1]);
    if(!visible.some(row=>row[0]===state.item)) state.item=visible[0]?.[0];
    const detail=visible.find(row=>row[0]===state.item);
    const filters = ['Tout','Pièces','Attestations','Demandes'].map(filter=>`<button type="button" data-ap-action="filter" data-value="${filter}" aria-pressed="${filter===state.filter}">${filter}<span>${rows.filter(row=>filter==='Tout'||filter===row[1]).length}</span></button>`).join('');
    const items=visible.map(([id,,person,title,meta,status,style])=>`<button type="button" class="ap-row" data-ap-action="item" data-value="${id}" aria-pressed="${id===state.item}">${avatar(person)}<span><strong>${title} · ${escape(name(person))}</strong><small>${meta}</small></span>${badge(status,style)}</button>`).join('');
    return `<div class="ap-grid"><div class="ap-main-left"><section class="card ap-card"><h3>À traiter</h3><div class="ap-filters" aria-label="Filtrer la file">${filters}</div>${items||'<p>Aucun élément à traiter dans cette catégorie.</p>'}</section></div><section class="card ap-card">${detail?review(detail):'<h3>File à jour</h3><p>Les nouvelles demandes apparaîtront ici.</p>'}</section></div>`;
  }

  function review([id,,person,title,meta,status,style]){
    const dossier=button('Ouvrir le dossier','open-'+person,'folder');
    if(id==='rib') return `<div class="ap-line"><h3>RIB de ${escape(name(person))}</h3>${badge(status,style)}</div><p class="ap-meta">PDF · 1 page · Visible RH uniquement</p>
      <div class="ap-preview"><article><b>Banque Horizon</b><h4>Relevé d’identité bancaire</h4><dl><dt>Titulaire</dt><dd>Mme ${escape(name(person))}</dd><dt>IBAN</dt><dd>FR76 •••• •••• 0425</dd><dt>BIC</dt><dd>HORZFRPP</dd></dl><small>SPÉCIMEN · DONNÉES FICTIVES</small></article></div>
      <div class="ap-checklist"><p class="ap-success">${icon('checkCircle')} Titulaire correspondant au dossier</p><p class="ap-success">${icon('checkCircle')} Pièce attendue dans la collecte du 20 nov.</p><div>${check('Lisibilité vérifiée',state.checked?'id="ap-review-check" checked':'id="ap-review-check"')}</div></div>
      <div class="ap-actions">${button('Valider','validate','check',true).replace('data-ap-action',state.checked?'data-ap-action':'disabled data-ap-action')}${button('Demander une correction','correction')}${dossier}</div>`;
    return `<div class="ap-line"><h3>${title} · ${escape(name(person))}</h3>${badge(status,style)}</div><p>${meta}</p><div class="ap-actions">${id==='attestation'?button('Prévisualiser l’attestation','a4','eye',true):''}${dossier}</div>`;
  }

  function renderArrivals(){
    const id=state.arrivee;
    const rows=arrivalIds.map((person,index)=>`<button type="button" class="ap-row" data-ap-action="arrival" data-value="${person}" aria-pressed="${id===person}">${avatar(person)}<span><strong>${escape(name(person))}</strong><small>${escape(byId.get(person)?.intitule_poste)}</small></span><span class="ap-bars"><span>Pièces ${index?4:2}/7<progress value="${index?4:2}" max="7"></progress></span><span>Parcours ${index?3:2}/6<progress value="${index?3:2}" max="6"></progress></span></span></button>`).join('');
    const isSarah=id===sarah;
    const lines = isSarah ? [
      [pieces[2],'Validée','success'],[pieces[0],state.closed.has('rib')&&!state.correction?'Validée':state.correction?'À relancer':'À vérifier',state.closed.has('rib')&&!state.correction?'success':'warning'],
      [pieces[1],'À relancer','warning'],['Accusé de réception DPAE','Au RH','info'],['Fiche de poste','Au RH','info']
    ] : [['Pièces d’embauche','À relancer','warning'],['Étapes RH','Au RH','info']];
    return `<div class="ap-grid"><div class="ap-main-left"><section class="card ap-card"><h3>Suivi des arrivées</h3><p class="ap-meta">Dossiers présentés dans le scénario de démonstration</p>${rows}</section></div><section class="card ap-card"><div class="ap-line"><h3>${escape(name(id))}</h3>${badge('Collecte en cours','info')}</div><ul class="ap-piece-list">${lines.map(([label,status,style])=>`<li><span>${label}</span>${badge(status,style)}</li>`).join('')}</ul><div class="ap-actions">${button('Demander les pièces','collect','send',true)}${button('Préparer une relance','reminder','bell')}${button('Ouvrir le dossier','open-'+id,'folder')}</div></section></div>`;
  }

  function renderGed(batchMode){
    native.hidden=batchMode;
    ged.hidden=!batchMode;
    dossiers.querySelectorAll('.ap-switch [data-ap-action]').forEach(el => el.setAttribute('aria-pressed',String(el.dataset.apAction===(batchMode?'batch':'dossiers'))));
    if(!batchMode)return;
    if(!ged.innerHTML) ged.innerHTML = sectionTitle('Envois groupés','Préparez un document par destinataire et classez-le dans son dossier.')
      + `<div class="ap-grid ap-batch"><form class="card ap-card" id="ap-batch-form"><h3>Le document</h3>
      <label class="ap-field">Modèle<select name="template"><option value="convocation">Convocation à l’entretien annuel</option><option value="attestation">Attestation d’emploi</option></select></label>
      <label class="ap-field">Pour<select name="target"><option value="team">Équipe de ${escape(name(sophie?.id))} · ${team.length}</option><option value="service">${escape(services?.[sophie?.code_service] || 'Service de Sophie Rousseau')}</option><option value="custom">Sélection individuelle</option></select></label>
      <div class="ap-fields"><label class="ap-field">Début<input name="from" type="date" value="2026-12-01" required></label><label class="ap-field">Fin<input name="to" type="date" value="2026-12-12" required></label></div>
      <label class="ap-field">Lieu<input name="site" value="Siège social – Nanterre" required></label>
      ${check('Visible par chacun dans Mon espace, avec une notification','name="visible" checked')}
      <div class="ap-actions"><button class="button-primary" type="submit" id="ap-generate"></button>${button('Voir un exemple','example','eye')}</div>
      <p class="ap-meta" id="ap-batch-summary" role="status">Chaque PDF est personnalisé et classé dans le dossier de la personne.</p></form>
      <section class="card ap-card"><div class="ap-line"><h3>Les destinataires</h3><span class="ap-meta" id="ap-batch-count"></span></div>
      <label class="ap-field">Rechercher un destinataire<input type="search" id="ap-batch-search" placeholder="Nom, prénom ou poste…"></label>
      <div class="ap-recipient-list" id="ap-recipient-list"></div></section></div>`;
    refreshRecipients();
  }
  function refreshRecipients(){
    const form=ged.querySelector('form');if(!form)return;
    const search=ged.querySelector('#ap-batch-search');
    const norm=str=>String(str??'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
    const pool=state.target==='team'?team:state.target==='service'?people.filter(p=>sophie?.code_service && p.code_service===sophie.code_service):people;
    const visible=pool.filter(p=>norm(`${name(p.id)} ${p.intitule_poste}`).includes(norm(search.value.trim())));
    const recipients=ged.querySelector('#ap-recipient-list');
    const focused=document.activeElement?.dataset.apRecipient;
    recipients.innerHTML=visible.map(p=>{
      const id=String(p.id);
      const alternative=isAlternant(p)&&form.elements.template.value==='convocation';
      return `<label class="ap-recipient"><input type="checkbox" data-ap-recipient="${escape(id)}" ${state.recipientIds.has(id)?'checked':''}>${avatar(id)}<span><strong>${escape(name(id))}</strong>${alternative?'<small>Alternance · Convocation adaptée</small>':''}</span>${badge('Prêt','success')}</label>`;
    }).join('')||'<p>Aucun destinataire pour cette recherche.</p>';
    if(focused) recipients.querySelector(`[data-ap-recipient="${CSS.escape(focused)}"]`)?.focus();
    const count=state.recipientIds.size;
    ged.querySelector('#ap-batch-count').textContent=`${count} sur ${pool.length}`;
    const generate=ged.querySelector('#ap-generate');
    generate.innerHTML=icon('file')+` Générer ${count===1?'le document':count?'les '+count+' documents':'les documents'}`;
    generate.disabled=!count;
  }

  let trigger;
  function openModal(title, subtitle, content, submitText='', onSubmit=null, leading=''){
    trigger=document.activeElement;
    dialog.classList.toggle('ap-collection', Boolean(leading));
    dialog.innerHTML=`<form><header>${leading}<div><h2 id="ap-dialog-title">${title}</h2><p>${subtitle}</p></div><button type="button" class="button-secondary ap-close" data-ap-action="close" aria-label="Fermer">${icon('close')}</button></header>${content}<footer>${button(submitText?'Annuler':'Fermer','close')}${submitText?`<button class="button-primary" type="submit">${icon('send')}${submitText}</button>`:''}</footer></form>`;
    dialog.querySelector('form').onsubmit=event=>{
      event.preventDefault();
      if(onSubmit?.(new FormData(event.currentTarget))!==false)dialog.close();
    };
    dialog.showModal();
  }
  dialog.addEventListener('close',()=>{
    if(trigger?.isConnected)trigger.focus();
    else bureau.querySelector('[aria-current="page"]')?.focus();
  });

  function openCollection(id){
    const p=byId.get(id);if(!p)return;
    const first=escape(p.prenom);
    openModal(`Demander les pièces à ${first}`,'Collecte d’embauche · Dépôt depuis Mon espace',
      `<div class="ap-fields"><fieldset><legend>À fournir par ${first}</legend>${check(pieces[0],'name="piece" value="rib" checked')}${check(pieces[1],'name="piece" value="mutuelle" checked')}${check(pieces[2]+(id===sarah?' · Déjà reçue':''),id===sarah?'disabled':'name="piece" value="identite"')}</fieldset>
      <fieldset><legend>Envoyé en même temps</legend>${check('Fiche de poste · Demander au manager','name="task" value="fiche" checked')}${check('Rappel de dépôt DPAE · RH','name="task" value="dpae" checked')}${check('Visite médicale · Planifier','name="task" value="visite"')}</fieldset></div>
      <div class="ap-fields"><label class="ap-field">Date limite<input type="date" name="due" value="2026-12-07" required></label><label class="ap-field">Relances automatiques<select name="schedule"><option value="j3j">3 jours avant, puis le jour J</option><option value="j">Le jour J</option><option value="none">Aucune</option></select></label></div>
      <label class="ap-field">Message à ${first}<textarea name="message" rows="3" required>Bonjour ${first}, merci de déposer les pièces sélectionnées dans Mon espace avant la date indiquée.</textarea></label>
      <p class="ap-callout">${icon('eye')} Chaque pièce déposée arrive « À vérifier » dans votre file.</p><p class="ap-form-error" role="alert"></p>`,
      'Envoyer la demande', data=>{
        if(!data.getAll('piece').length){dialog.querySelector('.ap-form-error').textContent='Sélectionnez au moins une pièce à demander.';return false;}
        state.activity=`Demande préparée pour ${name(id)} · ${data.getAll('piece').length} pièce(s).`;
        renderBureau();
        announce('Demande enregistrée dans la démonstration.');
      },avatar(id));
  }

  function openReminder(id){
    const p=byId.get(id);if(!p)return;
    openModal(`Relancer ${escape(name(id))}`,'Collecte ouverte le 20 nov. · La relance est rattachée à cette collecte.',
      `<label class="ap-field">Destinataire<input value="${escape(name(id))} · Mon espace et e-mail professionnel" readonly></label>
      <fieldset><legend>Pièces attendues</legend>${check(pieces[1],'name="piece" checked')}${id===sarah&&!state.closed.has('rib')?check('RIB · En vérification','disabled'):id===sarah&&state.correction?check('RIB · Remplacement attendu','name="piece"'):''}</fieldset>
      <label class="ap-field">Message<textarea name="message" rows="3" required>Bonjour ${escape(p.prenom)}, une pièce est encore attendue. Vous pouvez la déposer depuis Mon espace, rubrique Documents. Merci !</textarea></label><p class="ap-form-error" role="alert"></p>`,
      'Envoyer la relance',data=>{
        if(!data.has('piece')){dialog.querySelector('.ap-form-error').textContent='Sélectionnez au moins une pièce à relancer.';return false;}
        state.activity=`Relance enregistrée pour ${name(id)}.`;renderBureau();announce('Relance enregistrée dans la démonstration.');
      });
  }

  function closeReview(correction){
    state.correction=correction;
    state.closed.add('rib');
    state.activity=correction?'Correction du RIB demandée dans la démonstration.':'Contrôle du RIB validé dans la démonstration.';
    renderBureau();
    announce(state.activity);
  }
  async function openSample(){
    const { pdf } = await import('./adp/attestation-specimen.js');
    const bytes=Uint8Array.from(atob(pdf),c=>c.charCodeAt(0));
    const url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));
    openModal('Attestation d’emploi','Gabarit A4 · Spécimen de démonstration',
      `<div class="ap-pdf"><img src="${sampleImage}" alt="Aperçu de l’attestation d’emploi de Laura Fontaine"></div><a class="button-secondary" href="${url}" download="Synapse_360_Attestation_emploi_specimen.pdf">${icon('download')} Télécharger le PDF A4</a>`);
    dialog.addEventListener('close',()=>setTimeout(()=>URL.revokeObjectURL(url),1000),{once:true});
  }
  function openExample(){
    const form=ged.querySelector('form');
    if(form.elements.template.value==='attestation'){openSample();return;}
    if(!form.reportValidity())return;
    const recipients=Array.from(state.recipientIds).map(id=>byId.get(id)).filter(Boolean);
    const person=recipients.find(isAlternant)||recipients[0];
    if(!person){announce('Sélectionnez un destinataire pour prévisualiser son document.');return;}
    const formatDate=value=>new Intl.DateTimeFormat('fr-FR',{dateStyle:'long',timeZone:'UTC'}).format(new Date(value));
    openModal('Exemple de convocation',isAlternant(person)?'Alternance · Modèle adapté':'Entretien annuel · Modèle standard',
      `<div class="ap-preview"><article><b>SYNAPSE Services SAS</b><h4>Convocation à l’entretien annuel</h4><p>${escape(name(person.id))}</p><p>Du ${formatDate(form.elements.from.value)} au ${formatDate(form.elements.to.value)} · ${escape(form.elements.site.value)}</p>${isAlternant(person)?'<p>Votre entretien inclut un bilan de votre alternance et un échange sur vos objectifs de progression.</p>':''}<small>SPÉCIMEN · DONNÉES FICTIVES</small></article></div>`);
  }

  function renderDossierTools(){
    const panel=native.querySelector('#adp-detail-documents');
    if(!panel || panel.querySelector('.ap-dossier-tools')) return;
    const currentId=native.querySelector('#dossier-rows tr.sel')?.dataset.id;
    if(!currentId)return;
    const tools=document.createElement('div');
    tools.className='ap-actions ap-work ap-dossier-tools';
    tools.innerHTML=`${button('Demander les pièces','collect-'+escape(currentId),'send')}${button('Voir le gabarit A4','a4','eye')}`;
    const archived=state.batch.find(item=>item.ids.includes(currentId));
    if (archived) tools.insertAdjacentHTML('beforeend',badge('Lot simulé dans la démonstration','info'));
    const generate=panel.querySelector('#ged-generate-from-dossier');
    const tabs=native.querySelector('.adp-detail-nav');
    const documents=tabs?.querySelector('[data-detail-section="documents"]');
    if(documents && tabs.firstElementChild!==documents)tabs.prepend(documents);
    panel.prepend(tools);
    if(generate){generate.classList.remove('button-block');tools.prepend(generate);}
  }

  function action(event){
    const control=event.target.closest('[data-ap-action]');
    if(!control)return;
    const {apAction:act,value}=control.dataset;
    if(act==='close'){dialog.close();return;}
    if(act==='dossiers'||act==='batch'){renderGed(act==='batch');return;}
    if(act==='a4'){openSample();return;}
    if(act==='example'){openExample();return;}
    if(act==='collect'||act.startsWith('collect-')){openCollection(act==='collect'?state.arrivee:act.slice(8));return;}
    if(act==='reminder'){openReminder(state.arrivee);return;}
    if(act.startsWith('open-')){
      renderGed(false);openDossier(act.slice(5));return;
    }
    if(act==='attestation'){openAttestation();return;}
    if(act==='correction'){
      openModal('Demander une correction','RIB · '+escape(name(sarah)), '<label class="ap-field">Motif de la correction<textarea name="reason" rows="3" required placeholder="Précisez la correction attendue"></textarea></label>', 'Demander la correction',data=>{
        if(!data.get('reason').trim())return false;
        closeReview(true);
      });return;
    }
    if(act==='validate'){if(state.checked) closeReview(false);return;}
    if(act==='inbox'||act==='arrivals')state.page=act;
    if(act==='filter')state.filter=value;
    if(act==='item')state.item=value;
    if(act==='arrival')state.arrivee=value;
    if(act==='verify'){state.page='inbox';state.filter='Tout';state.item='rib';}
    renderBureau();
    Array.from(bureau.querySelectorAll('[data-ap-action]')).find(el=>el.dataset.apAction===act&&el.dataset.value===value)?.focus();
  }
  [bureau,dossiers,dialog].forEach(el=>el.addEventListener('click',action));
  bureau.addEventListener('change',event=>{
    if(event.target.id!=='ap-review-check') return;
    state.checked=event.target.checked;
    bureau.querySelector('[data-ap-action="validate"]').disabled=!state.checked;
  });
  ged.addEventListener('input',event=>{if(event.target.id==='ap-batch-search')refreshRecipients();});
  ged.addEventListener('change',event=>{
    if(event.target.name==='target'){
      state.target=event.target.value;
      const selection=state.target==='team'?team:state.target==='service'?people.filter(p=>sophie?.code_service&&p.code_service===sophie.code_service):[];
      state.recipientIds=new Set(selection.map(p=>String(p.id)));
    }
    const id=event.target.dataset.apRecipient;
    if(id)event.target.checked?state.recipientIds.add(id):state.recipientIds.delete(id);
    refreshRecipients();
  });
  ged.addEventListener('submit',event=>{
    event.preventDefault();
    const form=event.target;
    if(!state.recipientIds.size)return;
    if(form.elements.from.value>form.elements.to.value){
      form.elements.to.setCustomValidity('La date de fin doit suivre celle de début.');
      form.elements.to.reportValidity();
      form.elements.to.setCustomValidity('');
      return;
    }
    state.batch.push({ids:[...state.recipientIds],visible:form.elements.visible.checked});
    ged.querySelector('#ap-batch-summary').textContent=`Lot simulé pour ${state.recipientIds.size} destinataire(s). Aucun fichier ni notification n’a été envoyé.`;
  });
  document.addEventListener('adp-preview-tab',event=>{
    notice.textContent='';
    if(event.detail==='dossiers')renderGed(false);
  });
  const observer=new MutationObserver(renderDossierTools);
  observer.observe(native.querySelector('#dossier-detail'),{childList:true,subtree:true});
  renderBureau();
  renderGed(false);
}
