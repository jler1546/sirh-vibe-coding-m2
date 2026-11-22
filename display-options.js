// Options d'affichage à trancher en réunion lors de la fusion des branches.
// Quand deux membres de l'équipe ont conçu deux affichages pour la même chose, les deux restent dans l'outil :
// on bascule de l'un à l'autre en un clic pour comparer, sans toucher au code de l'autre.
// Le choix est mémorisé dans le navigateur (localStorage, et un cookie quand le serveur doit servir une autre version des pages).
const KEY = 'synapse-affichage';

export const DISPLAY_CHOICES = {
  cloche: {
    label: 'Cloche de notifications',
    help: 'Deux cloches ont été conçues en parallèle. Une seule s’affiche à la fois.',
    options: {
      alertes: ['Alertes RH en panneau latéral', 'Branche OTP (Élodie) : alertes de contrats, échéances et demandes RH, panneau qui s’ouvre sur le côté.'],
      notifications: ['« À faire » et « Pour information »', 'Branche d’Anaïs : un panneau unique, actions à faire et informations à lire, sur toutes les pages.'],
    },
    default: 'alertes',
  },
  entretiens: {
    label: 'Module Entretiens et performance',
    help: 'Deux versions complètes du module (vues RH, manager et collaborateur), sur les mêmes données. La version harmonisée par l’équipe UX/UI s’affiche par défaut ; celle d’Anaïs reste intacte et disponible pour comparer.',
    options: {
      otp: ['Version harmonisée (UX/UI, branche OTP)', 'Écrans à la charte avec les améliorations de l’équipe UX/UI : Pilotage, Paramétrage séparé, onglet Comparaison, Historique, Potentiels ; pas de bandeau « Moi ».'],
      anais: ['Version d’Anaïs', 'Sa version finale : cycle de vie des campagnes (clôture), relances, bandeau « Moi » avec « Mon entretien & mes objectifs », nouvelle matrice 9-box avec potentiels.'],
    },
    default: 'otp',
    cookie: 'synapse-ep',
  },
};

function stored() {
  try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { return {}; }
}

const readCookie = name => (document.cookie.match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`)) || [])[1];

export function displayChoice(key) {
  const choice = DISPLAY_CHOICES[key];
  if (!choice) return '';
  // Choix lu par le serveur (il sert l'une ou l'autre version des pages) : le cookie fait foi.
  if (choice.cookie) { const v = readCookie(choice.cookie); return choice.options[v] ? v : choice.default; }
  const fromUrl = new URLSearchParams(location.search).get(key);
  if (fromUrl && choice.options[fromUrl]) return fromUrl;
  const value = stored()[key];
  return choice.options[value] ? value : choice.default;
}

export function setDisplayChoice(key, value) {
  if (!DISPLAY_CHOICES[key]?.options[value]) return;
  if (DISPLAY_CHOICES[key].cookie) document.cookie = `${DISPLAY_CHOICES[key].cookie}=${value}; path=/; max-age=31536000; SameSite=Lax`;
  const all = stored();
  all[key] = value;
  try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* navigation privée : choix non mémorisé */ }
}

/** Petit sélecteur « Affichage » à poser sur un écran concerné (bascule et recharge la page). */
export function displaySwitch(key) {
  const choice = DISPLAY_CHOICES[key];
  const current = displayChoice(key);
  const wrap = document.createElement('div');
  wrap.className = 'display-switch';
  wrap.setAttribute('role', 'group');
  wrap.setAttribute('aria-label', `${choice.label} : affichage à choisir en réunion`);
  wrap.innerHTML = `<span class="display-switch-label">Affichage à choisir en réunion</span>${Object.entries(choice.options).map(([value, [label, help]]) =>
    `<button type="button" data-display-value="${value}" aria-pressed="${value === current}" title="${help.replace(/"/g, '&quot;')}">${label}</button>`).join('')}`;
  wrap.querySelectorAll('[data-display-value]').forEach(button => button.addEventListener('click', () => {
    if (button.dataset.displayValue === current) return;
    setDisplayChoice(key, button.dataset.displayValue);
    const url = new URL(location.href); url.searchParams.delete(key);
    location.replace(url.toString());
  }));
  return wrap;
}
