// Avatars personnalisables (Mon espace) : un personnage simple, dessiné en SVG, aux couleurs de la charte.
// Chaque profil a un avatar par défaut, différent et stable (calculé depuis son matricule) ;
// la personne peut le modifier dans le studio. Le choix est gardé dans ce navigateur.

export const AVATAR_OPTIONS = {
  fond: { label: 'Fond', values: ['#E1E9F8', '#F8E2D8', '#E2F0ED', '#FAEDCF', '#F5EEE6', '#E7F0FA'] },
  teint: { label: 'Teint', values: ['#F6D7C3', '#EBC1A0', '#D9A27B', '#B9774F', '#8E5737', '#5E3A26'] },
  cheveux: { label: 'Coiffure', values: ['court', 'mi-long', 'long', 'chignon', 'boucles', 'rase'], names: ['Court', 'Mi-long', 'Long', 'Chignon', 'Boucles', 'Rasé'] },
  couleurCheveux: { label: 'Couleur des cheveux', values: ['#2B2420', '#5A3A24', '#8C5A33', '#C58B4E', '#A9A49C', '#B84E30'] },
  lunettes: { label: 'Lunettes', values: ['aucune', 'rondes', 'carrees'], names: ['Aucune', 'Rondes', 'Carrées'] },
  barbe: { label: 'Barbe', values: ['aucune', 'courte', 'moustache'], names: ['Aucune', 'Courte', 'Moustache'] },
  tenue: { label: 'Tenue', values: ['#36579A', '#B84E30', '#2F7A70', '#B08A22', '#252D3B', '#7F9BE0'] },
  col: { label: 'Style', values: ['veste', 'pull', 'chemise'], names: ['Veste', 'Pull', 'Chemise'] },
  accessoire: { label: 'Accessoire', values: ['aucun', 'boucles', 'casque', 'badge'], names: ['Aucun', 'Boucles d’oreilles', 'Casque audio', 'Badge'] },
};

