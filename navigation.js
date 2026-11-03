// Catalogue commun aux menus et aux accès rapides de Synapse 360.
export const NAV_ITEMS = Object.freeze([
  { id: 'home', label: 'Accueil', href: 'accueil.html', icon: 'home', description: 'Vos priorités et vos accès rapides', tone: 'sand' },
  { id: 'profile', label: 'Mon espace', href: 'mon-espace.html', icon: 'user', description: 'Mes informations et mes documents', tone: 'sage' },
  { id: 'dashboard', label: 'Tableau de bord', href: 'core-rh.html?view=dashboard', icon: 'chart', description: 'Effectifs, répartitions et indicateurs RH', tone: 'sand', roles: ['RH_ADMIN', 'MANAGER'] },
  { id: 'employees', label: 'Annuaire collaborateurs', href: 'core-rh.html?view=collaborateurs', icon: 'users', description: 'Annuaire et dossiers accessibles', tone: 'sage' },
  { id: 'organization', label: 'Organigramme', href: 'core-rh.html?view=organigramme', icon: 'users', description: 'Liens hiérarchiques de toute l’entreprise', tone: 'sage' },
  { id: 'gta', label: 'Temps & activités', href: 'modules.html?module=gta', icon: 'calendar', description: 'Congés, absences, soldes et planning', tone: 'peach', badge: 'Socle obligatoire' },
  { id: 'performance', label: 'Entretiens & performance', href: 'modules.html?module=performance', icon: 'chart', description: 'Campagnes, entretiens et objectifs', tone: 'peach' },
  { id: 'adp', label: 'Administration du personnel', href: 'core-rh.html?view=adp', icon: 'layers', description: 'Documents, échéances et suivi administratif', tone: 'sage', roles: ['RH_ADMIN', 'MANAGER'] }
]);

