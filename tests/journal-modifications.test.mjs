import test from 'node:test';
import assert from 'node:assert/strict';
import { CHANGE_TYPES, changeTypeOf, diffPerson, changeCatalogue } from '../audit-log.mjs';

test('Journal : chaque modification suivie est reconnue, une consultation ne l’est pas', () => {
  assert.equal(changeTypeOf('POST', '/api/ged/demande-review', {}, { id: 'DEM-1', decision: 'approved' }).key, 'correction-review');
  assert.equal(changeTypeOf('POST', '/api/core/person', {}, { empId: '1034', fields: { nom: 'X' } }).key, 'profile-hr-edit');
  assert.equal(changeTypeOf('GET', '/api/core/person'), null);
  assert.equal(changeTypeOf('POST', '/api/leave/requests', {}, { leaveType: 'CP' }).key, 'leave-request');
  assert.equal(changeTypeOf('POST', '/api/ep/rh/campagne', {}, { nom: 'Campagne' }).key, 'ep-campaign');
  assert.equal(changeTypeOf('POST', '/api/entretiens/sign', {}, { id: 'E1' }).key, 'ep-self-approve');
  // Une même route, plusieurs modifications : selon le contenu de la demande.
  assert.equal(changeTypeOf('POST', '/api/positions', {}, { id: 'P1', capacityFte: 2 }).key, 'position-capacity');
  assert.equal(changeTypeOf('POST', '/api/positions', {}, { recruitment: { title: 'Comptable' } }).key, 'position-create');
  assert.equal(changeTypeOf('POST', '/api/import/execute', { type: 'gta' }, {}).key, 'leave-import');
  assert.equal(changeTypeOf('POST', '/api/import/execute', {}, {}).key, 'roster-import');
  // Lectures : jamais journalisées.
  for (const route of ['/api/ged/list', '/api/ged/download', '/api/ged/self-service', '/api/import/analyze', '/api/leave/notifications/read'])
    assert.equal(changeTypeOf('POST', route, {}, {}), null, route);
  assert.equal(changeTypeOf('GET', '/api/core/context'), null);
});

test('Journal : avant → après sur les champs du dossier, sans secret ni champ technique', () => {
  const before = { id: '1034', nom: 'FONTAINE', telephone_personnel: '0600001034', mot_de_passe: 'secret-1', adminUpdatedAt: null };
  const after = { id: '1034', nom: 'FONTAINE-MARTIN', telephone_personnel: '06 11 22 33 44', mot_de_passe: 'secret-2', adminUpdatedAt: '2026-11-19T21:00:00Z' };
  const changes = diffPerson(before, after);
  assert.deepEqual(changes.map(c => [c.field, c.before, c.after]), [['nom', 'FONTAINE', 'FONTAINE-MARTIN'], ['telephone_personnel', '0600001034', '06 11 22 33 44']]);
  assert.ok(changes.every(c => c.label));
});

test('Journal : catalogue des droits complet et cohérent', () => {
  const catalogue = changeCatalogue();
  assert.equal(catalogue.length, CHANGE_TYPES.length);
  assert.equal(new Set(catalogue.map(t => t.key)).size, catalogue.length, 'clés uniques');
  for (const t of catalogue) {
    assert.ok(t.module && t.label && t.roles.length, t.key);
    assert.ok(t.roles.every(r => ['COLLABORATEUR', 'MANAGER', 'RH_ADMIN', 'SIRH_ADMIN'].includes(r)), t.key);
  }
  // Les trois profils ont chacun des modifications possibles.
  for (const role of ['COLLABORATEUR', 'MANAGER', 'RH_ADMIN']) assert.ok(catalogue.some(t => t.roles.includes(role)), role);
});
