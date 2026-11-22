// « Mot de passe oublié ? » par code à 6 chiffres, avec un Supabase simulé.
import test from 'node:test';
import assert from 'node:assert/strict';
import { useMockSupabaseEnv, installSupabaseMock } from './helpers/supabase-mock.mjs';

useMockSupabaseEnv();
const mock = installSupabaseMock({
  fixedCode: '246810',
  employees: [
    { id_collaborateur: 'R-100', nom: 'OUBLI', prenom: 'Inès', email_personnel: 'ines@perso.example', password: 'ancien-mdp-ines', two_factor_enabled: false },
    { id_collaborateur: 'R-200', nom: 'SANSCOMPTE', prenom: 'Paul', email_personnel: 'paul@perso.example' },
  ],
});
const { startPasswordReset, resendPasswordReset, completePasswordReset } = await import('../password-reset.mjs');
const { login } = await import('../core-auth.mjs');

const fakeReq = () => ({ socket: { remoteAddress: '198.51.100.' + Math.floor(Math.random() * 200) }, headers: {} });
const fakeRes = () => { const headers = {}; return { headers, setHeader: (k, v) => { headers[k.toLowerCase()] = v; }, getHeader: k => headers[k.toLowerCase()] }; };

test('dossier connu : code de réinitialisation envoyé, mauvais code refusé, nouveau mot de passe enregistré', async () => {
  const started = await startPasswordReset('Ines@Perso.example');
  assert.equal(started.ok, true);
  assert.equal(started.known, true);
  assert.match(started.resetToken, /^[a-f0-9]{64}$/);
  assert.equal(started.maskedEmail, 'i•••@perso.example');
  assert.deepEqual(mock.state.sentCodes.at(-1), { email: 'ines@perso.example', code: '246810', type: 'recovery' });

  assert.equal((await completePasswordReset(started.resetToken, '000000', 'nouveau-mdp-ines')).code, 401);
  const tooShort = await completePasswordReset(started.resetToken, '246810', 'court');
  assert.equal(tooShort.code, 400);
  assert.match(tooShort.error, /8 et 256 caractères/);

  assert.deepEqual(await completePasswordReset(started.resetToken, '246810', 'nouveau-mdp-ines'), { ok: true });
  assert.equal((await completePasswordReset(started.resetToken, '246810', 'encore-un-mdp')).code, 404, 'demande consommée');

  assert.equal(await login(fakeReq(), fakeRes(), { email: 'ines@perso.example', password: 'ancien-mdp-ines' }), 401);
  const res = fakeRes();
  assert.equal(await login(fakeReq(), res, { email: 'ines@perso.example', password: 'nouveau-mdp-ines' }), 200);
  assert.match(res.headers['set-cookie'] || '', /^synapse_session=/);
});

test('dossier RH sans compte Auth : compte créé, puis mot de passe défini par le code', async () => {
  assert.equal(mock.state.users.has('paul@perso.example'), false);
  const started = await startPasswordReset('paul@perso.example');
  assert.equal(started.known, true);
  assert.equal(mock.state.users.get('paul@perso.example').password, null);
  assert.deepEqual(await completePasswordReset(started.resetToken, '246810', 'premier-mdp-paul'), { ok: true });
  assert.equal(await login(fakeReq(), fakeRes(), { email: 'paul@perso.example', password: 'premier-mdp-paul' }), 200);
});

test('adresse inconnue : même réponse, aucun appel Auth, codes refusés puis verrouillage', async () => {
  const before = mock.state.calls.filter(call => call.path.startsWith('/auth/')).length;
  const started = await startPasswordReset('inconnu@perso.example');
  assert.equal(started.ok, true);
  assert.equal(started.known, false);
  assert.match(started.resetToken, /^[a-f0-9]{64}$/);
  for (let i = 1; i <= 4; i++) assert.equal((await completePasswordReset(started.resetToken, '246810', 'un-mot-de-passe')).code, 401);
  assert.equal((await completePasswordReset(started.resetToken, '246810', 'un-mot-de-passe')).code, 423);
  assert.equal(mock.state.calls.filter(call => call.path.startsWith('/auth/')).length, before);
});

test('renvoi : bloqué pendant 60 secondes, puis nouveau code accepté', async () => {
  const now = Date.now();
  const started = await startPasswordReset('ines@perso.example', { now });
  const sent = mock.state.sentCodes.length;
  assert.equal((await resendPasswordReset(started.resetToken, { now: now + 10_000 })).code, 429);
  assert.deepEqual(await resendPasswordReset(started.resetToken, { now: now + 61_000 }), { ok: true });
  assert.equal(mock.state.sentCodes.length, sent + 1);
  assert.equal((await resendPasswordReset('jeton-inconnu')).code, 404);
  assert.deepEqual(await completePasswordReset(started.resetToken, '246810', 'troisieme-mdp-ines', { now: now + 62_000 }), { ok: true });
});

test('verrouillage après 5 codes faux pour un dossier connu ; envoi limité par Supabase → 429', async () => {
  const started = await startPasswordReset('ines@perso.example');
  for (let i = 1; i <= 4; i++) assert.equal((await completePasswordReset(started.resetToken, '111111', 'quatrieme-mdp')).code, 401);
  assert.equal((await completePasswordReset(started.resetToken, '111111', 'quatrieme-mdp')).code, 423);
  assert.equal((await completePasswordReset(started.resetToken, '246810', 'quatrieme-mdp')).code, 404);

  mock.state.otpRateLimited = true;
  assert.deepEqual(await startPasswordReset('ines@perso.example'), { ok: false, code: 429 });
  mock.state.otpRateLimited = false;
  assert.deepEqual(await startPasswordReset('pas-une-adresse'), { ok: false, code: 400 });
});
