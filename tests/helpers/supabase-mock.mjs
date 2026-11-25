// Supabase simulé pour les tests (aucun appel réseau) : remplace globalThis.fetch
// pour https://<projet>.supabase.co. Données entièrement fictives.
//
// Points couverts : Auth (password grant, /otp, /recover, /verify, admin users) et REST
// (sirh_employee_private_data, sirh_employees). Le code envoyé est enregistré
// dans `state.sentCodes` pour que le test puisse le « lire dans la boîte mail ».

export const MOCK_URL = 'https://mock-synapse.supabase.co';
export const MOCK_ANON = 'eyJmock.anon.key';
export const MOCK_SECRET = 'sb_secret_mock_key';

export function useMockSupabaseEnv(env = process.env) {
  env.SYNAPSE_SUPABASE_URL = MOCK_URL;
  env.SYNAPSE_SUPABASE_PUBLISHABLE_KEY = MOCK_ANON;
  env.SYNAPSE_SUPABASE_SECRET_KEY = MOCK_SECRET;
  delete env.SYNAPSE_OTP_EMAIL_API_KEY;
  delete env.SYNAPSE_OTP_EMAIL_FROM;
  delete env.SYNAPSE_OTP_PROVIDER;
}

export function createSupabaseMock({ employees = [], fixedCode = null } = {}) {
  const state = {
    employees: employees.map(person => ({ ...person })),
    users: new Map(),      // email → { id, email, password }
    codes: new Map(),      // email → code en cours
    codeTypes: new Map(),  // email → type du code en cours (« email » par défaut, « recovery »)
    sentCodes: [],         // { email, code }
    calls: [],
    failTwoFactorRead: false,
    otpRateLimited: false,
  };
  for (const person of state.employees) {
    if (person.password) state.users.set(person.email_personnel, { id: uuid(), email: person.email_personnel, password: person.password });
  }
  const json = (status, body) => new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  const byEmail = email => state.employees.find(person => person.email_personnel === email);
  const byId = id => state.employees.find(person => person.id_collaborateur === id);
  const record = person => ({
    id_collaborateur: person.id_collaborateur, nom: person.nom, prenom: person.prenom,
    email_professionnel: person.email_professionnel || '', telephone_professionnel: null,
    intitule_poste: person.intitule_poste || '', code_service: person.code_service || '', id_manager: person.id_manager || null,
    profil_acces: person.profil_acces || 'COLLABORATEUR', statut_collaborateur: 'PRESENT', compte_actif: true,
    sirh_employment_details: { date_fin_contrat: null },
  });
  const nextCode = () => fixedCode || String(Math.floor(100000 + Math.random() * 900000));

  async function handler(input, init = {}) {
    const url = new URL(typeof input === 'string' ? input : input.url ?? String(input));
    const method = (init.method || 'GET').toUpperCase();
    const body = init.body ? JSON.parse(init.body) : null;
    state.calls.push({ method, path: url.pathname, search: url.search, body });
    const eq = name => url.searchParams.get(name)?.replace(/^eq\./, '');

    if (url.pathname === '/auth/v1/token' && method === 'POST') {
      const user = state.users.get(body.email);
      if (!user || !user.password || user.password !== body.password) return json(400, { error: 'invalid_grant' });
      return json(200, { access_token: 'access-' + user.id, user: { id: user.id, email: user.email } });
    }
    if (url.pathname === '/auth/v1/otp' && method === 'POST') {
      if (state.otpRateLimited) return json(429, { error_code: 'over_email_send_rate_limit' });
      if (!state.users.has(body.email)) return json(422, { error_code: 'otp_disabled', msg: 'Signups not allowed for otp' });
      const code = nextCode();
      state.codes.set(body.email, code);
      state.codeTypes.set(body.email, 'email');
      state.sentCodes.push({ email: body.email, code });
      return json(200, {});
    }
    if (url.pathname === '/auth/v1/recover' && method === 'POST') {
      if (state.otpRateLimited) return json(429, { error_code: 'over_email_send_rate_limit' });
      // Comme Supabase : même réponse que le compte existe ou non ; code envoyé seulement s'il existe.
      if (state.users.has(body.email)) {
        const code = nextCode();
        state.codes.set(body.email, code);
        state.codeTypes.set(body.email, 'recovery');
        state.sentCodes.push({ email: body.email, code, type: 'recovery' });
      }
      return json(200, {});
    }
    if (url.pathname === '/auth/v1/verify' && method === 'POST') {
      const expected = state.codes.get(body.email);
      const expectedType = state.codeTypes.get(body.email) || 'email';
      if (body.type !== expectedType || !expected || expected !== body.token) return json(403, { error_code: 'otp_expired', msg: 'Token has expired or is invalid' });
      state.codeTypes.delete(body.email);
      state.codes.delete(body.email);
      const user = state.users.get(body.email);
      return json(200, { access_token: 'access-' + user.id, user: { id: user.id, email: user.email } });
    }
    if (url.pathname === '/auth/v1/admin/users' && method === 'POST') {
      if (state.users.has(body.email)) return json(422, { error_code: 'email_exists' });
      const user = { id: uuid(), email: body.email, password: body.password || null };
      state.users.set(body.email, user);
      return json(200, { id: user.id, email: user.email });
    }
    const adminUser = /^\/auth\/v1\/admin\/users\/([0-9a-f-]{36})$/.exec(url.pathname);
    if (adminUser && method === 'PUT') {
      const user = [...state.users.values()].find(item => item.id === adminUser[1]);
      if (!user) return json(404, {});
      if (body.password) user.password = body.password;
      return json(200, { id: user.id, email: user.email });
    }
    if (url.pathname === '/rest/v1/sirh_employee_private_data' && method === 'GET') {
      const select = url.searchParams.get('select');
      if (select === 'two_factor_enabled') {
        if (state.failTwoFactorRead) return json(500, {});
        const person = byId(eq('id_collaborateur'));
        return json(200, person ? [{ two_factor_enabled: person.two_factor_enabled === true }] : []);
      }
      const person = byEmail(eq('email_personnel'));
      return json(200, person ? [{ id_collaborateur: person.id_collaborateur }] : []);
    }
    if (url.pathname === '/rest/v1/sirh_employee_private_data' && method === 'PATCH') {
      const person = byId(eq('id_collaborateur'));
      if (!person) return json(200, []);
      person.two_factor_enabled = body.two_factor_enabled === true;
      return json(200, [{ id_collaborateur: person.id_collaborateur, two_factor_enabled: person.two_factor_enabled }]);
    }
    if (url.pathname === '/rest/v1/sirh_employees' && method === 'GET') {
      const list = url.searchParams.get('id_collaborateur') || '';
      const ids = list.startsWith('in.(') ? list.slice(4, -1).split(',') : [list.replace(/^eq\./, '')];
      return json(200, ids.map(byId).filter(Boolean).map(record));
    }
    return json(404, { error: 'mock: route inconnue ' + method + ' ' + url.pathname });
  }

  return { state, handler };
}

/** Installe le mock pour MOCK_URL ; les autres adresses gardent le fetch d'origine. */
export function installSupabaseMock(options) {
  const mock = createSupabaseMock(options);
  const original = globalThis.fetch;
  globalThis.fetch = (input, init) => {
    const target = typeof input === 'string' ? input : input?.url ?? String(input);
    return target.startsWith(MOCK_URL) ? mock.handler(input, init) : original(input, init);
  };
  mock.restore = () => { globalThis.fetch = original; };
  return mock;
}

function uuid() {
  return globalThis.crypto.randomUUID();
}
