import test from 'node:test';
import assert from 'node:assert/strict';
import { maskEmail, isValidEmail, startCodeLogin, isDecoyCodeLogin, verifyDecoyCodeLogin, resendDecoyCodeLogin } from '../code-login.mjs';
import { validateHelpRequest, HELP_TOPICS, HELP_MESSAGE_MAX } from '../support-requests.mjs';

test('connexion par code : adresse masquée et validation', () => {
  assert.equal(maskEmail('adam.bernard@personnel.example'), 'a•••••••••@personnel.example');
  assert.equal(maskEmail('al@x.fr'), 'a•••@x.fr');
  assert.equal(maskEmail('invalide'), '');
  assert.equal(isValidEmail('prenom.nom@exemple.fr'), true);
  assert.equal(isValidEmail('prenom nom@exemple'), false);
});

test('connexion par code : refusée sans Supabase, jamais de bascule silencieuse', async () => {
  assert.deepEqual(await startCodeLogin('adam.bernard@exemple.fr'), { ok: false, code: 503 });
});

test('connexion par code : un jeton leurre se comporte comme un code erroné puis se verrouille', () => {
  assert.equal(isDecoyCodeLogin('inconnu'), false);
  assert.deepEqual(verifyDecoyCodeLogin('inconnu'), { ok: false, code: 404 });
  assert.deepEqual(resendDecoyCodeLogin('inconnu'), { ok: false, code: 404 });
});

test('besoin d’aide : rubrique, adresse et message obligatoires, 1000 caractères au plus', () => {
  const ok = { topic: HELP_TOPICS[0], email: 'laura.fontaine@synapse360.fr', message: 'Bonjour' };
  assert.equal(validateHelpRequest(ok), null);
  assert.match(validateHelpRequest({ ...ok, topic: 'Autre chose' }), /rubrique/);
  assert.match(validateHelpRequest({ ...ok, email: 'x' }), /adresse/);
  assert.match(validateHelpRequest({ ...ok, message: '  ' }), /message/);
  assert.match(validateHelpRequest({ ...ok, message: 'a'.repeat(HELP_MESSAGE_MAX + 1) }), /1000/);
  assert.equal(HELP_TOPICS.length, 6);
});
