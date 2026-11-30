import {readFile,writeFile,mkdir,rename} from 'node:fs/promises';
import {join,dirname} from 'node:path';
import {positionTitleKey} from './position-titles.js';
import {isCivilDate} from './adp-rules.js';
import {storageDirectory} from './core-data.mjs';

export function reconcilePositions(previous,people){
 const registry=structuredClone(previous||{version:1,nextId:1,positions:[]});
 const activeIds=new Set(people.map(p=>p.id));
 const responsible=new Set(people.filter(p=>p.role==='MANAGER'||people.some(c=>c.id_manager===p.id)).map(p=>p.id));
 // Migrer les positions déjà enregistrées, sans perdre les identifiants ni les réglages.
 const merged=[],byKey=new Map(),redirects=new Map();
 for(const position of registry.positions){
  position.sourceKey=JSON.stringify([positionTitleKey(position.title),position.code_service||'',position.managerPerson||'']);
  const individual=position.recruitable||position.responsible||position.occupantIds.some(id=>responsible.has(id));
  const target=!individual&&byKey.get(position.sourceKey);
  if(!target){merged.push(position);if(!individual)byKey.set(position.sourceKey,position);continue;}
  registry.retiredPositions||=[];registry.retiredPositions.push(structuredClone(position));
  const parts=[...(target.capacityParts||[{id:target.id,value:target.capacityFte}]),...(position.capacityParts||[{id:position.id,value:position.capacityFte}])];
  target.capacityParts=parts;target.capacityFte=parts.every(p=>p.value!=null)?parts.reduce((n,p)=>n+p.value,0):null;
  target.capacityPartialSum=parts.some(p=>p.value!=null)?parts.reduce((n,p)=>n+(p.value??0),0):null;
  target.capacityNeedsReview=target.capacityFte==null&&target.capacityPartialSum!=null;
  target.occupantIds=[...new Set([...target.occupantIds,...position.occupantIds])];target.kind='collective';
  target.assignments={...(position.assignments||{}),...(target.assignments||{})};
  target.history=[...(target.history||[]),...(position.history||[])].sort((a,b)=>a.at.localeCompare(b.at));
  target.aliases=[...new Set([...(target.aliases||[]),position.id,...(position.aliases||[])])];
  redirects.set(position.id,target.id);
 }
 registry.positions=merged;registry.version=2;
 for(const position of merged)if(redirects.has(position.parentId))position.parentId=redirects.get(position.parentId);
 const assigned=new Map(merged.flatMap(p=>p.occupantIds.map(id=>[id,p])));
 for(const position of registry.positions)if(position.responsible){
  const active=position.occupantIds.filter(id=>activeIds.has(id));
  for(const id of active.slice(1)){position.occupantIds=position.occupantIds.filter(value=>value!==id);assigned.delete(id);}
 }
 for(const person of people){
  if(assigned.has(person.id))continue;
  const key=JSON.stringify([positionTitleKey(person.intitule_poste),person.code_service||'',person.id_manager||'']);
  let position=registry.positions.find(p=>!p.recruitable&&p.sourceKey===key&&!p.occupantIds.some(id=>activeIds.has(id)));
  if(!position&&!responsible.has(person.id))position=registry.positions.find(p=>!p.recruitable&&p.sourceKey===key&&!p.responsible);
  if(!position){position={id:'P'+String(registry.nextId++).padStart(6,'0'),sourceKey:key,title:person.intitule_poste||'Poste non renseigné',code_service:person.code_service||'',managerPerson:person.id_manager||null,parentId:null,kind:'individual',responsible:responsible.has(person.id),capacityFte:null,occupantIds:[]};registry.positions.push(position);}
  position.occupantIds.push(person.id);assigned.set(person.id,position);
  if(!position.responsible&&position.occupantIds.filter(id=>activeIds.has(id)).length>1)position.kind='collective';
 }
 for(const position of registry.positions)if(!position.responsible&&position.occupantIds.filter(id=>activeIds.has(id)).length>1)position.kind='collective';
 for(const position of registry.positions)if(!position.parentId&&position.managerPerson){const parent=assigned.get(position.managerPerson);if(parent&&parent.id!==position.id)position.parentId=parent.id;}
 return registry;
}
/**
 * Capacité cible par défaut : toute position occupée sans capacité reçoit la somme des quotités (ETP)
 * de ses occupants actifs. Une capacité déjà saisie n'est jamais modifiée.
 * @returns {number} nombre de positions initialisées
 */
