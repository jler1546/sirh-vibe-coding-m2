// Préférence non sensible : seul le ROLE de démo est mémorisé dans ce navigateur.
// Ni mot de passe, ni cookie de session, ni jeton d'accès dans localStorage.
export const DEMO_ROLE_KEY = 'synapse360:demo:lastRole';
export const DEMO_AUTO_KEY = 'synapse360:demo:autoResume';
export const DEMO_ROLES = Object.freeze(['RH_ADMIN', 'MANAGER', 'COLLABORATEUR', 'COMEX', 'SIRH_ADMIN']);
export const DEMO_LABELS = Object.freeze({
  RH_ADMIN: 'Administrateur RH',
  MANAGER: 'Manager',
  COLLABORATEUR: 'Collaborateur',
  COMEX: 'COMEX',
  SIRH_ADMIN: 'Administrateur SIRH',
});

export function getDemoPreference(storage) {
  try {
    const role = storage?.getItem(DEMO_ROLE_KEY);
    if (!DEMO_ROLES.includes(role)) return { role: null, autoResume: false };
    return { role, autoResume: storage.getItem(DEMO_AUTO_KEY) === '1' };
  } catch {
    return { role: null, autoResume: false };
  }
}

export function saveDemoPreference(storage, role, autoResume = true) {
  if (!DEMO_ROLES.includes(role)) throw new RangeError('Profil de démo invalide.');
  try {
    storage?.setItem(DEMO_ROLE_KEY, role);
    storage?.setItem(DEMO_AUTO_KEY, autoResume ? '1' : '0');
  } catch {
    // La démo reste utilisable sans stockage navigateur (navigation privée).
  }
}

export function pauseDemoAutoResume(storage) {
  const { role } = getDemoPreference(storage);
  if (role) saveDemoPreference(storage, role, false);
}

// Ne créé pas de session réelle : ce point d'entrée appelle exclusivement
// l'API publique de démonstration en lecture seule du SIRH fictif.
export async function enterDemo(role, { fetcher, storage, autoResume = true } = {}) {
  if (!DEMO_ROLES.includes(role)) throw new RangeError('Profil de démo invalide.');
  if (typeof fetcher !== 'function') throw new TypeError('Connexion au serveur indisponible.');
  const response = await fetcher('/api/auth/demo', {
    method: 'POST', credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ role }),
  });
  if (!response.ok) throw new Error('La démo est indisponible. Vérifier le démarrage du serveur Synapse 360.');
  saveDemoPreference(storage, role, autoResume);
  return true;
}
