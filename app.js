import { visibleNavigationItems, renderNavigation, navigationLabel } from './navigation.js';
import { buildHomeData } from './home-data.js';
import { computeAlerts, alertSummary } from './adp-rules.js';
import { getDemoPreference, enterDemo, pauseDemoAutoResume, DEMO_LABELS } from './demo-session.js';

const paths = {
  hierarchy: '<rect x="9" y="2" width="6" height="5" rx="1"/><rect x="3" y="17" width="6" height="5" rx="1"/><rect x="15" y="17" width="6" height="5" rx="1"/><path d="M12 7v5M6 17v-5h12v5"/>',
  home:'<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
  user:'<circle cx="12" cy="7" r="4"/><path d="M4 22v-3a8 8 0 0 1 16 0v3"/>',
  users:'<circle cx="9" cy="7" r="3"/><path d="M2 21v-3a7 7 0 0 1 14 0v3M16 4a3 3 0 0 1 0 6M19 13a6 6 0 0 1 3 5v3"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 2v6m10-6v6M3 11h18"/>',
  pie: '<path d="M21.21 15.89A10 10 0 1 1 8.11 2.79"/><path d="M22 12A10 10 0 0 0 12 2v10z"/>',
  chart:'<path d="M5 20v-7m7 7V4m7 16V9" stroke-width="3"/>',
  layers:'<path d="m12 2 10 6-10 6L2 8zM2 12l10 6 10-6M2 16l10 6 10-6"/>',
  lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V6a4 4 0 0 1 8 0v4m-4 4v3"/>',
  mail:'<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m3 5 9 7 9-7"/>',
  eye:'<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  help:'<circle cx="12" cy="12" r="10"/><path d="M9 8a3 3 0 0 1 6 0c0 2-3 3-3 5m0 4h.01"/>',
  info:'<circle cx="12" cy="12" r="10"/><path d="M12 11v6m0-10h.01"/>',
  bell:'<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>',
  chevron:'<path d="m9 5 7 7-7 7"/>',
  check:'<path d="m5 12 4 4L19 6"/>',
  clock:'<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  document:'<path d="M14 2H5v20h14V7zM14 2v5h5M8 11h8m-8 4h8m-8 4h4"/>'
};
function icon(name) { return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.document}</svg>`; }
document.querySelectorAll('[data-icon]').forEach(el => { el.innerHTML = icon(el.dataset.icon); });
let toastTimeout;
function message(text) {
  const toast = document.querySelector('#toast'); toast.textContent = text; toast.hidden = false;
  clearTimeout(toastTimeout); toastTimeout = setTimeout(() => { toast.hidden = true; }, 7000);
}
document.addEventListener('click', e => {
  const button = e.target.closest('[data-demo]');
  if (button) message(button.dataset.demo);
});
document.querySelector('#toggle-password')?.addEventListener('click', e => {
  const field = document.querySelector('#password'); const reveal = field.type === 'password';
  field.type = reveal ? 'text' : 'password';
  e.currentTarget.setAttribute('aria-label', reveal ? 'Masquer le mot de passe' : 'Afficher le mot de passe');
  e.currentTarget.setAttribute('aria-pressed', String(reveal));
});
document.querySelector('#login-form')?.addEventListener('submit', async e => {
  e.preventDefault();
  const form = e.currentTarget;
  const button = form.querySelector('[type="submit"]');
  button.disabled = true;
  try {
    const response = await fetch('/api/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: form.querySelector('#email').value, password: form.querySelector('#password').value })
    });
    const data = await response.json();
    if (!response.ok) { message(data.error); return; }
    // Vérification d'appareil requise : afficher le panneau OTP.
    if (data.deviceVerificationRequired) {
      showDeviceVerification(data);
      return;
    }
    form.reset();
    pauseDemoAutoResume(window.localStorage);
    window.location.assign('accueil.html');
  } catch { message('Connexion au serveur impossible.'); }
  finally { button.disabled = false; }
});

// --- Vérification d'appareil (nouvel appareil) ---
let deviceState = {};
function showDeviceVerification({ pendingToken, employeeId, personalEmail, role }) {
  deviceState = { pendingToken, employeeId, personalEmail, role, challengeId: null };
  const panel = document.querySelector('#device-verification-panel');
  const loginForm = document.querySelector('#login-form');
  if (panel) panel.hidden = false;
  if (loginForm) loginForm.hidden = true;
  // Envoyer le code OTP automatiquement.
  sendDeviceOtp();
}
async function sendDeviceOtp() {
  try {
    const res = await fetch('/api/auth/device/send-otp', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ employeeId: deviceState.employeeId, personalEmail: deviceState.personalEmail, role: deviceState.role })
    });
    const data = await res.json();
    if (data.ok) { deviceState.challengeId = data.challengeId; message('Code de sécurité envoyé à votre adresse e-mail personnelle.'); }
    else message(data.error || 'Envoi du code impossible.');
  } catch { message('Connexion au serveur impossible.'); }
}
document.querySelector('#device-otp-form')?.addEventListener('submit', async e => {
  e.preventDefault();
  const code = document.querySelector('#device-code').value;
  try {
    const res = await fetch('/api/auth/device/verify-otp', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ challengeId: deviceState.challengeId, code })
    });
    const data = await res.json();
    if (!data.ok) { message(data.error); return; }
    // Optionnel : faire confiance à l'appareil.
    const trustCheckbox = document.querySelector('#trust-device');
    if (trustCheckbox?.checked) {
      await fetch('/api/auth/device/trust', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ challengeId: deviceState.challengeId, privateDevice: true })
      });
    }
    // Finaliser la connexion.
    const completeRes = await fetch('/api/auth/device/complete-login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pendingToken: deviceState.pendingToken })
    });
    const completeData = await completeRes.json();
    if (completeData.ok) {
      pauseDemoAutoResume(window.localStorage);
      window.location.assign('accueil.html');
    } else { message(completeData.error || 'Connexion impossible.'); }
  } catch { message('Connexion au serveur impossible.'); }
});
document.querySelector('#device-resend')?.addEventListener('click', sendDeviceOtp);
document.querySelector('#device-cancel')?.addEventListener('click', () => {
  const panel = document.querySelector('#device-verification-panel');
  const loginForm = document.querySelector('#login-form');
  if (panel) panel.hidden = true;
  if (loginForm) loginForm.hidden = false;
  deviceState = {};
});

// --- Activation de compte (première connexion) ---
let activationState = {};
document.querySelector('#activation-email-form')?.addEventListener('submit', async e => {
  e.preventDefault();
  const email = document.querySelector('#activate-email').value;
  const button = e.currentTarget.querySelector('[type="submit"]');
  button.disabled = true;
  try {
    const res = await fetch('/api/auth/activate/resolve', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email })
    });
    const data = await res.json();
    if (!data.ok) { message(data.error); return; }
    activationState.email = email;
    activationState.employee = data.employee;
    // Envoyer le code OTP.
    const otpRes = await fetch('/api/auth/activate/send-otp', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email })
    });
    const otpData = await otpRes.json();
    if (!otpData.ok) { message(otpData.error); return; }
    activationState.challengeId = otpData.challengeId;
    // Afficher l'étape OTP.
    document.querySelector('#activation-email-form').hidden = true;
    const otpForm = document.querySelector('#activation-otp-form');
    const info = document.querySelector('#activation-employee-info');
    if (info) info.textContent = `Dossier vérifié : ${data.employee.prenom} ${data.employee.nom} — ${data.employee.intitule_poste || ''}. Un code a été envoyé à votre adresse e-mail personnelle.`;
    otpForm.hidden = false;
  } catch { message('Connexion au serveur impossible.'); }
  finally { button.disabled = false; }
});
document.querySelector('#activation-otp-form')?.addEventListener('submit', async e => {
  e.preventDefault();
  const code = document.querySelector('#activate-code').value;
  try {
    const res = await fetch('/api/auth/activate/verify-otp', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ challengeId: activationState.challengeId, code })
    });
    const data = await res.json();
    if (!data.ok) { message(data.error); return; }
    // Afficher l'étape mot de passe.
    document.querySelector('#activation-otp-form').hidden = true;
    document.querySelector('#activation-password-form').hidden = false;
  } catch { message('Connexion au serveur impossible.'); }
});
document.querySelector('#activate-resend')?.addEventListener('click', async () => {
  try {
    const res = await fetch('/api/auth/activate/resend-otp', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ challengeId: activationState.challengeId, email: activationState.email })
    });
    const data = await res.json();
    if (data.ok) { activationState.challengeId = data.challengeId; message('Nouveau code envoyé.'); }
    else message(data.error);
  } catch { message('Connexion au serveur impossible.'); }
});
document.querySelector('#activate-back')?.addEventListener('click', () => {
  document.querySelector('#activation-otp-form').hidden = true;
  document.querySelector('#activation-email-form').hidden = false;
  activationState = {};
});
document.querySelector('#activation-password-form')?.addEventListener('submit', async e => {
  e.preventDefault();
  const password = document.querySelector('#activate-password').value;
  const confirm = document.querySelector('#activate-password-confirm').value;
  if (password !== confirm) { message('Les mots de passe ne correspondent pas.'); return; }
  if (password.length < 8) { message('Le mot de passe doit comporter au moins 8 caractères.'); return; }
  const button = e.currentTarget.querySelector('[type="submit"]');
  button.disabled = true;
  try {
    const res = await fetch('/api/auth/activate/create-account', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ challengeId: activationState.challengeId, password })
    });
    const data = await res.json();
    if (data.ok) {
      message('Compte créé. Vous pouvez maintenant vous connecter.');
      document.querySelector('#activation-password-form').hidden = true;
      document.querySelector('#activation-email-form').hidden = false;
      activationState = {};
      // Replier la section d'activation.
      document.querySelector('details.account-activation')?.removeAttribute('open');
    } else { message(data.error || 'Création du compte impossible.'); }
  } catch { message('Connexion au serveur impossible.'); }
  finally { button.disabled = false; }
});
// Indique si l'authentification Supabase est activée côté serveur. Aucune clé
// n'est exposée : seul l'état et les noms de variables éventuellement manquantes
// sont affichés pour guider la configuration dans Bolt.
(async () => {
  try {
    const res = await fetch('/api/auth/status', { cache: 'no-store' });
    if (!res.ok) return;
    const { supabaseAuth, missing } = await res.json();
    const notice = document.querySelector('#auth-status-notice');
    const submitButton = document.querySelector('#login-form [type="submit"]');
    if (!supabaseAuth) {
      if (notice) {
        notice.textContent = missing?.length
          ? 'Connexion réelle désactivée. Configurez dans Bolt : ' + missing.join(', ') + '.'
          : 'Connexion réelle désactivée. Configuration Supabase incomplète côté serveur.';
        notice.hidden = false;
      }
      if (submitButton) submitButton.disabled = true;
    } else if (notice) {
      notice.hidden = true;
    }
  } catch {}
})();
// La préférence de reprise est volontairement limitée au rôle fictif.
// Une déconnexion explicite désactive l'autoreprise mais conserve le bouton
// « Reprendre » pour éviter de recommencer tout le parcours.
const demoButtons = [...document.querySelectorAll('[data-demo-role]')];
if (demoButtons.length) {
  let storage = null;
  try { storage = window.localStorage; } catch {}
  const remembered = getDemoPreference(storage);
  const resumeButton = document.querySelector('#resume-demo');
  const rememberCheckbox = document.querySelector('#remember-demo');
  const progress = document.querySelector('#demo-loading');
  if (remembered.role && resumeButton) {
    resumeButton.hidden = false;
    resumeButton.textContent = 'Reprendre ma démo : ' + DEMO_LABELS[remembered.role];
  }
  if (rememberCheckbox && remembered.role) rememberCheckbox.checked = remembered.autoResume;
  let busy = false;
  async function openDemo(role, autoResume = Boolean(rememberCheckbox?.checked)) {
    if (busy) return;
    busy = true;
    demoButtons.forEach(button => { button.disabled = true; });
    if (resumeButton) resumeButton.disabled = true;
    if (progress) progress.hidden = false;
    try {
      await enterDemo(role, { fetcher: fetch, storage, autoResume });
      window.location.replace('accueil.html');
    } catch (error) {
      message(error.message || 'La démonstration est indisponible.');
      if (progress) progress.hidden = true;
      demoButtons.forEach(button => { button.disabled = false; });
      if (resumeButton) resumeButton.disabled = false;
      busy = false;
    }
  }
  for (const button of demoButtons) button.addEventListener('click', () => openDemo(button.dataset.demoRole));
  if (resumeButton && remembered.role) resumeButton.addEventListener('click', () => openDemo(remembered.role));

  // Après fermeture de Bolt, la session mémoire est perdue. Le retour sur
  // index.html relance uniquement une session DEMO, jamais un compte RH réel.
  if (remembered.role && remembered.autoResume) {
    (async () => {
      if (progress) progress.hidden = false;
      try {
        const res = await fetch('/api/core/context', { cache: 'no-store' });
        if (res.ok) {
          const context = await res.json();
          if (context.demo) window.location.replace('accueil.html');
          else if (progress) progress.hidden = true;
        } else if (res.status === 401) {
          if (progress) progress.hidden = true;
          await openDemo(remembered.role, true);
        } else if (progress) progress.hidden = true;
      } catch {
        if (progress) progress.hidden = true;
      }
    })();
  }
}
const escape = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
if (document.querySelector('#modules')) {
  try {
    const response = await fetch('/api/core/context', { cache: 'no-store' });
    if (response.status === 401) { window.location.replace('index.html'); throw new Error('Session expirée'); }
    if (!response.ok) throw new Error('Données indisponibles');
    const context = await response.json();
    renderNavigation('home', context.role, context);
    if (context.role === 'RH_ADMIN' || context.role === 'MANAGER') {
      const summary = alertSummary(computeAlerts(context.collaborateurs));
      const banner = document.querySelector('#home-alert-banner');
      if (banner && summary.level) {
        banner.className = 'alert-banner ' + summary.level;
        banner.querySelector('strong').textContent = summary.text;
        banner.hidden = false;
      }
    }
    const connected=context.collaborateurs.find(person=>person.id===context.connectedUserId);
    document.querySelector('#home-greeting').textContent=connected?.prenom?`Bonjour ${connected.prenom}`:'Bonjour';
    const modules = visibleNavigationItems(context.role).filter(item => item.id !== 'home');
    if(context.role==='RH_ADMIN' && !context.proxy && (!context.demo || context.sandboxSource?.isolated))modules.push({id:'settings',label:'Paramétrage',href:'core-rh.html?view=parametrage',icon:'document',tone:'sand',description:'Import et gestion du référentiel'});
    const shortcutKey=`synapse-shortcuts:${context.demo?'demo':'accounts'}:${context.connectedUserId}`;
    let savedOrder=[];
    try{const stored=JSON.parse(localStorage.getItem(shortcutKey)||'[]');if(Array.isArray(stored))savedOrder=stored.filter(id=>typeof id==='string');}catch{}
    const ordered=[...modules].sort((a,b)=>{
      const position=id=>savedOrder.includes(id)?savedOrder.indexOf(id):savedOrder.length+modules.findIndex(m=>m.id===id);
      return position(a.id)-position(b.id);
    });
    let editing=false,draggedId=null;
    const grid=document.querySelector('#modules');
    const edit=document.querySelector('#edit-shortcuts');
    const status=document.querySelector('#shortcuts-status');
    const save=()=>{try{localStorage.setItem(shortcutKey,JSON.stringify(ordered.map(m=>m.id)));status.textContent='Ordre enregistré';}catch{status.textContent='Ordre modifié pour cette session';}};
    function move(id,destination){
      const index=ordered.findIndex(m=>m.id===id);
      if(index<0||destination<0||destination>=ordered.length||index===destination)return;
      const [item]=ordered.splice(index,1);ordered.splice(destination,0,item);save();renderShortcuts();
    }
    function renderShortcuts(){
      grid.classList.toggle('is-editing',editing);
      grid.innerHTML=ordered.map((m,index)=>{
        const body=`<span class="tile-icon ${m.tone}">${icon(m.icon)}</span><div><h3>${escape(navigationLabel(m))}</h3><p>${escape(m.description)}</p>${m.badge?`<span class="badge">${escape(m.badge)}</span>`:''}</div><span class="end-icon">${icon('chevron')}</span>`;
        return `<div class="shortcut-item" data-shortcut="${m.id}" draggable="${editing}"><a href="${m.href}" class="card module" ${editing?'tabindex="-1"':''}>${body}</a>${editing?`<div class="shortcut-order"><button type="button" data-move="-1" ${index===0?'disabled':''} aria-label="Avancer ${escape(navigationLabel(m))}">←</button><span>Déplacer</span><button type="button" data-move="1" ${index===ordered.length-1?'disabled':''} aria-label="Reculer ${escape(navigationLabel(m))}">→</button></div>`:''}</div>`;
      }).join('');
      grid.querySelectorAll('.shortcut-item').forEach(item=>{
        const id=item.dataset.shortcut;
        item.querySelector('a').onclick=event=>{if(editing)event.preventDefault();};
        item.querySelectorAll('[data-move]').forEach(button=>button.onclick=()=>{const direction=button.dataset.move;move(id,ordered.findIndex(m=>m.id===id)+Number(direction));grid.querySelector(`[data-shortcut="${id}"] [data-move="${direction}"]`)?.focus();});
        item.ondragstart=event=>{if(!editing){event.preventDefault();return;}draggedId=id;event.dataTransfer.setData('text/plain',id);event.dataTransfer.effectAllowed='move';};
        item.ondragover=event=>{if(editing&&draggedId){event.preventDefault();event.dataTransfer.dropEffect='move';}};
        item.ondrop=event=>{event.preventDefault();if(editing&&draggedId)move(draggedId,ordered.findIndex(m=>m.id===id));draggedId=null;};
        item.ondragend=()=>{draggedId=null;};
      });
    }
    edit.onclick=()=>{editing=!editing;edit.setAttribute('aria-pressed',String(editing));edit.setAttribute('aria-label',editing?'Terminer la réorganisation':'Réorganiser mes raccourcis');edit.title=editing?'Terminer la réorganisation':'Réorganiser mes raccourcis';status.textContent=editing?'Glissez les encarts ou utilisez les flèches.':'';renderShortcuts();};
    renderShortcuts();
    const teamOverview=document.querySelector('#home-team-overview');
    teamOverview.hidden=context.role==='COLLABORATEUR';
    document.querySelector('#home-team-title').textContent=context.role==='RH_ADMIN'?'Vue RH':'Mon équipe et mon périmètre';
    const data = buildHomeData(context);
    const kpis = [[data.loaded,'Personnes du périmètre','users',''],[data.activeEmployees,'Salariés et formation actifs','users','sand'],[data.activeProviders,'Prestataires actifs','users','sage'],[data.joiners,'Entrées du mois à ce jour','calendar','peach']];
    document.querySelector('#kpis').innerHTML = kpis.map(([n,label,i,color]) => `<article class="card kpi"><span class="tile-icon ${color}">${icon(i)}</span><div><strong>${escape(n)}</strong><p>${label}</p></div></article>`).join('');
    document.querySelector('#employee-rows').innerHTML = data.preview.map(p => `<tr><td><span class="person"><span class="initials">${escape(p.initials)}</span>${escape(p.name)}</span></td><td>${escape(p.job)}</td><td>${escape(p.department)}</td><td><span class="status ${p.status === 'Actif' ? '' : 'pending'}">${icon(p.status === 'Actif' ? 'check' : 'clock')}${escape(p.status)}</span></td></tr>`).join('') || '<tr><td colspan="4">Aucun collaborateur chargé.</td></tr>';
  } catch (error) { document.querySelector('#load-error').hidden = false; console.error(error); }
}
