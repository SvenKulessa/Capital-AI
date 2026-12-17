// A web page never gets a bearer token. A selection crosses only into a trusted extension window.
const api=globalThis.browser||chrome;
const mutateLocal=localMutationQueue(
  async()=> (await api.storage.local.get('personal')).personal ?? structuredClone(PERSONAL_SAMPLE),
  cards=>api.storage.local.set({personal:cards})
);
api.runtime.onMessage.addListener((message,sender,respond)=>{
  if(message?.type!=='vocabulary-local-mutation'||sender.id!==api.runtime.id) return;
  if(!sender.tab && sender.url!==api.runtime.getURL('popup.html') &&
     !sender.url?.startsWith(api.runtime.getURL('popup.html')+'#')) return;
  mutateLocal(message.event).then(cards=>respond({ok:true,cards}),
    error=>respond({ok:false,error:error.message==='conflict'?'conflict':'failed'}));
  return true;
});
api.runtime.onMessage.addListener((message,sender)=>{
  if(sender.id!==api.runtime.id || !sender.tab || message?.type!=='vocabulary-selection' ||
      typeof message.text!=='string' || !message.text.trim() || message.text.length>1200) return;
  const nonce=crypto.randomUUID();
  const slot='selection-'+nonce;
  void api.storage.session.set({[slot]:{text:message.text,until:Date.now()+60000}}).then(()=>
    api.windows.create({url:api.runtime.getURL('popup.html#'+nonce),type:'popup',width:400,height:680})
  ).catch(()=>api.storage.session.remove(slot));
});
