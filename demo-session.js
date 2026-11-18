// Préférence non sensible : le profil de démo et la personne fictive tirée au hasard
// sont mémorisés dans ce navigateur. Ni mot de passe, ni cookie de session, ni jeton d'accès.
export const DEMO_ROLE_KEY = 'synapse360:demo:lastRole';
export const DEMO_PERSON_KEY = 'synapse360:demo:lastPerson';
export const DEMO_AUTO_KEY = 'synapse360:demo:autoResume';
export const DEMO_ROLES = Object.freeze(['RH_ADMIN', 'MANAGER', 'COLLABORATEUR']);
export const DEMO_LABELS = Object.freeze({
  RH_ADMIN: 'Administrateur RH',
  MANAGER: 'Manager',
  COLLABORATEUR: 'Collaborateur',
});

export function getDemoPreference(storage) {
  try {
    const role = storage?.getItem(DEMO_ROLE_KEY);
    if (!DEMO_ROLES.includes(role)) return { role: null, autoResume: false, person: null };
    let person = null;
    try { person = JSON.parse(storage.getItem(DEMO_PERSON_KEY) || 'null'); } catch {}
    if (!person || person.role !== role || !/^[A-Za-z0-9_-]{1,40}$/.test(String(person.id || ''))) person = null;
    return { role, autoResume: storage.getItem(DEMO_AUTO_KEY) === '1', person };
  } catch {
    return { role: null, autoResume: false, person: null };
  }
}

export function saveDemoPreference(storage, role, autoResume = true, person = undefined) {
  if (!DEMO_ROLES.includes(role)) throw new RangeError('Profil de démo invalide.');
  try {
    storage?.setItem(DEMO_ROLE_KEY, role);
    storage?.setItem(DEMO_AUTO_KEY, autoResume ? '1' : '0');
    if (person) storage?.setItem(DEMO_PERSON_KEY, JSON.stringify({ id: String(person.id), role, nom: `${person.prenom || ''} ${person.nom || ''}`.trim() }));
  } catch {
    // La démo reste utilisable sans stockage navigateur (navigation privée).
  }
}

export function pauseDemoAutoResume(storage) {
  const { role } = getDemoPreference(storage);
  if (role) saveDemoPreference(storage, role, false);
}

// Ne crée pas de session réelle : ce point d'entrée appelle exclusivement l'API de démonstration.
// Sans personId, le serveur tire au hasard une personne active du profil ; avec personId
// (« Reprendre ma démo »), il reprend la même personne si elle a toujours ce profil.
export async function enterDemo(role, { fetcher, storage, autoResume = true, personId = null } = {}) {
  if (!DEMO_ROLES.includes(role)) throw new RangeError('Profil de démo invalide.');
  if (typeof fetcher !== 'function') throw new TypeError('Connexion au serveur indisponible.');
  const response = await fetcher('/api/auth/demo', {
    method: 'POST', credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(personId ? { role, id: personId } : { role }),
  });
  if (!response.ok) throw new Error('La démo est indisponible. Vérifier le démarrage du serveur Synapse 360.');
  let user = null;
  try { user = (await response.json())?.user || null; } catch {}
  saveDemoPreference(storage, role, autoResume, user);
  return user || true;
}
