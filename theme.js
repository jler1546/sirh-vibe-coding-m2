// Conserver la préférence avant le rendu ; le réglage est dans le menu du compte.
(() => {
  let theme='light';
  try{theme=localStorage.getItem('synapse-theme')==='dark'?'dark':'light';}catch{}
  document.documentElement.dataset.theme=theme;
  // Appliquer aussi la largeur du menu avant le premier affichage de la page.
  let folded=false;
  try{folded=localStorage.getItem('synapse-sidebar-collapsed')==='true';}catch{}
  document.documentElement.dataset.sidebarCollapsed=String(folded);
  document.addEventListener('DOMContentLoaded',()=>{
    const button=document.querySelector('.login-theme-icon');
    if(!button)return;
    const update=()=>{
      const dark=document.documentElement.dataset.theme==='dark';
      const label=dark?'Activer le mode clair':'Activer le mode sombre';
      button.setAttribute('aria-label',label);button.title=label;button.setAttribute('aria-pressed',String(dark));
      button.innerHTML=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">${dark?'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>':'<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79Z"/>'}</svg>`;
    };
    button.onclick=()=>{
      document.documentElement.dataset.theme=document.documentElement.dataset.theme==='dark'?'light':'dark';
      try{localStorage.setItem('synapse-theme',document.documentElement.dataset.theme);}catch{}
      window.dispatchEvent(new Event('synapse-theme-change'));
    };
    window.addEventListener('synapse-theme-change',update);update();
  });
  window.addEventListener('storage',event=>{
    if(event.key!=='synapse-theme')return;
    document.documentElement.dataset.theme=event.newValue==='dark'?'dark':'light';
    window.dispatchEvent(new Event('synapse-theme-change'));
  });
})();
