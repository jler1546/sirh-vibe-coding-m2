// Lot 5 : environnement de recette séparé de la production (garde-fous base, e-mails, bandeau, réinitialisation).
import test from 'node:test';
import assert from 'node:assert/strict';
import { recetteConfigError, routeEmail, markRecettePage, supabaseRef } from '../recette-env.mjs';
import { resetProblems } from '../scripts/recette-reset.mjs';

const withEnv = (vars, fn) => {
  const saved = Object.fromEntries(Object.keys(vars).map(name => [name, process.env[name]]));
  Object.assign(process.env, vars);
  try { return fn(); } finally { for (const [name, value] of Object.entries(saved)) { if (value === undefined) delete process.env[name]; else process.env[name] = value; } }
};

test('Recette : refus si la base est celle de la production', () => {
  assert.equal(recetteConfigError({ SYNAPSE_SUPABASE_URL: 'https://kkdsvdwwohynoraqkqez.supabase.co' }), null, 'production : pas concernée');
  assert.match(recetteConfigError({ SYNAPSE_ENV: 'recette', SYNAPSE_SUPABASE_URL: 'https://kkdsvdwwohynoraqkqez.supabase.co' }), /base de production : accès refusé/);
  assert.equal(recetteConfigError({ SYNAPSE_ENV: 'recette', SYNAPSE_SUPABASE_URL: 'https://recette123.supabase.co' }), null);
  assert.equal(supabaseRef('https://Recette123.supabase.co/'), 'recette123');
});

test('Recette : aucun e-mail vers une adresse réelle', () => {
  withEnv({ SYNAPSE_ENV: '', SYNAPSE_RECETTE_EMAIL_TO: '' }, () => assert.deepEqual(routeEmail('a@b.fr', 'Objet'), { to: 'a@b.fr', subject: 'Objet', blocked: false }));
  withEnv({ SYNAPSE_ENV: 'recette', SYNAPSE_RECETTE_EMAIL_TO: '' }, () => assert.equal(routeEmail('a@b.fr', 'Objet').blocked, true));
  withEnv({ SYNAPSE_ENV: 'recette', SYNAPSE_RECETTE_EMAIL_TO: 'recette@equipe.test' }, () => {
    const route = routeEmail('lea@gmail.com', 'Votre code');
    assert.equal(route.to, 'recette@equipe.test');
    assert.equal(route.subject, '[RECETTE] Votre code (destinataire prévu : lea@gmail.com)');
  });
});

test('Recette : bandeau sur chaque page et titre préfixé (rien en production)', () => {
  const page = '<!doctype html><html><head><title>Accueil</title></head><body class="x"><main></main></body></html>';
  withEnv({ SYNAPSE_ENV: '' }, () => assert.equal(markRecettePage(page), page));
  withEnv({ SYNAPSE_ENV: 'recette' }, () => {
    const html = markRecettePage(page);
    assert.match(html, /<title>\[RECETTE\] Accueil<\/title>/);
    assert.match(html, /<body class="x"><div role="status" data-env-banner[^>]*>ENVIRONNEMENT DE RECETTE/);
  });
});

test('Réinitialisation : refusée hors recette, sur la production ou sans confirmation', () => {
  const ok = { SYNAPSE_ENV: 'recette', SYNAPSE_SUPABASE_URL: 'https://recette123.supabase.co', SYNAPSE_RECETTE_CONFIRM: 'recette123', SYNAPSE_SUPABASE_SECRET_KEY: 'sb_secret_x' };
  assert.deepEqual(resetProblems(ok), []);
  assert.ok(resetProblems({ ...ok, SYNAPSE_ENV: '' }).some(p => /SYNAPSE_ENV/.test(p)));
  assert.ok(resetProblems({ ...ok, SYNAPSE_SUPABASE_URL: 'https://kkdsvdwwohynoraqkqez.supabase.co', SYNAPSE_RECETTE_CONFIRM: 'kkdsvdwwohynoraqkqez' }).some(p => /PRODUCTION/.test(p)));
  assert.ok(resetProblems({ ...ok, SYNAPSE_RECETTE_CONFIRM: 'autre' }).some(p => /SYNAPSE_RECETTE_CONFIRM=recette123/.test(p)));
});
