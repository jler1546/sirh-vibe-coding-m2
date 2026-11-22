// Pont serveur vers Supabase Auth + table sirh_employees.
// Aucune clé n'est exposée au navigateur : ce module ne s'exécute que côté Node.
//
// Architecture :
//   - L'adresse e-mail personnelle vérifiée est l'identifiant Supabase Auth.
//   - L'appel Auth (password grant) utilise la clé publique (anon/publishable).
//   - Les requêtes REST sur sirh_employees / sirh_employee_private_data utilisent
//     la clé secrète serveur (RLS verrouille l'accès anon/authenticated).
//   - L'identité et le rôle proviennent du dossier Supabase, pas du roster JSON local.
//   - L'adresse e-mail professionnelle reste une donnée RH distincte (sirh_employees).

import { isFormer } from './staff-policy.mjs';

const SUPABASE_URL = process.env.SYNAPSE_SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SUPABASE_SECRET_KEY = process.env.SYNAPSE_SUPABASE_SECRET_KEY;
const SUPABASE_PUBLISHABLE_KEY = process.env.SYNAPSE_SUPABASE_PUBLISHABLE_KEY || process.env.VITE_SUPABASE_ANON_KEY;

const URL_VALID = Boolean(SUPABASE_URL && /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(SUPABASE_URL));
const SECRET_VALID = Boolean(SUPABASE_SECRET_KEY && (SUPABASE_SECRET_KEY.startsWith('sb_secret_') || SUPABASE_SECRET_KEY.startsWith('eyJ')));
const ANON_VALID = Boolean(SUPABASE_PUBLISHABLE_KEY && (SUPABASE_PUBLISHABLE_KEY.startsWith('sb_publishable_') || SUPABASE_PUBLISHABLE_KEY.startsWith('eyJ')));

const configured = URL_VALID && SECRET_VALID && ANON_VALID;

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
  if (!process.env.SYNAPSE_SUPABASE_URL && !process.env.VITE_SUPABASE_URL) missing.push('SYNAPSE_SUPABASE_URL');
  if (!process.env.SYNAPSE_SUPABASE_SECRET_KEY) missing.push('SYNAPSE_SUPABASE_SECRET_KEY');
  if (!process.env.SYNAPSE_SUPABASE_PUBLISHABLE_KEY && !process.env.VITE_SUPABASE_ANON_KEY) missing.push('SYNAPSE_SUPABASE_PUBLISHABLE_KEY');
  return missing.length ? missing : null;
}

export function isSupabaseAuthConfigured() {
  return configured;
}

function restHeaders(json = false) {
  const headers = { apikey: SUPABASE_SECRET_KEY };
  if (!SUPABASE_SECRET_KEY.startsWith('sb_secret_')) {
    headers.Authorization = 'Bearer ' + SUPABASE_SECRET_KEY;
  }
  if (json) headers['Content-Type'] = 'application/json';
  return headers;
}

/**
 * Vérifie les identifiants auprès de Supabase Auth (password grant).
 * Utilise la clé publique (anon/publishable) — jamais la clé secrète.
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
        apikey: SUPABASE_PUBLISHABLE_KEY,
        Authorization: 'Bearer ' + SUPABASE_PUBLISHABLE_KEY,
      },
      body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
    });
    if (response.status === 429) return { ok: false, code: 429 };
    if (!response.ok) return { ok: false, code: 401 };
    const body = await response.json();
    if (!body?.user?.id || !body?.access_token) return { ok: false, code: 401 };
    // L'adresse personnelle vérifiée : soit dans user.email, soit dans user_metadata.
    const personalEmail = String(body.user.email || body.user.user_metadata?.email || '').trim().toLowerCase();
    if (!personalEmail) return { ok: false, code: 401 };
    return { ok: true, user: body.user, personalEmail };
  } catch {
    return { ok: false, code: 503 };
  }
}

const EMPLOYEE_COLUMNS = [
  'id_collaborateur', 'nom', 'prenom', 'email_professionnel', 'telephone_professionnel',
  'intitule_poste', 'code_service', 'id_manager', 'profil_acces',
  'statut_collaborateur', 'compte_actif',
  'sirh_employment_details!inner(date_fin_contrat)',
].join(',');

/**
 * Recherche l'unique dossier sirh_employees actif correspondant à l'adresse
 * e-mail personnelle vérifiée. La liaison se fait via sirh_employee_private_data
 * (email_personnel) → sirh_employees (id_collaborateur).
 *
 * Utilise la clé secrète serveur (RLS verrouille anon/authenticated).
 * Retourne l'enregistrement sirh_employees, ou { conflict: true } si plusieurs
 * dossiers actifs correspondent, ou null si aucun.
 */