export function defaultCapacities(registry,people){
 const rates=new Map(people.map(p=>[p.id,p.taux_temps_travail]));let count=0;
 for(const position of registry.positions){
  if(position.capacityFte!=null)continue;
  const known=position.occupantIds.map(id=>rates.get(id)).filter(rate=>typeof rate==='number'&&Number.isFinite(rate)&&rate>0&&rate<=1);
  if(!known.length)continue;
  position.capacityFte=Math.round(known.reduce((sum,rate)=>sum+rate,0)*100)/100;position.capacitySource='etp-actuels';
  delete position.capacityParts;delete position.capacityPartialSum;delete position.capacityNeedsReview;count++;
 }
 return count;
}
const queues=new Map();
export async function withPositionRegistry(people,change=null,file=join(storageDirectory,'.positions.json')){
 const previous=queues.get(file)||Promise.resolve();
 const pending=previous.catch(()=>{}).then(async()=>{
  // Sur Vercel : enregistrement Supabase (roster-store.mjs) ; en local : fichier, comme avant.
  const store=(await import('./roster-store.mjs'));const online=store.rosterFromSupabase();
  let saved=null;if(online)saved=await store.loadJsonStore(file,null);else try{saved=JSON.parse(await readFile(file,'utf8'));}catch(error){if(error.code!=='ENOENT')throw error;}
  const registry=reconcilePositions(saved,people);
  if(change)await change(registry);
  if(JSON.stringify(saved)!==JSON.stringify(registry)&&online)await store.saveJsonStore(file,registry);
  else if(JSON.stringify(saved)!==JSON.stringify(registry)){await mkdir(dirname(file),{recursive:true});const temp=file+'.tmp';await writeFile(temp,JSON.stringify(registry,null,2));await rename(temp,file);}
  return registry;
 });
 queues.set(file,pending);try{return await pending;}finally{if(queues.get(file)===pending)queues.delete(file);}
}
export function positionResponse(registry,activeIds=null,authorizedIds=null){return registry.positions.map(({sourceKey,managerPerson,responsible,...position})=>({...position,occupantIds:activeIds?position.occupantIds.filter(id=>activeIds.has(id)):position.occupantIds,assignments:Object.fromEntries(Object.entries(position.assignments||{}).filter(([id])=>!authorizedIds||authorizedIds.has(id))),history:(position.history||[]).filter(event=>!authorizedIds||authorizedIds.has(event.personId))}));}
export function applyPositionChange(registry,payload){
 const position=registry.positions.find(p=>p.id===payload?.id||p.aliases?.includes(payload?.id));if(!position)return {status:404,error:'Position introuvable.'};
 if(Object.hasOwn(payload,'capacityFte')){
  const value=payload.capacityFte;if(value!==null&&(typeof value!=='number'||!Number.isFinite(value)||value<0||value>10000))return {status:400,error:'Capacité ETP invalide.'};
  position.capacityFte=value;delete position.capacitySource;delete position.capacityParts;delete position.capacityPartialSum;delete position.capacityNeedsReview;return null;
 }
 const assignment=payload.assignment;
 if(!assignment||!position.occupantIds.includes(payload.personId))return {status:400,error:'Affectation invalide.'};
 const {startDate=null,endDate=null}=assignment;
 if((startDate!==null&&!isCivilDate(startDate))||(endDate!==null&&!isCivilDate(endDate))||(startDate&&endDate&&endDate<startDate))return {status:400,error:'Dates d’affectation invalides.'};
 position.assignments||={};position.history||=[];
 const before=position.assignments[payload.personId]||{startDate:null,endDate:null};
 if(before.startDate!==startDate||before.endDate!==endDate){position.assignments[payload.personId]={startDate,endDate};position.history.push({at:new Date().toISOString(),personId:payload.personId,startDate,endDate});}
 return null;
}
