// #Agentrunner — no real position, credentials or external provider calls.
import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {PROVIDERS,createMockIdentityAdapters,bindLocationLifecycle} from './providers.mjs';
import {createPreviewServer} from './preview.mjs';
import {createLocalLocationChallenge} from '../local-location-challenge.mjs';
import {buildEvidence} from './evidence.mjs';
test('all six adapters are mock-only; one-shot state, expiration, isolation and disconnect',()=>{
 let tick=0,counter=0;const a=createMockIdentityAdapters({random:()=>String(++counter).padStart(32,'0'),now:()=>tick});
 assert.equal(PROVIDERS.length,6);
 for(const p of PROVIDERS){assert.equal(p.status,'MOCK_ONLY');const t=a.begin(p.id);assert.deepEqual(a.finish(p.id,t.state),{id:p.id,status:'SIMULATED',authenticated:false,providerCalls:0});assert.throws(()=>a.finish(p.id,t.state));a.disconnect(p.id);assert.equal(a.status(p.id),'DISCONNECTED');}
 const t=a.begin('telegram'),x=a.begin('x');assert.throws(()=>a.finish('x',t.state));assert.throws(()=>a.finish('x',x.state));tick=120000;assert.throws(()=>a.finish('telegram',t.state));assert.throws(()=>a.begin('unknown'));
 const z=a.begin('youtube');a.clear();assert.throws(()=>a.finish('youtube',z.state));
});
test('consent, secure context, coarse output, stale callbacks, lifecycle stop',()=>{
 const doc=new EventTarget(),win=new EventTarget();doc.visibilityState='visible';let callback,err,view=null,clears=0;
 const c=createLocalLocationChallenge({geolocation:{watchPosition:(a,b)=>{callback=a;err=b;return 1},clearWatch:()=>clears++},onPosition:p=>view=p,onClear:()=>view=null});
 const unbind=bindLocationLifecycle({document:doc,window:win,stop:c.stop});
 assert.throws(()=>c.start({secureContext:true}));assert.throws(()=>c.start({consent:true}));
 c.start({secureContext:true,consent:true});callback({coords:{latitude:12.34567,longitude:45.6789,accuracy:3}});assert.deepEqual(view,{latitude:12.35,longitude:45.68,accuracy:1000});
 doc.visibilityState='hidden';doc.dispatchEvent(new Event('visibilitychange'));assert.equal(view,null);assert.equal(clears,1);callback({coords:{latitude:11,longitude:12,accuracy:1}});assert.equal(view,null);
 doc.visibilityState='visible';c.start({secureContext:true,consent:true});win.dispatchEvent(new Event('pagehide'));assert.equal(clears,2);
 c.start({secureContext:true,consent:true});doc.dispatchEvent(new Event('freeze'));assert.equal(clears,3);
 c.start({secureContext:true,consent:true});err();assert.equal(clears,4);unbind();assert.equal(view,null);
});
test('loopback HTTP isolation, fixed paths, no POST, restrictive headers',async()=>{
 const s=createPreviewServer();s.listen(0,'127.0.0.1');await once(s,'listening');
 try{const base='http://127.0.0.1:'+s.address().port;const r=await fetch(base);assert.equal(r.status,200);assert.match(r.headers.get('content-security-policy'),/connect-src 'none'/);assert.match(r.headers.get('permissions-policy'),/geolocation=\(self\)/);assert.equal(r.headers.get('cache-control'),'no-store');assert.match(await r.text(),/Synthetische Demo/);
 for(const route of ['/app.mjs','/providers.mjs','/style.css','/local-location-challenge.mjs'])assert.equal((await fetch(base+route)).status,200);
 for(const route of ['/package.json','/app.mjs?x=1','/evidence.mjs','/README.md','/api/location'])assert.equal((await fetch(base+route)).status,404);
 assert.equal((await fetch(base,{method:'POST',body:'synthetic'})).status,405);
 }finally{await new Promise(resolve=>s.close(resolve));}
});
test('evidence lists fixed source files with SHA-256; no claims of release',async()=>{const e=await buildEvidence();assert.equal(e.releaseStatus,'NOT_RELEASED');assert.equal(e.providerCalls,0);assert.equal(e.files.length,10);for(const f of e.files)assert.match(f.sha256,/^[a-f0-9]{64}$/);});
