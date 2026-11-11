import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {reconcilePositions,withPositionRegistry,positionResponse,applyPositionChange} from '../position-registry.mjs';
const people=[{id:'boss',role:'MANAGER',intitule_poste:'Direction'},...['a','b'].map(id=>({id,role:'COLLABORATEUR',id_manager:'boss',code_service:'RH',intitule_poste:'Gestionnaire'})),{id:'unique',role:'COLLABORATEUR',id_manager:'boss',intitule_poste:'Juriste'}];
test('référentiel : collectif équivalent, responsable individuel, identifiants conservés après renommage',()=>{
 const first=reconcilePositions(null,people),group=first.positions.find(p=>p.occupantIds.includes('a'));
 assert.equal(group.kind,'collective');assert.deepEqual(group.occupantIds,['a','b']);assert.equal(group.capacityFte,null);
 assert.equal(first.positions.find(p=>p.occupantIds.includes('boss')).kind,'individual');
 const second=reconcilePositions(first,people.map(p=>({...p,intitule_poste:'Nouveau libellé'})));assert.deepEqual(second.positions.map(p=>p.id),first.positions.map(p=>p.id));
 const unique=first.positions.find(p=>p.occupantIds.includes('unique'));const vacancy=reconcilePositions(first,people.filter(p=>p.id!=='unique'));assert.ok(vacancy.positions.some(p=>p.id===unique.id));
 assert.deepEqual(positionResponse(vacancy,new Set(['boss','a','b'])).find(p=>p.id===unique.id).occupantIds,[]);
});
test('référentiel : deux responsables avec même titre restent individuels',()=>{
 const registry=reconcilePositions(null,[{id:'a',role:'MANAGER',intitule_poste:'Responsable'},{id:'b',role:'MANAGER',intitule_poste:'Responsable'}]);
 assert.equal(registry.positions.length,2);assert.ok(registry.positions.every(p=>p.kind==='individual'));
});
test('référentiel : capacité persistante, poste conservé après départ et mises à jour sérialisées',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'synapse-position-registry-')),file=join(dir,'.positions.json');
 try{const initial=await withPositionRegistry(people,null,file),id=initial.positions[0].id;
 await withPositionRegistry(people,r=>r.positions.find(p=>p.id===id).capacityFte=1.5,file);
 const reloaded=await withPositionRegistry(people.filter(p=>p.id!=='boss'),null,file);assert.equal(reloaded.positions.find(p=>p.id===id).capacityFte,1.5);
 await Promise.all([withPositionRegistry(people,r=>r.positions[0].capacityFte=2,file),withPositionRegistry(people,r=>r.positions[1].capacityFte=3,file)]);
 const final=await withPositionRegistry(people,null,file);assert.equal(final.positions[0].capacityFte,2);assert.equal(final.positions[1].capacityFte,3);
 }finally{await rm(dir,{recursive:true,force:true});}
});

test('référentiel : retour d’un occupant après remplacement conserve les postes individuels',()=>{
 const a={id:'a',role:'MANAGER',intitule_poste:'Responsable'},b={id:'b',role:'MANAGER',intitule_poste:'Responsable'};
 let registry=reconcilePositions(null,[a]);registry=reconcilePositions(registry,[b]);registry=reconcilePositions(registry,[a,b]);
 assert.equal(registry.positions.length,2);assert.ok(registry.positions.every(p=>p.occupantIds.length===1));
});


test('affectations : dates explicites, historique réel, validation et confidentialité par périmètre',()=>{
 const registry=reconcilePositions(null,people),position=registry.positions.find(p=>p.occupantIds.includes('a'));
 assert.equal(applyPositionChange(registry,{id:position.id,personId:'a',assignment:{startDate:'2025-01-01',endDate:'2027-06-30'}}),null);
 assert.equal(position.history.length,1);assert.equal(position.assignments.a.startDate,'2025-01-01');
 applyPositionChange(registry,{id:position.id,personId:'a',assignment:{startDate:'2025-01-01',endDate:'2027-06-30'}});assert.equal(position.history.length,1);
 assert.equal(applyPositionChange(registry,{id:position.id,personId:'a',assignment:{startDate:'2027-01-01',endDate:'2025-01-01'}}).status,400);
 assert.equal(applyPositionChange(registry,{id:position.id,capacityFte:-1}).status,400);
 const publicView=positionResponse(registry,new Set(people.map(p=>p.id)),new Set(['boss'])).find(p=>p.id===position.id);
 assert.deepEqual(publicView.assignments,{});assert.deepEqual(publicView.history,[]);
 assert.equal(positionResponse(registry,null,new Set(['a'])).find(p=>p.id===position.id).history.length,1);
});
