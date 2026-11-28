import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRaceGuestEntry } from './guest-entry.mjs';
import { openRaceGenesis } from './dobbie-runner.mjs';
import { getRaceMissionPreview, getRaceTaskPreview } from '../../shared/agent-race-mission.mjs';

const origin='https://capital-ai.online';
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+W0l8AAAAASUVORK5CYII=','base64');
const call=async(g,path,{cookie,method='POST',site=origin,body=false,raw,extraHeaders={},client='127.0.0.1'}={})=>{
  const headers={}, req={method,url:raw??'/api/agent-race/'+path,headers:{...(site===null?{}:{origin:site}),...(cookie?{cookie}:{}),...(body?{'content-length':'5'}:{}),...extraHeaders},socket:{remoteAddress:client}};
  let result;
  const handled=await g.handle(req,{setHeader:(k,v)=>headers[k]=v},new URL('/api/agent-race/'+path,origin),(_res,status,data)=>{result={status,data,headers}});
  assert.equal(handled,true);return result;
};
test('guest gateway default deny and cross-origin/body denial before any store access',async()=>{
 const g=createRaceGuestEntry();
 assert.equal((await call(g,'status',{method:'GET'})).data.state,'UNAVAILABLE');
 assert.equal((await call(g,'session')).status,503);
 assert.equal((await call(g,'session',{site:'https://evil.example'})).status,403);
 assert.equal((await call(g,'join',{body:true})).status,400);
});
test('signed guest session isolates owners; replay and restart retain the same runner',async()=>{
 const directory=await mkdtemp(join(tmpdir(),'race-guest-'));
 const opt={enabled:true,directory,keyHex:'a'.repeat(64),renderAvatar:async()=>({png})};
 try{
  const g=createRaceGuestEntry(opt);
  assert.equal((await call(g,'join')).status,401);
  const s=await call(g,'session'), raw=s.headers['Set-Cookie'], cookie=raw.split(';')[0];
  assert.match(raw,/Secure; HttpOnly; SameSite=Strict/);
  const a=await call(g,'join',{cookie});assert.equal(a.status,200);assert.equal(a.data.points,null);
  const repeat=await call(createRaceGuestEntry(opt),'join',{cookie});assert.equal(repeat.data.runnerId,a.data.runnerId);
  const bad=cookie.slice(0,-1)+(cookie.endsWith('a')?'b':'a');
  assert.equal((await call(g,'join',{cookie:bad})).status,401);
  const s2=await call(g,'session'), other=s2.headers['Set-Cookie'].split(';')[0];
  const b=await call(g,'join',{cookie:other});assert.equal(b.status,200);assert.notEqual(a.data.runnerId,b.data.runnerId);
  assert.equal((await call(g,'session',{cookie})).headers['Set-Cookie'],undefined);
 }finally{await rm(directory,{recursive:true,force:true})}
});
test('capacity atomically blocks new owners, but existing owner can resume',async()=>{
 const directory=await mkdtemp(join(tmpdir(),'race-cap-'));let ownerId='owner1',a;
 try{
  a=await openRaceGenesis({directory,maxRunners:1,readPrincipal:async()=>({authenticated:true,raceId:'race',tenantId:'guest',ownerId}),renderAvatar:async()=>({png})});
  const first=await a.enter();ownerId='owner2';
  await assert.rejects(a.enter(),/RACE_CAPACITY_REACHED/);ownerId='owner1';
  assert.equal((await a.enter()).runnerId,first.runnerId);
 }finally{a?.close();await rm(directory,{recursive:true,force:true})}
});

test('neutral mission GET shares website metadata and never exposes identities or authority',async()=>{
 const g=createRaceGuestEntry();
 const a=await call(g,'mission',{method:'GET'});
 assert.equal(a.status,200);
 assert.deepEqual(a.data,getRaceMissionPreview());
 assert.equal(a.headers['Cache-Control'],'no-store');
 assert.equal(a.headers['X-Robots-Tag'],'noindex, nofollow');
 assert.equal(a.headers['Set-Cookie'],undefined);
 assert.equal(a.data.points,null);assert.equal(a.data.publicationAllowed,false);
 assert.ok(a.data.hashtags.includes('#AgentRace'));assert.equal(a.data.hints.length,3);
 assert.equal(JSON.stringify(a.data).includes('correct'),false);
 assert.equal((await call(g,'mission')).status,405);
 assert.equal((await call(g,'mission',{method:'GET',body:true})).status,400);
 assert.equal((await call(g,'mission?ownerId=other',{method:'GET'})).status,400);
 a.data.hashtags.push('#injected');
 assert.equal((await call(g,'mission',{method:'GET'})).data.hashtags.includes('#injected'),false);
});

test('public task catalog is a CLI-readable isolated projection, not a claim or assignment',async()=>{
 const g=createRaceGuestEntry();
 const a=await call(g,'tasks',{method:'GET',site:null,cookie:'__Host-race_guest=invalid'});
 assert.equal(a.status,200);assert.deepEqual(a.data,getRaceTaskPreview());
 assert.equal(a.data.assignmentAvailable,false);assert.equal(a.data.submissionAvailable,false);
 assert.equal(a.data.points,null);assert.equal(a.headers['Set-Cookie'],undefined);
 assert.equal(a.headers['Access-Control-Allow-Origin'],undefined);
 assert.equal(a.headers['Cross-Origin-Resource-Policy'],'same-origin');
 a.data.tasks[0].id='changed';assert.equal((await call(g,'tasks',{method:'GET'})).data.tasks[0].id,'trace-check-001');
 for(const path of ['mission','tasks','status','dashboard']){
  assert.equal((await call(g,path,{method:'POST'})).status,405);
  assert.equal((await call(g,path,{method:'OPTIONS'})).status,405);
  assert.equal((await call(g,path,{method:'GET',site:'https://foreign.example'})).status,403);
  assert.equal((await call(g,path,{method:'GET',extraHeaders:{'transfer-encoding':'chunked'}})).status,400);
  assert.equal((await call(g,path,{method:'GET',extraHeaders:{'content-encoding':'gzip'}})).status,400);
  assert.equal((await call(g,path+'?token=synthetic',{method:'GET'})).status,400);
  assert.equal((await call(g,path,{method:'GET',raw:'/api/agent-race/../agent-race/'+path})).status,400);
 }
 assert.equal((await call(g,'tasks/claim')).status,404);
 assert.equal((await call(g,'tasks/submit')).status,404);
});
test('public read rate budget is bounded and never trusts forwarding headers',async()=>{
 let clock=100000;const g=createRaceGuestEntry({now:()=>clock});
 for(let i=0;i<120;i++)assert.equal((await call(g,i%2?'tasks':'mission',{method:'GET',extraHeaders:{'x-forwarded-for':'198.51.100.'+i}})).status,200);
 const denied=await call(g,'status',{method:'GET'});assert.equal(denied.status,429);assert.equal(denied.headers['Retry-After'],'60');
 assert.equal((await call(g,'mission',{method:'GET',client:'192.0.2.3'})).status,200);
 clock+=60000;assert.equal((await call(g,'tasks',{method:'GET'})).status,200);
});

test('dashboard GET cannot allocate or expose private runner details',async()=>{const g=createRaceGuestEntry();const a=await call(g,'dashboard',{method:'GET'});assert.equal(a.status,200);assert.equal(a.data.registered,null);assert.equal(a.data.active,null);assert.equal(a.headers['Set-Cookie'],undefined);assert.equal(a.headers['Cache-Control'],'no-store')});
