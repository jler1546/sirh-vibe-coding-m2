import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanSkill, SKILL_MAX_LENGTH } from '../skill-proposals.mjs';
import { ONBOARDING_STEPS } from '../onboarding-checklist.mjs';
import { CHANGE_TYPES, changeTypeOf } from '../audit-log.mjs';

test('Compétence proposée : nettoyage et limites', () => {
  assert.equal(cleanSkill('  Power   BI '), 'Power BI');
  assert.equal(cleanSkill('SQL|Excel'), 'SQL Excel');
  assert.equal(cleanSkill('a'), null);
  assert.equal(cleanSkill('x'.repeat(SKILL_MAX_LENGTH + 1)), null);
});

test('Parcours d’arrivée : les six étapes du cahier des charges (6.5), plus visite médicale et période d’essai', () => {
  assert.deepEqual(ONBOARDING_STEPS.map(step => step.key), ['accueil-rh', 'materiel', 'acces-informatiques', 'equipe', 'formation', 'visite-medicale', 'periode-essai', 'point-essai']);
});

test('Journal des modifications : nouvelles actions suivies', () => {
  for (const route of ['/api/ged/attestation-request', '/api/ged/attestation-review', '/api/skills/propose', '/api/skills/review', '/api/onboarding/check']) {
    assert.ok(changeTypeOf('POST', route), route);
  }
  assert.equal(new Set(CHANGE_TYPES.map(type => type.key)).size, CHANGE_TYPES.length);
});
