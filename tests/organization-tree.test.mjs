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