export async function findEmployeeByPersonalEmail(personalEmail) {
  if (!configured) return null;
  const normalized = String(personalEmail).trim().toLowerCase();
  if (!normalized) return null;
  try {
    // Étape 1 : trouver les id_collaborateur dont l'email_personnel correspond.
    const privateUrl = new URL(SUPABASE_URL.replace(/\/$/, '') + '/rest/v1/sirh_employee_private_data');
    privateUrl.searchParams.set('select', 'id_collaborateur');
    privateUrl.searchParams.set('email_personnel', 'eq.' + normalized);
    privateUrl.searchParams.set('limit', '10');
    const privateResponse = await fetch(privateUrl, { headers: restHeaders() });
    if (!privateResponse.ok) return null;
    const privateRows = await privateResponse.json();
    if (!Array.isArray(privateRows) || privateRows.length === 0) return null;
    const ids = privateRows.map(r => r.id_collaborateur).filter(Boolean);
    if (ids.length === 0) return null;

    // Étape 2 : parmi ces ids, trouver les dossiers PRESENT + compte_actif.
    const empUrl = new URL(SUPABASE_URL.replace(/\/$/, '') + '/rest/v1/sirh_employees');
    empUrl.searchParams.set('select', EMPLOYEE_COLUMNS);
    empUrl.searchParams.set('id_collaborateur', 'in.(' + ids.join(',') + ')');
    empUrl.searchParams.set('statut_collaborateur', 'eq.PRESENT');
    empUrl.searchParams.set('compte_actif', 'eq.true');
    empUrl.searchParams.set('limit', '10');
    const empResponse = await fetch(empUrl, { headers: restHeaders() });
    if (!empResponse.ok) return null;
    const employees = await empResponse.json();
    if (!Array.isArray(employees) || employees.length === 0) return null;
    if (employees.length > 1) return { conflict: true };
    return employees[0];
  } catch {
    return null;
  }
}

/**
 * Recharge un dossier sirh_employees par son id_collaborateur.
 * Utilisé par getIdentity pour résoudre l'identité à chaque requête sans
 * dépendre du roster JSON local. Vérifie unicité, statut PRESENT et compte actif.
 */
export async function findEmployeeById(idCollaborateur) {
  if (!configured) return null;
  if (typeof idCollaborateur !== 'string' || !idCollaborateur) return null;
  try {
    const url = new URL(SUPABASE_URL.replace(/\/$/, '') + '/rest/v1/sirh_employees');
    url.searchParams.set('select', EMPLOYEE_COLUMNS);
    url.searchParams.set('id_collaborateur', 'eq.' + idCollaborateur);
    url.searchParams.set('statut_collaborateur', 'eq.PRESENT');
    url.searchParams.set('compte_actif', 'eq.true');
    url.searchParams.set('limit', '1');
    const response = await fetch(url, { headers: restHeaders() });
    if (!response.ok) return null;
    const rows = await response.json();
    if (!Array.isArray(rows) || rows.length !== 1) return null;
    return rows[0];
  } catch {
    return null;
  }
}

/**
 * Lit la préférence 2FA d'un collaborateur depuis sirh_employee_private_data.
 * Retourne true si la double authentification par code e-mail est activée.
 */
export async function getTwoFactorEnabled(idCollaborateur) {
  if (!configured) return false;
  if (typeof idCollaborateur !== 'string' || !idCollaborateur) return false;
  try {
    const url = new URL(SUPABASE_URL.replace(/\/$/, '') + '/rest/v1/sirh_employee_private_data');
    url.searchParams.set('select', 'two_factor_enabled');
    url.searchParams.set('id_collaborateur', 'eq.' + idCollaborateur);
    url.searchParams.set('limit', '1');
    const response = await fetch(url, { headers: restHeaders() });
    if (!response.ok) return false;
    const rows = await response.json();
    if (!Array.isArray(rows) || rows.length !== 1) return false;
    return rows[0].two_factor_enabled === true;
  } catch {
    return false;
  }
}

