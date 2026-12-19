/** Real Chromium + actual React and HTTP handler; synthetic session/RPC fixtures only. */
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'esbuild';
import { createVocabularyCheckout } from '../../server/vocabulary-checkout.mjs';
import { vocabularyGameInitial } from '../../server/vocabulary-game.mjs';
import { vocabularyMetadata } from '../../shared/vocabulary-metadata.mjs';

const chromeBin=process.env.CAPITAL_AI_CHROME_BIN;
assert.ok(chromeBin,'Real Chromium required');
const sourceSha=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
if(process.env.GITHUB_SHA)assert.equal(sourceSha,process.env.GITHUB_SHA,'CI checkout mismatch');
const stylesheet=(await readdir('dist/assets')).find(name=>/^index-.*\.css$/.test(name));
assert.ok(stylesheet,'Actual built CSS required');
const css=await readFile(join('dist/assets',stylesheet));
const pool=[...new Map([...new Map(vocabularyMetadata.map(term=>[term.id,term])).values()]
  .filter(term=>term.description&&term.term).map(term=>[term.description,term])).values()];
const first=pool.find(t=>t.id==='orderbuch');
const second=pool.find(t=>t.id!==first?.id);
assert.ok(first&&second&&pool.length>=4,'Canonical public glossary fixture terms required');
const entry="import {PrivateDashboardContent} from './src/features/account/PrivateDashboardPage'; import React from 'react'; import {createRoot} from 'react-dom/client'; import {VocabularySoloQuiz,VocabularyAchievementPanel} from './src/features/learning/VocabularyGame'; import {VocabularyFlashcards} from './src/components/VocabularyFlashcards'; import {VOCABULARY_TERMS} from './src/data/vocabularyData'; const root=createRoot(document.getElementById('root')); const path=location.pathname; root.render(path==='/notes'?<PrivateDashboardContent userId=\"qa-alice\" isOwner={false} initialRoutingAccess={false}/>:path==='/achievements'?<VocabularyAchievementPanel userId=\"qa-alice\"/>:path==='/deck'?<VocabularyFlashcards terms={VOCABULARY_TERMS.filter(t=>t.id==='orderbuch')} onNavigate={()=>{}}/>:<VocabularySoloQuiz/>);";
// esbuild needs an output path to emit CSS imported by the real dashboard.
const bundle=await build({stdin:{contents:entry,resolveDir:process.cwd(),loader:'tsx'},
  bundle:true,jsx:'automatic',platform:'browser',target:'chrome120',
  define:{'process.env.NODE_ENV':'"production"'},outfile:join(process.cwd(),'app.js'),write:false});
