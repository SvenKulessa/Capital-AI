import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createHash} from 'node:crypto';
import {buildPrivateWorkbench,createPrivateWorkbenchHandler} from '../../packages/eif-product/cai-act-private-workbench.mjs';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const profile = await mkdtemp(join(tmpdir(), 'cai-act-workbench-'));
const failures = [], evidence = [];
let browser, socket, sequence = 0;
const pending = new Map(), runtimeErrors = [];
const send = (method, params = {}) => new Promise((resolve, reject) => {
  const id = ++sequence;
  const timeout = setTimeout(() => { pending.delete(id); reject(Error('CDP_TIMEOUT_' + method)); }, 15000);
  pending.set(id, { resolve, reject, timeout });
  socket.send(JSON.stringify({ id, method, params }));
});
const evaluate = async expression => {
  const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) throw Error('CDP_EVALUATION_FAILED');
  return result.result?.value;
};

async function checkPersistence(width) {
  const start=await evaluate(String.raw`(async()=>{
    const q=id=>document.getElementById(id), key='cai-act.private.draft.v1.2';
    const phrase='Ephemeral QA phrase';
    const off=localStorage.getItem(key)===null;
    q('sample-change').click();
    const block=q('report-text').textContent.includes('BLOCKIERT · 2 von 4') &&
      q('report-text').textContent.includes('TEST-17');
    q('device-panel').open=q('device-new').open=q('report-panel').open=true;
    q('device-slot').value='2';
    const fit=document.documentElement.scrollWidth<=document.documentElement.clientWidth;
    const touch=[...q('project').querySelectorAll('button,select,input,summary')]
      .filter(el=>el.getClientRects().length).every(el=>el.getBoundingClientRect().height>=44);
    q('device-pass').value=phrase;
    q('device-repeat').value=phrase+'!';
    await q('device-create').onclick();
    const mismatch=!q('device-pass').value && !q('device-repeat').value && !localStorage.getItem(key);
    q('device-pass').value=q('device-repeat').value=phrase;
    await q('device-create').onclick();
    const initial=localStorage.getItem(key);
    const encrypted=!!initial && initial.startsWith('CAI-ACT-D1.') &&
      !initial.includes(phrase) && !initial.includes('TEST-17') && q('project-demo').disabled;
    q('process-back').click();
    const field=q('process-form').elements.reference;
    field.value='Testbericht noch offen';
    field.dispatchEvent(new Event('input',{bubbles:true}));
    for(let i=0;i<80 && q('device-state').dataset.kind!=='saved';i++)
      await new Promise(resolve=>setTimeout(resolve,50));
    const updated=localStorage.getItem(key);
    const automatic=!!updated && updated!==initial && !updated.includes(field.value) &&
      q('device-state').dataset.kind==='saved';
    return {off,block,fit,touch,mismatch,encrypted,automatic};
  })()`);
  for(const [name,value] of Object.entries(start)) assert.equal(value,true,'persistent '+name+' '+width);
  await send('Page.navigate',{url:'about:blank'});
  await send('Page.navigate',{url});
  let fresh=false;
  for(let i=0;i<100;i++){
    try {
      fresh=await evaluate("document.readyState==='complete' && document.getElementById('device-setup')?.hidden===false && !!document.querySelector('#skill-options input')");
      if(fresh) break;
    } catch { /* document is changing */ }
    await pause(100);
  }
  assert.ok(fresh,'new persistence context '+width);
  const end=await evaluate(String.raw`(async()=>{
    const q=id=>document.getElementById(id), key='cai-act.private.draft.v1.2';
    const phrase='Ephemeral QA phrase';
    const locked=!q('pf').elements.goal.value && !q('report-text').textContent && !q('device-pass').value;
    q('device-slot').value='2';
    q('device-pass').value=phrase+'!';
    await q('device-resume').onclick();
    const denied=!q('pf').elements.goal.value && !q('device-pass').value && q('device-state').dataset.kind==='warn';
    q('device-pass').value=phrase;
    await q('device-resume').onclick();
    const restored=q('process-form').elements.reference.value==='Testbericht noch offen' &&
      !q('report-text').textContent.includes('Testbericht noch offen') && q('project-count').textContent==='2 / 4';
    await q('device-close').onclick();
    const closed=!q('pf').elements.goal.value && !q('report-text').textContent && !!localStorage.getItem(key);
    q('sample-team').click();
    const complete=q('report-text').textContent.includes('4 von 4') && q('report-text').textContent.includes('Keine Freigabe');
    q('device-pass').value=phrase;
    await q('device-resume').onclick();
    const guarded=!q('project-confirm').hidden && q('report-text').textContent.includes('4 von 4');
    q('project-yes').click();
    q('device-remove').click();q('device-cancel').click();
    const cancelled=!!localStorage.getItem(key) && q('device-confirm').hidden;
    q('device-remove').click();await q('device-delete').onclick();
    const removed=localStorage.getItem(key)===null && !q('device-setup').hidden &&
      q('process-form').elements.reference.value==='Testbericht noch offen';
    return {locked,denied,restored,closed,complete,guarded,cancelled,removed};
  })()`);
  for(const [name,value] of Object.entries(end)) assert.equal(value,true,'device '+name+' '+width);
  console.log(JSON.stringify({width,persistentQA:{...start,...end},scope:'LOCAL_CHROMIUM_NOT_HOST'}));
}

