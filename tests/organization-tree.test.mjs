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
