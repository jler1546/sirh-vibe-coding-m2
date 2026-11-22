// Parcours OTP réels de la page de connexion, avec un Supabase simulé :
// connexion par code, mot de passe + double authentification, première connexion.
import test from 'node:test';
import assert from 'node:assert/strict';
import { useMockSupabaseEnv, installSupabaseMock } from './helpers/supabase-mock.mjs';

useMockSupabaseEnv();
const mock = installSupabaseMock({
  fixedCode: '482913',
  employees: [
    { id_collaborateur: 'T-100', nom: 'TESTEUR', prenom: 'Alice', email_personnel: 'alice@perso.example', password: 'motdepasse-alice', two_factor_enabled: false },
    { id_collaborateur: 'T-200', nom: 'ESSAI', prenom: 'Bruno', email_personnel: 'bruno@perso.example', password: 'motdepasse-bruno', two_factor_enabled: true },
    { id_collaborateur: 'T-300', nom: 'NOUVEAU', prenom: 'Chloé', email_personnel: 'chloe@perso.example' },
  ],
});
const { parseEnvFile, otpProvider } = await import('../server-env.mjs');
const { isSupabaseAuthConfigured } = await import('../supabase-auth.mjs');
const { startCodeLogin } = await import('../code-login.mjs');
const { deliverDeviceCode, checkDeviceCode } = await import('../device-verification.mjs');
const { login, completeDeviceLogin } = await import('../core-auth.mjs');
const { resolveEmployee, beginActivation, checkActivationCode, createAuthAccount } = await import('../account-activation.mjs');

const fakeReq = () => ({ socket: { remoteAddress: '203.0.113.' + Math.floor(Math.random() * 200) }, headers: {} });
const fakeRes = () => { const headers = {}; return { headers, setHeader: (k, v) => { headers[k.toLowerCase()] = v; }, getHeader: k => headers[k.toLowerCase()] }; };

test('.env : lecture des lignes KEY=VALUE, guillemets et commentaires', () => {
  assert.deepEqual(parseEnvFile('# commentaire\nexport A=1\nB="deux mots"\nC=\'x#y\'\nD=valeur # note\n\nmauvaise ligne'), { A: '1', B: 'deux mots', C: 'x#y', D: 'valeur' });
});

test('fournisseur : Supabase par défaut, Resend seulement si ses variables sont renseignées', () => {
  assert.equal(isSupabaseAuthConfigured(), true);
  assert.equal(otpProvider(), 'supabase');
  process.env.SYNAPSE_OTP_EMAIL_API_KEY = 're_test'; process.env.SYNAPSE_OTP_EMAIL_FROM = 'Synapse <a@b.fr>';
  assert.equal(otpProvider(), 'resend');
  process.env.SYNAPSE_OTP_PROVIDER = 'supabase';
  assert.equal(otpProvider(), 'supabase');
  delete process.env.SYNAPSE_OTP_EMAIL_API_KEY; delete process.env.SYNAPSE_OTP_EMAIL_FROM; delete process.env.SYNAPSE_OTP_PROVIDER;
});

test('code par e-mail : Supabase envoie le code, 5 erreurs verrouillent, le bon code ouvre la session', async () => {
  const started = await startCodeLogin('alice@perso.example');
  assert.equal(started.known, true);
  const sent = await deliverDeviceCode(started.pendingToken);
  assert.equal(sent.ok, true);
  assert.deepEqual(mock.state.sentCodes.at(-1), { email: 'alice@perso.example', code: '482913' });
  assert.equal((await deliverDeviceCode(started.pendingToken)).code, 429, 'renvoi bloqué 60 secondes');
  assert.equal((await checkDeviceCode(started.pendingToken, '000000')).code, 401);
  const ok = await checkDeviceCode(started.pendingToken, '482913');
  assert.equal(ok.ok, true);
  const res = fakeRes();
  assert.equal(completeDeviceLogin(fakeReq(), res, started.pendingToken), 200);
  assert.match(res.headers['set-cookie'], /^synapse_session=[a-f0-9]{64};/);

  const again = await startCodeLogin('alice@perso.example');
  await deliverDeviceCode(again.pendingToken, { now: Date.now() });
  for (let i = 1; i <= 4; i++) assert.equal((await checkDeviceCode(again.pendingToken, '111111')).code, 401);
  assert.equal((await checkDeviceCode(again.pendingToken, '111111')).code, 423);
  assert.equal((await checkDeviceCode(again.pendingToken, '482913')).code, 404, 'jeton supprimé après verrouillage');
});

