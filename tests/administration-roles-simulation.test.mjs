import assert from 'node:assert/strict';
import { test } from 'node:test';
import { demoPeople, rights, simulateRight } from '../administration-roles-simulation.js';

test('La simulation combine les rôles (Collaborateur, Manager, Administrateur RH) pour la 9-box', () => {
  const box = rights.find(({ name }) => name === 'Matrice 9-box');
  const [manager, rh, collaborator, future] = demoPeople;
  assert.deepEqual(simulateRight(manager, box).grants[0].team, manager.team);
  assert.equal(simulateRight(manager, box, 'Entreprise').grants[0].scope, 'Entreprise');
  assert.deepEqual(simulateRight(rh, box).grants.map(({ role, scope }) => [role, scope]), [['Administrateur RH', 'Entreprise']]);
  assert.deepEqual(simulateRight(collaborator, box).grants, []);
  assert.equal(simulateRight(future, box).activation, future.activation);
  const own = rights.find(({ name }) => name === 'Commenter et signer son propre entretien');
  assert.ok(simulateRight(rh, own).grants.some(({ role, scope }) => role === 'Collaborateur' && scope === 'Soi'));
  assert.ok(box.scopes.length === 3, 'plus de colonnes COMEX ni Administrateur SIRH');
});
