// Où vivent les données : fichiers locaux (npm run dev, Bolt, tests) ou Supabase (Vercel).
// Module sans aucune dépendance, pour être importé partout (y compris par les scripts) sans boucle.
const first = (...names) => names.map(name => process.env[name]).find(value => typeof value === 'string' && value.trim())?.trim();

/** Vrai quand le référentiel et les modifications passent par Supabase (Vercel, ou SYNAPSE_DATA_SOURCE=supabase). */
export function rosterFromSupabase() {
  if (process.env.SYNAPSE_SANDBOX_MODE === '1' || process.env.SYNAPSE_DATA_SOURCE === 'file') return false;
  if (process.env.SYNAPSE_DATA_SOURCE !== 'supabase' && !process.env.VERCEL) return false;
  // Mêmes noms de variables que server-env.mjs, mêmes contrôles de format que supabase-auth.mjs.
  const url = first('SYNAPSE_SUPABASE_URL', 'SUPABASE_URL', 'VITE_SUPABASE_URL');
  const secret = first('SYNAPSE_SUPABASE_SECRET_KEY', 'SUPABASE_SECRET_KEY', 'SUPABASE_SERVICE_ROLE_KEY');
  const publishable = first('SYNAPSE_SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_ANON_KEY', 'VITE_SUPABASE_ANON_KEY');
  return Boolean(url && /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url)
    && secret && (secret.startsWith('sb_secret_') || secret.startsWith('eyJ'))
    && publishable && (publishable.startsWith('sb_publishable_') || publishable.startsWith('eyJ')));
}