test('code par e-mail : dossier RH sans compte Auth → compte créé sans mot de passe puis code envoyé', async () => {
  const started = await startCodeLogin('chloe@perso.example');
  assert.equal(started.known, true);
  const sent = await deliverDeviceCode(started.pendingToken);
  assert.equal(sent.ok, true);
  assert.ok(mock.state.users.has('chloe@perso.example'));
  assert.equal(mock.state.users.get('chloe@perso.example').password, null);
  mock.state.users.delete('chloe@perso.example');
});

test('code par e-mail : adresse inconnue → aucune requête Supabase Auth, réponse identique', async () => {
  const before = mock.state.calls.filter(call => call.path.startsWith('/auth/')).length;
  const started = await startCodeLogin('inconnu@perso.example');
  assert.equal(started.ok, true);
  assert.equal(started.known, false);
  assert.equal(mock.state.calls.filter(call => call.path.startsWith('/auth/')).length, before);
});

test('mot de passe : 2FA désactivée → session directe ; activée → code exigé ; préférence illisible → code exigé', async () => {
  let res = fakeRes();
  assert.equal(await login(fakeReq(), res, { email: 'alice@perso.example', password: 'motdepasse-alice' }), 200);
  assert.match(res.headers['set-cookie'] || '', /^synapse_session=/);
  assert.equal(res.headers['x-device-verification'], undefined);

  assert.equal(await login(fakeReq(), fakeRes(), { email: 'alice@perso.example', password: 'faux' }), 401);

  res = fakeRes();
  assert.equal(await login(fakeReq(), res, { email: 'bruno@perso.example', password: 'motdepasse-bruno' }), 200);
  assert.equal(res.headers['set-cookie'], undefined, 'aucune session avant le code');
  assert.equal(res.headers['x-two-factor-required'], 'true');
  const pending = res.headers['x-pending-token'];
  assert.equal(completeDeviceLogin(fakeReq(), fakeRes(), pending), 401, 'impossible sans code validé');
  assert.equal((await deliverDeviceCode(pending)).ok, true);
  assert.equal((await checkDeviceCode(pending, '482913')).ok, true);
  assert.equal(completeDeviceLogin(fakeReq(), fakeRes(), pending), 200);

  mock.state.failTwoFactorRead = true;
  res = fakeRes();
  await login(fakeReq(), res, { email: 'alice@perso.example', password: 'motdepasse-alice' });
  assert.equal(res.headers['x-two-factor-required'], 'true');
  mock.state.failTwoFactorRead = false;
});

test('première connexion : code Supabase, mot de passe posé sur le compte vérifié, dossier renvoyé pour la session', async () => {
  const resolved = await resolveEmployee('chloe@perso.example');
  assert.equal(resolved.ok, true);
  assert.equal(resolved.employee.personalEmail, 'chloe@perso.example');
  const started = await beginActivation(resolved.employee);
  assert.equal(started.ok, true);
  assert.equal(mock.state.sentCodes.at(-1).email, 'chloe@perso.example');
  assert.equal((await createAuthAccount(started.activationToken, 'nouveau-mdp-123')).code, 403, 'code requis avant le mot de passe');
  assert.equal((await checkActivationCode(started.activationToken, '999999')).code, 401);
  assert.equal((await checkActivationCode(started.activationToken, '482913')).ok, true);
  const created = await createAuthAccount(started.activationToken, 'nouveau-mdp-123');
  assert.equal(created.ok, true);
  assert.equal(created.employee.id_collaborateur, 'T-300');
  assert.equal(mock.state.users.get('chloe@perso.example').password, 'nouveau-mdp-123');
  const res = fakeRes();
  assert.equal(await login(fakeReq(), res, { email: 'chloe@perso.example', password: 'nouveau-mdp-123' }), 200);
  assert.match(res.headers['set-cookie'] || '', /^synapse_session=/);
});
