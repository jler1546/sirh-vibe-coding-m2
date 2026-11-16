import { test } from 'node:test';
import assert from 'node:assert/strict';
import { organizationEmployees, scopedEmployees } from '../core-auth.mjs';

test('organigramme : accessible aux trois rôles sans élargir les dossiers RH', () => {
  const data = { collaborateurs: [
    { id: 'RH', role: 'RH_ADMIN', prenom: 'RH', nom: 'Test', salaire_brut_mensuel: 5000 },
    { id: 'M', role: 'MANAGER', id_manager: 'RH' },
    { id: 'C', role: 'COLLABORATEUR', id_manager: 'M', documents: ['privé'], date_naissance: '1990-01-01' }
  ] };
  for (const user of data.collaborateurs) {
    const org = organizationEmployees(data);
    assert.equal(org.length, 3);
    assert.deepEqual(Object.keys(org[2]).sort(), ['id','prenom','nom','intitule_poste','code_service','id_manager'].sort());
    assert.equal(org[2].id_manager, 'M');
    assert.equal(scopedEmployees(user, data).length, user.role === 'RH_ADMIN' ? 3 : user.role === 'MANAGER' ? 2 : 1);
  }
});

test('annuaire : coordonnées publiques pour tous, dossiers limités au rôle', async () => {
  const { directoryEmployees } = await import('../core-auth.mjs');
  const people = [
    { id: 'admin', role: 'RH_ADMIN' },
    { id: 'manager', role: 'MANAGER' },
    { id: 'member', role: 'COLLABORATEUR', id_manager: 'manager' },
    { id: 'outside', role: 'COLLABORATEUR' }
  ].map(person => ({ ...person, prenom: person.id, nom: 'Test', email: person.id+'@synapse360.test', intitule_poste: 'Poste', code_service: 'RH', salaire_brut_mensuel: 3000, date_naissance: '1990-01-01', documents: ['secret'] }));
  const data = { collaborateurs: people };
  const publicDirectory=directoryEmployees(data);
  assert.equal(publicDirectory.length,4);
  for(const entry of publicDirectory){
    assert.deepEqual(Object.keys(entry).sort(),['id','prenom','nom','email','telephone_professionnel','intitule_poste','code_service','code_direction'].sort());
    assert.ok(entry.email);
  }
  assert.deepEqual(scopedEmployees(people[2],data).map(e=>e.id),['member']);
  assert.deepEqual(scopedEmployees(people[1],data).map(e=>e.id),['manager','member']);
  assert.equal(scopedEmployees(people[0],data).length,4);
});
