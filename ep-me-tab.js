// ep-me-tab.js — Onglet « Moi » du module Entretiens & performance côté manager (maquette AR) :
// après les 4 onglets d'équipe, un séparateur, le libellé MOI et l'onglet « Mon entretien & mes objectifs »
// (= l'espace collaborateur entretiens.html), avec une pastille quand une action est attendue.

export const TEAM_TABS = [
  ['entretiens-equipe.html', 'Entretiens de mon équipe'],
  ['objectifs-equipe.html', 'Objectifs de mon équipe'],
  ['competences-equipe.html', 'Compétences clés de mon équipe'],
  ['performance-9box.html', 'Matrice 9 box de mon équipe']
];
const STALE_DAYS = 90;

/** Actions attendues du manager en tant que collaborateur (même règles que son tableau de bord). */
export function pendingActions(D, today = new Date().toISOString().slice(0, 10)) {
  if (!D) return [];
  const out = [], c = D.current;
  if (c && c.statut === 'Soumis' && !c.approuve_par_collaborateur) out.push('Relire et approuver votre entretien');
  else if (c && ['Brouillon', 'En cours'].includes(c.statut) && !c.bilan_collaborateur && !c.souhaits_evolution) out.push('Compléter votre bilan et vos souhaits');
  if (D.upcoming && !D.upcoming.prepare) out.push('Préparer votre prochain entretien');
  const days = d => d ? Math.round((new Date(`${today}T12:00:00`) - new Date(String(d).slice(0, 10) + 'T12:00:00')) / 864e5) : 999;
  const stale = (D.objectifs?.objectifs || []).filter(o => ['Non démarré', 'En cours'].includes(o.statut_suivi) && days(o.date_derniere_maj) > STALE_DAYS).length;
  if (stale) out.push(`Mettre à jour ${stale > 1 ? `${stale} objectifs` : '1 objectif'}`);
  return out;
}

const pill = actions => actions.length ? `<span class="ep-me-pill" title="${actions.join(' · ')}">${actions.length}</span>` : '';

/** Barre d'onglets complète : équipe + MOI. `active` = href de l'onglet courant ('entretiens.html' pour Moi). */
export function meTabsHtml(active, actions = []) {
  const team = TEAM_TABS.map(([href, label]) => `<a${href === active ? ' class="active"' : ''} href="${href}">${label}</a>`).join('');
  return `<nav class="performance-tabs ep-me-tabs" aria-label="Rubriques entretiens"><span class="ep-tabs-label">Mon équipe</span>${team}
    <span class="ep-tabs-sep" aria-hidden="true"></span><span class="ep-tabs-label">Moi</span>
    <a class="ep-me-tab${active === 'entretiens.html' ? ' active' : ''}" href="entretiens.html" data-me-tab>Mon entretien &amp; mes objectifs${pill(actions)}</a></nav>`;
}

/** Sur les pages d'équipe : remplace la barre d'onglets statique et charge la pastille. */
export async function enhanceTeamTabs() {
  const nav = document.querySelector('nav.performance-tabs');
  if (!nav) return;
  const active = nav.querySelector('a.active')?.getAttribute('href') || '';
  nav.outerHTML = meTabsHtml(active);
  try {
    const res = await fetch('/api/ep/collaborateur/dashboard');
    if (!res.ok) return;
    const actions = pendingActions(await res.json());
    const tab = document.querySelector('[data-me-tab]');
    if (tab && actions.length) tab.insertAdjacentHTML('beforeend', pill(actions));
  } catch { /* pastille facultative */ }
}

if (document.querySelector('nav.performance-tabs:not(.ep-me-tabs)') && !document.querySelector('#perf-dashboard')) enhanceTeamTabs();
