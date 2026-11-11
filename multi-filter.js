// Liste à cases à cocher ; le select multiple conserve les valeurs et les événements.
export function mountMultiFilter(select,{required=false,allValue=''}={}){
  select._multiFilter?.destroy();
  const controller=new AbortController(),signal=controller.signal;
  const options=[...select.options];
  if(!required&&!options.some(option=>option.selected)){const all=options.find(option=>option.value===allValue);if(all)all.selected=true;}
  const label=document.getElementById(select.getAttribute('aria-labelledby'));
  const button=document.createElement('button');button.type='button';button.className='multi-filter-button';
  button.setAttribute('aria-haspopup','dialog');button.setAttribute('aria-expanded','false');
  button.innerHTML='<span class="multi-filter-caption"></span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
  const panel=document.createElement('div');panel.id=select.id+'-choices';panel.className='multi-filter-options';panel.setAttribute('popover','auto');panel.setAttribute('role','dialog');panel.setAttribute('aria-labelledby',label.id);
  button.setAttribute('aria-controls',panel.id);
  const inputs=options.map(option=>{
    const row=document.createElement('label'),input=document.createElement('input'),text=document.createElement('span');
    input.type='checkbox';input.value=option.value;text.textContent=option.textContent;row.append(input,text);panel.append(row);
    input.addEventListener('change',()=>{
      if(input.checked&&input.value===allValue){for(const other of options)other.selected=other===option;}
      else{
        option.selected=input.checked;
        if(input.checked){const all=options.find(o=>o.value===allValue);if(all)all.selected=false;}
      }
      if(!options.some(o=>o.selected)){
        const fallback=required?option:options.find(o=>o.value===allValue);
        if(fallback)fallback.selected=true;
      }
      select.dispatchEvent(new Event('change',{bubbles:true}));
    },{signal});
    return input;
  });
  select.hidden=true;select.after(button,panel);
  const refresh=()=>{
    options.forEach((option,index)=>inputs[index].checked=option.selected);
    const selected=options.filter(o=>o.selected),text=(selected.length?selected:[options[0]]).map(o=>o.textContent).join(', ');
    button.querySelector('span').textContent=text;button.title=text;button.disabled=select.disabled;
    button.setAttribute('aria-label',(label?.textContent||'')+' : '+text);
  };
  const position=()=>{
    if(!panel.matches(':popover-open'))return;
    const anchor=button.getBoundingClientRect(),scale=anchor.width/button.offsetWidth||1;
    panel.style.width=Math.min(Math.max(anchor.width,220),innerWidth-24)/scale+'px';
    panel.style.maxHeight=Math.min(300,innerHeight-32)/scale+'px';
    const bounds=panel.getBoundingClientRect();
    panel.style.left=Math.max(12,Math.min(anchor.left,innerWidth-bounds.width-12))/scale+'px';
    const below=innerHeight-anchor.bottom-12,above=anchor.top-12;
    panel.style.maxHeight=Math.min(300,Math.max(below,above))/scale+'px';
    const height=panel.getBoundingClientRect().height;
    panel.style.top=(below>=height||below>=above?anchor.bottom+6:Math.max(12,anchor.top-height-6))/scale+'px';
  };
  button.addEventListener('click',()=>{if(panel.matches(':popover-open'))panel.hidePopover();else{panel.showPopover({source:button});position();}},{signal});
  panel.addEventListener('toggle',()=>button.setAttribute('aria-expanded',String(panel.matches(':popover-open'))),{signal});
  select.addEventListener('change',refresh,{signal});
  window.addEventListener('resize',position,{signal});document.addEventListener('scroll',position,{capture:true,signal});
  const api={refresh,destroy(){controller.abort();panel.remove();button.remove();select.hidden=false;}};
  select._multiFilter=api;refresh();return api;
}
