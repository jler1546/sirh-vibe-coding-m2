// Thème de la charte « Ardoise et argile » (nuancier Vivant), appliqué avant le rendu.
// clair-vif est le thème par défaut ; sombre-vif s'active depuis le bouton de la
// connexion ou depuis le menu du compte (Paramètres › Mode nuit). Le choix est
// mémorisé sur l'appareil (clé historique synapse-theme) et suivi par les autres onglets.
(() => {
  const LIGHT = 'clair-vif', DARK = 'sombre-vif', KEY = 'synapse-theme';
  // Anciennes valeurs « light » / « dark » converties sans perdre la préférence.
  const normalize = value => (value === DARK || value === 'dark') ? DARK : LIGHT;
  const root = document.documentElement;
  let stored = null;
  try { stored = localStorage.getItem(KEY); } catch {}
  root.dataset.theme = normalize(stored);
  if (stored && stored !== root.dataset.theme) { try { localStorage.setItem(KEY, root.dataset.theme); } catch {} }

  const api = {
    LIGHT, DARK,
    get: () => normalize(root.dataset.theme),
    isDark: () => normalize(root.dataset.theme) === DARK,
    set(theme) {
      root.dataset.theme = normalize(theme);
      try { localStorage.setItem(KEY, root.dataset.theme); } catch {}
      window.dispatchEvent(new Event('synapse-theme-change'));
    },
    toggle() { api.set(api.isDark() ? LIGHT : DARK); }
  };
  window.SynapseTheme = api;

  // Appliquer aussi la largeur du menu avant le premier affichage de la page.
  let folded = false;
  try { folded = localStorage.getItem('synapse-sidebar-collapsed') === 'true'; } catch {}
  root.dataset.sidebarCollapsed = String(folded);

  const english = () => { try { return localStorage.getItem('synapse-menu-language') === 'en'; } catch { return false; } };
  const ICON_SUN = '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>';
  const ICON_MOON = '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79Z"/>';
  document.addEventListener('DOMContentLoaded', () => {
    const button = document.querySelector('.login-theme-icon');
    if (!button) return;
    const update = () => {
      const dark = api.isDark();
      const label = english() ? (dark ? 'Switch to light mode' : 'Switch to dark mode') : (dark ? 'Activer le mode clair' : 'Activer le mode sombre');
      button.setAttribute('aria-label', label); button.title = label; button.setAttribute('aria-pressed', String(dark));
      button.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${dark ? ICON_SUN : ICON_MOON}</svg>`;
    };
    button.onclick = () => api.toggle();
    window.addEventListener('synapse-theme-change', update); update();
  });
  window.addEventListener('storage', event => {
    if (event.key !== KEY) return;
    root.dataset.theme = normalize(event.newValue);
    window.dispatchEvent(new Event('synapse-theme-change'));
  });
})();
