// Environnement de recette (SYNAPSE_ENV=recette) : déploiement distinct de la production, relié à une COPIE
// de la base (données fictives). Trois garde-fous :
//   1. base : si l'adresse Supabase est celle de la production, le serveur refuse toute requête (503) ;
//   2. e-mails : aucun e-mail ne part vers une personne réelle ; tout est détourné vers la boîte de test
//      SYNAPSE_RECETTE_EMAIL_TO (objet préfixé « [RECETTE] »), ou n'est pas envoyé du tout ;
//   3. bandeau « ENVIRONNEMENT DE RECETTE » sur toutes les pages, et titre d'onglet préfixé.
// Module sans dépendance (comme data-source.mjs) : importable par le serveur, les e-mails et les scripts.
const first = (...names) => names.map(name => process.env[name]).find(value => typeof value === 'string' && value.trim())?.trim();

/** Vrai sur le déploiement de recette. */
export const isRecette = () => String(process.env.SYNAPSE_ENV || '').trim().toLowerCase() === 'recette';

// Projets Supabase de production (référence du projet = sous-domaine de supabase.co). Liste modifiable par variable.
export const productionSupabaseRefs = () => (process.env.SYNAPSE_PRODUCTION_SUPABASE_REFS || 'kkdsvdwwohynoraqkqez')
  .split(',').map(ref => ref.trim().toLowerCase()).filter(Boolean);

/** Référence du projet Supabase d'une adresse (« https://abcd.supabase.co » → « abcd »), sinon ''. */
export const supabaseRef = url => /^https:\/\/([a-z0-9-]+)\.supabase\.co\/?$/i.exec(String(url || '').trim())?.[1]?.toLowerCase() || '';

/** Message d'erreur si la recette est reliée à la production (ou à aucune base identifiable), sinon null. */
export function recetteConfigError(env = process.env) {
  if (String(env.SYNAPSE_ENV || '').trim().toLowerCase() !== 'recette') return null;
  const url = ['SYNAPSE_SUPABASE_URL', 'SUPABASE_URL', 'VITE_SUPABASE_URL'].map(name => env[name]).find(value => String(value || '').trim());
  if (!url) return null; // pas de Supabase : la recette tourne sur fichiers locaux, rien ne peut atteindre la production
  const ref = supabaseRef(url);
  const production = (env.SYNAPSE_PRODUCTION_SUPABASE_REFS || 'kkdsvdwwohynoraqkqez').split(',').map(r => r.trim().toLowerCase()).filter(Boolean);
  if (!ref || production.includes(ref)) {
    return 'Environnement de recette relié à la base de production : accès refusé. Renseignez dans SYNAPSE_SUPABASE_URL l’adresse de la base de recette.';
  }
  return null;
}

/**
 * Destinataire réel d'un e-mail. En production : inchangé. En recette : la boîte de test
 * SYNAPSE_RECETTE_EMAIL_TO (si elle est valide), jamais l'adresse d'origine ; sinon l'envoi est bloqué.
 */
export function routeEmail(to, subject = '') {
  if (!isRecette()) return { to, subject, blocked: false };
  const inbox = first('SYNAPSE_RECETTE_EMAIL_TO');
  if (!inbox || !/^\S+@\S+\.\S+$/.test(inbox)) return { to: null, subject, blocked: true };
  return { to: inbox, subject: `[RECETTE] ${subject}${to && to !== inbox ? ` (destinataire prévu : ${to})` : ''}`, blocked: false };
}

const BANNER = '<div role="status" data-env-banner style="position:sticky;top:0;z-index:2147483000;padding:6px 12px;background:#b45309;color:#fff;'
  + 'font:700 13px/1.4 system-ui,sans-serif;letter-spacing:.08em;text-align:center">ENVIRONNEMENT DE RECETTE · données fictives · aucun e-mail réel</div>';

// Les pages qui changent leur titre (Annuaire, Tableau de bord…) gardent le préfixe « [RECETTE] ».
const TITLE_GUARD = '<script>(()=>{const p="[RECETTE] ",t=document.querySelector("title"),f=()=>{if(!document.title.startsWith(p))document.title=p+document.title};'
  + 'if(t)new MutationObserver(f).observe(t,{childList:true,characterData:true,subtree:true});})();</script>';

/** Page HTML servie en recette : bandeau en haut de page et titre d'onglet préfixé. */
export function markRecettePage(html) {
  if (!isRecette()) return html;
  return String(html)
    .replace(/<title>/i, '<title>[RECETTE] ')
    .replace(/<\/title>/i, match => match + TITLE_GUARD)
    .replace(/<body([^>]*)>/i, match => match + BANNER);
}
