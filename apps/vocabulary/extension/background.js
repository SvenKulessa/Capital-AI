// A web page never gets a bearer token. A selection crosses only into a trusted extension window.
const api=globalThis.browser||chrome;
api.runtime.onMessage.addListener((message,sender)=>{
  if(sender.id!==api.runtime.id || !sender.tab || message?.type!=='vocabulary-selection' ||
      typeof message.text!=='string' || !message.text.trim() || message.text.length>1200) return;
  const nonce=crypto.randomUUID();
  const slot='selection-'+nonce;
  void api.storage.session.set({[slot]:{text:message.text,until:Date.now()+60000}}).then(()=>
    api.windows.create({url:api.runtime.getURL('popup.html#'+nonce),type:'popup',width:400,height:680})
  ).catch(()=>api.storage.session.remove(slot));
});