const jsFile=bundle.outputFiles.find(file=>file.path.endsWith('/app.js'));
const cssFile=bundle.outputFiles.find(file=>file.path.endsWith('/app.css'));
assert.ok(jsFile?.contents.length,'Browser JavaScript bundle required');
assert.ok(cssFile?.contents.length,'Dashboard CSS bundle required');
const js=jsFile.contents;
// The production dist stylesheet already contains the component CSS.
// Validate the emitted CSS without duplicating styles or changing cascade order.
const html='<!doctype html><html lang="de"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/app.css"><main id="root" class="mx-auto max-w-3xl p-2 text-white"></main><script src="/app.js"></script></html>';
const DAY=86_400_000, rows=new Map(), favorites=new Map(), rpcCalls=[], requests=[], writes=[];
let unexpected=0, holdNext=false, held=null, origin, fixtureError=null;
const users=new Set(['qa-alice','qa-bob']);
let notes={userId:'qa-alice',notes:'Legacy note',revision:'1'}, noteWrites=0, forceConflict=false;
function session(req){
  const value=(req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith('qa_session='))?.slice(11);
  return users.has(value)?value:null;
}
function reset(){
  const at=Date.now();
  for(const user of users){
    const state=vocabularyGameInitial();
    state.leitner=Object.fromEntries(pool.map(t=>[t.id,{box:2,nextReviewAt:at+10*DAY,answeredAt:0}]));
    if(user==='qa-alice'){
      state.leitner[first.id]={box:1,nextReviewAt:at-2000,answeredAt:0};
      state.leitner[second.id]={box:4,nextReviewAt:at-1000,answeredAt:0};
    }
    rows.set(user,{revision:randomUUID(),state});favorites.set(user,new Set());
  }
  rpcCalls.length=requests.length=writes.length=0;
}
const handler=createVocabularyCheckout({
  env:{SUPABASE_URL:'https://synthetic.supabase.co',SUPABASE_SECRET_KEY:'fixture-only-'.repeat(4)},
  auth:{verify:async req=>{const userId=session(req);return userId?{userId}:null;},sameOrigin:req=>req.headers.origin===origin},
  fetchImpl:async(url,{body})=>{
    const route=new URL(url).pathname, input=JSON.parse(body);
    if(!users.has(input._user_id)){unexpected++;throw Error('INVALID_FIXTURE_SUBJECT');}
    rpcCalls.push({route,user:input._user_id,write:!!input._state||input._action==='POST'||input._action==='DELETE'});
    if(route==='/rest/v1/rpc/capital_ai_vocabulary_game'){
      const row=rows.get(input._user_id);
      if(!input._state)return Response.json(structuredClone(row));
      if(input._expected!==row.revision)return Response.json(false);
      rows.set(input._user_id,{revision:randomUUID(),state:structuredClone(input._state)});
      writes.push(input._user_id);
      return Response.json(true);
    }
    if(route==='/rest/v1/rpc/capital_ai_learning_favorites'){
      const set=favorites.get(input._user_id);
      if(input._action==='POST')set.add(input._term_id);
      if(input._action==='DELETE')set.delete(input._term_id);
      return Response.json([...set]);
    }
    unexpected++;throw Error('UNEXPECTED_PROVIDER_ROUTE');
  },
});
function reply(res,status,body){
  if(!res.destroyed)res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify(body));
}
const server=createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,origin), user=session(req);
    if(url.pathname==='/api/auth/session')return reply(res,200,{authenticated:!!user,user:user?{id:user}:null,mfaRequired:false});
    if(url.pathname==='/api/profile/notes'){
      if(user!=='qa-alice')return reply(res,401,{error:'session_changed'});
      if(req.method==='GET')return reply(res,200,notes);
      const chunks=[];for await(const chunk of req)chunks.push(chunk);const body=JSON.parse(Buffer.concat(chunks).toString());
      if(body.expectedUserId!==user)return reply(res,409,{error:'session_changed'});
      if(forceConflict){forceConflict=false;notes={...notes,revision:String(BigInt(notes.revision)+1n)};}
      if(body.expectedRevision!==notes.revision)return reply(res,409,{error:'notes_revision_conflict',userId:user,currentNotes:notes.notes,currentRevision:notes.revision});
      notes={userId:user,notes:body.notes,revision:String(BigInt(notes.revision)+1n)};noteWrites++;return reply(res,200,notes);
    }
    if(url.pathname.startsWith('/api/learning/')){
      const json=(_res,status,body)=>{
        requests.push({path:url.pathname,method:req.method,user,expected:req.headers['x-capital-ai-expected-user']??null,status});
        if(holdNext&&user==='qa-alice'&&req.method==='GET'&&url.pathname==='/api/learning/word-game'&&status===200){
          holdNext=false;held={release:()=>reply(res,status,body),user:body.userId};return;
        }
        reply(res,status,body);
      };
      if(await handler.handle(req,res,url,json))return;
    }
    const asset=url.pathname==='/app.css'?['text/css',css]:url.pathname==='/app.js'?['application/javascript',js]:
      ['/', '/achievements','/deck','/notes'].includes(url.pathname)?['text/html; charset=utf-8',html]:null;
    if(!asset)return res.writeHead(404).end();
    res.writeHead(200,{'Content-Type':asset[0],'Cache-Control':'no-store',
      'Content-Security-Policy':"default-src 'self'; connect-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:"}).end(asset[1]);
  }catch(e){fixtureError=e;if(!res.headersSent&&!res.destroyed)reply(res,500,{error:'fixture_failure'});}
});
const profile=await mkdtemp(join(tmpdir(),'capital-vocabulary-browser-'));
const output='artifacts/vocabulary-browser';
await mkdir(output,{recursive:true});
let chrome,socket,seq=0;
const pending=new Map(), results=[];
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(check,name){
  const limit=Date.now()+15000;
  while(Date.now()<limit){
    if(fixtureError)throw fixtureError;
    if(await check())return;
    await pause(80);
  }
  throw Error('TIMEOUT: '+name);
}
function command(method,params={}){
  return new Promise((resolve,reject)=>{
    const id=++seq,timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP_TIMEOUT '+method));},15000);
    pending.set(id,{resolve,reject,timer});socket.send(JSON.stringify({id,method,params}));
  });
}
async function evaluate(expression){
  const response=await command('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
  if(response.exceptionDetails)throw Error('BROWSER_EVALUATION_FAILED '+response.exceptionDetails.text);
  return response.result?.value;
}
async function cookie(user){
  const result=await command('Network.setCookie',{name:'qa_session',value:user,url:origin,httpOnly:true,sameSite:'Strict'});
  assert.equal(result.success,true);
}
async function navigate(path,width){
  await command('Page.navigate',{url:origin+path+'?width='+width+'&nonce='+randomUUID()});
  await until(async()=>{
    try{return await evaluate("document.readyState==='complete' && location.pathname==="+JSON.stringify(path)+" && !!document.querySelector('#root section')");}
    catch{return false;}
  },'component mounted '+path);
}
async function key(key,code,vk,text){
  await command('Input.dispatchKeyEvent',{type:'keyDown',key,code,windowsVirtualKeyCode:vk,nativeVirtualKeyCode:vk,...(text?{text,unmodifiedText:text}:{})});
  await command('Input.dispatchKeyEvent',{type:'keyUp',key,code,windowsVirtualKeyCode:vk,nativeVirtualKeyCode:vk});
}
async function press(selector){
  assert.equal(await evaluate("(() => {const b=document.querySelector("+JSON.stringify(selector)+");if(!b||b.disabled)return false;b.focus();return document.activeElement===b})()"),true);
  await key('Enter','Enter',13,'\r');
}
const quiz='#root section[aria-labelledby="word-quiz-heading"]';
const buttons=quiz+' ul li button';
const hasText=(selector,needle)=>evaluate("document.querySelector("+JSON.stringify(selector)+")?.textContent?.includes("+JSON.stringify(needle)+")===true");
const state=()=>rows.get('qa-alice').state;
async function choose(index){
  await until(()=>evaluate("document.activeElement===document.querySelector("+JSON.stringify(quiz+' h4')+")"),'question heading focus');
  for(let i=0;i<=index;i++)await key('Tab','Tab',9);
  // Wait for Chromium to paint the focus transition before measuring it.
  await until(()=>evaluate("(() => {const b=document.querySelectorAll("+JSON.stringify(buttons)+")["+index+"];const s=getComputedStyle(b);return document.activeElement===b&&b.matches(':focus-visible')&&parseFloat(s.outlineWidth)>=2&&s.outlineStyle!=='none'})()"),'keyboard focus indicator');
  await key('Enter','Enter',13,'\r');
}
function inspectLayout(){
  return evaluate("(() => {const bs=[...document.querySelectorAll("+JSON.stringify(buttons)+")];return {overflow:document.documentElement.scrollWidth>document.documentElement.clientWidth+1,buttons:bs.length,inside:bs.every(b=>b.getBoundingClientRect().left>=0&&b.getBoundingClientRect().right<=innerWidth+1),touch:bs.every(b=>b.getBoundingClientRect().height>=44),labels:bs.every(b=>b.textContent.trim().length>0)}})()");
}
async function screenshot(name){
  const shot=await command('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  await writeFile(join(output,name+'.png'),Buffer.from(shot.data,'base64'));
}
try{
  await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
  origin='http://127.0.0.1:'+server.address().port;
  chrome=spawn(chromeBin,['--headless=new','--disable-gpu','--disable-background-networking','--no-first-run','--no-default-browser-check','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
  let port;
  await until(async()=>{try{port=(await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0];return !!port;}catch{return false;}},'Chromium ready');
  const targets=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
  socket=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve,{once:true});socket.addEventListener('error',reject,{once:true});});
  socket.addEventListener('message',event=>{
    const {id,result,error}=JSON.parse(event.data), item=pending.get(id);
    if(!item)return;
    pending.delete(id);clearTimeout(item.timer);
    if(error)item.reject(Error(error.message));else item.resolve(result);
  });
  const browser=(await command('Browser.getVersion')).product;
  await command('Page.enable');await command('Network.enable');await command('Page.bringToFront');
  for(const width of [320,390,768,1440]){
    reset();await cookie('qa-alice');
    await command('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width!==1440});
    await command('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
    await navigate('/',width);
    await until(()=>hasText(quiz,'Einzelspieler starten'),'initial account A');
    await press(quiz+' button');
    await until(()=>evaluate("document.querySelectorAll("+JSON.stringify(buttons)+").length===4"),'four options');
    const layout = await inspectLayout();
    if(layout.overflow){
      const geometry=await evaluate(`(() => {
        const viewport=document.documentElement.clientWidth;
        const round=n=>Math.round(n*100)/100;
        const rows=Array.from(document.querySelectorAll('body,body *')).map(el=>{
          const rect=el.getBoundingClientRect(),style=getComputedStyle(el);
          return {tag:el.tagName.toLowerCase(),classes:typeof el.className==='string'?el.className.replace(/[^a-zA-Z0-9_ :./%#()\\[\\]-]/g,'?').slice(0,200):'',
            left:round(rect.left),right:round(rect.right),width:round(rect.width),
            clientWidth:el.clientWidth,scrollWidth:el.scrollWidth,
            minWidth:style.minWidth,overflowX:style.overflowX,display:style.display,
            excess:round(Math.max(rect.right-viewport,-rect.left,el.scrollWidth-el.clientWidth))};
        }).filter(x=>x.excess>1).sort((a,b)=>b.excess-a.excess).slice(0,24);
        return {viewport,documentScrollWidth:document.documentElement.scrollWidth,rows};
      })()`);
      console.log('VOCABULARY_OVERFLOW_DIAGNOSTIC '+JSON.stringify({width,...geometry}));
    }
    assert.deepEqual(layout,{overflow:false,buttons:4,inside:true,touch:true,labels:true});
    const ax=(await command('Accessibility.getFullAXTree')).nodes||[];
    assert.ok(ax.some(n=>n.role?.value==='heading'&&n.name?.value?.includes('Wörter-Quiz')));
    assert.equal(state().round.questions.length,2);
    assert.equal(state().round.questions[0].word,first.id);
    const q1=state().round.questions[0], correct=q1.options.findIndex(o=>o.correct);
    const oldAnswer={type:'answer',round:state().round.id,word:q1.word,option:q1.options[correct].id};
    await screenshot('quiz-'+width);
    await choose(correct);
    await until(()=>hasText(quiz,'Frage 2 von 2'),'correct answer advances');
    assert.equal(state().right,1);assert.equal(state().leitner[first.id].box,2);
    assert.equal(state().leitner[first.id].nextReviewAt-state().leitner[first.id].answeredAt,2*DAY);
    const beforeReplay=writes.length;
    const replay=await evaluate("fetch('/api/learning/word-game?view=quiz',{method:'POST',headers:{'Content-Type':'application/json','X-Capital-AI-Expected-User':'qa-alice'},body:JSON.stringify("+JSON.stringify(oldAnswer)+")}).then(async r=>({status:r.status,error:(await r.json()).error}))");
    assert.deepEqual(replay,{status:409,error:'stale_question'});
    assert.equal(writes.length,beforeReplay);
    const q2=state().round.questions[1];assert.equal(q2.word,second.id);
    await choose(q2.options.findIndex(o=>!o.correct));
    await until(()=>hasText(quiz,'Runde abgeschlossen. 1 von 2 richtig.'),'round completed');
    assert.equal(state().wrong,1);assert.equal(state().leitner[second.id].box,1);
    assert.equal(state().leitner[second.id].nextReviewAt-state().leitner[second.id].answeredAt,DAY);
    assert.equal(await hasText(quiz,'Nächste Wiederholung:'),true);

    // Keep A's actual DOM, change the HttpOnly cookie to B before the next request.
    const beforeSwitch=JSON.stringify([...rows]), beforeRpc=rpcCalls.length;
    await cookie('qa-bob');
    await press(quiz+' button');
    await until(()=>hasText(quiz+' [role="alert"]','Sitzung hat sich geändert'),'stale UI mutation rejected');
    assert.ok(requests.some(r=>r.method==='POST'&&r.user==='qa-bob'&&r.expected==='qa-alice'&&r.status===409));
    assert.equal(rpcCalls.length,beforeRpc);assert.equal(JSON.stringify([...rows]),beforeSwitch);
    const staleRead=await evaluate("fetch('/api/learning/word-game?view=quiz',{headers:{'X-Capital-AI-Expected-User':'qa-alice'}}).then(r=>r.status)");
    assert.equal(staleRead,409);assert.equal(rpcCalls.length,beforeRpc);
    await navigate('/',width);
    await until(()=>hasText(quiz,'Keine fälligen oder neuen Karten'),'fresh B view');
    assert.equal(await hasText(quiz,'Runde abgeschlossen'),false);
    assert.equal(rows.get('qa-bob').state.round,null);

    // An A response is delayed by the fixture transport; the actual client
    // invalidates its request on the focus event and refuses the new B subject.
    await cookie('qa-alice');holdNext=true;held=null;
    await navigate('/',width);
    await until(()=>held!==null,'old account response held');
    assert.equal(held.user,'qa-alice');await cookie('qa-bob');
    await evaluate("window.dispatchEvent(new Event('focus'));true");
    await until(()=>hasText(quiz+' [role="alert"]','Sitzung hat sich geändert'),'pinned subject mismatch');
    held.release();held=null;await pause(150);
    assert.equal(await evaluate("document.querySelectorAll("+JSON.stringify(quiz+' button')+").length"),0);
    assert.equal(await hasText(quiz,'Runde abgeschlossen'),false);

    // Existing earned-card view and the free deck use the real account-bound API.
    await cookie('qa-alice');await navigate('/achievements',width);
    await until(()=>evaluate("!!document.querySelector('.vocabulary-turn')"),'earned card');
    await press('.vocabulary-turn');
    await until(()=>evaluate("document.querySelector('.vocabulary-turn')?.getAttribute('aria-pressed')==='true'"),'keyboard card flip');
    // The central reduced-motion rule uses .01ms !important, which overrides
    // the card's transition:none and serializes as 1e-05s in Chromium.
    // Verify the effective duration instead of requiring a literal zero.
    assert.equal(await evaluate("matchMedia('(prefers-reduced-motion: reduce)').matches&&getComputedStyle(document.querySelector('.vocabulary-turn-inner')).transitionDuration.split(',').every(value=>{const seconds=Number.parseFloat(value);return Number.isFinite(seconds)&&seconds>=0&&seconds<=0.00001})"),true,'reduced motion: every transition at most .01ms');
    await screenshot('earned-'+width);
    await navigate('/deck',width);
    await until(()=>hasText('#learning-vocabulary-title','Vocabulary - System'),'public deck');
    await until(()=>requests.some(r=>r.path==='/api/learning/favorites'&&r.user==='qa-alice'&&r.status===200&&r.expected===null),'deck session receipt');
    await pause(200);
    const reviewStart=writes.length;
    const knownSelector='#root section[aria-labelledby="learning-vocabulary-title"] button';
    assert.equal(await evaluate("(() => {const b=[...document.querySelectorAll("+JSON.stringify(knownSelector)+")].find(b=>b.textContent.includes('Ist mir bekannt'));if(!b||b.disabled)return false;b.focus();return document.activeElement===b})()"),true);
    await key('Enter','Enter',13,'\r');
    await until(()=>writes.length===reviewStart+1,'public deck review persists');
    assert.equal(state().reviews[first.id].result,'known');
    assert.equal(requests.filter(r=>r.path==='/api/learning/word-game'&&r.method==='POST').at(-1).expected,'qa-alice');
    assert.equal(state().right,1,'review does not award score');
    assert.equal(state().leitner[first.id].box,2,'review does not accelerate Leitner');
    assert.equal(unexpected,0);assert.ok(writes.every(user=>user==='qa-alice'));assert.equal(rows.get('qa-bob').state.round,null);
    notes={userId:'qa-alice',notes:'Legacy note',revision:'1'};noteWrites=0;await navigate('/notes',width);
    await press('#dashboard-notes-tab');await until(()=>hasText('#dashboard-notes','Legacy note'),'legacy note visible');
    const fill=async value=>evaluate("(()=>{const e=document.querySelector('#private-notes');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(e,"+JSON.stringify(value)+");e.dispatchEvent(new Event('input',{bubbles:true}));return true})()");
    await fill('New card\n\nSecond line');
    await press('#dashboard-notes form button:not([type])');
    await until(()=>noteWrites===1,'card create');
    // The form's textContent can contain the unsaved textarea value while the
    // POST has reached the fixture but the UI has not committed the response.
    await until(()=>evaluate("[...document.querySelectorAll('#dashboard-notes article p')].some(card=>card.textContent.includes('Second line')) && document.querySelector('#private-notes').value==='' && document.querySelector('#dashboard-notes form [role=status]')?.textContent==='Notizen gespeichert.'"),'new card rendered after save acknowledgement');
    const clickText=async (label,scope='#dashboard-notes')=>evaluate("(()=>{const b=[...document.querySelectorAll("+JSON.stringify(scope+' button')+")].find(x=>x.textContent.trim()==="+JSON.stringify(label)+"&&!x.disabled);if(!b)return false;b.click();return true})()");
    assert.equal(await clickText('Bearbeiten','#dashboard-notes article'),true,'saved card edit control enabled');
    await until(()=>evaluate("document.querySelector('#private-notes').value==='Legacy note'"),'legacy card loaded into editor');
    await fill('Edited legacy');
    forceConflict=true;
    await press('#dashboard-notes form button:not([type])');
    await until(()=>hasText('#dashboard-notes','Notizkonflikt erkannt'),'OCC conflict');
    assert.equal(noteWrites,1,'conflicting change must not persist');
    await until(()=>clickText('Serverfassung übernehmen'),'conflict action ready after POST');
    await until(()=>evaluate("!document.querySelector('#dashboard-notes [role=alert]') && document.querySelector('#dashboard-notes form [role=status]')?.textContent==='Serverfassung übernommen.'"),'server version accepted');
    assert.equal(await clickText('Löschen','#dashboard-notes article'),true,'delete action available on saved card');
    await until(()=>clickText('Löschen bestätigen'),'explicit delete confirmation');
    await until(()=>noteWrites===2,'card delete');
    await until(()=>evaluate("document.querySelectorAll('#dashboard-notes article').length===1"),'remaining card');assert.equal(await clickText('Convert to Prompt'),true);await until(()=>evaluate("!!document.querySelector('#note-prompt')"),'prompt generated');assert.equal(await evaluate('document.documentElement.scrollWidth<=document.documentElement.clientWidth+2'),true);await screenshot('notes-'+width);await cookie('qa-bob');await evaluate("window.dispatchEvent(new Event('focus'));true");await until(()=>evaluate("!document.querySelector('#note-prompt')&&document.querySelectorAll('#dashboard-notes article').length===0"),'session clears notes');
    results.push({width,notesCrud:true,notesConflict:true,notesSessionClear:true,keyboard:true,focusIndicator:true,options:4,touch44:true,overflow:false,leitnerPromotion:2,leitnerReset:1,staleQuestionRejected:true,staleSessionReadWriteRejected:true,noForeignRpc:true,lateResponseDiscarded:true,reducedMotion:true,freeDeckReviewBound:true});
  }
  assert.equal(unexpected,0);if(fixtureError)throw fixtureError;
  const result={schema:'CAPITAL_AI_VOCABULARY_BROWSER_QA@1',status:'PASS',sourceSha,prHead:process.env.CAPITAL_AI_PR_HEAD??null,browser,scope:'REAL_CHROMIUM_REACT_AND_HTTP_SYNTHETIC_ACCOUNTS_IN_MEMORY_RPC_NO_PROVIDER_IO',focusEvent:'synthetic browser lifecycle event',results};
  await writeFile(join(output,'result.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
}finally{
  held?.release();socket?.close();
  for(const p of pending.values()){clearTimeout(p.timer);p.reject(Error('CDP_CLOSED'));}
  if(chrome&&chrome.exitCode===null){const exited=new Promise(resolve=>chrome.once('exit',resolve));chrome.kill();await Promise.race([exited,pause(1000)]);}
  server.closeAllConnections();server.close();
  await rm(profile,{recursive:true,force:true,maxRetries:4,retryDelay:100});
}
