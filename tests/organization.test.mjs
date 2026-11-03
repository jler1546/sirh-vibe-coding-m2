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