async function checkPresets(width) {
  const before=await evaluate(String.raw`(()=>{
    const q=id=>document.getElementById(id),pf=q('pf');
    document.querySelector('#action-entry button').click();
    q('chat-auto').checked=false;
    q('chat-auto').dispatchEvent(new Event('change'));
    pf.elements.goal.value='Eigene QA-Aufgabe';
    pf.elements.context.value='Kontext bleibt erhalten';
    pf.elements.goal.dispatchEvent(new Event('input',{bubbles:true}));
    pf.requestSubmit();
    q('preset-card').open=true;
    q('preset-picker').value='evidence-first';
    q('preset-picker').dispatchEvent(new Event('change'));
    const control=q('preset-apply');
    control.click(); // Synthetic clicks must not apply a preset.
    control.focus();
    return {visible:document.activeElement===control,ready:!control.disabled,
      unchanged:q('skill-mode').value!=='review'&&!!q('draft').textContent};
  })()`);
  for(const [key,value] of Object.entries(before))assert.equal(value,true,'preset '+key+' '+width);
  const point=await evaluate("(()=>{const r=document.getElementById('preset-apply').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()");
  await send('Input.dispatchMouseEvent',{...point,type:'mousePressed',button:'left',clickCount:1});
  await send('Input.dispatchMouseEvent',{...point,type:'mouseReleased',button:'left',clickCount:1});
  const after=await evaluate(String.raw`(()=>{
    const q=id=>document.getElementById(id),pf=q('pf');
    const invalidated=!q('draft').textContent&&draftPrompt===null;
    const userText=pf.elements.goal.value==='Eigene QA-Aufgabe'&&pf.elements.context.value==='Kontext bleibt erhalten';
    const applied=q('skill-mode').value==='review'&&q('skill-primary').value==='evidence'&&q('skill-picks').textContent.includes('Quality');
    const domains=q('domain-summary').textContent.startsWith('2 Domänen');
    const unsent=q('preset-preview').textContent.includes('nichts gesendet');
    return {invalidated,userText,applied,domains,unsent,debug:q('preset-preview').textContent};
  })()`);
  for(const [key,value] of Object.entries(after))if(key!=='debug')assert.equal(value,true,'preset '+key+' '+width+' '+JSON.stringify(after));
  console.log(JSON.stringify({width,presetQA:{...before,...after},scope:'LOCAL_CHROMIUM_NOT_HOST'}));
}

async function checkK01(width) {
  const checks=await evaluate(String.raw`(()=>{
    const q=id=>document.getElementById('k01'+id);
    const panel=q(''), input=q('-input'), state=q('-state'), prompt=q('-prompt');
    panel.open=true;
    q('-example').click();
    const sample=state.textContent.includes('HTTP 200 · NOT_APPLICABLE') &&
      prompt.value.includes('MARKET') && !prompt.value.includes('sha256:') && !q('-next').hidden;
    const parse=text=>new DOMParser().parseFromString(text,'application/xml').documentElement;
    const brief=parse(prompt.value);
    const initial=brief.tagName==='task_brief'&&brief.getAttribute('version')==='1'&&
      brief.children.length===10&&brief.querySelector('goal').textContent.includes('HTTP 200')&&
      state.textContent.includes('keinen Score')&&!q('-custom').open&&q('-follow').disabled;
    const note=q('-note');
    note.value='Warum <kein> Score & wie weiter?';note.dispatchEvent(new Event('input'));
    q('-follow').click();
    const follow=parse(prompt.value);
    const linked=follow.tagName==='followup'&&follow.getAttribute('ref')==='K01-200-NOT_APPLICABLE'&&
      follow.children.length===5&&follow.querySelector('new_input').textContent===note.value&&
      prompt.selectionEnd===prompt.value.length;
    q('-custom').open=true;
    const touch=[...panel.querySelectorAll('button,select,summary')].every(e=>e.getBoundingClientRect().height>=44);
    const fits=document.documentElement.scrollWidth<=document.documentElement.clientWidth;
    q('-http').value='422';q('-http').dispatchEvent(new Event('change'));
    const stale=!prompt.value && !note.value && !state.textContent && q('-next').hidden;
    q('-check').click();
    const mismatch=state.textContent.includes('Widerspruch') && !prompt.value;
    input.value='invalid';input.dispatchEvent(new Event('input'));q('-check').click();
    const invalid=state.textContent.includes('Ungültig') && !prompt.value;
    q('-clear').click();
    const empty=!input.value && !state.textContent && !q('-http').value && document.activeElement===input;
    panel.open=false;
    return {sample,initial,linked,touch,fits,stale,mismatch,invalid,empty};
  })()`);
  for(const [key,value] of Object.entries(checks))assert.equal(value,true,'K01 '+key+' '+width);
  console.log(JSON.stringify({width,k01:checks,scope:'LOCAL_CHROMIUM_NOT_HOST'}));
}

