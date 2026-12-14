#!/usr/bin/env node
// Synthetic native Chromium navigation; no production traffic or credentials.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createOAuthConsent } from '../../server/oauth-consent.mjs';
const id='synthetic_authorization_123';
const client='synthetic_client_123';
let origin, mode, observed, approvals=0;
const server=createServer(async(req,res)=>{
  const url=new URL(req.url,origin);
  if(url.pathname==='/callback') {res.end('SYNTHETIC_CALLBACK');return;}
  if(req.method==='POST') observed={origin:req.headers.origin??null,referer:req.headers.referer??null};
  // Legacy baseline changes only the successful consent document policy.
  if(mode==='legacy'&&req.method==='GET'){
    const original=res.writeHead.bind(res);
    res.writeHead=(status,headers)=>original(status,status===200?{...headers,'Referrer-Policy':'no-referrer'}:headers);
  }
  await bridge.handle(req,res,url);
});
server.listen(0,'127.0.0.1');await once(server,'listening');
origin='http://127.0.0.1:'+server.address().port;
const configuredOrigin=origin.replace('http:','https:');
// Handler requires HTTPS config; loopback HTTP is used only to observe native
// browser headers. Positive exact-origin admission is tested separately.
const bridge=createOAuthConsent({env:{CAPITAL_AI_OAUTH_SERVER_CONSENT_ENABLED:'true',
  CAPITAL_AI_OAUTH_ALLOWED_CLIENT_IDS:client,CAPITAL_AI_OAUTH_ALLOWED_REDIRECT_URIS:'https://client.example/cb',
  PUBLIC_APP_ORIGIN:configuredOrigin,SUPABASE_URL:'https://issuer.example',SUPABASE_PUBLISHABLE_KEY:'synthetic'},
  auth:{verify:async()=>({userId:'synthetic-user'}),internalAccessToken:async()=> 'synthetic'},
  fetchImpl:async(_url,opts)=>{
    if(opts.method==='POST'){approvals++;return Response.json({redirect_url:'https://client.example/cb?code=synthetic'});}
    return Response.json({authorization_id:id,user:{id:'synthetic-user'},client:{id:client,name:'Synthetic'},redirect_uri:'https://client.example/cb',scope:'openid'});
  }});
const profile=await mkdtemp(join(tmpdir(),'cai-consent-browser-'));
let chrome;
try {
  // Use CDP to click actual form and capture request; no JS-generated Origin.
  const {readFile}=await import('node:fs/promises');
  chrome=spawn(process.env.CAPITAL_AI_CHROME_BIN||'chromium',['--headless=new','--no-sandbox','--disable-dev-shm-usage','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
  chrome.on('error',()=>{});
  const pause=ms=>new Promise(r=>setTimeout(r,ms));
  let port;
  for(let i=0;i<150;i++){try{port=Number((await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0]);if(port)break;}catch{}await pause(100);}
  assert.ok(port,'Chromium not ready');
  const tabs=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();
  const socket=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject;});
  let seq=0;const pending=new Map();
  socket.onmessage=({data})=>{const m=JSON.parse(data),p=pending.get(m.id);if(p){pending.delete(m.id);clearTimeout(p.timer);m.error?p.reject(Error('CDP_ERROR')):p.resolve(m.result);}};
  const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq,timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP_TIMEOUT'));},10000);pending.set(id,{resolve,reject,timer});socket.send(JSON.stringify({id,method,params}));});
  try {
    await send('Page.enable');await send('Runtime.enable');
    // Keep redirect synthetic and offline; intercept before external navigation.
    await send('Network.enable');await send('Network.setBlockedURLs',{urls:['https://client.example/*']});
    for(const scenario of ['legacy','fixed']){
      mode=scenario;observed=null;
      await send('Page.navigate',{url:origin+'/oauth/consent?authorization_id='+id});
      let ready=false;
      for(let i=0;i<100;i++){try{const e=await send('Runtime.evaluate',{expression:"document.readyState==='complete' && !!document.querySelector('button[value=approve]')",returnByValue:true});if(e.result.value){ready=true;break;}}catch{}await pause(100);}
      assert.ok(ready);
      await send('Runtime.evaluate',{expression:"document.querySelector('button[value=approve]').click()"});
      for(let i=0;i<100&&!observed;i++)await pause(100);
      assert.ok(observed,'native POST absent');
      if(scenario==='legacy')assert.equal(observed.origin,'null');
      else {assert.equal(observed.origin,origin);assert.equal(observed.referer,origin+'/');}
      console.log('CONSENT_BROWSER_'+scenario.toUpperCase()+'_PASS');
    }
    // Both requests must be rejected by the real exact HTTPS origin gate on
    // this HTTP fixture; positive exact-origin approval is covered by Node.
    assert.equal(approvals,0);
  }finally{socket.close();}
}finally{
  if(chrome&&chrome.exitCode===null){chrome.kill('SIGTERM');await Promise.race([once(chrome,'exit'),new Promise(r=>setTimeout(r,2000))]);}
  await new Promise(r=>server.close(r));
  await rm(profile,{recursive:true,force:true,maxRetries:10,retryDelay:100});
}
