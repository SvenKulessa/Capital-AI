import { card, due, localRevision, LOCAL_COMPLETION_SCHEMA, mutatePersonal, lockedPersonalMutation, PERSONAL_SAMPLE } from './core.mjs';

const origin='https://capital-ai.online';
const accountUrl=origin+'/vocabulary/bubble';
const sample=PERSONAL_SAMPLE;

async function mount(root,{store,selection='',embed=false,popup=false,injected=false}={}) {
  const api=globalThis.browser||globalThis.chrome;
  if(popup && /^#[a-f0-9-]{36}$/.test(location.hash)){
    const slot='selection-'+location.hash.slice(1);
    const saved=(await api.storage.session.get(slot))[slot];
    await api.storage.session.remove(slot);
    if(saved?.until>Date.now())selection=saved.text;
  }
  const el=(tag,parent,label,attrs={})=>{
    const node=document.createElement(tag);
    if(label) node.textContent=label;
    for(const [k,v] of Object.entries(attrs)) node.setAttribute(k,v);
    parent.append(node);return node;
  };
  el('style',root,[
    '*{box-sizing:border-box}main{display:block;color:#f3f8ff;background:#0d1d2d;border:1px solid #294158;border-radius:22px;padding:18px;width:min(100%,420px);margin:0 auto;font:15px/1.45 system-ui;text-align:left;overflow-wrap:anywhere}',
    injected?'main{width:min(360px,92vw);max-height:65vh;overflow:auto}':'',
    'button,input,textarea,select{font:inherit;border:1px solid #466078;background:#112940;color:inherit;padding:10px;border-radius:12px;min-height:44px;margin:4px 4px 4px 0;max-width:100%}',
    'input,textarea{width:100%}button,summary{cursor:pointer}button:hover,button:focus-visible{border-color:#67e8f9}button.primary{background:#67e8f9;color:#08121e;font-weight:700}summary{padding:10px 0}article{border-radius:16px;background:#152f46;padding:16px;margin:12px 0}h2{font-size:26px;margin:8px 0}small,a{color:#67e8f9}b,output{color:#f9bf21}output{display:block}details{border-top:1px solid #2b465e;margin-top:12px}a{display:block;padding:10px 0}p{white-space:pre-line}button:disabled{opacity:.6}'
  ].join(''));
  const box=el('main',root);
  el('small',box,'CAPITAL-AI   /   VOCABULARY');
  const status=el('output',box,'',{'aria-live':'polite'});
  const stage=el('section',box);
  if(!embed&&!popup&&!injected)el('p',box,'Dein erster Stapel ist kostenlos. Pro verbindet deine persönlichen Cloud-Karten für einmalig 1,99 €.');

  const checkout=root.host?.getAttribute('checkout');
  if(!embed&&!popup&&!injected&&checkout)el('a',box,'Pro auf Gumroad kaufen · 1,99 €',{href:checkout,target:'_blank',rel:'noopener noreferrer'});
  const button=(p,name,fn,primary=false)=>{
    const b=el('button',p,name,{type:'button',class:primary?'primary':''});
    b.onclick=async e=>{
      if(!e.isTrusted || busy)return;
      busy=true;b.disabled=true;status.textContent='';
      try{await fn();}catch(err){status.textContent=err.message==='conflict'?'Geändert oder schon vorhanden. Neu laden.':'Aktion fehlgeschlagen. Eingabe, Freigabe und Verbindung prüfen.';}
      finally{busy=false;b.disabled=false;}
    };
    return b;
  };
  const field=(p,name,type='text',limit=180)=>el(type==='area'?'textarea':'input',p,'',
    {'aria-label':name,placeholder:name,maxlength:limit,autocomplete:'off',...(type==='area'?{}:{type})});
  const section=name=>{const d=el('details',box);el('summary',d,name);return d;};
  let busy=false,cloud=false,token='',binding='',deck='Meine Karten',cards=[];
  async function remote(action,body={}) {
    const response=await fetch(origin+'/api/vocabulary/v1/'+action,{method:'POST',
      headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:binding?{'X-Vocabulary-Account':binding}:{})},
      body:JSON.stringify(body),credentials:popup?'omit':'same-origin',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(20000)});
    if(!response.ok) throw Error(response.status===409?'conflict':'failed');
    if(!popup) binding=response.headers.get('X-Vocabulary-Account')||binding;
    return response.json();
  }
  const load=async()=>{
    if(embed)return structuredClone(sample);
    const data=store?(await store.get('personal')).personal:JSON.parse(localStorage.getItem('cai.personal.v1'));
    return data||structuredClone(sample);
  };
  async function localMutation(event) {
    if(embed){ cards=mutatePersonal(cards,event).cards; return; }
    if(store){
      const response=await api.runtime.sendMessage({type:'vocabulary-local-mutation',event});
      if(!response?.ok||!Array.isArray(response.cards)) throw Error(response?.error==='conflict'?'conflict':'failed');
      cards=response.cards;
      return;
    }
    cards=await lockedPersonalMutation(navigator.locks,load,
      next=>localStorage.setItem('cai.personal.v1',JSON.stringify(next)),event);
  }
  async function sync() {
    const next=[];let after;
    do{
      const data=await remote('list',{after});
      next.push(...data.cards);after=data.after;
    }while(after);
    cards=next;cloud=true;
    deck=cards.some(c=>c.deck===deck)?deck:cards[0]?.deck||'Meine Karten';
    draw();
  }
  async function add(front,back,target=deck) {
    const input=card({front,back,deck:target});
    if(cloud){
      const result=await remote('add',input);
      cards=[result.card,...cards.filter(c=>c.id!==result.card.id)];
    }else{
      await localMutation({type:'add',...input,id:crypto.randomUUID()});
    }
    deck=input.deck;draw();status.textContent='Gespeichert · '+input.front;
  }
  function draw(){
    stage.replaceChildren();
    const choices=[...new Set([deck,...cards.map(c=>c.deck)])];
    const select=el('select',stage,'',{'aria-label':'Deck'});
    choices.forEach(d=>el('option',select,d,{value:d}));
    select.onchange=()=>{deck=select.value;draw();};
    const queue=due(cards,deck), item=queue[0];
    el('small',stage,(embed?'Demo':cloud?'Cloud':'Lokal')+' · '+queue.length+' fällig');
    const page=el('article',stage);
    if(!item){
      el('h2',page,'Für jetzt geschafft.');
      const time=Math.min(...cards.filter(c=>c.deck===deck).map(c=>c.nextReviewAt));
      el('p',page,Number.isFinite(time)?'Weiter am '+new Date(time).toLocaleString('de-DE'):'Lege deine erste Karte an.');
      return;
    }
    el('b',page,'FACH '+item.box+' / 5');
    el('h2',page,item.front);
    const progress=el('div',page,'',{'aria-hidden':'true'});
    progress.style.cssText='display:flex;gap:5px;margin:6px 0 16px';
    for(let i=1;i<=5;i++){
      const segment=el('span',progress);
      segment.style.cssText='height:4px;flex:1;border-radius:4px;background:'+(i<=item.box?'#f9bf21':'#365269');
    }
    const reveal=button(page,'Antwort zeigen',()=>{
      reveal.remove();el('p',page,item.back);
      const completionId=crypto.randomUUID();
      let pendingEvent;
      for(const correct of [false,true])button(page,correct?'Gewusst':'Nochmal',async()=>{
        if(cloud){
          const data=await remote('review',{id:item.id,rev:item.rev,correct});
          cards=cards.map(c=>c.id===item.id?data.card:c);
        }else{
          pendingEvent??={type:'review',schema:LOCAL_COMPLETION_SCHEMA,completionId,cardId:item.id,
            expectedRevision:localRevision(item),correct,answeredAt:Date.now()};
          if(pendingEvent.correct!==correct) throw Error('conflict');
          await localMutation(pendingEvent);
        }
        draw();
      },correct);
    },true);
  }
  cards=await load();draw();
  if(!embed && !injected){
    const reset=()=>{if(cloud||binding) location.reload();};
    window.addEventListener('pageshow',e=>{if(e.persisted)reset();});
  }
  if(popup){
    button(box,'Bubble im Tab umschalten',async()=>{
      const [tab]=await api.tabs.query({currentWindow:true,active:true});
      await api.scripting.executeScript({target:{tabId:tab.id},files:['bubble.js']});
    });
  }
  if(!embed){
    const edit=section('Eigene Karte anlegen');
    const front=field(edit,'Begriff'),back=field(edit,'Erklärung','area',1600);
    const target=field(edit,'Deckname (Pro, optional)','text',60);
    button(edit,'In Fach 1 speichern',async()=>{
      await add(front.value,back.value,cloud&&target.value.trim()?target.value:deck);
      front.value=back.value=target.value='';
    });
    if(injected){
      front.value=selection.slice(0,180);
      if(selection)edit.open=true;
      if(selection)button(box,'EN → DE im sicheren Fenster',()=>api.runtime.sendMessage({type:'vocabulary-selection',text:selection}),true);
    }else{
      const settings=section(popup?'Pro · Gerät verbinden':'Pro · Konto & Schlüssel');
      if(popup){
        const device=field(settings,'Geräteschlüssel','password');
        el('p',settings,'Nur für dieses Popup. Auswahl und Karten gehen bei Nutzung an CAPITAL-AI. Die KI erhält nur bestätigte Texte.');
        button(settings,'Cloud laden',async()=>{
          if(globalThis.browser && !await api.permissions.request({data_collection:['authenticationInfo','websiteContent','personalCommunications']}))throw Error();
          const previous=token;
          token=device.value.trim();device.value='';
          try{await sync();}catch(e){token=previous;throw e;}
        });
      }else{
        el('p',settings,'Mit bestätigter Kaufadresse anmelden. Pro gilt nur für persönliche Karten.');
        for(const [name,action,key] of [['Gumroad-Lizenz','activate','license'],['OpenAI-Schlüssel im Vault hinterlegen','connect','key']]){
          const secret=field(settings,name,'password',250);
          button(settings,name,async()=>{
            const value=secret.value.trim();secret.value='';
            await remote(action,{[key]:value});status.textContent='Bestätigt';
          });
        }
        const output=field(settings,'Einmalige Schlüsselanzeige');output.readOnly=true;
        for(const scope of ['device','gpt'])button(settings,scope==='device'?'Gerät koppeln':'Privaten GPT koppeln',async()=>{
          output.value=(await remote('issue',{scope})).token;
        });
        button(settings,'Zugänge widerrufen',async()=>{await remote('revoke');output.value='';status.textContent='Widerrufen';});
        button(settings,'KI-Schlüssel löschen',async()=>{await remote('forget');status.textContent='Entfernt';});
        button(settings,'Cloud laden',sync,true);
      }
      button(settings,'Zurück zu lokal',async()=>{cloud=false;token='';binding='';deck='Meine Karten';cards=await load();draw();});
      const ai=section('EN → DE · Interpreter');
      const text=field(ai,'Englischer Text','area',1200);
      if(selection){text.value=selection;ai.open=true;settings.open=true;}
      if(popup) button(ai,'Auswahl aus Tab',async()=>{
        const [tab]=await api.tabs.query({currentWindow:true,active:true});
        const [part]=await api.scripting.executeScript({target:{tabId:tab.id},func:()=>String(getSelection()).trim().slice(0,1200)});
        text.value=part.result||'';
      });
      el('p',ai,'Nur mit Pro. Keine sensiblen Texte senden. OpenAI kann deinen Schlüssel belasten. KI-Antworten prüfen.');
      const answer=el('div',ai);
      if(!popup) {
        const bubble=root.host?.shadowRoot?.querySelector('button');
        root.host?.addEventListener('copy',event=>{
          if(!event.isTrusted||event.composedPath().some(x=>['INPUT','TEXTAREA'].includes(x.tagName)))return;
          const part=String(getSelection()).trim().slice(0,1200);
          if(!part)return;
          text.value=part;ai.open=true;
          if(bubble&&!matchMedia('(prefers-reduced-motion: reduce)').matches)
            bubble.animate([{opacity:1},{opacity:.5},{opacity:1}],{duration:500,iterations:2});
        });
      }
      button(ai,'An OpenAI senden und erklären',async()=>{
        if(!cloud){status.textContent='Zuerst Cloud laden.';return;}
        answer.replaceChildren();
        const data=await remote('interpret',{text:text.value,consent:true});
        el('p',answer,data.simple_de);
        const terms=data.terms.length?data.terms:[{term:data.flashcard_front,explanation:data.flashcard_back}];
        for(const entry of terms){
          el('b',answer,entry.term);el('p',answer,entry.explanation);
          button(answer,'+ In Fach 1 speichern',()=>add(entry.term,entry.explanation+'\n'+data.simple_de),true);
        }
      });
    }
  }
  if(embed){
    let partner;
    button(box,'Fälligkeit aus der Cloud abrufen',()=>{
      partner=window.open(accountUrl+'#notion-sync','_blank');
      status.textContent=partner?'Im Trainer bestätigen.':'Bitte Trainer separat öffnen.';
    });
    window.addEventListener('message',e=>{
      if(!partner || e.source!==partner || e.origin!==origin || e.data?.type!=='vocabulary-count' ||
        !Number.isSafeInteger(e.data.count)||e.data.count<0)return;
      status.textContent='Cloud · '+e.data.count+' fällig · '+new Date().toLocaleTimeString('de-DE');
      partner=null;
    });
  }else if(!popup&&!injected&&location.hash==='#notion-sync'&&window.opener){
    button(box,'Nur Anzahl fälliger Karten an die Notion-Vorschau senden',async()=>{
      await sync();
      window.opener.postMessage({type:'vocabulary-count',count:cards.filter(c=>c.nextReviewAt<=Date.now()).length},origin);
      status.textContent='Anzahl gesendet. Zur Vorschau zurückkehren.';
    });
  }
  if(embed||popup||injected)el('a',box,embed?'Mit eigenen Karten üben':'Vocabulary im Browser öffnen',{href:accountUrl,target:'_blank',rel:'noopener noreferrer'});
}

if(typeof customElements!=='undefined')customElements.define('cai-trainer',class extends HTMLElement{
  connectedCallback(){
    if(this.shadowRoot)return;
    const root=this.attachShadow({mode:'open'});
    const popup=this.hasAttribute('popup'),embed=this.hasAttribute('embed');
    const panel=document.createElement('div');
    root.append(panel);
    if(!popup){
      panel.style.cssText='padding:16px 8px 84px';
      const dot=document.createElement('button');
      dot.textContent='Aa';dot.title='Trainer ein- oder ausblenden';
      dot.style.cssText='position:fixed;right:12px;bottom:12px;background:#67e8f9;color:#08121e;border:0;border-radius:50%;width:52px;height:52px;font:bold 20px system-ui';
      dot.onclick=()=>{panel.hidden=!panel.hidden;};
      root.append(dot);
    }
    mount(panel,{embed,popup,store:popup?(globalThis.browser||chrome).storage.local:null}).catch(()=>{panel.textContent='Lokaler Speicher nicht verfügbar.';});
  }
});