async function checkGuidedOnboarding(width) {
  const checks=await evaluate(String.raw`(()=>{
    const q=id=>document.getElementById(id), a=q('guide-audience'), b=q('guide-next');
    const off=q('chat-auto'), output=q('guide-copy');
    const tab=id=>document.querySelector('[data-guide='+id+']');
    const choose=index=>{a.selectedIndex=index;a.dispatchEvent(new Event('change'));};
    const startsOnNow=tab('now').getAttribute('aria-pressed')==='true' && q('guide-flow').hidden;
    b.click();
    const question=document.activeElement===a && q('guide-state').textContent.includes('Zielgruppe');
    choose(1);
    const offWaits=b.textContent==='Plan vorschlagen' && !output.value;
    b.click();
    const proposed=q('guide-state').textContent.includes('Solo-Entwickler') &&
      q('guide-state').textContent.includes('Design Intelligence') &&
      q('guide-state').textContent.includes('Quality Intelligence') && !output.value;
    tab('flow').click();
    const navigation=q('guide-now').hidden && !q('guide-flow').hidden &&
      tab('flow').getAttribute('aria-pressed')==='true';
    tab('now').click();b.click();b.click();
    const manual=output.value.includes('Nicht gesendet.') && document.activeElement===output &&
      output.selectionEnd===output.value.length && q('guide-events').children.length===2;
    tab('log').click();
    const trace=!q('guide-log').hidden && q('guide-events').children.length===2 &&
      q('guide-events').textContent.includes('lokal freigegeben');
    tab('now').click();off.click();choose(2);
    const onPrepares=b.textContent==='Übergabe freigeben' && !output.value &&
      q('guide-state').textContent.includes('Kleine Engineering-Teams');
    off.click();
    const stops=b.textContent==='Plan vorschlagen' && !output.value && q('guide-result').hidden;
    const touch=[...q('guide').querySelectorAll('button,select')].every(e=>e.getBoundingClientRect().height>=44);
    const fit=document.documentElement.scrollWidth===document.documentElement.clientWidth;
    choose(0);
    return {startsOnNow,question,offWaits,proposed,navigation,manual,trace,onPrepares,stops,touch,fit};
  })()`);
  for(const [name,value] of Object.entries(checks))assert.equal(value,true,'onboarding '+name+' '+width);
  console.log(JSON.stringify({width,guidedOnboarding:checks,scope:'LOCAL_CHROMIUM_NOT_HOST'}));
}

