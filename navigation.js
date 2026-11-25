import { enterDemo, getDemoPreference, pauseDemoAutoResume, DEMO_ROLES, DEMO_LABELS } from './demo-session.js';
import { renderNotificationBell } from './notification-bell.js';


const menuEnglish={home:'Home',profile:'My space',dashboard:'Dashboard',employees:'Directory',gta:'Time & activities','gta-collab':'Time & activities','gta-manager':'Time & activities','gta-rh':'Time & activities','performance-collab':'Reviews & performance',performance:'Reviews & performance',adp:'Personnel administration',administration:'Administration',organization:'Organization chart',settings:'Settings'};
export function menuLanguage(){try{return localStorage.getItem('synapse-menu-language')==='en'?'en':'fr';}catch{return 'fr';}}
export function navigationLabel(item){return menuLanguage()==='en'?(menuEnglish[item.id]||item.label):item.label;}
let cleanupAccountMenu=()=>{};
let cleanupModuleMenu=()=>{};
function animateDetails(details,content){
  let animation=null,target=details.open;
  const setOpen=open=>{
    if(open===target&&(animation||details.open===open))return;
    const interrupted=Boolean(animation),opacity=interrupted?getComputedStyle(content).opacity:null,transform=interrupted?getComputedStyle(content).transform:null,height=interrupted?content.getBoundingClientRect().height:null;
    target=open;animation?.cancel();
    if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){details.open=open;return;}
    if(open)details.open=true;
    const overlay=details.matches('.account-menu,.module-menu');
    const frames=overlay?[{opacity:opacity??(open?0:1),transform:transform??(open?'translateY(-5px)':'none')},{opacity:open?1:0,transform:open?'none':'translateY(-5px)'}]:[{height:height!=null?height+'px':open?'0px':content.scrollHeight+'px',opacity:opacity??(open?0:1)},{height:open?content.scrollHeight+'px':'0px',opacity:open?1:0}];
    animation=content.animate(frames,{duration:150,easing:'ease-out'});
    animation.onfinish=()=>{details.open=target;animation=null;};
  };
  details.querySelector(':scope > summary').onclick=event=>{event.preventDefault();setOpen(!target);};
  return setOpen;
}


// Catalogue commun aux menus et aux accès rapides de Synapse 360.
export const NAV_ITEMS = Object.freeze([
  { id: 'home', label: 'Accueil', href: 'accueil.html', icon: 'home', description: 'Vos priorités et vos accès rapides', tone: 'sand' },
  { id: 'profile', label: 'Mon espace', href: 'mon-espace.html', icon: 'user', description: 'Mes informations et mes documents', tone: 'sage' },
  { id: 'dashboard', label: 'Tableau de Bord', href: 'core-rh.html?view=dashboard', icon: 'pie', description: 'Effectifs, répartitions et indicateurs RH', tone: 'sand', roles: ['RH_ADMIN'] },
  { id: 'employees', label: 'Annuaire', href: 'core-rh.html?view=collaborateurs', icon: 'users', description: 'Annuaire et fiches des collaborateurs', tone: 'sage' },
  { id: 'organization', label: 'Organigramme', href: 'core-rh.html?view=organigramme', icon: 'hierarchy', description: 'Explorer les équipes et les liens hiérarchiques', tone: 'mist' },
  { id: 'gta-collab', label: 'Temps & activités', href: 'views/collaborateur.html', icon: 'calendar', description: 'Congés, absences, soldes et planning', tone: 'peach', roles: ['COLLABORATEUR'] },
  { id: 'gta-manager', label: 'Temps & activités', href: 'views/manager.html', icon: 'calendar', description: 'Congés, absences, soldes et planning', tone: 'peach', roles: ['MANAGER'] },
  { id: 'gta-rh', label: 'Temps & activités', href: 'views/rh.html', icon: 'calendar', description: 'Congés, absences, soldes et planning', tone: 'peach', roles: ['RH_ADMIN'] },
  { id: 'performance', label: 'Entretiens & performance', href: 'modules.html?module=performance', icon: 'chart', description: 'Campagnes, entretiens et objectifs', tone: 'peach', roles: ['RH_ADMIN', 'MANAGER'] },
  { id: 'performance-collab', label: 'Entretiens & performance', href: 'entretiens.html', icon: 'chart', description: 'Campagnes, entretiens et objectifs', tone: 'peach', roles: ['COLLABORATEUR'] },
  { id: 'adp', label: 'Administration du personnel', href: 'core-rh.html?view=adp', icon: 'layers', description: 'Documents, échéances et suivi administratif', tone: 'sage', roles: ['RH_ADMIN', 'MANAGER'] },
  { id: 'administration', label: 'Administration', href: '/administration/import-export', icon: 'settings', description: 'Import / export de fichiers', tone: 'sand', roles: ['RH_ADMIN'], separator: true }
]);


