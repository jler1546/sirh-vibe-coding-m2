// Relances simulées en démonstration (lecture seule côté serveur) : gardées pour la session du navigateur,
// pour que la cloche, l'entretien et la liste des retardataires RH restent cohérents après le clic.
// Clés : « ep:<id entretien> » (manager → collaborateur), « mgr:<id manager> » (RH → manager).
const KEY = 'synapse-relances-simulees';
const read = () => { try { return JSON.parse(sessionStorage.getItem(KEY) || '{}') || {}; } catch { return {}; } };
export const relanceKey = payload => payload?.id ? `ep:${payload.id}` : payload?.manager_id ? `mgr:${payload.manager_id}` : '';
export const simulatedRelance = key => read()[key] || '';
export function rememberSimulatedRelance(key, at = new Date().toISOString()) {
  if (!key) return;
  const all = read(); all[key] = at;
  try { sessionStorage.setItem(KEY, JSON.stringify(all)); } catch {}
}