async function checkStudio(width) {
  const studioQA=await evaluate(String.raw`(async()=>{
    const q=id=>document.getElementById(id);
    q('project-clear').click();q('project-yes').click();
    const f=q('pf'),auto=q('chat-auto'),extra=q('extra-skill');
    const off=!auto.checked && !q('skill-fields').hidden && !q('chooser').open;
    const compact=q('action-entry').querySelectorAll('button').length===1 &&
      !q('display-controls')&&!q('intelligence-grid')&&
      auto.closest('label').getBoundingClientRect().height>=44;
    q('studio').open=true;

    q('domain-panel').open=true;
    const boxes=[...q('studio-bundles').querySelectorAll('input')];
    const six=boxes.length===6 && extra.options.length===31;
    extra.value='cloud';extra.dispatchEvent(new Event('change',{bubbles:true}));
    const picked=!!q('skill-picks').textContent;
    for(const box of boxes) box.click();
    const none=extra.options.length===1 && !q('skill-picks').textContent;
    for(const box of boxes) box.click();
    auto.click();
    for(const [name,value] of Object.entries({goal:'docker render security',context:'QA-17',limits:'Nur planen',format:'Text'})){
      f.elements[name].value=value;f.elements[name].dispatchEvent(new Event('input',{bubbles:true}));
    }
    f.requestSubmit();
    const route=q('skill-primary').value==='cloud' && q('skill-fields').hidden &&
      q('draft').textContent.startsWith('<task_brief ') && q('chat-prompt').value.startsWith('<followup ') &&
      q('chat-prompt').value.includes('QA-17') && q('chat-prompt').value.includes('Blueprint');
    auto.click();
    const manual=!q('skill-fields').hidden && extra.options.length===31;
    const training=q('learn');const learningHidden=training.closest('[hidden]')!==null;
    training.parentElement.hidden=false;training.open=true;
    const first=q('study-options').children[1];
    const touch=first.getBoundingClientRect().height>=44;
    first.click();first.click();
    const scored=q('study-score').textContent.includes('1 von 1 richtig') &&
      q('study-chart').querySelectorAll('rect').length===5 && !!q('study-chart').querySelector('polyline');
    const fit=document.documentElement.scrollWidth<=document.documentElement.clientWidth;
    const file=q('study-file');
    async function read(data){
      const dt=new DataTransfer();
      dt.items.add(new File([JSON.stringify(data)],'test.json',{type:'application/json'}));
      file.files=dt.files;await file.onchange();
    }
    const deck={schema:'CAI-LEARN-1',cards:[{term:'<b>Karte</b>',answer:'A'}],events:[]};
    await read(deck);
    const guarded=!q('study-confirm').hidden && q('study-index').options.length===8;
    q('study-load').click();
    const imported=q('study-index').options.length===1 && !q('study-term').children.length &&
      q('study-term').textContent===deck.cards[0].term && !q('study-summary').value.includes('Karte</b>');
    await read({...deck,badge:'false'});
    const denied=q('study-confirm').hidden && q('study-index').options.length===1 &&
      q('study-file-status').textContent.includes('Ungültige');
    return {off,six,picked,none,route,manual,touch,scored,fit,guarded,imported,denied,compact,learningHidden};
  })()`);
  for(const [name,value] of Object.entries(studioQA)) assert.equal(value,true,'studio '+name+' '+width);
  console.log(JSON.stringify({width,studioQA,scope:'LOCAL_CHROMIUM_NOT_HOST'}));
}

