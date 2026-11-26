// Accueil en tuiles (nouveauté à tester) : la fusion de l'Accueil et de Mon espace est-elle active ?
// Deux sources : l'activation du compte dans « Nouveautés à tester » (serveur, previewHomeTiles)
// et le choix fait depuis l'Accueil (« Essayer » / « Revenir à l'accueil actuel »), gardé dans ce navigateur.
// Le choix fait depuis l'Accueil l'emporte ; jamais en consultation « en tant que ».
const key = context => `synapse-home-tiles:${context.demo ? 'demo' : 'accounts'}:${context.connectedUserId}`;

export function homeTilesEnabled(context) {
  if (!context || context.proxy) return false;
  let local = null;
  try { local = localStorage.getItem(key(context)); } catch {}
  if (local === 'on') return true;
  if (local === 'off') return false;
  return Boolean(context.previewHomeTiles);
}

export function setHomeTiles(context, on) {
  try { localStorage.setItem(key(context), on ? 'on' : 'off'); return true; } catch { return false; }
}
