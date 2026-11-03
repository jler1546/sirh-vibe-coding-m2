const paths = {
  home:'<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
  user:'<circle cx="12" cy="7" r="4"/><path d="M4 22v-3a8 8 0 0 1 16 0v3"/>',
  users:'<circle cx="9" cy="7" r="3"/><path d="M2 21v-3a7 7 0 0 1 14 0v3M16 4a3 3 0 0 1 0 6M19 13a6 6 0 0 1 3 5v3"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 2v6m10-6v6M3 11h18"/>',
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
document.querySelector('#demo-login')?.addEventListener('submit', e => {
  e.preventDefault();
  // Aucune lecture, sauvegarde ou transmission des identifiants.
  e.currentTarget.reset(); window.location.href = 'accueil.html';
});
const escape = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
if (document.querySelector('#modules')) {
  try {
    const response = await fetch('data/demo.json');
    if (!response.ok) throw new Error('Données indisponibles');
    const data = await response.json();
    const kpis = [[data.kpis.activeHeadcount,'Effectif actif','users',''],[data.kpis.monthlyJoiners,'Entrées du mois','calendar','sand'],[data.kpis.incompleteFiles,'Dossiers incomplets','document','peach']];
    document.querySelector('#kpis').innerHTML = kpis.map(([n,label,i,color]) => `<article class="card kpi"><span class="tile-icon ${color}">${icon(i)}</span><div><strong>${escape(n)}</strong><p>${label}</p></div></article>`).join('');
    document.querySelector('#employee-rows').innerHTML = data.employeesPreview.map(p => `<tr><td><span class="person"><span class="initials">${escape(p.id)}</span>${escape(p.name)}</span></td><td>${escape(p.job)}</td><td>${escape(p.department)}</td><td><span class="status ${p.status === 'Actif' ? '' : 'pending'}">${icon(p.status === 'Actif' ? 'check' : 'clock')}${escape(p.status)}</span></td></tr>`).join('');
    document.querySelector('#priorities').innerHTML = data.priorities.map(p => `<button class="priority" data-demo="Le traitement de ces dossiers sera disponible après connexion aux données RH.">${icon('document')}<span><strong>${escape(p.count)}</strong> ${escape(p.label)}</span>${icon('chevron')}</button>`).join('');
    document.querySelector('#modules').innerHTML = data.modules.map(m => {
      const planned = m.state === 'planned';
      const color = m.id === 'home' ? 'sand' : ['profile','employees','adp'].includes(m.id) ? 'sage' : 'peach';
      const body = `<span class="tile-icon ${color}">${icon(m.icon)}</span><div><h3>${escape(m.label)}</h3><p>${escape(m.description)}</p>${m.badge ? `<span class="badge">${escape(m.badge)}</span>` : ''}</div><span class="end-icon">${icon(planned ? 'lock' : 'chevron')}</span>`;
      if (m.id === 'home') return `<a href="accueil.html" class="card module">${body}</a>`;
      if (m.id === 'employees') return `<a href="#collaborateurs" class="card module">${body}</a>`;
      if (m.id === 'adp') return `<a href="core-rh.html" class="card module">${body}</a>`;
      if (m.id === 'profile') return `<a href="mon-espace.html" class="card module">${body}</a>`;
      return `<button type="button" class="card module ${planned ? 'planned' : ''}" ${planned ? 'disabled' : `data-demo="${m.id === 'gta' ? 'Temps et activités est un socle obligatoire. Ses fonctions restent à développer.' : 'Le tableau de bord personnel reste à développer dans la prochaine étape.'}"`}>${body}</button>`;
    }).join('');
    document.querySelector('#navigation').innerHTML = data.modules.map(m => {
      const body = `${icon(m.icon)}<span>${escape(m.label)}</span>`;
      if (['home','profile','employees','adp'].includes(m.id)) return `<a href="${m.id === 'home' ? 'accueil.html' : m.id === 'adp' ? 'core-rh.html' : m.id === 'profile' ? 'mon-espace.html' : '#collaborateurs'}" class="nav-item ${m.id === 'home' ? 'active' : ''}" ${m.id === 'home' ? 'aria-current="page"' : ''}>${body}</a>`;
      return `<button class="nav-item" data-demo="${m.state === 'planned' ? 'Module à venir · Étape 2.' : 'Ce module est présenté à titre de démonstration.'}">${body}</button>`;
    }).join('');
  } catch (error) { document.querySelector('#load-error').hidden = false; console.error(error); }
}