async function checkProcess(width) {
  const before=await evaluate(String.raw`(async()=>{
    const q=id=>document.getElementById(id);
    q('project-fold').open=true;
    const f=q('process-form'), pass=q('project-pass');
    q('project-demo').click();
    const confirm=!q('project-confirm').hidden;
    q('project-no').click();
    const kept=q('pf').elements.goal.value==='docker render security revised';
    q('project-demo').click();q('project-yes').click();
    const demo=!q('actions').hidden && q('process-title').textContent.includes('1 von 4');
    const note=(role,text,block=false)=>{
      f.elements.role.value=role;f.elements.reference.value=text;
      f.requestSubmit(f.querySelector(block?'button[value=block]':'button:not([value])'));
    };
    note('QA','  ');
    const blank=q('process-result').textContent.includes('ausfüllen');
    note('QA','<img id=unsafe>');
    note('Support','Wartet auf Rückfrage',true);
    const blocked=f.hidden && q('process-result').textContent.includes('Blockiert') &&
      !q('unsafe') && q('process-list').textContent.includes('<img id=unsafe>');
    q('process-handoff').open=q('project-backup').open=true;
    const touch=[...document.querySelectorAll('#project button,#process-review button,#project input')]
      .filter(el=>el.getClientRects().length).every(el=>el.getBoundingClientRect().height>=44);
    const fit=document.documentElement.scrollWidth<=document.documentElement.clientWidth;
    pass.value='temporary test phrase';
    await q('project-seal').onclick();
    const code=q('project-code').value;
    const cleared=!pass.value;
    pass.value='incorrect test phrase';
    await q('project-open').onclick();
    const unchanged=q('project-feedback').textContent.includes('ungültig') &&
      q('process-result').textContent.includes('Blockiert') && !pass.value;
    return {confirm,kept,demo,blank,blocked,touch,fit,cleared,unchanged,code};
  })()`);
  const {code,...checks}=before;
  for(const [name,value] of Object.entries(checks)) assert.equal(value,true,'process '+name+' '+width);
  assert.ok(/^CAI-ACT-1\.[A-Za-z0-9+/]+=*$/.test(code),'project code');
  // Throw the entire JS context away, then restore using the same user-facing controls.
  await send('Page.navigate',{url:'about:blank'});
  await send('Page.navigate',{url});
  let fresh=false;
  for(let i=0;i<100;i++){
    try {
      fresh=await evaluate("document.readyState==='complete' && document.getElementById('project-code')?.value==='' && !!document.querySelector('#skill-options input')");
      if(fresh) break;
    } catch { /* document is changing */ }
    await pause(100);
  }
  assert.ok(fresh,'fresh workbench '+width);
  await evaluate("document.getElementById('project-fold').open=true;document.getElementById('project-backup').open=true;document.getElementById('project-code').focus()");
  await send('Input.insertText',{text:code});
  const after=await evaluate(String.raw`(async()=>{
    const q=id=>document.getElementById(id);
    const f=q('process-form');
    q('project-pass').value='temporary test phrase';
    await q('project-open').onclick();
    const restored=q('process-result').textContent.includes('Blockiert') &&
      q('process-list').textContent.includes('Wartet auf Rückfrage') &&
      q('process-title').textContent.includes('2 von 4') && !q('unsafe') &&
      q('skill-primary').value==='operations' && q('project-code').value==='';
    q('process-back').click();
    const undo=!f.hidden && f.elements.role.value==='Support';
    for(let i=2;i<=4;i++) {
      f.elements.role.value='QA';f.elements.reference.value='Beispiel '+i;
      f.requestSubmit();
    }
    const manual=f.hidden && q('process-result').textContent.includes('Keine Freigabe') &&
      q('process-prompt').value.includes('4 von 4 erfasst') && q('process-prompt').value.includes('QA-17');
    document.querySelector('[data-tab="blueprint"]').click();
    q('project-backup').open=true;
    q('project-pass').value='temporary test phrase';
    const writing=q('project-seal').onclick();
    const proof=q('bpform').elements.proof;
    proof.value='QA-18';proof.dispatchEvent(new Event('input',{bubbles:true}));
    await writing;
    const stale=!q('project-code').value && q('project-feedback').textContent.includes('geändert');
    const invalidated=q('process-review').hidden && !q('process-prompt').value && !q('planresult').textContent;
    q('bpform').requestSubmit();q('to-process').click();
    const restarted=!q('actions').hidden && q('process-title').textContent.includes('1 von 4') &&
      !q('process-list').textContent.includes('Beispiel 4');
    q('project-clear').click();q('project-yes').click();
    const cleared=!q('pf').elements.goal.value && !q('bpform').elements.proof.value &&
      q('process-review').hidden && !q('process-prompt').value && q('project-clear').hidden;
    return {restored,undo,manual,stale,invalidated,restarted,cleared};
  })()`);
  for(const [name,value] of Object.entries(after)) assert.equal(value,true,'resume '+name+' '+width);
  console.log(JSON.stringify({width,processQA:{...checks,...after},scope:'LOCAL_CHROMIUM_NOT_HOST'}));
}

