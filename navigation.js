import { enterDemo, getDemoPreference, pauseDemoAutoResume, DEMO_ROLES, DEMO_LABELS } from './demo-session.js';

// Catalogue commun aux menus et aux accès rapides de Synapse 360.
export const NAV_ITEMS = Object.freeze([
  { id: 'home', label: 'Accueil', href: 'accueil.html', icon: 'home', description: 'Vos priorités et vos accès rapides', tone: 'sand' },
  { id: 'profile', label: 'Mon espace', href: 'mon-espace.html', icon: 'user', description: 'Mes informations et mes documents', tone: 'sage' },
  { id: 'dashboard', label: 'Tableau de Bord Effectifs & RH Analytics', href: 'core-rh.html?view=dashboard', icon: 'pie', description: 'Effectifs, répartitions et indicateurs RH', tone: 'sand', roles: ['RH_ADMIN', 'MANAGER'] },
  { id: 'employees', label: 'Collaborateurs', href: 'core-rh.html?view=collaborateurs', icon: 'users', description: 'Annuaire et organigramme', tone: 'sage' },
  { id: 'gta', label: 'Temps & activités', href: 'modules.html?module=gta', icon: 'calendar', description: 'Congés, absences, soldes et planning', tone: 'peach', badge: 'Socle obligatoire' },
  { id: 'performance', label: 'Entretiens & performance', href: 'modules.html?module=performance', icon: 'chart', description: 'Campagnes, entretiens et objectifs', tone: 'peach' },
  { id: 'adp', label: 'Administration du personnel', href: 'core-rh.html?view=adp', icon: 'layers', description: 'Documents, échéances et suivi administratif', tone: 'sage', roles: ['RH_ADMIN', 'MANAGER'] }
]);

