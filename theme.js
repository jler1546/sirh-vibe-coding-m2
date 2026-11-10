// Appliquer le choix avant le rendu pour éviter un flash clair entre les pages.
(() => {
  let theme='light';
  try { theme=localStorage.getItem('synapse-theme')==='dark'?'dark':'light'; } catch {}
  document.documentElement.dataset.theme=theme;
  document.addEventListener('DOMContentLoaded',()=>{
    const button=document.createElement('button');
    button.type='button';button.className='theme-toggle';
    const update=()=>{
      const dark=document.documentElement.dataset.theme==='dark';
      button.setAttribute('aria-pressed',String(dark));
      button.setAttribute('aria-label',dark?'Activer le mode clair':'Activer le mode sombre');
      button.title=dark?'Mode clair':'Mode sombre';
      button.innerHTML=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">${dark?'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>':'<path d="M20 14a8 8 0 0 1-10-10 8 8 0 1 0 10 10Z"/>'}</svg><span>${dark?'Mode clair':'Mode sombre'}</span>`;
    };
    button.onclick=()=>{document.documentElement.dataset.theme=document.documentElement.dataset.theme==='dark'?'light':'dark';try{localStorage.setItem('synapse-theme',document.documentElement.dataset.theme);}catch{}update();window.dispatchEvent(new Event('synapse-theme-change'));};
    window.addEventListener('storage',event=>{if(event.key==='synapse-theme'){document.documentElement.dataset.theme=event.newValue==='dark'?'dark':'light';update();}});
    window.addEventListener('synapse-theme-change',update);
    update();
    const sidebar=document.querySelector('.sidebar');
    if(sidebar)sidebar.append(button);else{button.classList.add('theme-toggle-floating');document.body.append(button);}
  });
})();
