import { openPositionRecruitment } from './position-recruitment.js';
import { positionTitleKey } from './position-titles.js';
import { showPositionDetail } from './position-detail.js';
import { organizationConnections } from './organization-tree.js';
const ICONS={
  recruit:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5M19 8v6M16 11h6"/></svg>',
  up:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4h14M12 20V9M7 13l5-5 5 5"/></svg>',
  capacity:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/></svg>'
};
const normalized=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
export function createPositions(people,details=[],services={},registry=null){
  const groups=new Map(),byPerson=new Map(),authorized=new Map(details.map(p=>[p.id,p]));
  const responsible=new Set([...people.filter(p=>people.some(c=>c.id_manager===p.id)).map(p=>p.id),...details.filter(p=>p.role==='MANAGER').map(p=>p.id)]);
  for(const person of people){
    const key=JSON.stringify([positionTitleKey(person.intitule_poste),person.code_service||'',person.id_manager||'',responsible.has(person.id)?person.id:'']);
    if(!groups.has(key))groups.set(key,{id:'position-'+person.id,title:person.intitule_poste||'Poste non renseigné',service:services[person.code_service]||person.code_service||'—',occupants:[],managerPerson:person.id_manager});
    const position=groups.get(key);position.occupants.push(person);byPerson.set(person.id,position.id);
  }
  const positions=registry?registry.map(position=>({...position,service:services[position.code_service]||position.code_service||'—',occupants:position.occupantIds.map(id=>people.find(p=>p.id===id)).filter(Boolean)})):[...groups.values()];
  byPerson.clear();for(const p of positions)for(const person of p.occupants)byPerson.set(person.id,p.id);
  const byId=new Map(positions.map(p=>[p.id,p]));
  for(const position of positions){
    if(!registry){position.registryUnavailable=true;position.kind=position.occupants.length>1?'collective':'individual';position.parentId=byPerson.get(position.managerPerson)||null;if(position.parentId===position.id)position.parentId=null;}
    position.fte=0;position.knownRates=0;
    for(const person of position.occupants){const rate=authorized.get(person.id)?.taux_temps_travail;if(typeof rate==='number'&&Number.isFinite(rate)&&rate>=0&&rate<=1){position.fte+=rate;position.knownRates++;}}
    position.missingRates=position.occupants.length-position.knownRates;
  }
  const children=id=>positions.filter(p=>p.parentId===id).sort((a,b)=>a.title.localeCompare(b.title,'fr'));
  const descendants=id=>{const visited=new Set([id]),queue=[id];while(queue.length)for(const p of children(queue.pop()))if(!visited.has(p.id)){visited.add(p.id);queue.push(p.id);}visited.delete(id);return visited;};
  return {positions,byId,byPerson,authorized,children,descendants};
}
export function renderPositionsTree({canvas,input,status,people,details,services,connectedUserId,onPerson,registry,canEdit=false,focusPositionId=null,serviceSelect=null}){
  const model=createPositions(people,details,services,registry),initial=model.byPerson.get(connectedUserId)||model.positions[0]?.id;
  let rootId=model.byId.has(focusPositionId)?focusPositionId:model.children(initial).length?initial:model.byId.get(initial)?.parentId||initial,expanded=new Set([rootId]),zoom=1,frame=0,observer;
  const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const number=value=>new Intl.NumberFormat(globalThis.SynapseI18n?.locale||'fr-FR',{maximumFractionDigits:2}).format(value);
  const gauge=p=>`${number(p.fte)} / ${number(p.capacityFte??p.fte)} ETP`;
  const events=new AbortController();
  let visible=null,matched=null,needsCenter=true;
  const vacancyList=document.querySelector('#positions-vacant-list');
  if(vacancyList){
    const vacancies=model.positions.filter(p=>!p.occupants.length);
    vacancyList.hidden=!vacancies.length;
    vacancyList.innerHTML=`<summary><span>Postes à pourvoir <span class="positions-vacant-count">(${vacancies.length})</span></span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg></summary><div class="positions-vacant-grid">${vacancies.map(p=>`<button type="button" class="positions-vacant-item" data-vacancy="${escape(p.id)}"><strong data-i18n-ignore>${escape(p.title)}</strong><span data-i18n-ignore>${escape(p.service)}</span><small>${gauge(p)}</small></button>`).join('')}</div>`;
    vacancyList.querySelectorAll('[data-vacancy]').forEach(button=>button.onclick=()=>{
      input.value='';visible=null;matched=null;const p=model.byId.get(button.dataset.vacancy);
      rootId=p.parentId||p.id;expanded=new Set([rootId,p.id]);needsCenter=true;render();
      canvas.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'nearest'});
      requestAnimationFrame(()=>{const card=[...canvas.querySelectorAll('[data-position]')].find(c=>c.dataset.position===p.id);if(card){const r=card.getBoundingClientRect(),c=canvas.getBoundingClientRect(),scale=c.width/canvas.offsetWidth||1;canvas.scrollLeft+=(r.left-c.left-(c.width-r.width)/2)/scale;canvas.scrollTop+=(r.top-c.top-36)/scale;needsCenter=false;}});
    });
  }
  function draw(){
    const root=canvas.querySelector('.org-root');if(!root?.offsetWidth)return;
    const bounds=root.getBoundingClientRect(),scale=bounds.width/root.offsetWidth||1;
    const cards=[...root.querySelectorAll('[data-position]')];
    const nodes=cards.map(card=>{const r=card.getBoundingClientRect();return {id:card.dataset.position,parentId:model.byId.get(card.dataset.position).parentId,left:(r.left-bounds.left)/scale,top:(r.top-bounds.top)/scale,width:r.width/scale,height:r.height/scale};});
    let layer=root.querySelector('.org-connectors-layer');if(!layer){layer=document.createElement('li');layer.className='org-connectors-layer';layer.setAttribute('aria-hidden','true');layer.innerHTML='<svg xmlns="http://www.w3.org/2000/svg"></svg>';root.prepend(layer);}
    const svg=layer.firstElementChild;svg.setAttribute('viewBox',`0 0 ${root.offsetWidth} ${root.offsetHeight}`);svg.setAttribute('preserveAspectRatio','none');svg.replaceChildren();
    for(const link of organizationConnections(nodes)){const path=document.createElementNS('http://www.w3.org/2000/svg','path');path.dataset.parent=link.parentId;path.setAttribute('d',link.path);svg.append(path);}
    if(needsCenter){const first=cards[0];if(first){const r=first.getBoundingClientRect(),c=canvas.getBoundingClientRect(),s=c.width/canvas.offsetWidth||1;canvas.scrollLeft+=(r.left-c.left-(c.width-r.width)/2)/s;canvas.scrollTop+=(r.top-c.top-36)/s;needsCenter=false;}}
  }
  const refresh=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(draw);};
  function centerOn(id){
    requestAnimationFrame(()=>{const card=[...canvas.querySelectorAll('[data-position]')].find(c=>c.dataset.position===id);if(!card)return;
      const r=card.getBoundingClientRect(),c=canvas.getBoundingClientRect(),scale=c.width/canvas.offsetWidth||1;
      canvas.scrollLeft+=(r.left-c.left-(c.width-r.width)/2)/scale;canvas.scrollTop+=(r.top-c.top-36)/scale;needsCenter=false;
      card.classList.remove('is-highlighted');void card.offsetWidth;card.classList.add('is-highlighted');card.querySelector('.position-title')?.focus({preventScroll:true});});
  }
  function render(anchor){
    observer?.disconnect();const visited=new Set();
    let roots=visible?model.positions.filter(p=>visible.has(p.id)&&!visible.has(p.parentId)):[model.byId.get(rootId)].filter(Boolean);
    if(visible&&!roots.length)roots=model.positions.filter(p=>visible.has(p.id)).slice(0,1);
    const topIds=new Set(roots.map(p=>p.id));
    const node=position=>{
      if(visited.has(position.id))return '';visited.add(position.id);
      const children=model.children(position.id).filter(p=>!visible||visible.has(p.id)),open=expanded.has(position.id),count=model.descendants(position.id).size;
      const occupants=position.occupants.map(person=>{const detail=model.authorized.get(person.id);return `<button type="button" class="position-occupant" data-occupant="${escape(person.id)}"><span class="position-avatar">${escape((person.prenom||'')[0]||'')}${escape((person.nom||'')[0]||'')}${detail?.photo?`<img src="/api/core/photo?id=${encodeURIComponent(person.id)}" alt="">`:''}</span><span><span class="person">${escape(person.prenom)} ${escape(person.nom)}</span><small class="occupant-fte">${typeof detail?.taux_temps_travail==='number'&&Number.isFinite(detail.taux_temps_travail)&&detail.taux_temps_travail>=0&&detail.taux_temps_travail<=1?number(detail.taux_temps_travail)+' ETP':'ETP non renseigné'}</small></span></button>`;});
      const vacant=!position.occupants.length,canRecruit=canEdit&&vacant&&position.capacityFte>0,kind=position.kind==='collective'?'Position collective':'Position individuelle';
      const fteLabel=position.knownRates||vacant?gauge(position):'ETP non renseigné';
      const capacityNote=position.capacityFte!=null?'':position.registryUnavailable?'Capacité cible indisponible':position.capacityNeedsReview?'Capacité totale à confirmer':'Capacité cible à définir';
      // « Recruter » à droite, au milieu de la carte (il masquait le nom du poste en haut) ; la capacité reste en haut à droite.
      const recruit=canRecruit?`<button type="button" class="position-action position-recruit" data-recruit="${escape(position.id)}" aria-label="Recruter sur ce poste" title="Recruter sur ce poste">${ICONS.recruit}</button>`:'';
      const actions=(canEdit?`<button type="button" class="position-action position-capacity" data-capacity="${escape(position.id)}" aria-label="Définir la capacité en ETP" title="Définir la capacité en ETP">${ICONS.capacity}</button>`:'');
      const parent=topIds.has(position.id)?model.byId.get(position.parentId):null;
      const upBar=parent?`<button type="button" class="position-parent-link" data-go-parent="${escape(position.id)}" title="Remonter au poste supérieur : ${escape(parent.title)}">${ICONS.up}<span>Poste supérieur · <span data-i18n-ignore>${escape(parent.title)}</span></span></button>`:'';
      return `<li class="org-branch"><article class="position-card${vacant?' is-vacant':''}" data-position="${escape(position.id)}">${upBar}<button type="button" class="position-title" data-focus-position="${escape(position.id)}" title="${escape(position.title)}" data-i18n-ignore>${escape(position.title)}</button><p class="position-meta"><span data-i18n-ignore>${escape(position.service)}</span><span class="position-reference">${escape(position.id)}</span><span>${kind}</span></p>${actions?`<div class="position-actions">${actions}</div>`:''}${recruit}<div class="position-occupants">${vacant?'<span class="position-vacant">Poste à pourvoir</span>':''}${occupants.slice(0,2).join('')}${occupants.length>2?`<details><summary>+ ${occupants.length-2} ${occupants.length-2===1?'autre occupant':'autres occupants'}</summary>${occupants.slice(2).join('')}</details>`:''}</div><div class="position-footer"><strong>${fteLabel}</strong>${capacityNote?`<small>${capacityNote}</small>`:''}${position.missingRates?`<small>${position.missingRates} ${position.missingRates===1?'quotité non renseignée':'quotités non renseignées'}</small>`:''}</div>${children.length?`<button type="button" class="position-expand" data-expand-position="${escape(position.id)}" aria-expanded="${open}"><span>${open?'−':'+'}</span> ${children.length} postes directs · ${count} au total</button>`:''}</article>${children.length&&open?`<ul>${children.map(node).join('')}</ul>`:''}</li>`;
    };
    canvas.innerHTML=roots.length?`<ul class="org-root">${roots.map(node).join('')}</ul>`:'<p class="muted">Aucun résultat ne correspond aux filtres sélectionnés.</p>';
    const root=canvas.querySelector('.org-root');if(root){root.style.zoom=zoom;observer=new ResizeObserver(refresh);observer.observe(root);observer.observe(canvas);}
    canvas.querySelectorAll('img').forEach(img=>img.onerror=()=>img.remove());
    canvas.querySelectorAll('[data-occupant]').forEach(button=>button.onclick=()=>onPerson(button.dataset.occupant,button));
    canvas.querySelectorAll('[data-go-parent]').forEach(button=>button.onclick=()=>{
      const parentId=model.byId.get(button.dataset.goParent)?.parentId;if(!parentId)return;
      const shown=[...canvas.querySelectorAll('[data-position]')].some(c=>c.dataset.position===parentId);
      if(!shown){if(visible){input.value='';visible=null;matched=null;}rootId=parentId;expanded.add(parentId);needsCenter=false;render();}
      centerOn(parentId);
    });
    canvas.querySelectorAll('[data-recruit]').forEach(button=>button.onclick=()=>openPositionRecruitment(model.byId.get(button.dataset.recruit)));
    canvas.querySelectorAll('[data-capacity]').forEach(button=>button.onclick=()=>{
      const position=model.byId.get(button.dataset.capacity),dialog=document.createElement('dialog');dialog.className='fiche-edit-dialog capacity-dialog';
      dialog.setAttribute('aria-labelledby','capacity-title');
      const current=Number(position.fte)||0,saved=position.capacityFte;
      const fmtFte=value=>new Intl.NumberFormat('fr-FR',{maximumFractionDigits:2}).format(value);
      dialog.innerHTML=`<form class="fiche-edit-form">
        <div><h2 id="capacity-title">Capacité cible en ETP</h2><p class="muted small" data-i18n-ignore>${escape(position.title)} · ${escape(position.service||'')} · ${escape(position.id)}</p></div>
        <div class="capacity-facts">
          <div><span>ETP en poste</span><strong>${fmtFte(current)}</strong></div>
          <div><span>Capacité actuelle</span><strong>${saved!=null?fmtFte(saved):'Non définie'}</strong></div>
          <div><span>Occupants</span><strong>${position.occupants.length}</strong></div>
        </div>
        <fieldset><legend>Nouvelle capacité</legend>
          <div class="capacity-input">
            <button type="button" class="capacity-step" data-step="-0.5" aria-label="Retirer 0,5 ETP">−</button>
            <label class="visually-hidden" for="capacity-value">ETP prévus</label>
            <input id="capacity-value" type="number" min="0" max="10000" step="0.01" name="capacity" inputmode="decimal" value="${saved??''}" placeholder="${fmtFte(current)}">
            <span class="capacity-unit">ETP</span>
            <button type="button" class="capacity-step" data-step="0.5" aria-label="Ajouter 0,5 ETP">+</button>
          </div>
          <div class="capacity-presets" role="group" aria-label="Valeurs rapides">${[0.5,1,2,3,5].map(v=>`<button type="button" data-preset="${v}">${fmtFte(v)}</button>`).join('')}<button type="button" data-preset="">Automatique</button></div>
          <p class="capacity-preview" aria-live="polite"></p>
        </fieldset>
        <p class="form-error" role="alert" hidden></p>
        <div class="fiche-edit-actions"><button type="button" class="secondary" data-cancel>Annuler</button><button type="submit" class="primary">Enregistrer</button></div>
      </form>`;
      const input=dialog.querySelector('input'),preview=dialog.querySelector('.capacity-preview'),error=dialog.querySelector('.form-error');
      const update=()=>{
        const raw=input.value,value=raw===''?null:Number(raw);
        dialog.querySelectorAll('[data-preset]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.preset===(raw===''?'':String(value)))));
        if(value==null){preview.className='capacity-preview';preview.textContent=`Automatique : la capacité suit les ETP en poste (${fmtFte(current)}). Aucun poste à pourvoir.`;return;}
        if(!Number.isFinite(value)||value<0){preview.className='capacity-preview is-warning';preview.textContent='Saisissez un nombre d’ETP positif.';return;}
        const gap=Math.round((value-current)*100)/100;
        preview.className='capacity-preview '+(gap>0?'is-open':gap<0?'is-warning':'');
        preview.textContent=gap>0?`${fmtFte(gap)} ETP à pourvoir : la position apparaîtra comme recrutable.`:gap<0?`${fmtFte(-gap)} ETP au-dessus de la capacité : la position sera signalée en sureffectif.`:'Capacité égale aux ETP en poste : la position est complète.';
      };
      input.addEventListener('input',update);
      dialog.querySelectorAll('[data-step]').forEach(b=>b.onclick=()=>{const base=input.value===''?current:Number(input.value)||0;input.value=String(Math.max(0,Math.round((base+Number(b.dataset.step))*100)/100));update();input.focus();});
      dialog.querySelectorAll('[data-preset]').forEach(b=>b.onclick=()=>{input.value=b.dataset.preset;update();});
      update();
      dialog.querySelector('[data-cancel]').onclick=()=>dialog.close();dialog.onclose=()=>dialog.remove();
      dialog.querySelector('form').onsubmit=async event=>{event.preventDefault();error.hidden=true;const value=input.value,save=dialog.querySelector('[type=submit]');
        if(value!==''&&(!Number.isFinite(Number(value))||Number(value)<0)){error.textContent='Saisissez un nombre d’ETP positif.';error.hidden=false;return;}
        save.disabled=true;try{const res=await fetch('/api/positions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:position.id,capacityFte:value===''?null:Number(value)})});if(!res.ok){const body=await res.json().catch(()=>({}));throw Error(body.error||'Enregistrement impossible.');}await res.json();position.capacityFte=value===''?null:Number(value);dialog.close();render();}catch(err){error.textContent=err.message;error.hidden=false;save.disabled=false;}};
      document.body.append(dialog);dialog.showModal();
    });
    canvas.querySelectorAll('[data-focus-position]').forEach(button=>button.onclick=()=>showPositionDetail({position:model.byId.get(button.dataset.focusPosition),model,trigger:button,canEdit,onPerson}));
    canvas.querySelectorAll('[data-expand-position]').forEach(button=>button.onclick=()=>{
      const id=button.dataset.expandPosition,rect=button.closest('article').getBoundingClientRect();expanded.has(id)?expanded.delete(id):expanded.add(id);render({id,rect});
    });
    const parent=model.byId.get(rootId)?.parentId;document.querySelector('#positions-up').disabled=!parent||Boolean(visible);
    const scopeIds=matched||new Set([rootId,...model.descendants(rootId)]);
    const scope=model.positions.filter(p=>scopeIds.has(p.id));
    const totals=list=>{const fte=list.reduce((sum,p)=>sum+p.fte,0),planned=list.reduce((sum,p)=>sum+(p.capacityFte??p.fte),0);return `${number(fte)} / ${number(planned)} ETP · ${list.reduce((sum,p)=>sum+p.occupants.length,0)} occupants · ${list.length} positions · ${list.filter(p=>!p.occupants.length).length} à pourvoir`;};
    const total=document.querySelector('#positions-totals');total.replaceChildren();
    for(const [label,text] of [[matched?'Positions correspondant au filtre':'Branche affichée',totals(scope)],['Toutes les positions',totals(model.positions)]]){const line=document.createElement('p'),strong=document.createElement('strong');strong.textContent=label+' : ';line.append(strong,text);total.append(line);}
    status.textContent=`${model.positions.length} positions · ${people.length} occupants · ${model.positions.filter(p=>!p.occupants.length).length} postes à pourvoir`;
    if(anchor)requestAnimationFrame(()=>{const card=[...canvas.querySelectorAll('[data-position]')].find(c=>c.dataset.position===anchor.id);if(card){const r=card.getBoundingClientRect(),s=canvas.getBoundingClientRect().width/canvas.offsetWidth||1;canvas.scrollLeft+=(r.left-anchor.rect.left)/s;canvas.scrollTop+=(r.top-anchor.rect.top)/s;}refresh();});else refresh();
  }
  // Recherche (poste, service, personne) et filtre par service, combinables.
  function applyFilters(){
    const tokens=positionTitleKey(input.value).split(/\s+/).filter(Boolean),code=serviceSelect?.value||'';
    visible=tokens.length||code?new Set():null;matched=visible?new Set():null;
    if(visible){for(const p of model.positions){if(code&&p.code_service!==code)continue;if(tokens.every(t=>positionTitleKey(`${p.title} ${p.service} ${p.occupants.map(o=>o.prenom+' '+o.nom).join(' ')}`).includes(t))){matched.add(p.id);let current=p;const path=new Set();while(current&&!path.has(current.id)){path.add(current.id);visible.add(current.id);current=model.byId.get(current.parentId);}}}expanded=new Set(visible);}
    needsCenter=true;render();
  }
  input.oninput=applyFilters;
  if(serviceSelect){
    const codes=[...new Set(model.positions.map(p=>p.code_service).filter(Boolean))].sort((a,b)=>(services[a]||a).localeCompare(services[b]||b,'fr'));
    serviceSelect.replaceChildren(new Option('Tous les services',''),...codes.map(code=>new Option(services[code]||code,code)));
    serviceSelect.onchange=applyFilters;
  }
  document.querySelector('#positions-team').onclick=()=>{input.value='';if(serviceSelect)serviceSelect.value='';visible=null;matched=null;rootId=model.children(initial).length?initial:model.byId.get(initial)?.parentId||initial;expanded=new Set([rootId]);needsCenter=true;render();};
  document.querySelector('#positions-up').onclick=()=>{rootId=model.byId.get(rootId)?.parentId||rootId;expanded.add(rootId);needsCenter=true;render();};
  let zoomFrame=0,targetZoom=1;
  function setZoom(value){targetZoom=Math.min(1.8,Math.max(.35,value));cancelAnimationFrame(zoomFrame);const start=zoom,target=targetZoom,time=performance.now();
    const step=now=>{const t=window.matchMedia('(prefers-reduced-motion: reduce)').matches?1:Math.min(1,(now-time)/160),next=start+(target-start)*(1-(1-t)**3),root=canvas.querySelector('.org-root');if(root){const x=canvas.clientWidth/2,y=canvas.clientHeight/2,ratio=next/zoom;root.style.zoom=next;canvas.scrollLeft=(canvas.scrollLeft+x)*ratio-x;canvas.scrollTop=(canvas.scrollTop+y)*ratio-y;}zoom=next;document.querySelector('#positions-zoom-level').textContent=Math.round(zoom*100)+' %';draw();if(t<1)zoomFrame=requestAnimationFrame(step);};zoomFrame=requestAnimationFrame(step);
  }
  document.querySelector('#positions-minus').onclick=()=>setZoom(targetZoom-.1);document.querySelector('#positions-plus').onclick=()=>setZoom(targetZoom+.1);
  canvas.addEventListener('wheel',event=>{if(!event.deltaY)return;event.preventDefault();setZoom(targetZoom*Math.exp(-Math.max(-200,Math.min(200,event.deltaY))/600));},{passive:false,signal:events.signal});
  let drag=null;
  canvas.onpointerdown=event=>{if(event.button!==0||event.target.closest('button,summary,a'))return;const scale=canvas.getBoundingClientRect().width/canvas.offsetWidth||1;drag={id:event.pointerId,x:event.clientX,y:event.clientY,left:canvas.scrollLeft,top:canvas.scrollTop,scale};canvas.setPointerCapture(event.pointerId);canvas.classList.add('is-dragging');};
  canvas.onpointermove=event=>{if(drag&&drag.id===event.pointerId){canvas.scrollLeft=drag.left-(event.clientX-drag.x)/drag.scale;canvas.scrollTop=drag.top-(event.clientY-drag.y)/drag.scale;}};
  const end=()=>{drag=null;canvas.classList.remove('is-dragging');};canvas.onpointerup=end;canvas.onpointercancel=end;canvas.onlostpointercapture=end;
  canvas.onkeydown=event=>{if(event.target!==canvas)return;const delta={ArrowLeft:[-100,0],ArrowRight:[100,0],ArrowUp:[0,-100],ArrowDown:[0,100]}[event.key];if(delta){event.preventDefault();canvas.scrollBy({left:delta[0],top:delta[1]});}};
  function focus(id){
    const p=model.byId.get(id);if(!p)return false;
    input.value='';if(serviceSelect)serviceSelect.value='';visible=null;matched=null;
    rootId=p.parentId&&model.byId.has(p.parentId)?p.parentId:p.id;expanded=new Set([rootId,p.id]);needsCenter=false;render();centerOn(p.id);return true;
  }
  render();return {refresh,model,focus,destroy(){observer?.disconnect();events.abort();cancelAnimationFrame(frame);cancelAnimationFrame(zoomFrame);}};
}
