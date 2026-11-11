import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createOrganization } from '../organization-tree.js';
const people=[{id:'director',nom:'Direction'},{id:'manager',id_manager:'director',nom:'Manager'},{id:'me',id_manager:'manager',nom:'Moi'},{id:'colleague',id_manager:'manager',nom:'Collègue'},{id:'report',id_manager:'me',nom:'Équipe'}];
test('arbre : ouvre le N+1, les collègues et les rattachements directs',()=>{
 const org=createOrganization(people);const initial=org.initial('me');
 assert.equal(initial.root,'manager');assert.deepEqual([...initial.expanded],['me','manager']);
 assert.deepEqual(org.children('manager').map(e=>e.id),['colleague','me']);
 assert.equal(org.children('me')[0].id,'report');assert.equal(org.parent(initial.root).id,'director');
});
test('arbre : dirigeant, responsable absent et auto-rattachement',()=>{
 const org=createOrganization([...people,{id:'orphan',id_manager:'missing'},{id:'self',id_manager:'self'}]);
 assert.equal(org.initial('director').root,'director');
 assert.equal(org.initial('orphan').root,'orphan');assert.equal(org.parent('self'),undefined);assert.deepEqual(org.children('self'),[]);
 assert.equal(org.initial('unknown').root,'director');assert.equal(createOrganization([]).initial('unknown').root,null);
});

test('service : inclut tous ses membres et leurs responsables, sans les autres branches',()=>{
 const org=createOrganization([
  {id:'head',code_service:'DIR'},
  {id:'a',code_service:'RH',id_manager:'head'},
  {id:'b',code_service:'RH',id_manager:'a'},
  {id:'other',code_service:'IT',id_manager:'head'},
  {id:'separate',code_service:'RH',id_manager:'missing'}
 ]);
 const view=org.serviceView('RH');
 assert.deepEqual([...view.visible].sort(),['a','b','head','separate']);
 assert.deepEqual(view.roots,['head','separate']);
 assert.equal(org.serviceView('absent').visible.size,0);
});

test('mon équipe : manager centré sur ses directs, collaborateur sur son responsable',()=>{
 const org=createOrganization(people);
 assert.equal(org.myTeam('manager').root,'manager');
 assert.deepEqual([...org.myTeam('manager').expanded],['manager']);
 assert.equal(org.myTeam('me').root,'me');
 assert.equal(org.myTeam('colleague').root,'manager');
 assert.equal(org.myTeam('director').root,'director');
 assert.equal(createOrganization([]).myTeam('unknown').root,null);
});

test('compteurs : descendants directs et indirects sans compter le responsable',()=>{
 const org=createOrganization(people);
 assert.deepEqual([...org.descendants('manager')].sort(),['colleague','me','report']);
 assert.equal(org.descendants('director').size,4);
 assert.equal(org.descendants('report').size,0);
 const cycle=createOrganization([{id:'a',id_manager:'b'},{id:'b',id_manager:'a'}]);
 assert.deepEqual([...cycle.descendants('a')],['b']);
});

test('arbre compact : feuilles empilées et responsables avec sous-arbre distinct',()=>{
 const people=[{id:'head'}, {id:'a',id_manager:'head',nom:'A'}, {id:'b',id_manager:'head',nom:'B'}, {id:'manager',id_manager:'head',nom:'C'}, {id:'c',id_manager:'head',nom:'D'}, {id:'report',id_manager:'manager'}];
 const org=createOrganization(people),columns=org.childColumns(org.children('head'));
 assert.deepEqual(columns.map(column=>({stack:column.stack,ids:column.people.map(p=>p.id)})),[{stack:true,ids:['a','b']},{stack:true,ids:['c']},{stack:false,ids:['manager']}]);
 assert.deepEqual(org.childColumns([]),[]);
 assert.deepEqual(org.childColumns([people[3]])[0].people.map(p=>p.id),['manager']);
});

test('arbre mixte : grandes équipes réparties en trois colonnes équilibrées sans doublon',()=>{
 const people=[{id:'head'},...Array.from({length:11},(_,i)=>({id:'p'+i,id_manager:'head',nom:String(i).padStart(2,'0')}))];
 const org=createOrganization(people),columns=org.childColumns(org.children('head'));
 assert.deepEqual(columns.map(c=>c.people.length),[4,4,3]);
 const ids=columns.flatMap(c=>c.people.map(p=>p.id));assert.equal(new Set(ids).size,11);
 assert.deepEqual(ids,org.children('head').map(p=>p.id));
});

test('arbre : assistante de direction latérale, rattachement au DG conservé',()=>{
 const org=createOrganization([
  {id:'dg',prenom:'Francois',nom:'PERRIN',intitule_poste:'Directeur général'},
  {id:'assistant',id_manager:'dg',prenom:'Helene',nom:'FONTAINE',intitule_poste:'Assistante de direction'},
  {id:'manager',id_manager:'dg',intitule_poste:'Directrice marketing'},
  {id:'other',id_manager:'manager',intitule_poste:'Assistante de direction'}
 ]);
 assert.equal(org.isSideReport(org.byId.get('assistant')),true);
 assert.equal(org.isSideReport(org.byId.get('other')),false);
 assert.equal(org.isSideReport(org.byId.get('manager')),false);
 assert.equal(org.parent('assistant').id,'dg');assert.equal(org.descendants('dg').size,3);
});
