import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRaceProfileHub, parseSkillDraft, verifiedGrant, MISSION } from './profile-hub.mjs';
const id='12345678-1234-1234-1234-123456789abc',other='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',issuer='https://example.invalid/auth';
const now=()=>1000;
const grant={issuer,ownerId:id,missionId:MISSION,verified:true,revoked:false,state:'GRANTED',evidenceSha256:'a'.repeat(64),expiresAt:2000};
const draft=Buffer.from(JSON.stringify({schema:'CAPITAL_AI_AGENT_SKILL_DRAFT@1',skillId:'test-skill',version:'1.0.0',label:'Synthetic',description:'Untrusted text only'}));
const auth={verify:async()=>({userId:id,issuer}),sameOrigin:()=>true};
const store={read:async()=>grant,claim:async()=>grant};
async function call(api, action, {method='GET',headers={},bytes=Buffer.alloc(0),suffix=''}={}) {
 const url='/api/profile/agent-race/'+action+suffix;
 const req={url,method,headers,async *[Symbol.asyncIterator](){yield bytes;}};
 const out={headers:{},setHeader(k,v){this.headers[k]=v},writeHead(status,h){this.status=status;Object.assign(this.headers,h)},end(b){this.bytes=b}};
 const handled=await api.handle(req,out,new URL(url,'https://example.invalid'),(res,status,data)=>{res.status=status;res.data=data});
 assert.equal(handled,true);return out;
}
test('unconfigured and unauthenticated fail closed',async()=>{
 assert.equal((await call(createRaceProfileHub({auth}),'status')).status,503);
 assert.equal((await call(createRaceProfileHub({auth:{verify:async()=>null},grantStore:store}),'logo.svg')).status,401);
});
test('foreign, revoked, expired or wrong mission grant denied',async()=>{
 for(const x of [{ownerId:other},{issuer:'foreign'},{revoked:true},{expiresAt:1000},{missionId:'other'},{verified:false}]){
  assert.equal(verifiedGrant({...grant,...x},{ownerId:id,issuer},now()),false);
  const api=createRaceProfileHub({auth,grantStore:{...store,read:async()=>({...grant,...x})},now});
  assert.equal((await call(api,'logo.svg')).status,403);
 }
});
test('owner-bound click, exact request target and private SSR SVG',async()=>{
 let claimed;
 const api=createRaceProfileHub({auth,grantStore:{...store,claim:async x=>{claimed=x;return grant}},now});
 assert.equal((await call(api,'discover',{method:'POST'})).data.state,'GRANTED');
 assert.deepEqual(claimed,{issuer,ownerId:id,missionId:MISSION,signalId:'signal-b'});
 assert.equal((await call(api,'status',{suffix:'?promo=SHW7NR'})).status,400);
 const image=await call(api,'logo.svg');assert.equal(image.status,200);assert.match(image.bytes.toString(),/UNIVERSE 7/);
 assert.match(image.headers['Cache-Control'],/no-store/);
 assert.equal((await call(createRaceProfileHub({auth:{...auth,sameOrigin:()=>false},grantStore:store,now}),'discover',{method:'POST'})).status,403);
});
test('skills are data only; scanner and create-only private receipt required',async()=>{
 let scans=0,writes=0;
 const quarantine={putCreateOnly:async x=>{writes++;assert.equal(x.executionAllowed,false);assert.equal(x.trust,'UNTRUSTED_DATA');return {issuer,ownerId:id,sha256:x.sha256,state:'QUARANTINED',private:true,executionAllowed:false}}};
 const opts={auth,grantStore:store,quarantine,socketPath:'/run/clamav/local.sock',now};
 const api=createRaceProfileHub({...opts,scan:async()=>{scans++;return {clean:true,engine:'clamav'}}});
 const headers={'content-type':'application/json','content-length':String(draft.length)};
 assert.equal((await call(api,'skill',{method:'POST',headers,bytes:draft})).data.sha256,createHash('sha256').update(draft).digest('hex'));
 assert.equal(scans,1);assert.equal(writes,1);
 assert.equal((await call(createRaceProfileHub({...opts,scan:async()=>({clean:false,engine:'clamav'})}),'skill',{method:'POST',headers,bytes:draft})).status,422);
 assert.equal(writes,1);
 assert.throws(()=>parseSkillDraft(Buffer.from(JSON.stringify({...JSON.parse(draft),command:'not permitted'}))));
 assert.equal((await call(api,'skill',{method:'POST',headers:{...headers,'content-length':'99999'},bytes:draft})).status,400);
 assert.equal((await call(createRaceProfileHub({auth,grantStore:store,now}),'skill',{method:'POST',headers,bytes:draft})).status,503);
 assert.equal((await call(createRaceProfileHub({...opts,scan:async()=>({clean:true,engine:'clamav'}),quarantine:{putCreateOnly:async()=>({private:false})}}),'skill',{method:'POST',headers,bytes:draft})).status,503);
});
