// Accès serveur à la base Supabase via son interface REST (rôle service_role, jamais exposé au navigateur).
export async function supabaseRest(table, { method = 'GET', query = '', body } = {}) {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Base de données non configurée.');
  const response = await fetch(`${url}/rest/v1/${table}${query}`, {
    method,
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  if (!response.ok) throw new Error(`Supabase ${response.status} sur ${table}`);
  const text = await response.text();
  return text ? JSON.parse(text) : [];
}
