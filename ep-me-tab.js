// ep-me-tab.js — Onglet « Moi » du module Entretiens & performance pour le manager et le RH admin (maquette AR) :
// après les onglets d'équipe (manager) ou d'entreprise (RH), un séparateur, le libellé MOI et l'onglet
// « Mon entretien & mes objectifs » (= l'espace collaborateur entretiens.html), avec une pastille quand une action est attendue.

export const TEAM_TABS = [
  ['entretiens-equipe.html', 'Entretiens de mon équipe'],
  ['objectifs-equipe.html', 'Objectifs de mon équipe'],
  ['competences-equipe.html', 'Compétences clés de mon équipe'],
  ['performance-9box.html', 'Matrice 9 box de mon équipe']
];
export const RH_TABS = [
  ['rh-entretiens.html#campagnes', 'Campagnes d’entretiens'],
  ['rh-entretiens.html#entretiens', 'Consulter les entretiens'],
  ['rh-entretiens.html#objectifs', 'Objectifs de l’entreprise'],
  ['rh-entretiens.html#competences', 'Compétences clés de l’entreprise'],
  ['rh-entretiens.html#9box', 'Matrice 9-box de l’entreprise']
];
const STALE_DAYS = 90;
const groupLabel = role => role === 'RH_ADMIN' ? 'Entreprise' : 'Mon équipe';
const meTab = (active, actions) => `<span class="ep-tabs-sep" aria-hidden="true"></span><span class="ep-tabs-label">Moi</span>
    <a class="ep-me-tab${active ? ' active' : ''}" href="entretiens.html" data-me-tab>Mon entretien &amp; mes objectifs${pill(actions)}</a>`;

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

/** Barre d'onglets complète vue depuis la page « Moi » (entretiens.html), selon le profil. */
export function meTabsHtml(role, actions = []) {
  const tabs = (role === 'RH_ADMIN' ? RH_TABS : TEAM_TABS).map(([href, label]) => `<a href="${href}">${label}</a>`).join('');
  return `<nav class="performance-tabs ep-me-tabs" aria-label="Rubriques entretiens"><span class="ep-tabs-label">${groupLabel(role)}</span>${tabs}${meTab(true, actions)}</nav>`;
}

/** Sur les pages d'équipe (manager) et la page RH : ajoute le libellé de groupe, puis MOI et l'onglet, et charge la pastille. */
export async function enhanceTabs() {
  const nav = document.querySelector('nav.performance-tabs');
  if (!nav || nav.classList.contains('ep-me-tabs')) return;
  nav.classList.add('ep-me-tabs');
  const role = nav.classList.contains('rh-tabs') ? 'RH_ADMIN' : 'MANAGER';
  nav.insertAdjacentHTML('afterbegin', `<span class="ep-tabs-label">${groupLabel(role)}</span>`);
  nav.insertAdjacentHTML('beforeend', meTab(false, []));
  try {
    const res = await fetch('/api/ep/collaborateur/dashboard');
    if (!res.ok) return;
    const actions = pendingActions(await res.json());
    const tab = nav.querySelector('[data-me-tab]');
    if (tab && actions.length) tab.insertAdjacentHTML('beforeend', pill(actions));
  } catch { /* pastille facultative */ }
}

if (!document.querySelector('#perf-dashboard')) enhanceTabs();