const SETTINGS = { id: 'settings', label: 'Paramétrage', href: 'core-rh.html?view=parametrage', icon: 'settings', roles: ['RH_ADMIN'] };
const paths = {
  home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
  user: '<circle cx="12" cy="7" r="4"/><path d="M4 22v-3a8 8 0 0 1 16 0v3"/>',
  users: '<circle cx="9" cy="7" r="3"/><path d="M2 21v-3a7 7 0 0 1 14 0v3M16 4a3 3 0 0 1 0 6M19 13a6 6 0 0 1 3 5v3"/>',
  chart: '<path d="M5 20v-7m7 7V4m7 16V9" stroke-width="3"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 2v6m10-6v6M3 11h18"/>',
  layers: '<path d="m12 2 10 6-10 6L2 8zM2 12l10 6 10-6M2 16l10 6 10-6"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="m9 3 1-1h4l1 3 3 1 3-1 2 4-2 3 1 3-2 4-3-1-3 1-1 3h-4l-1-3-3-1-3 1-2-4 2-3-1-3 2-4 3 1 3-1z"/>'
};
const escape = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const navigationIcon = name => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.layers}</svg>`;
export const visibleNavigationItems = (role) => NAV_ITEMS.filter(item => !item.roles || item.roles.includes(role));

export function renderNavigation(activeId, role, context) {
  const nav = document.querySelector('#navigation');
  if (!nav) return;
  const link = item => `<a href="${item.href}" title="${escape(item.label)}" aria-label="${escape(item.label)}" class="nav-item${item.id === activeId ? ' active' : ''}"${item.id === activeId ? ' aria-current="page"' : ''}>${navigationIcon(item.icon)}<span>${escape(item.label)}</span></a>`;
  nav.innerHTML = `<div class="nav-main">${visibleNavigationItems(role).map(link).join('')}</div>${SETTINGS.roles.includes(role) && !context?.proxy && !context?.demo ? `<div class="nav-settings">${link(SETTINGS)}</div>` : ''}`;
  const shell=nav.closest('.app-shell');
  if(shell){
    let folded=false;
    try{folded=localStorage.getItem('synapse-sidebar-collapsed')==='true';}catch{}
    const toggle=document.createElement('button');
    toggle.type='button';toggle.className='sidebar-toggle';
    const apply=()=>{
      shell.classList.toggle('sidebar-collapsed',folded);
      toggle.setAttribute('aria-expanded',String(!folded));
      toggle.setAttribute('aria-label',folded?'Déplier le menu':'Replier le menu');
      toggle.title=folded?'Déplier le menu':'Replier le menu';
      toggle.innerHTML=`<span class="sidebar-chevron" aria-hidden="true">${folded?'&gt;':'&lt;'}</span><span class="sidebar-toggle-label">${folded?'':'Replier le menu'}</span>`;
    };
    toggle.onclick=()=>{folded=!folded;apply();try{localStorage.setItem('synapse-sidebar-collapsed',String(folded));}catch{}};
    nav.prepend(toggle);apply();
  }
  if (context?.demo && !document.getElementById('demo-mode-banner')) {
    const banner = document.createElement('section');
    banner.id = 'demo-mode-banner';
    banner.className = 'proxy-controls card';
    banner.innerHTML = '<p><strong>Mode démo</strong> · Dossiers fictifs</p><a class="secondary" href="index.html">Changer de profil</a>';
    document.querySelector('main')?.prepend(banner);
  }
  if (context) renderProxyControls(context);
}

function renderProxyControls(context) {
  document.getElementById('proxy-controls')?.remove();
  const main = document.querySelector('main');
  if (!main || (!context.proxy && context.role !== 'RH_ADMIN')) return;

  const panel = document.createElement('section');
  panel.id = 'proxy-controls';
  panel.className = 'proxy-controls card';
  panel.setAttribute('aria-label', 'Mode proxy');
  panel.innerHTML = context.proxy
    ? `<p><strong>Mode proxy · Lecture seule</strong><br>Vous consultez en tant que ${escape(context.proxy.name)} (${escape(context.role)}).</p>
       <button type="button" class="secondary">Revenir à mon compte RH</button><p role="status" hidden></p>`
    : `<form><label for="proxy-target">Consulter en tant que</label>
       <select id="proxy-target" required><option value="">Choisir un collaborateur</option></select>
       <button class="secondary" type="submit">Activer le proxy</button></form><p role="status" hidden></p>`;
  main.prepend(panel);

  const button = panel.querySelector('button');
  const status = panel.querySelector('[role="status"]');
  const select = panel.querySelector('select');
  if (select) {
    const employees = [...context.collaborateurs].sort((a, b) => (a.nom || '').localeCompare(b.nom || '', 'fr'));
    for (const emp of employees) {
      select.add(new Option(`${emp.prenom} ${emp.nom} · ${emp.id} · ${emp.role}`, emp.id));
    }
  }
  async function switchContext(event) {
    event.preventDefault();
    button.disabled = true;
    status.hidden = true;
    const action = context.proxy ? 'stop' : 'start';
    try {
      const response = await fetch(`/api/auth/proxy/${action}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetId: select?.value })
      });
      if (!response.ok) throw new Error((await response.json()).error);
      if ('BroadcastChannel' in window) {
        const channel = new BroadcastChannel('synapse-session');
        channel.postMessage('proxy-changed');
        channel.close();
      }
      window.location.assign('accueil.html');
    } catch (error) {
      status.textContent = error.message || 'Impossible de changer de profil.';
      status.hidden = false;
      button.disabled = false;
    }
  }
  if (select) panel.querySelector('form').addEventListener('submit', switchContext);
  else button.addEventListener('click', switchContext);
}

if ('BroadcastChannel' in window && !document.body.classList.contains('login-page')) {
  const channel = new BroadcastChannel('synapse-session');
  channel.addEventListener('message', event => {
    if (event.data === 'proxy-changed') window.location.assign('accueil.html');
  });
}

document.addEventListener('click', async event => {
  const link = event.target.closest('a[href="index.html"]');
  if (!link || document.body.classList.contains('login-page')) return;
  event.preventDefault();
  try {
    const response = await fetch('/api/auth/logout', { method: 'POST' });
    if (response.ok) window.location.assign('index.html');
  } catch { alert('La déconnexion a échoué. Réessayez.'); }
});