/**
 * Active ou désactive la 2FA pour un collaborateur.
 * Utilise la clé secrète serveur (RLS verrouille anon/authenticated).
 * Retourne { ok: true } ou { ok: false, code }.
 */
export async function setTwoFactorEnabled(idCollaborateur, enabled) {
  if (!configured) return { ok: false, code: 503 };
  if (typeof idCollaborateur !== 'string' || !idCollaborateur) return { ok: false, code: 400 };
  const value = Boolean(enabled);
  try {
    const url = new URL(SUPABASE_URL.replace(/\/$/, '') + '/rest/v1/sirh_employee_private_data');
    url.searchParams.set('id_collaborateur', 'eq.' + idCollaborateur);
    const response = await fetch(url, {
      method: 'PATCH',
      headers: { ...restHeaders(), 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({ two_factor_enabled: value }),
    });
    if (!response.ok) return { ok: false, code: response.status };
    return { ok: true };
  } catch {
    return { ok: false, code: 503 };
  }
}

/**
 * Vérifie qu'un employé SIRH peut se connecter : statut PRESENT, compte actif,
 * contrat en cours et rôle reconnu. Les contrôles restent côté serveur.
 */
export function canEmployeeLogin(employee) {
  if (!employee) return false;
  if (employee.statut_collaborateur !== 'PRESENT') return false;
  if (employee.compte_actif !== true) return false;
  if (isFormer(employee.sirh_employment_details)) return false;
  return ROLE_MAP.has(employee.profil_acces);
}

export function employeeRole(employee) {
  return ROLE_MAP.get(employee.profil_acces) || null;
}

/**
 * Convertit un enregistrement sirh_employees (schéma Supabase) vers la forme
 * attendue par le reste de l'application (champs locaux : id, role, email, etc.).
 */
export function employeeToLocalUser(emp) {
  return {
    id: emp.id_collaborateur,
    nom: emp.nom,
    prenom: emp.prenom,
    email: emp.email_professionnel || '',
    intitule_poste: emp.intitule_poste,
    code_service: emp.code_service,
    id_manager: emp.id_manager,
    role: employeeRole(emp),
    statut_collaborateur: emp.statut_collaborateur === 'PRESENT' ? 'Courant' : 'Ancien collaborateur',
    compte_actif: emp.compte_actif === true ? 'Oui' : 'Non',
  };
}

/**
 * Demande à Supabase Auth l'envoi d'un lien de réinitialisation du mot de passe
 * (« Mot de passe oublié ? »). Utilise la clé publique. Supabase répond de la même
 * façon que le compte existe ou non. L'URL de retour (SYNAPSE_PUBLIC_URL) doit être
 * autorisée dans le dashboard Supabase (Authentication › URL Configuration).
 * Retourne { ok: true } ou { ok: false, code } (429 limite, 503 indisponible).
 */
export async function requestPasswordRecovery(email) {
  if (!configured) return { ok: false, code: 503 };
  const address = String(email || '').trim().toLowerCase();
  if (!address || address.length > 254) return { ok: false, code: 400 };
  try {
    const url = new URL(SUPABASE_URL.replace(/\/$/, '') + '/auth/v1/recover');
    const publicUrl = process.env.SYNAPSE_PUBLIC_URL;
    if (publicUrl && /^https?:\/\//.test(publicUrl)) url.searchParams.set('redirect_to', publicUrl.replace(/\/$/, '') + '/index.html');
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: SUPABASE_PUBLISHABLE_KEY, Authorization: 'Bearer ' + SUPABASE_PUBLISHABLE_KEY },
      body: JSON.stringify({ email: address }),
      signal: AbortSignal.timeout(10_000),
    });
    if (response.status === 429) return { ok: false, code: 429 };
    if (!response.ok) return { ok: false, code: 503 };
    return { ok: true };
  } catch {
    return { ok: false, code: 503 };
  }
}