const widget=buildPrivateWorkbench();
const requests=[];
const server=createServer((req,res)=>{
 requests.push(req.url);
 if(req.url!=='/widget'){res.writeHead(404);res.end();return;}
 res.writeHead(200,{'content-type':'text/html; charset=utf-8','cache-control':'no-store'});res.end(widget.html);
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const url='http://127.0.0.1:'+server.address().port+'/widget';
try {
  browser = spawn(process.env.CAPITAL_AI_CHROME_BIN || 'chromium', [
    '--headless=new', '--no-sandbox', '--disable-dev-shm-usage', '--no-first-run',
    '--disable-extensions', '--remote-debugging-port=0',
    '--user-data-dir=' + profile, 'about:blank',
  ], { stdio: 'ignore' });
  browser.on('error', () => {});
  let port;
  for (let i = 0; i < 300; i++) {
    try {
      port = Number((await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]);
      if (port) break;
    } catch {}
    if (browser.exitCode !== null || browser.signalCode !== null) throw Error('CHROMIUM_EXITED');
    await pause(100);
  }
  if (!port) throw Error('CHROMIUM_NOT_READY');
  const tabs = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
  const tab = tabs.find(x => x.type === 'page');
  if (!tab?.webSocketDebuggerUrl) throw Error('CDP_PAGE_MISSING');
  socket = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = () => reject(Error('CDP_CONNECTION')); });
  socket.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.method === 'Runtime.exceptionThrown') {
      const e = m.params?.exceptionDetails;
      runtimeErrors.push({ kind: 'exception', text: String(e?.text || '').slice(0, 120),
        frames: (e?.stackTrace?.callFrames || []).slice(0, 5).map(f => ({
          name: f.functionName, script: String(f.url || '').split(/[?#]/)[0],
          line: f.lineNumber, column: f.columnNumber,
        })) });
    }
    if (m.method === 'Runtime.consoleAPICalled' && m.params?.type === 'error') {
      runtimeErrors.push({ kind: 'console.error',
        frames: (m.params?.stackTrace?.callFrames || []).slice(0, 5).map(f => ({
          name: f.functionName, script: String(f.url || '').split(/[?#]/)[0],
          line: f.lineNumber, column: f.columnNumber,
        })) });
    }
    const p = pending.get(m.id);
    if (!p) return;
    pending.delete(m.id); clearTimeout(p.timeout);
    if (m.error) p.reject(Error(m.error.message || 'CDP_ERROR')); else p.resolve(m.result);
  };
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Log.enable');


  await send('Network.enable');
  await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  for(const width of [320,360,390,1440]){
    await send('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:2,mobile:true});
    await send('Page.navigate',{url});
    let ready=false;
    for(let i=0;i<100;i++){try{ready=await evaluate("document.readyState==='complete' && !!document.querySelector('[data-tab]') && !!document.querySelector('#skill-options input')");if(ready)break;}catch{}await pause(100);}
    assert.ok(ready,'widget ready '+width);
    const logo=await evaluate(`(()=>{const img=document.querySelector('header img');
      const rect=img.getBoundingClientRect();
      return {loaded:img.complete&&img.naturalWidth>0,width:rect.width,height:rect.height};})()`);
    assert.deepEqual(logo,{loaded:true,width:28,height:28},'compact header icon '+width);
    const result=await evaluate(String.raw`(()=>{
      const buttons=[...document.querySelectorAll('[data-tab]')], ids=['prompt','blueprint','actions','score','analytics'];
      const visible=e=>e.getClientRects().length>0&&!e.closest('[hidden]')&&(!e.closest('details:not([open])')||e.matches('details:not([open]) > summary'));
      const initiallySingle=buttons.filter(visible).length===1;
      const rgb=s=>s.match(/[\d.]+/g).slice(0,3).map(Number);
      const lum=c=>rgb(c).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
      const contrast=e=>{const s=getComputedStyle(e),a=lum(s.color),b=lum(s.backgroundColor);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)};
      let overflow=0,touch=true,nav=true,labels=true,ratio=Infinity,scorer=false;
      for(const b of buttons){b.click();if(b.dataset.tab==='actions'){document.querySelector('#score details').open=true;scorer=visible(document.querySelector('#sf'));}
        overflow=Math.max(overflow,document.documentElement.scrollWidth-document.documentElement.clientWidth);
        touch&&=[...document.querySelectorAll('button,summary')].filter(visible).every(e=>e.getBoundingClientRect().height>=44);
        nav&&=ids.every(id=>document.getElementById(id).hidden===(id==='score'?b.dataset.tab!=='actions':id!==b.dataset.tab))&&buttons.filter(x=>x.getAttribute('aria-pressed')==='true').length===1;
        labels&&=[...document.querySelectorAll('input,textarea,select')].filter(visible).every(e=>e.labels?.length);
        ratio=Math.min(ratio,...buttons.map(contrast));
      }
      buttons[0].click();document.getElementById('chat-auto').focus();
      return {overflow,touch,nav,scorer,labels,ratio,count:buttons.length,initiallySingle,reduced:matchMedia('(prefers-reduced-motion: reduce)').matches&&getComputedStyle(buttons[0]).animationName==='none'};
    })()`);
    assert.equal(result.overflow,0,'M01');assert.ok(result.touch,'M02');assert.ok(result.nav&&result.initiallySingle,'M03 '+JSON.stringify(result));assert.ok(result.scorer,'M04');
    await send('Input.dispatchKeyEvent',{type:'rawKeyDown',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});
    await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});
    assert.ok(await evaluate("document.activeElement===document.querySelector('#action-entry button') && document.activeElement.matches(':focus-visible') && parseFloat(getComputedStyle(document.activeElement).outlineWidth)>=2"),'M05');
    assert.ok(result.ratio>=4.5&&result.labels,'M06 navigation contrast and labels');assert.ok(result.reduced,'M07');
    assert.equal(await evaluate("fetch('/blocked').then(()=>false,()=>true)"),true,'M08 CSP fetch denied');
    assert.ok(!requests.includes('/blocked'),'M08 no request reached server');
    assert.equal(widget.sha256,createHash('sha256').update(widget.html).digest('hex'),'M09');
    assert.ok(widget.uri.endsWith(widget.sha256+'.html'),'M09');
    const h=createPrivateWorkbenchHandler();const call=(method,params)=>h({jsonrpc:'2.0',id:1,method,params});
    call('initialize',{protocolVersion:'2025-11-25',clientInfo:{name:'qa',version:'1'},capabilities:{}});h({jsonrpc:'2.0',method:'notifications/initialized'});
    assert.ok(call('resources/read',{uri:widget.uri+'.stale'}).error,'M10 stale URI rejected');
    assert.equal(call('resources/read',{uri:widget.uri}).result.contents[0].text,widget.html,'M10 exact resource');
    assert.equal((await fetch(url)).headers.get('cache-control'),'no-store','M10 fixture cache');
    const disclosure=await evaluate(String.raw`(()=>{const q=id=>document.getElementById(id),row=q('skill-options').firstElementChild,i=row.querySelector('input'),d=row.querySelector('.skill-description');const initial=d.hidden&&!d.textContent;i.click();const selected=!d.hidden&&!!d.textContent;i.click();const deselected=d.hidden&&!d.textContent;q('skill-primary').value=i.closest('.skill-row').querySelector('.skill-description').id.replace('skill-description-','');q('skill-primary').dispatchEvent(new Event('change',{bubbles:true}));const primary=!q('skill-primary-description').hidden;q('skill-primary').value='';q('skill-primary').dispatchEvent(new Event('change',{bubbles:true}));return {initial,selected,deselected,primary,cleared:q('skill-primary-description').hidden,manual:!q('updates')&&!document.querySelector('[data-tab="updates"]'),palette:['#67E8F9','#B794F4','#F9BF21','#F9A8D4','#F87171','#60A5FA','#4ADE80'].every(x=>document.querySelector('style').textContent.includes(x))};})()`); 
    for(const [key,value] of Object.entries(disclosure))assert.equal(value,true,'U7 '+key);
    console.log(JSON.stringify({width,disclosure}));
    const compactQA=await evaluate(String.raw`(()=>{
      const q=id=>document.getElementById(id),b=q('action-entry').querySelector('button'),sw=q('chat-auto'),dot=q('action-power-dot');
      const initial=!sw.checked&&q('action-power-label').textContent==='Aus'&&getComputedStyle(dot).backgroundColor==='rgb(251, 113, 133)';
      sw.click();const on=sw.checked&&q('action-power-label').textContent==='An'&&getComputedStyle(dot).backgroundColor==='rgb(74, 222, 128)';
      const reduced=dot.hasAttribute('data-pulse')&&getComputedStyle(dot).animationName==='none';
      sw.click();const off=!sw.checked&&q('action-power-label').textContent==='Aus';
      b.click();
      return {initial,on,reduced,off,focus:document.activeElement===q('pf').elements.goal,
        advanced:!q('prompt-settings').open&&!q('studio').open&&!q('action-step').open,actionsOnly:!!q('learn').closest('[hidden]')&&!!q('analytics').closest('[hidden]'),
        displayButtonsGone:!document.querySelector('[data-display]'),touch:b.getBoundingClientRect().height>=44};
    })()`);
    for(const [key,value] of Object.entries(compactQA))assert.equal(value,true,'Action Focus '+key);
    console.log(JSON.stringify({width,compactQA,physicalTalkBack:'NOT_PROVEN',physicalScreenReader:'NOT_PROVEN'}));
    const analyticsQA=await evaluate(String.raw`(()=>{const q=id=>document.getElementById(id);document.querySelector('[data-tab="analytics"]').click();const all=q('analytics-list').children.length;q('analytics-asset').value='crypto';q('analytics-asset').dispatchEvent(new Event('change'));const filtered=q('analytics-list').children.length;const noOverflow=document.documentElement.scrollWidth<=document.documentElement.clientWidth;const labels=!!q('analytics-asset').labels.length;document.querySelector('[data-tab="prompt"]').click();return {all,filtered,noOverflow,labels};})()`);
    assert.equal(analyticsQA.all,38);assert.ok(analyticsQA.filtered>0&&analyticsQA.filtered<38&&analyticsQA.noOverflow&&analyticsQA.labels,'Analytics inventory mobile');
    const promptQA=await evaluate(String.raw`(()=>{
      const q=id=>document.getElementById(id), f=q('pf');
      const set=(name,value)=>{f.elements[name].value=value;f.elements[name].dispatchEvent(new Event('input',{bubbles:true}));};
      set('format','Bericht');set('limits','Nur Planung');
      // Equal signals must leave the primary choice open rather than guess.
      set('goal','docker security');q('skill-recommend').click();f.requestSubmit();
      const ambiguity=!q('skill-primary').value&&!q('draft').textContent.includes('Primärskill:');
      // Two Cloud Infrastructure signals outweigh the single Security signal.
      set('goal','docker render security');
      const profiles={};
      for(const mode of ['standard','self','enterprise']){set('skillMode',mode);f.requestSubmit();profiles[mode]=q('draft').textContent.includes(({standard:'Direkter Entwurf',self:'READBACK',enterprise:'Autorisierung'})[mode]);}
      q('skill-recommend').click();f.requestSubmit();
      const primary=q('skill-primary').value==='cloud'&&q('draft').textContent.includes('Primärskill:');
      const supporting=q('draft').textContent.includes('Ergänzende Skills');
      const favorite=q('skill-options').querySelector('button');favorite.click();
      const favorites=q('skill-options').querySelector('button').textContent==='Favorit entfernen';
      set('goal','docker render security revised');const invalidated=!q('draft').textContent;f.requestSubmit();
      q('skill-evidence').value='QA synthetic SHA';q('skill-reflect').click();
      const diff=q('skill-diff').textContent.includes('+ docker render security revised')&&q('skill-diff').textContent.includes('UNVERIFIED_INPUT');
      q('skill-reuse').click();f.requestSubmit();
      const reuse=q('draft').textContent.includes('QA synthetic SHA')&&q('draft').textContent.includes('UNVERIFIED_INPUT');
      return {profiles,ambiguity,primary,supporting,favorites,invalidated,diff,reuse};
    })()`);
    assert.ok(Object.values(promptQA.profiles).every(Boolean),'P01 profiles');
    for(const key of ['ambiguity','primary','supporting','favorites','invalidated','diff','reuse'])assert.equal(promptQA[key],true,'P02 '+key);
    console.log(JSON.stringify({width,promptQA,scope:'LOCAL_CHROMIUM_NOT_HOST'}));
    const adaptiveQA=await evaluate(String.raw`(()=>{const q=id=>document.getElementById(id);const off=q('adaptive-panel').hidden;q('intelligence-active').click();q('skill-mode').value='adaptive';q('skill-mode').dispatchEvent(new Event('change',{bubbles:true}));const buttons=q('adaptive-options').querySelectorAll('button');const count=buttons.length;buttons[0].click();const output=q('adaptive-output').textContent.includes('Auftrag:');const unknown=q('adaptive-estimate').textContent.includes('NOT_PROVEN');q('adaptive-context').value='QA checkpoint';q('adaptive-context').dispatchEvent(new Event('input'));q('adaptive-options').querySelector('button').click();const context=q('adaptive-output').textContent.includes('QA checkpoint');q('adaptive-reset').click();const reset=q('adaptive-context').value==='';q('intelligence-active').click();return {off,count,output,unknown,context,reset,disabled:q('adaptive-panel').hidden};})()`);assert.equal(adaptiveQA.count,3);for(const k of ['off','output','unknown','context','reset','disabled'])assert.equal(adaptiveQA[k],true,'adaptive '+k);
    await checkProcess(width);
    await checkPersistence(width);
    await checkStudio(width);
    await checkPresets(width);
    await checkGuidedOnboarding(width);
    await checkK01(width);
    assert.equal(runtimeErrors.filter(e=>e.kind==='exception').length,0,'runtime exceptions');
    console.log(JSON.stringify({width,result,status:'PASS',scope:'LOCAL_CHROMIUM_NOT_HOST'}));
  }
} catch (error) {
  console.error('NOT_PROVEN: ' + String(error?.message || error));
  process.exitCode = 2;
} finally {
  try { socket?.close(); } catch {}
  if (browser && browser.exitCode === null && browser.signalCode === null) {
    await new Promise(resolve => {
      browser.once('close', resolve);
      try { browser.kill('SIGTERM'); } catch { resolve(); }
      setTimeout(() => { try { browser.kill('SIGKILL'); } catch {} resolve(); }, 3000).unref();
    });
  }
  await new Promise(resolve=>server.close(resolve));
  await rm(profile, { recursive: true, force: true, maxRetries: 12, retryDelay: 150 });
}