const KEY = id => `synapse-avatar-${id}`;
const hash = text => [...String(text)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

export function defaultAvatar(id) {
  const h = hash(id);
  const pick = (name, shift) => {
    const values = AVATAR_OPTIONS[name].values;
    return values[Math.floor(h / shift) % values.length];
  };
  return {
    fond: pick('fond', 1), teint: pick('teint', 7), cheveux: pick('cheveux', 41), couleurCheveux: pick('couleurCheveux', 211),
    lunettes: h % 5 === 0 ? 'rondes' : h % 7 === 0 ? 'carrees' : 'aucune', barbe: h % 6 === 0 ? 'courte' : 'aucune',
    tenue: pick('tenue', 13), col: pick('col', 97), accessoire: h % 4 === 0 ? 'badge' : 'aucun',
  };
}

export function loadAvatar(id) {
  try { const saved = JSON.parse(localStorage.getItem(KEY(id)) || 'null'); if (saved) return { ...defaultAvatar(id), ...saved }; } catch {}
  return defaultAvatar(id);
}
export function saveAvatar(id, config) { try { localStorage.setItem(KEY(id), JSON.stringify(config)); } catch {} }
export function resetAvatar(id) { try { localStorage.removeItem(KEY(id)); } catch {} }

function hair(style, color) {
  switch (style) {
    case 'court': return `<path d="M30 42c0-14 8-22 20-22s20 8 20 22c-3-6-9-10-20-10s-17 4-20 10z" fill="${color}"/>`;
    case 'mi-long':
    case 'long': return `<path d="M29 44c0-15 9-24 21-24s21 9 21 24c-4-7-11-11-21-11s-17 4-21 11z" fill="${color}"/><path d="M29 44c4-6 8-8 12-9-5 4-8 9-9 15z" fill="${color}"/>`;
    case 'chignon': return `<circle cx="50" cy="17" r="8" fill="${color}"/><path d="M30 42c0-14 8-22 20-22s20 8 20 22c-3-6-9-10-20-10s-17 4-20 10z" fill="${color}"/>`;
    case 'boucles': return `<g fill="${color}">${[[32, 36], [38, 27], [47, 23], [56, 24], [64, 29], [69, 38], [30, 46], [70, 46]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="7"/>`).join('')}</g>`;
    default: return `<path d="M32 38c2-10 9-15 18-15s16 5 18 15c-5-4-11-5-18-5s-13 1-18 5z" fill="${color}" opacity=".55"/>`;
  }
}

export function avatarSvg(config, { size = 80, title = '' } = {}) {
  const c = config;
  const shade = 'rgba(37,45,59,.85)';
  const collar = c.col === 'chemise' ? `<path d="M42 78l8 8 8-8" fill="#FFFEFB" stroke="${shade}" stroke-width="1.2"/>`
    : c.col === 'pull' ? `<path d="M40 78c3 4 6 6 10 6s7-2 10-6" fill="none" stroke="rgba(255,255,255,.55)" stroke-width="3"/>`
    : `<path d="M41 78l9 12 9-12" fill="#FFFEFB"/><path d="M41 78l9 12M59 78l-9 12" stroke="rgba(0,0,0,.25)" stroke-width="1.5"/>`;
  const glasses = c.lunettes === 'rondes' ? `<g fill="none" stroke="${shade}" stroke-width="2"><circle cx="42" cy="50" r="6"/><circle cx="58" cy="50" r="6"/><path d="M48 50h4"/></g>`
    : c.lunettes === 'carrees' ? `<g fill="none" stroke="${shade}" stroke-width="2"><rect x="35" y="45" width="12" height="9" rx="2"/><rect x="53" y="45" width="12" height="9" rx="2"/><path d="M47 49h6"/></g>` : '';
  const beard = c.barbe === 'courte' ? `<path d="M36 56c2 10 8 14 14 14s12-4 14-14c-3 4-8 6-14 6s-11-2-14-6z" fill="${c.couleurCheveux}" opacity=".85"/>`
    : c.barbe === 'moustache' ? `<path d="M43 60c3-2 5-2 7 0 2-2 4-2 7 0-2 2-4 3-7 2-3 1-5 0-7-2z" fill="${c.couleurCheveux}"/>` : '';
  const extra = c.accessoire === 'boucles' ? `<g fill="#B08A22"><circle cx="31.5" cy="58" r="2.2"/><circle cx="68.5" cy="58" r="2.2"/></g>`
    : c.accessoire === 'casque' ? `<g fill="none" stroke="#252D3B" stroke-width="3.5" stroke-linecap="round"><path d="M28 52c0-16 10-26 22-26s22 10 22 26"/></g><rect x="24" y="48" width="8" height="13" rx="3" fill="#252D3B"/><rect x="68" y="48" width="8" height="13" rx="3" fill="#252D3B"/>`
    : c.accessoire === 'badge' ? `<rect x="60" y="86" width="9" height="7" rx="1.5" fill="#FFFEFB" stroke="rgba(0,0,0,.2)"/>` : '';
  const longHairBack = c.cheveux === 'long' ? `<path d="M27 46c0-17 10-27 23-27s23 10 23 27v32H27z" fill="${c.couleurCheveux}"/>`
    : c.cheveux === 'mi-long' ? `<path d="M28 46c0-16 9-26 22-26s22 10 22 26v18H28z" fill="${c.couleurCheveux}"/>` : '';
  return `<svg class="avatar-svg" viewBox="0 0 100 100" width="${size}" height="${size}" role="img" aria-label="${title || 'Avatar'}" xmlns="http://www.w3.org/2000/svg">
    <rect width="100" height="100" fill="${c.fond}"/>${longHairBack}
    <path d="M18 100c2-16 14-24 32-24s30 8 32 24z" fill="${c.tenue}"/>${collar}
    <rect x="44" y="66" width="12" height="12" rx="4" fill="${c.teint}"/>
    <ellipse cx="50" cy="50" rx="19" ry="21" fill="${c.teint}"/>
    <circle cx="31" cy="52" r="4" fill="${c.teint}"/><circle cx="69" cy="52" r="4" fill="${c.teint}"/>
    ${hair(c.cheveux, c.couleurCheveux)}
    <g fill="${shade}"><circle cx="43" cy="50" r="2.1"/><circle cx="57" cy="50" r="2.1"/></g>
    <path d="M44 60c3 3 9 3 12 0" fill="none" stroke="${shade}" stroke-width="2" stroke-linecap="round"/>
    <circle cx="38" cy="57" r="3" fill="#E08A6D" opacity=".25"/><circle cx="62" cy="57" r="3" fill="#E08A6D" opacity=".25"/>
    ${beard}${glasses}${extra}
  </svg>`;
}

// Studio : fenêtre de personnalisation. onSave reçoit la nouvelle configuration.
export function openAvatarStudio({ id, name = '', onSave, escape = s => s }) {
  document.getElementById('avatar-studio')?.remove();
  let config = loadAvatar(id);
  const dialog = document.createElement('dialog');
  dialog.id = 'avatar-studio';
  dialog.className = 'modal modal-wide avatar-studio';
  dialog.setAttribute('aria-labelledby', 'avatar-studio-title');
  const swatch = (name, value, label) => {
    const isColor = value.startsWith('#');
    return `<button type="button" class="avatar-choice ${isColor ? 'is-color' : ''}" data-option="${name}" data-value="${value}" aria-pressed="${config[name] === value}" ${isColor ? `style="--swatch:${value}" aria-label="${AVATAR_OPTIONS[name].label} ${value}"` : ''}>${isColor ? '' : escape(label)}</button>`;
  };
  const groups = Object.entries(AVATAR_OPTIONS).map(([key, option]) => `<fieldset class="avatar-group"><legend>${option.label}</legend><div class="avatar-choices">${option.values.map((value, i) => swatch(key, value, option.names?.[i] || value)).join('')}</div></fieldset>`).join('');
  dialog.innerHTML = `<div class="modal-box">
    <header class="modal-header"><div><h2 id="avatar-studio-title">Mon avatar</h2><p class="modal-subtitle">Composez votre personnage : il apparaît dans le bandeau et dans Mon espace.</p></div><button type="button" class="modal-close" data-close aria-label="Fermer">✕</button></header>
    <div class="modal-body avatar-studio-body"><div class="avatar-preview" aria-live="polite">${avatarSvg(config, { size: 180, title: `Avatar de ${name}` })}<button type="button" class="button-tertiary" data-random>Au hasard</button></div><div class="avatar-groups">${groups}</div></div>
    <footer class="modal-footer"><button type="button" class="button-tertiary" data-reset>Revenir à l’avatar par défaut</button><span class="modal-footer-actions"><button type="button" class="button-tertiary" data-close>Annuler</button><button type="button" class="button-primary" data-save>Enregistrer</button></span></footer>
  </div>`;
  document.body.append(dialog);
  const refresh = () => {
    dialog.querySelector('.avatar-preview svg').outerHTML = avatarSvg(config, { size: 180, title: `Avatar de ${name}` });
    dialog.querySelectorAll('[data-option]').forEach(button => button.setAttribute('aria-pressed', String(config[button.dataset.option] === button.dataset.value)));
  };
  dialog.addEventListener('click', event => {
    const choice = event.target.closest('[data-option]');
    if (choice) { config = { ...config, [choice.dataset.option]: choice.dataset.value }; refresh(); return; }
    if (event.target.closest('[data-random]')) { config = defaultAvatar(`${id}-${Date.now()}`); refresh(); return; }
    if (event.target.closest('[data-reset]')) { resetAvatar(id); config = defaultAvatar(id); refresh(); onSave?.(config); return; }
    if (event.target.closest('[data-save]')) { saveAvatar(id, config); onSave?.(config); dialog.close(); dialog.remove(); return; }
    if (event.target.closest('[data-close]') || event.target === dialog) { dialog.close(); dialog.remove(); }
  });
  dialog.addEventListener('cancel', () => dialog.remove());
  dialog.showModal();
}
