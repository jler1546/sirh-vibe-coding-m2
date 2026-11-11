// Pont serveur vers Supabase Auth + table sirh_employees.
// Aucune clé n'est exposée au navigateur : ce module ne s'exécute que côté Node.
// Si la configuration Supabase n'est pas disponible, l'authentification retombe
// sur le mécanisme local existant (fichier .core-accounts.json).

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;

const configured = Boolean(
  SUPABASE_URL && /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(SUPABASE_URL) &&
  SUPABASE_SERVICE_KEY && (SUPABASE_SERVICE_KEY.startsWith('sb_secret_') || SUPABASE_SERVICE_KEY.startsWith('eyJ'))
);

const ROLE_MAP = new Map([
  ['COLLABORATEUR', 'COLLABORATEUR'],
  ['MANAGER', 'MANAGER'],
  ['RH_ADMIN', 'RH_ADMIN'],
]);

/**
 * Indique les noms de variables d'environnement serveur à configurer dans Bolt
 * pour activer l'authentification Supabase. Ne retourne jamais les valeurs.
 */
export function missingSupabaseEnvVars() {
  const missing = [];
  if (!process.env.SUPABASE_URL) missing.push('SUPABASE_URL');
  if (!process.env.SUPABASE_SECRET_KEY && !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    missing.push('SUPABASE_SECRET_KEY');
  }
  return missing.length ? missing : null;
}

export function isSupabaseAuthConfigured() {
  return configured;
}

function authHeaders(json = false) {
  const headers = { apikey: SUPABASE_SERVICE_KEY };
  if (!SUPABASE_SERVICE_KEY.startsWith('sb_secret_')) {
    headers.Authorization = 'Bearer ' + SUPABASE_SERVICE_KEY;
  }
  if (json) headers['Content-Type'] = 'application/json';
  return headers;
}

/**
 * Vérifie les identifiants auprès de Supabase Auth (password grant).
 * Retourne { ok, user } en cas de succès, ou { ok: false, code } sinon.
 * code : 401 (identifiants invalides), 429 (rate-limit), 503 (service indisponible).
 */
export async function verifySupabaseCredentials(email, password) {
  if (!configured) return { ok: false, code: 503 };
  if (typeof email !== 'string' || typeof password !== 'string' || !password || password.length > 256) {
    return { ok: false, code: 401 };
  }
  try {
    const response = await fetch(SUPABASE_URL.replace(/\/$/, '') + '/auth/v1/token?grant_type=password', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: SUPABASE_ANON_KEY || SUPABASE_SERVICE_KEY,
        Authorization: 'Bearer ' + (SUPABASE_ANON_KEY || SUPABASE_SERVICE_KEY),
      },
      body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
    });
    if (response.status === 429) return { ok: false, code: 429 };
    if (!response.ok) return { ok: false, code: 401 };
    const body = await response.json();
    if (!body?.user?.id || !body?.access_token) return { ok: false, code: 401 };
    return { ok: true, user: body.user };
  } catch {
    return { ok: false, code: 503 };
  }
}

/**
 * Recherche l'employé SIRH actif correspondant à l'e-mail professionnel.
 * Utilise la clé service_role (RLS verrouille l'accès anon/authenticated).
 * Retourne l'enregistrement sirh_employees ou null.
 */
export async function findEmployeeByProfessionalEmail(loginEmail) {
  if (!configured) return null;
  const normalized = String(loginEmail).trim().toLowerCase();
  if (!normalized) return null;
  try {
    const url = new URL(SUPABASE_URL.replace(/\/$/, '') + '/rest/v1/sirh_employees');
    url.searchParams.set('select', 'id_collaborateur,nom,prenom,email_professionnel,intitule_poste,code_service,id_manager,profil_acces,statut_collaborateur,compte_actif');
    url.searchParams.set('email_professionnel', 'eq.' + normalized);
    url.searchParams.set('limit', '2');
    const response = await fetch(url, { headers: authHeaders() });
    if (!response.ok) return null;
    const rows = await response.json();
    if (!Array.isArray(rows) || rows.length === 0) return null;
    // Un unique dossier actif : si plusieurs, on prend le premier PRESENT+actif.
    const active = rows.filter(r =>
      r.statut_collaborateur === 'PRESENT' && r.compte_actif === true
    );
    if (active.length > 1) return { conflict: true };
    return active[0] || rows[0];
  } catch {
    return null;
  }
}

/**
 * Vérifie qu'un employé SIRH peut se connecter : statut PRESENT, compte actif,
 * rôle reconnu. Les contrôles de rôle restent côté serveur.
 */
export function canEmployeeLogin(employee) {
  if (!employee) return false;
  if (employee.statut_collaborateur !== 'PRESENT') return false;
  if (employee.compte_actif !== true) return false;
  return ROLE_MAP.has(employee.profil_acces);
}

export function employeeRole(employee) {
  return ROLE_MAP.get(employee.profil_acces) || null;
}
