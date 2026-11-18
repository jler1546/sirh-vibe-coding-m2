import assert from 'node:assert/strict';
import { test } from 'node:test';
import { demoPeople, rights, simulateRight } from '../administration-roles-simulation.js';

test('La simulation combine les rôles et maintient la 9-box du COMEX en agrégé', () => {
  const box = rights.find(({ name }) => name === 'Matrice 9-box');
  const [manager, comex, sirh, collaborator, future] = demoPeople;
  assert.deepEqual(simulateRight(manager, box).grants[0].team, manager.team);
  assert.equal(simulateRight(manager, box, 'Entreprise').grants[0].scope, 'Entreprise');
  assert.equal(simulateRight(comex, box, 'Entreprise').grants[0].scope, 'Agrégé');
  assert.deepEqual(simulateRight(sirh, box).grants, []);
  assert.deepEqual(simulateRight(collaborator, box).grants, []);
  assert.equal(simulateRight(future, box).activation, future.activation);
  const own = rights.find(({ name }) => name === 'Commenter et signer son propre entretien');
  assert.ok(simulateRight(sirh, own).grants.some(({ role, scope }) => role === 'Collaborateur' && scope === 'Soi'));
});
