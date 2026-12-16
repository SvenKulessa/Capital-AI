/** Real Chromium, actual AnalyticsHubPanel, synthetic same-origin HTTP only. */
import assert from 'node:assert/strict';
import {spawn,execFileSync} from 'node:child_process';
import {createServer} from 'node:http';
import {mkdtemp,readFile,readdir,rm,mkdir,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {build} from 'esbuild';
const chromeBin=process.env.CAPITAL_AI_CHROME_BIN;assert.ok(chromeBin);
const sourceSha=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
if(process.env.GITHUB_SHA)assert.equal(sourceSha,process.env.GITHUB_SHA);
const style=(await readdir('dist/assets')).find(n=>/^index-.*\.css$/.test(n));assert.ok(style);
const css=await readFile(join('dist/assets',style));
const entry="import React from 'react';import {createRoot} from 'react-dom/client';import {AnalyticsHubPanel} from './src/features/account/AnalyticsHubPanel';createRoot(document.getElementById('root')).render(<AnalyticsHubPanel userId='qa-owner'/>);";
const bundle=await build({stdin:{contents:entry,resolveDir:process.cwd(),loader:'tsx'},bundle:true,jsx:'automatic',platform:'browser',target:'chrome120',define:{'process.env.NODE_ENV':'\"production\"'},write:false});
const js=bundle.outputFiles[0].contents;
const html='<!doctype html><html lang="de"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/app.css"><main id="root" class="p-2 text-white"></main><script src="/app.js"></script></html>';
let mode='owner', hold=false, held=null, reads=0, observedAt=0, fixtureError=null;
const reply=(res,status,body)=>{if(!res.destroyed)res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify(body));};
const server=createServer((req,res)=>{try{
 const path=new URL(req.url,'http://localhost').pathname;
 if(path==='/api/auth/session')return reply(res,200,{authenticated:mode!=='expired',mfaRequired:mode==='mfa',user:{id:mode==='foreign'?'qa-other':'qa-owner'},account:{available:true,iamRole:mode==='role'?'user':'owner'}});
 if(path==='/api/profile/google-analytics-readback'){
   if(mode!=='owner')return reply(res,404,{error:'not_found'});
   reads++;
   const body={schema:'CAPITAL_AI_GOOGLE_ANALYTICS_RENDER_READBACK@1',private:true,readOnly:true,status:'PROVIDER_READ_VERIFIED',observedAt:new Date(observedAt).toISOString(),realtime:{events:[{eventName:'qa_private_event',eventCount:17}]},sevenDay:{events:[]}};
   if(hold){hold=false;held=()=>reply(res,200,body);return;}
   return reply(res,200,body);
 }
 const asset=path==='/app.css'?['text/css',css]:path==='/app.js'?['application/javascript',js]:path==='/'?['text/html; charset=utf-8',html]:null;
 if(!asset)return res.writeHead(404).end();
 res.writeHead(200,{'Content-Type':asset[0],'Cache-Control':'no-store','Content-Security-Policy':"default-src 'self'; connect-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:"}).end(asset[1]);
}catch(e){fixtureError=e;if(!res.headersSent)reply(res,500,{error:'fixture_failure'});}});
const profile=await mkdtemp(join(tmpdir(),'cai-analytics-browser-'));const output='artifacts/analytics-hub-browser';await mkdir(output,{recursive:true});
let chrome,socket,seq=0;const pending=new Map(),results=[];const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function until(check,name){const end=Date.now()+15000;while(Date.now()<end){if(fixtureError)throw fixtureError;try{if(await check())return;}catch(e){if(fixtureError)throw fixtureError;}await pause(80);}throw Error('TIMEOUT '+name);}
function cmd(method,params={}){return new Promise((resolve,reject)=>{const id=++seq,timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP_TIMEOUT '+method));},15000);pending.set(id,{resolve,reject,timer});socket.send(JSON.stringify({id,method,params}));});}
async function ev(expression){const r=await cmd('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error('BROWSER_EVALUATION_FAILED');return r.result?.value;}
const text=needle=>ev('document.querySelector("#root")?.textContent.includes('+JSON.stringify(needle)+')===true');
const focus=()=>ev("window.dispatchEvent(new Event('focus'));true");
const loaded=()=>text('qa_private_event');
const denied=()=>text('Keine autorisierte oder verifizierte Analytics-Evidence verfügbar.');
try{
 await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port;
 chrome=spawn(chromeBin,['--headless=new','--disable-gpu','--disable-background-networking','--no-first-run','--no-default-browser-check','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
 let port;await until(async()=>{port=(await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0];return !!port;},'Chromium ready');
 const targets=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();socket=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve,{once:true});socket.addEventListener('error',reject,{once:true});});
 socket.addEventListener('message',e=>{const {id,result,error}=JSON.parse(e.data),p=pending.get(id);if(!p)return;pending.delete(id);clearTimeout(p.timer);error?p.reject(Error(error.message)):p.resolve(result);});
 await cmd('Page.enable');await cmd('Page.bringToFront');
 const browser=(await cmd('Browser.getVersion')).product;
 for(const width of [320,390,1440]){
   mode='owner';observedAt=Date.now();
   await cmd('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width!==1440});
   await cmd('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
   await cmd('Page.navigate',{url:origin+'/?width='+width});await until(loaded,'owner data');
   assert.equal(await ev('document.documentElement.scrollWidth<=document.documentElement.clientWidth+1'),true);
   assert.equal(await ev('document.querySelector("#root button").getBoundingClientRect().height>=44'),true);
   assert.equal(await ev('matchMedia("(prefers-reduced-motion: reduce)").matches'),true);
   const ax=(await cmd('Accessibility.getFullAXTree')).nodes||[];assert.ok(ax.some(n=>n.role?.value==='heading'&&n.name?.value==='Analytics HUB'));assert.ok(ax.some(n=>n.role?.value==='button'&&n.name?.value==='Daten aktualisieren'));
   await ev('document.querySelector("#root button").focus();true');
   await cmd('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});await cmd('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});await until(loaded,'keyboard refresh');
   const shot=await cmd('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});await writeFile(join(output,width+'.png'),Buffer.from(shot.data,'base64'));
   for(const failure of ['foreign','expired','role','mfa']){
     mode=failure;const before=reads;await focus();await until(denied,failure);assert.equal(await loaded(),false);assert.equal(reads,before);
     mode='owner';await focus();await until(loaded,'owner recovery');
   }
   await ev("window.dispatchEvent(new Event('blur'));true");await until(async()=>!(await loaded()),'blur clear');
   await focus();await until(loaded,'focus recovery');
   hold=true;await focus();await until(()=>!!held,'held response');mode='foreign';await focus();await until(denied,'foreign while held');held();held=null;await pause(250);assert.equal(await loaded(),false);
   mode='owner';observedAt=Date.now()-4*60*60*1000+4000;await focus();await until(loaded,'freshness fixture');
   assert.equal(await text('Aktualität: CURRENT'),true);const before=reads;await until(()=>text('Aktualität: STALE'),'clock crosses four hours');assert.equal(reads,before);
   results.push({width,owner:true,foreignDenied:true,expiredDenied:true,roleDenied:true,mfaDenied:true,lateResponseDiscarded:true,blurClears:true,freshnessClock:true,keyboard:true,accessibilityTree:true,reducedMotion:true,overflow:false});
 }
 const result={schema:'CAI_ANALYTICS_HUB_BROWSER_QA@1',status:'PASS',sourceSha,prHead:process.env.CAPITAL_AI_PR_HEAD??null,browser,scope:'REAL_CHROMIUM_SYNTHETIC_HTTP_NO_PROVIDER_IO',results};await writeFile(join(output,'result.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
}finally{held?.();socket?.close();for(const p of pending.values()){clearTimeout(p.timer);p.reject(Error('CDP_CLOSED'));}if(chrome&&chrome.exitCode===null){const exited=new Promise(r=>chrome.once('exit',r));chrome.kill();await Promise.race([exited,pause(1000)]);}server.closeAllConnections();server.close();await rm(profile,{recursive:true,force:true,maxRetries:4,retryDelay:100});}