const paths = {
  hierarchy: '<rect x="9" y="2" width="6" height="5" rx="1"/><rect x="3" y="17" width="6" height="5" rx="1"/><rect x="15" y="17" width="6" height="5" rx="1"/><path d="M12 7v5M6 17v-5h12v5"/>',
  home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
  user: '<circle cx="12" cy="7" r="4"/><path d="M4 22v-3a8 8 0 0 1 16 0v3"/>',
  users: '<circle cx="9" cy="7" r="3"/><path d="M2 21v-3a7 7 0 0 1 14 0v3M16 4a3 3 0 0 1 0 6M19 13a6 6 0 0 1 3 5v3"/>',
  pie: '<path d="M21.21 15.89A10 10 0 1 1 8.11 2.79"/><path d="M22 12A10 10 0 0 0 12 2v10z"/>',
  chart: '<path d="M5 20v-7m7 7V4m7 16V9" stroke-width="3"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 2v6m10-6v6M3 11h18"/>',
  layers: '<path d="m12 2 10 6-10 6L2 8zM2 12l10 6 10-6M2 16l10 6 10-6"/>',
  upload: '<path d="M12 16V4m-5 5 5-5 5 5M4 16v4h16v-4"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="m9 3 1-1h4l1 3 3 1 3-1 2 4-2 3 1 3-2 4-3-1-3 1-1 3h-4l-1-3-3-1-3 1-2-4 2-3-1-3 2-4 3 1 3-1z"/>'
};
const escape = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const navigationIcon = name => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.layers}</svg>`;
/** Page d'arrivée du module Entretiens & performance selon le profil : directement la page avec les rubriques en onglets. */
export const PERFORMANCE_HOME = Object.freeze({ RH_ADMIN: 'rh-entretiens.html#campagnes', MANAGER: 'entretiens-equipe.html', COLLABORATEUR: 'entretiens.html' });
const hrefFor = (item, role) => item.id === 'performance' && PERFORMANCE_HOME[role] ? PERFORMANCE_HOME[role] : item.href;
export function visibleNavigationItems(role, context) {
  if (role === 'COMEX') return NAV_ITEMS.filter(item => item.id === 'home');
  if (role === 'SIRH_ADMIN') return NAV_ITEMS.flatMap(item => {
    if (item.id === 'home') return [item];
    if (item.id === 'administration') return [{ ...item, href: '/administration/roles-droits', description: 'Rôles, droits & habilitations' }];
    return [];
  });
  return NAV_ITEMS.filter(item => (!item.roles || item.roles.includes(role)) && !(item.id === 'administration' && context?.proxy)).map(item => ({ ...item, href: hrefFor(item, role) }));
}

export function renderNavigation(activeId, role, context) {
  const nav = document.querySelector('#navigation');
  if (!nav) return;
  cleanupModuleMenu();
  const items=visibleNavigationItems(role, context),active=items.find(item=>item.id===activeId)||NAV_ITEMS[0];
  const link=item=>`${item.separator ? '<hr class="module-divider">' : ''}<a href="${item.href}" class="module-link${item.id===activeId?' active':''}"${item.id===activeId?' aria-current="page"':''}>${navigationIcon(item.icon)}<span>${escape(navigationLabel(item))}</span></a>`;
  nav.lang=menuLanguage();
  nav.innerHTML=`<details class="module-menu"><summary aria-label="${escape(navigationLabel(active))}">${navigationIcon(active.icon)}<span class="module-current-label">${escape(navigationLabel(active))}</span><svg class="module-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></summary><div class="module-dropdown">${items.map(link).join('')}</div></details>`;
  const menu=nav.querySelector('.module-menu'),summary=menu.querySelector('summary');
  const measureWidth=()=>{
    const canvas=document.createElement('canvas'),context=canvas.getContext('2d');
    if(!context)return;
    context.font=`600 13px ${getComputedStyle(summary).fontFamily}`;
    const textWidth=Math.max(...items.map(item=>context.measureText(navigationLabel(item)).width));
    // Icône, chevron, deux espacements, bordures et marges intérieures.
    nav.style.setProperty('--module-width',Math.ceil(textWidth+19+14+18+24+2)+'px');
  };
  measureWidth();document.fonts?.ready.then(()=>{if(nav.isConnected)measureWidth();});
  const setOpen=animateDetails(menu,menu.querySelector('.module-dropdown'));
  const listeners=new AbortController();cleanupModuleMenu=()=>listeners.abort();
  document.addEventListener('click',event=>{if(!event.composedPath().includes(menu))setOpen(false);},{signal:listeners.signal});
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&menu.open){event.preventDefault();setOpen(false);summary.focus();}},{signal:listeners.signal});
  menu.addEventListener('keydown',event=>{
    if(!['ArrowDown','ArrowUp','Home','End'].includes(event.key))return;
    event.preventDefault();setOpen(true);
    const links=[...menu.querySelectorAll('a')],index=links.indexOf(document.activeElement);
    const next=event.key==='Home'?0:event.key==='End'?links.length-1:event.key==='ArrowDown'?(index+1)%links.length:(index<=0?links.length:index)-1;
    links[next]?.focus();
  });
  if (context?.demo) renderDemoSwitcher(context);
  if (context) renderProxyControls(context);
  if (context) renderNotificationBell(context, activeId);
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
  holder.innerHTML = `<span class="demo-workspace-label">Démo<span class="demo-workspace-count"> · ${count} profils fictifs</span></span>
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
  // L'avatar remplace le menu de compte existant, sinon il s'ajoute en tête de la zone d'actions de l'en-tête.
  const identity = document.querySelector('.top-actions .account-menu, .top-actions .role-pill');
  const actions = document.querySelector('.top-actions');
  if(!identity && !actions)return;
  cleanupAccountMenu();
  const connected=context.collaborateurs.find(person=>person.id===context.connectedUserId);
  const name=[connected?.prenom,connected?.nom].filter(Boolean).join(' ');
  const initials=[connected?.prenom,connected?.nom].map(value=>(value||'').trim().slice(0,1)).join('').toLocaleUpperCase('fr');
  const english=menuLanguage()==='en';
  const labels=english?{account:'Account',organization:'Organization chart',settings:'Settings',theme:'Dark mode',language:'Language',space:'My space',logout:'Sign out'}:{account:'Compte',settings:'Paramètres',theme:'Mode nuit',language:'Langue',space:'Mon espace',logout:'Déconnexion'};
  const allowed=Boolean(context.proxy || context.role==='RH_ADMIN');
  const menu=document.createElement('details');menu.className='account-menu';menu.lang=english?'en':'fr';
  menu.innerHTML=`<summary class="role-pill account-avatar" aria-label="${labels.account} : ${escape(name)}" title="${escape(name)}"><span class="account-initials" aria-hidden="true">${escape(initials||'?')}</span>${context.proxy?'<span class="proxy-active-dot" title="Proxy actif"></span>':''}</summary>
    <div class="account-dropdown"><div class="account-identity">${escape(name)}${context.proxy?`<small>Proxy · ${escape(context.proxy.actorName)}</small>`:''}</div>
      <details class="account-settings"><summary><span>${labels.settings}</span><svg class="account-settings-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></summary><div class="account-settings-fields"><div class="account-theme-setting"><span>${labels.theme}</span><button type="button" class="account-theme-icon" id="account-dark-mode" aria-pressed="false"></button></div><div class="account-language-setting"><label for="account-language">${labels.language}</label><select id="account-language"><option value="fr">Français</option><option value="en">English</option></select></div></div></details>
      ${visibleNavigationItems(context.role, context).some(item => item.id === 'profile') ? `<a href="mon-espace.html">${labels.space}</a>` : ''}${allowed?'<button type="button" class="account-proxy">Proxy</button>':''}<button type="button" data-logout>${labels.logout}</button></div>`;
  const existing=identity?.closest('.account-menu');
  if(existing)existing.replaceWith(menu);else if(identity)identity.replaceWith(menu);else actions.prepend(menu);
  document.querySelectorAll('.top-actions > [data-logout]').forEach(button=>button.remove());
  const avatar=menu.querySelector('.account-avatar');
  if(connected?.photo){
    const photo=document.createElement('img');photo.alt='';photo.className='account-photo';photo.src='/api/core/photo?id='+encodeURIComponent(connected.id);
    photo.onload=()=>{menu.querySelector('.account-initials').hidden=true;};photo.onerror=()=>photo.remove();avatar.prepend(photo);
  }
  const darkMode=menu.querySelector('#account-dark-mode');
  const themeButtons=[darkMode,...document.querySelectorAll('[data-theme-toggle]')];
  const updateTheme=()=>{
    for(const darkMode of themeButtons){
    const dark=document.documentElement.dataset.theme==='dark';darkMode.setAttribute('aria-pressed',String(dark));
    const label=dark?'Activer le mode clair':'Activer le mode sombre';darkMode.setAttribute('aria-label',label);darkMode.title=label;
    darkMode.innerHTML=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">${dark?'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>':'<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79Z"/>'}</svg>`;
    }
  };updateTheme();
  for(const darkMode of themeButtons)darkMode.onclick=()=>{
    document.documentElement.dataset.theme=document.documentElement.dataset.theme==='dark'?'light':'dark';
    try{localStorage.setItem('synapse-theme',document.documentElement.dataset.theme);}catch{}
    window.dispatchEvent(new Event('synapse-theme-change'));
  };
  const language=menu.querySelector('#account-language');language.value=menuLanguage();
  language.onchange=()=>{try{localStorage.setItem('synapse-menu-language',language.value);}catch{}location.reload();};
  const setAccountOpen=animateDetails(menu,menu.querySelector('.account-dropdown'));
  animateDetails(menu.querySelector('.account-settings'),menu.querySelector('.account-settings-fields'));
  const listeners=new AbortController();
  window.addEventListener('synapse-theme-change',updateTheme,{signal:listeners.signal});
  window.addEventListener('storage',event=>{if(event.key==='synapse-theme')updateTheme();},{signal:listeners.signal});
  cleanupAccountMenu=()=>listeners.abort();
  menu.addEventListener('keydown',event=>{if(event.key==='Escape'){setAccountOpen(false);avatar.focus();}});
  menu.addEventListener('focusout',()=>{setTimeout(()=>{if(!menu.contains(document.activeElement))setAccountOpen(false);},0);});
  document.addEventListener('click',event=>{if(!event.composedPath().includes(menu))setAccountOpen(false);},{signal:listeners.signal});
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
  trigger.onclick=async()=>{
    setAccountOpen(false);dialog.showModal();
    const select=dialog.querySelector('select');if(!select)return;
    const submit=dialog.querySelector('.proxy-submit'),status=dialog.querySelector('[role=status]');submit.disabled=true;select.disabled=true;
    status.hidden=false;status.textContent='Chargement des profils…';
    try{
      const response=await fetch('/api/auth/proxy/targets',{cache:'no-store'});
      const data=await response.json().catch(()=>({error:'Le service proxy n’est pas à jour. Redémarrez le serveur puis rechargez la page.'}));if(!response.ok||!Array.isArray(data.targets))throw new Error(data.error||'Profils indisponibles.');
      select.replaceChildren(new Option('Choisir une personne',''));
      for(const person of data.targets)select.add(new Option(`${person.prenom} ${person.nom} · ${person.role}`,person.id));
      status.hidden=true;select.disabled=false;submit.disabled=false;
    }catch(error){status.textContent=error.message||'Impossible de charger les profils.';}
  };
  dialog.querySelector('.proxy-close').onclick=()=>dialog.close();
  dialog.addEventListener('click',event=>{if(event.target===dialog){const rect=dialog.getBoundingClientRect();if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)dialog.close();}});
  dialog.addEventListener('close',()=>menu.querySelector('summary').focus());
  const select=dialog.querySelector('select');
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

if (typeof window !== 'undefined' && 'BroadcastChannel' in window && !document.body.classList.contains('login-page')) {
  const channel = new BroadcastChannel('synapse-session');
  channel.addEventListener('message', event => {
    if (event.data === 'proxy-changed') window.location.assign('accueil.html');
  });
}

if (typeof document !== 'undefined') document.addEventListener('click', async event => {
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
