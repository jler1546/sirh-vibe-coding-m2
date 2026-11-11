import {readFile,writeFile,mkdir,rename} from 'node:fs/promises';
import {join,dirname} from 'node:path';
import {isCivilDate} from './adp-rules.js';
import {storageDirectory} from './core-data.mjs';
const normalize=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
export function reconcilePositions(previous,people){
 const registry=structuredClone(previous||{version:1,nextId:1,positions:[]});
 const assigned=new Map(registry.positions.flatMap(p=>p.occupantIds.map(id=>[id,p]))),activeIds=new Set(people.map(p=>p.id));
 const responsible=new Set(people.filter(p=>p.role==='MANAGER'||people.some(c=>c.id_manager===p.id)).map(p=>p.id));
 for(const position of registry.positions)if(position.responsible){
  const active=position.occupantIds.filter(id=>activeIds.has(id));
  for(const id of active.slice(1)){position.occupantIds=position.occupantIds.filter(value=>value!==id);assigned.delete(id);}
 }
 for(const person of people){
  if(assigned.has(person.id))continue;
  const key=JSON.stringify([normalize(person.intitule_poste),person.code_service||'',person.id_manager||'']);
  let position=registry.positions.find(p=>p.sourceKey===key&&!p.occupantIds.some(id=>activeIds.has(id)));
  if(!position&&!responsible.has(person.id))position=registry.positions.find(p=>p.sourceKey===key&&!p.responsible);
  if(!position){position={id:'P'+String(registry.nextId++).padStart(6,'0'),sourceKey:key,title:person.intitule_poste||'Poste non renseigné',code_service:person.code_service||'',managerPerson:person.id_manager||null,parentId:null,kind:'individual',responsible:responsible.has(person.id),capacityFte:null,occupantIds:[]};registry.positions.push(position);}
  position.occupantIds.push(person.id);assigned.set(person.id,position);
  if(!position.responsible&&position.occupantIds.filter(id=>activeIds.has(id)).length>1)position.kind='collective';
 }
 for(const position of registry.positions)if(!position.responsible&&position.occupantIds.filter(id=>activeIds.has(id)).length>1)position.kind='collective';
 for(const position of registry.positions)if(!position.parentId&&position.managerPerson){const parent=assigned.get(position.managerPerson);if(parent&&parent.id!==position.id)position.parentId=parent.id;}
 return registry;
}
const queues=new Map();
export async function withPositionRegistry(people,change=null,file=join(storageDirectory,'.positions.json')){
 const previous=queues.get(file)||Promise.resolve();
 const pending=previous.catch(()=>{}).then(async()=>{
  let saved=null;try{saved=JSON.parse(await readFile(file,'utf8'));}catch(error){if(error.code!=='ENOENT')throw error;}
  const registry=reconcilePositions(saved,people);
  if(change)change(registry);
  if(JSON.stringify(saved)!==JSON.stringify(registry)){await mkdir(dirname(file),{recursive:true});const temp=file+'.tmp';await writeFile(temp,JSON.stringify(registry,null,2));await rename(temp,file);}
  return registry;
 });
 queues.set(file,pending);try{return await pending;}finally{if(queues.get(file)===pending)queues.delete(file);}
}
export function positionResponse(registry,activeIds=null,authorizedIds=null){return registry.positions.map(({sourceKey,managerPerson,responsible,...position})=>({...position,occupantIds:activeIds?position.occupantIds.filter(id=>activeIds.has(id)):position.occupantIds,assignments:Object.fromEntries(Object.entries(position.assignments||{}).filter(([id])=>!authorizedIds||authorizedIds.has(id))),history:(position.history||[]).filter(event=>!authorizedIds||authorizedIds.has(event.personId))}));}
export function applyPositionChange(registry,payload){
 const position=registry.positions.find(p=>p.id===payload?.id);if(!position)return {status:404,error:'Position introuvable.'};
 if(Object.hasOwn(payload,'capacityFte')){
  const value=payload.capacityFte;if(value!==null&&(typeof value!=='number'||!Number.isFinite(value)||value<0||value>10000))return {status:400,error:'Capacité ETP invalide.'};
  position.capacityFte=value;return null;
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
