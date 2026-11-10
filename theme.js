// Conserver la préférence avant le rendu ; le réglage est dans le menu du compte.
(() => {
  let theme='light';
  try{theme=localStorage.getItem('synapse-theme')==='dark'?'dark':'light';}catch{}
  document.documentElement.dataset.theme=theme;
  window.addEventListener('storage',event=>{
    if(event.key!=='synapse-theme')return;
    document.documentElement.dataset.theme=event.newValue==='dark'?'dark':'light';
    window.dispatchEvent(new Event('synapse-theme-change'));
  });
})();