const SETTINGS = { id: 'settings', label: 'Paramétrage', href: 'core-rh.html?view=parametrage', icon: 'settings', roles: ['RH_ADMIN'] };
const paths = {
  home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
  user: '<circle cx="12" cy="7" r="4"/><path d="M4 22v-3a8 8 0 0 1 16 0v3"/>',
  users: '<circle cx="9" cy="7" r="3"/><path d="M2 21v-3a7 7 0 0 1 14 0v3M16 4a3 3 0 0 1 0 6M19 13a6 6 0 0 1 3 5v3"/>',
  pie: '<path d="M21.21 15.89A10 10 0 1 1 8.11 2.79"/><path d="M22 12A10 10 0 0 0 12 2v10z"/>',
  chart: '<path d="M5 20v-7m7 7V4m7 16V9" stroke-width="3"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 2v6m10-6v6M3 11h18"/>',
  layers: '<path d="m12 2 10 6-10 6L2 8zM2 12l10 6 10-6M2 16l10 6 10-6"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="m9 3 1-1h4l1 3 3 1 3-1 2 4-2 3 1 3-2 4-3-1-3 1-1 3h-4l-1-3-3-1-3 1-2-4 2-3-1-3 2-4 3 1 3-1z"/>'
};
const escape = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const navigationIcon = name => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.layers}</svg>`;
export const visibleNavigationItems = (role) => NAV_ITEMS.filter(item => !item.roles || item.roles.includes(role));

export function renderNavigation(activeId, role, context) {
  const connected=context?.collaborateurs?.find(person=>person.id===context.connectedUserId);
  const identity=document.querySelector('.role-pill');
  if(identity && connected) identity.textContent=[connected.prenom,connected.nom].filter(Boolean).join(' ');
  const nav = document.querySelector('#navigation');
  if (!nav) return;
  const link = item => `<a href="${item.href}" title="${escape(item.label)}" aria-label="${escape(item.label)}" class="nav-item${item.id === activeId ? ' active' : ''}"${item.id === activeId ? ' aria-current="page"' : ''}>${navigationIcon(item.icon)}<span>${escape(item.label)}</span></a>`;
  nav.innerHTML = `<div class="nav-main">${visibleNavigationItems(role).map(link).join('')}</div>${SETTINGS.roles.includes(role) && !context?.proxy && (!context?.demo || context?.sandboxSource?.isolated) ? `<div class="nav-settings">${link(SETTINGS)}</div>` : ''}`;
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
      toggle.innerHTML=`<span class="sidebar-chevron" aria-hidden="true">${folded?'›':'‹'}</span>`;
    };
    toggle.onclick=()=>{folded=!folded;apply();try{localStorage.setItem('synapse-sidebar-collapsed',String(folded));}catch{}};
    nav.prepend(toggle);apply();
  }
  if (context?.demo) renderDemoSwitcher(context);
  if (context?.demo && !document.getElementById('demo-mode-banner')) {
    const banner = document.createElement('section');
    banner.id = 'demo-mode-banner';
    banner.className = 'demo-info-banner';
    const count = Number(context.demoRosterCount) || context.collaborateurs?.length || 0;
    const source = context.sandboxSource?.isolated ? ' · Bac à sable ' + context.sandboxSource.branch + ' @ ' + context.sandboxSource.revision : '';
    const sandboxWritable = Boolean(context.sandboxSource?.isolated);
    banner.textContent = 'Démo fictive · ' + count + ' profils · '
      + (sandboxWritable ? 'Bac à sable modifiable' : 'Consultation seule') + source + '. '
      + (sandboxWritable
        ? 'Les écritures restent isolées dans ce bac à sable et ne modifient aucune branche.'
        : 'Pour tester les modifications et les PDF, utiliser un compte RH de recette.');
    document.querySelector('main')?.prepend(banner);
  }
  if (context) renderProxyControls(context);
}


function renderDemoSwitcher(context) {
  const topbar = document.querySelector('.topbar');
  const actions = topbar?.querySelector('.top-actions');
  if (!topbar || !actions) return;
  document.getElementById('demo-switcher')?.remove();
  const holder = document.createElement('div');
  holder.id = 'demo-switcher';
  holder.className = 'demo-workspace-selector';
  const count = Number(context.demoRosterCount) || context.collaborateurs?.length || 0;
  holder.innerHTML = `<span class="demo-workspace-label">Démo · ${count} profils fictifs</span>
    <label for="demo-role-switcher">Profil</label>
    <select id="demo-role-switcher" aria-label="Changer de profil de démonstration">
      ${DEMO_ROLES.map(role => `<option value="${role}">${DEMO_LABELS[role]}</option>`).join('')}
    </select><span role="status" class="demo-switch-status"></span>`;
  const selector = holder.querySelector('select');
  selector.value = context.role;
  selector.addEventListener('change', async () => {
    const target = selector.value;
    selector.disabled = true;
    const status = holder.querySelector('[role="status"]');
    status.textContent = 'Changement de profil…';
    let storage = null;
    try { storage = window.localStorage; } catch {}
    try {
      const saved = getDemoPreference(storage);
      await enterDemo(target, { fetcher: fetch, storage, autoResume: saved.autoResume });
      window.location.assign('accueil.html');
    } catch (error) {
      status.textContent = error.message || 'Impossible de changer de profil.';
      selector.value = context.role;
      selector.disabled = false;
    }
  });
  topbar.insertBefore(holder, actions);
}

function renderProxyControls(context) {
  document.getElementById('proxy-controls')?.remove();
  document.getElementById('proxy-dialog')?.remove();
  const identity = document.querySelector('.role-pill');
  if(!identity)return;
  const connected=context.collaborateurs.find(person=>person.id===context.connectedUserId);
  const name=context.proxy?.actorName || [connected?.prenom,connected?.nom].filter(Boolean).join(' ');
  const allowed=Boolean(!context.demo && (context.proxy || context.role==='RH_ADMIN'));
  const menu=document.createElement('details');
  menu.className='account-menu';
  menu.innerHTML=`<summary class="role-pill">${escape(name)} <svg class="account-chevron" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="m5 6 3 3 3-3" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg>${context.proxy?'<span class="proxy-active-dot" title="Proxy actif"></span>':''}</summary>
    <div class="account-dropdown"><a href="mon-espace.html">${escape(name)}</a>${allowed?'<button type="button" class="account-proxy">Proxy <span aria-hidden="true">›</span></button>':''}</div>`;
  const existing=identity.closest('.account-menu');
  if(existing)existing.replaceWith(menu);else identity.replaceWith(menu);
  // Un survol suivi d’un clic ne doit pas refermer le menu natif details.
  let openedByHover=false;
  menu.addEventListener('pointerenter',event=>{
    if(event.pointerType==='mouse' && !menu.open){menu.open=true;openedByHover=true;}
  });
  menu.addEventListener('pointerleave',()=>{openedByHover=false;});
  menu.querySelector('summary').addEventListener('click',event=>{
    event.preventDefault();
    menu.open=openedByHover || !menu.open;
    openedByHover=false;
  });
  menu.addEventListener('keydown',event=>{if(event.key==='Escape'){menu.open=false;menu.querySelector('summary').focus();}});
  menu.addEventListener('focusout',()=>{setTimeout(()=>{if(!menu.contains(document.activeElement))menu.open=false;},0);});
  document.addEventListener('click',event=>{if(!menu.contains(event.target))menu.open=false;});
  if(!allowed)return;
  const dialog=document.createElement('dialog');
  dialog.id='proxy-dialog';dialog.className='proxy-dialog';
  dialog.setAttribute('aria-labelledby','proxy-dialog-title');
  dialog.innerHTML=`<div class="proxy-dialog-heading"><h2 id="proxy-dialog-title">Proxy</h2><button type="button" class="proxy-close" aria-label="Fermer">×</button></div>
    ${context.proxy?`<p>Consultation en tant que <strong>${escape(context.proxy.name)}</strong>.</p><p class="muted">Lecture seule</p><button type="button" class="secondary proxy-submit">Revenir à mon compte RH</button>`:
    '<p class="muted">Consulter l’application en tant qu’une autre personne, en lecture seule.</p><form><label for="proxy-target">Collaborateur</label><select id="proxy-target" required><option value="">Choisir une personne</option></select><button class="primary proxy-submit" type="submit">Consulter</button></form>'}
    <p role="status" hidden></p>`;
  document.body.append(dialog);
  const trigger=menu.querySelector('.account-proxy');
  trigger.onclick=()=>{menu.open=false;dialog.showModal();};
  dialog.querySelector('.proxy-close').onclick=()=>dialog.close();
  dialog.addEventListener('click',event=>{if(event.target===dialog){const rect=dialog.getBoundingClientRect();if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)dialog.close();}});
  dialog.addEventListener('close',()=>menu.querySelector('summary').focus());
  const select=dialog.querySelector('select');
  if(select)for(const emp of context.collaborateurs.filter(person=>person.compte_actif!=='Non' && person.statut_collaborateur!=='Ancien collaborateur' && (!person.date_fin_contrat || person.date_fin_contrat>=new Date().toISOString().slice(0,10))).sort((a,b)=>(a.nom||'').localeCompare(b.nom||'','fr'))){
    select.add(new Option(`${emp.prenom} ${emp.nom} · ${emp.role}`,emp.id));
  }
  const button=dialog.querySelector('.proxy-submit');
  const status=dialog.querySelector('[role="status"]');
  async function switchContext(event){
    event.preventDefault();
    if(select&&!select.value){select.reportValidity();return;}
    button.disabled=true;status.hidden=true;
    try{
      const response=await fetch(`/api/auth/proxy/${context.proxy?'stop':'start'}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({targetId:select?.value})});
      if(!response.ok)throw new Error((await response.json()).error);
      if('BroadcastChannel' in window){const channel=new BroadcastChannel('synapse-session');channel.postMessage('proxy-changed');channel.close();}
      window.location.assign('accueil.html');
    }catch(error){status.textContent=error.message||'Impossible de changer de profil.';status.hidden=false;button.disabled=false;}
  }
  if(select)dialog.querySelector('form').onsubmit=switchContext;else button.onclick=switchContext;
}

if ('BroadcastChannel' in window && !document.body.classList.contains('login-page')) {
  const channel = new BroadcastChannel('synapse-session');
  channel.addEventListener('message', event => {
    if (event.data === 'proxy-changed') window.location.assign('accueil.html');
  });
}

document.addEventListener('click', async event => {
  const link = event.target.closest('[data-logout], a[href="index.html"]');
  if (!link || document.body.classList.contains('login-page')) return;
  event.preventDefault();
  try {
    const response = await fetch('/api/auth/logout', { method: 'POST' });
    if (!response.ok) throw new Error('Déconnexion refusée');
    // Quitter explicitement la session doit arrêter l'autoreprise ; le bouton
    // « Reprendre ma démo » reste disponible au prochain écran.
    try { pauseDemoAutoResume(window.localStorage); } catch {}
    window.location.assign('index.html');
  } catch { alert('La déconnexion a échoué. Réessayez.'); }
});
