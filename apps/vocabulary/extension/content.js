(() => {
  const id='capital-vocabulary-companion';
  const existing=document.getElementById(id);
  if(existing){if(existing.dataset.cai==='trainer') existing.remove();return;}
  const host=document.createElement('div');
  host.id=id;
  host.dataset.cai='trainer';
  host.style.cssText='all:initial!important;position:fixed!important;right:8px!important;bottom:12vh!important;z-index:2147483647!important';
  const root=host.attachShadow({mode:'closed'});
  const dot=document.createElement('button'), panel=document.createElement('div');
  dot.textContent='Aa';
  dot.title='Vocabulary öffnen';
  dot.style.cssText='float:right;width:54px;height:54px;border:2px solid #67e8f9;border-radius:50%;font:bold 20px system-ui;background:#08121e;color:#f9bf21;cursor:pointer';
  root.append(panel,dot);
  document.documentElement.append(host);
  const api=globalThis.browser||chrome;
  let pending='',expiry;
  document.addEventListener('copy', e=>{
    if(!host.isConnected || !e.isTrusted || e.target.closest?.('input,textarea,[contenteditable]')) return;
    pending=String(getSelection()).trim().slice(0,1200);
    clearTimeout(expiry);
    if(pending){
      expiry=setTimeout(()=>{pending='';dot.textContent='Aa';},60000);
      dot.textContent='EN';
      if(!matchMedia('(prefers-reduced-motion: reduce)').matches)
        dot.animate([{transform:'scale(1)'},{transform:'scale(1.1)'},{transform:'scale(1)'}],{duration:500,iterations:2});
    }
  },{signal:cleanup(host)});
  function cleanup(element) {
    const controller=new AbortController();
    const observer=new MutationObserver(()=>{
      if(!element.isConnected){controller.abort();observer.disconnect();}
    });
    observer.observe(document.documentElement,{childList:true});
    return controller.signal;
  }
  dot.onclick=async e=>{
    if(!e.isTrusted) return;
    if(panel.childElementCount){panel.replaceChildren();return;}
    const store=api.storage.local;
    await mount(panel,{store,selection:pending||String(getSelection()).trim().slice(0,1200),injected:true});
    pending='';dot.textContent='Aa';
  };
})();
