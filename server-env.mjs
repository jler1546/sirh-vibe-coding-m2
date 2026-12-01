// Variables d'environnement du serveur Node (jamais envoyées au navigateur).
//
// Node ne lit pas le fichier .env tout seul : ce module le charge au démarrage
// (puis .env.local), sans jamais écraser une variable déjà définie (secrets Bolt,
// hébergeur, ligne de commande). Il est ignoré pendant `npm test`, pour que les
// tests ne dépendent pas des secrets d'un poste.
//
// Noms acceptés (le premier renseigné l'emporte) :
//   URL Supabase       SYNAPSE_SUPABASE_URL, SUPABASE_URL, VITE_SUPABASE_URL
//   Clé publique       SYNAPSE_SUPABASE_PUBLISHABLE_KEY, SUPABASE_PUBLISHABLE_KEY, SUPABASE_ANON_KEY, VITE_SUPABASE_ANON_KEY
//   Clé secrète        SYNAPSE_SUPABASE_SECRET_KEY, SUPABASE_SECRET_KEY, SUPABASE_SERVICE_ROLE_KEY
// La clé secrète n'a volontairement aucun équivalent VITE_* : tout ce qui commence
// par VITE_ peut finir dans le code du navigateur.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));

/** Lit un fichier KEY=VALUE (commentaires #, guillemets, préfixe export). */
export function parseEnvFile(text) {
  const values = {};
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const match = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
    if (!match) continue;
    let value = match[2].trim();
    const quote = value[0];
    if ((quote === '"' || quote === "'") && value.endsWith(quote) && value.length >= 2) value = value.slice(1, -1);
    else value = value.replace(/\s+#.*$/, '');
    values[match[1]] = value;
  }
  return values;
}

function loadEnvFiles() {
  if (process.env.NODE_TEST_CONTEXT || process.env.SYNAPSE_SKIP_DOTENV === '1') return [];
  const loaded = [];
  // .env.local d'abord : il prime sur .env, et rien n'écrase l'environnement existant.
  for (const name of ['.env.local', '.env']) {
    let text;
    try { text = readFileSync(root + name, 'utf8'); } catch { continue; }
    for (const [key, value] of Object.entries(parseEnvFile(text))) {
      if (process.env[key] === undefined || process.env[key] === '') process.env[key] = value;
    }
    loaded.push(name);
  }
  return loaded;
}

export const loadedEnvFiles = loadEnvFiles();

const first = (...names) => {
  for (const name of names) {
    const value = process.env[name];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return undefined;
};

export const supabaseUrl = () => first('SYNAPSE_SUPABASE_URL', 'SUPABASE_URL', 'VITE_SUPABASE_URL');
export const supabasePublishableKey = () => first('SYNAPSE_SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_ANON_KEY', 'VITE_SUPABASE_ANON_KEY');
export const supabaseSecretKey = () => first('SYNAPSE_SUPABASE_SECRET_KEY', 'SUPABASE_SECRET_KEY', 'SUPABASE_SERVICE_ROLE_KEY');
export const otpEmailApiKey = () => first('SYNAPSE_OTP_EMAIL_API_KEY');
export const otpEmailFrom = () => first('SYNAPSE_OTP_EMAIL_FROM');
export const supportEmailTo = () => first('SYNAPSE_SUPPORT_EMAIL_TO');

/**
 * Fournisseur des codes à 6 chiffres :
 *   - « supabase » (par défaut) : Supabase Auth génère, envoie (SMTP Resend
 *     configuré dans Supabase) et vérifie le code ;
 *   - « resend » : le serveur génère le code et l'envoie lui-même par l'API Resend
 *     (SYNAPSE_OTP_EMAIL_API_KEY + SYNAPSE_OTP_EMAIL_FROM).
 * SYNAPSE_OTP_PROVIDER=supabase|resend force le choix.
 */
export function otpProvider() {
  // Recette : toujours par le serveur, pour que le code parte vers la boîte de test (recette-env.mjs),
  // jamais par Supabase Auth vers l'adresse du collaborateur.
  if (String(process.env.SYNAPSE_ENV || '').trim().toLowerCase() === 'recette') return 'resend';
  const forced = first('SYNAPSE_OTP_PROVIDER');
  if (forced === 'supabase' || forced === 'resend') return forced;
  return otpEmailApiKey() && otpEmailFrom() ? 'resend' : 'supabase';
}
