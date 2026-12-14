import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {Script} from 'node:vm';
import worker,{MAIN,CONTEXT,TOOLS,prepare,validate,runTool} from './index.js';
const input={task_id:'CAI-AB-001',sender:'A',recipient:'B',source_sha:MAIN,reference:'git:'+MAIN};
const rpc=(method,params={},headers={})=>worker.fetch(new Request('https://orchester.example/mcp',{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})}));
test('PR1229-compatible reference digest uses exact UTF8 bytes',async()=>{const e=await prepare(input);assert.equal(e.context_id,CONTEXT);assert.equal(e.payload_sha256,createHash('sha256').update(input.reference,'utf8').digest('hex'));assert.equal(e.receipt,'NOT_PROVEN');assert.equal((await validate(e)).valid,true);});
test('reverse B to A direction remains a non-delivery envelope',async()=>{const e=await prepare({...input,sender:'B',recipient:'A'});assert.equal((await validate(e)).valid,true);assert.equal(e.receipt,'NOT_PROVEN');});
test('role confusion, arbitrary text, URLs, zero SHA and extra keys rejected',async()=>{for(const bad of [{sender:'C'},{recipient:'A'},{reference:'https://evil.example'},{reference:'git:'+'0'.repeat(40)},{source_sha:'0'.repeat(40)},{task_id:'../x'},{payload:'secret'},{reference:'git:'+MAIN+'\n'}])await assert.rejects(prepare({...input,...bad}));});
test('tampered digest and forged receipt rejected',async()=>{const e=await prepare(input);for(const bad of [{payload_sha256:'a'.repeat(64)},{receipt:'VERIFIED'},{scope:'IMPLEMENT'},{context_id:'other'},{acceptance:[]},{extra:true},{payload:'git:'+'b'.repeat(40)}])assert.equal((await validate({...e,...bad})).valid,false);});
test('malformed envelopes fail closed',async()=>{for(const e of [null,[],{},'x',42])assert.equal((await validate(e)).valid,false);});
test('MCP catalog contains four pure tools without transport/events capabilities',async()=>{const r=await (await rpc('server/discover')).json();assert.deepEqual(r.result.capabilities,{tools:{}});const t=await (await rpc('tools/list')).json();assert.equal(t.result.tools.length,4);assert.ok(TOOLS.every(t=>t.annotations.readOnlyHint&&!t.annotations.openWorldHint));});
test('MCP tool calls require gateway identity',async()=>{assert.equal((await rpc('tools/call',{name:'orchester_status',arguments:{}})).status,401);});
test('authenticated calls return evidence but never identity claims',async()=>{const r=await (await rpc('tools/call',{name:'orchester_status',arguments:{}},{'oai-authenticated-user-id':'fixture'})).json();const s=JSON.parse(r.result.content[0].text);assert.equal(s.target_chat_binding,'NOT_PROVEN');assert.equal(s.transport,'NOT_PROVEN');});
test('unknown tools and invalid arguments return MCP tool errors',async()=>{for(const [name,args] of [['events/subscribe',{}],['orchester_status',{sender:'A'}],['orchester_prepare_handoff',{}]]){const r=await (await rpc('tools/call',{name,arguments:args},{'oai-authenticated-user-id':'fixture'})).json();assert.equal(r.result.isError,true);}});
test('cross origin calls denied',async()=>{assert.equal((await rpc('tools/list',{}, {origin:'https://evil.example'})).status,403);});
test('oversized UTF8 body denied before JSON parsing',async()=>{const r=await worker.fetch(new Request('https://orchester.example/mcp',{method:'POST',headers:{'content-type':'application/json'},body:'a'.repeat(9000)}));assert.equal(r.status,400);});
test('API requires authentication and exact request shape',async()=>{const request=(body,auth=false)=>new Request('https://orchester.example/api/tool',{method:'POST',headers:{'content-type':'application/json',...(auth?{'oai-authenticated-user-id':'fixture'}:{})},body:JSON.stringify(body)});assert.equal((await worker.fetch(request({name:'orchester_roles',args:{}}))).status,401);assert.equal((await worker.fetch(request({name:'orchester_roles',args:{},extra:1},true))).status,400);assert.equal((await worker.fetch(request({name:'orchester_roles',args:{}},true))).status,200);});
test('site assets parse, deny inline scripts and external calls',async()=>{const html=await worker.fetch(new Request('https://orchester.example/handoff'));assert.match(html.headers.get('content-security-policy'),/script-src 'self'/);assert.match(await html.text(),/Dein Ensemble/);const script=await(await worker.fetch(new Request('https://orchester.example/app.js'))).text();new Script(script);assert.ok(!script.includes('localStorage'));assert.match(script,/fetch\('\/api\/tool'/);});
test('no subscriptions endpoint and no wrong-method mutation',async()=>{assert.equal((await worker.fetch(new Request('https://orchester.example/subscribe'))).status,404);assert.equal((await worker.fetch(new Request('https://orchester.example/mcp'))).status,405);const r=await(await rpc('events/subscribe')).json();assert.equal(r.error.code,-32601);});
test('snapshot arguments cannot override source evidence',async()=>{await assert.rejects(runTool('orchester_status',{source_sha:'x'}));});

const presenceRpc=async(meta={},user='synthetic-user')=>{
 const headers=user===null?{}:{'oai-authenticated-user-id':user};
 const response=await rpc('tools/call',{name:'orchester_status',arguments:{},_meta:meta},headers);
 return {status:response.status,body:await response.json()};
};
test('HP01 subject presence returns no raw identity',async()=>{
 const ids=['fixture-user-HP01','fixture-subject-HP01','fixture-session-HP01'];
 const {body}=await presenceRpc({'openai/subject':ids[1],'openai/session':ids[2]},ids[0]);
 const p=body.result._meta['cai/host-presence'];
 assert.equal(p.present.subject,true);assert.equal(p.present.gateway_user,true);
 assert.match(p.correlation.subject,/^[a-f0-9]{64}$/);
 for(const id of ids)assert.ok(!JSON.stringify(body).includes(id));
 assert.equal(p.authority_granted,false);
});
test('HP02 same synthetic session correlates inside one worker',async()=>{
 const m={'openai/subject':'subject-fixture','openai/session':'session-fixture'};
 const a=(await presenceRpc(m)).body.result._meta['cai/host-presence'];
 const b=(await presenceRpc(m)).body.result._meta['cai/host-presence'];
 assert.equal(a.correlation.session,b.correlation.session);
 assert.equal(a.correlation.subject,b.correlation.subject);
});
test('HP03 distinct synthetic sessions differ and domains remain separate',async()=>{
 const a=(await presenceRpc({'openai/subject':'same','openai/session':'same'})).body.result._meta['cai/host-presence'];
 const b=(await presenceRpc({'openai/subject':'same','openai/session':'different'})).body.result._meta['cai/host-presence'];
 assert.notEqual(a.correlation.session,b.correlation.session);
 assert.notEqual(a.correlation.subject,a.correlation.session);
 assert.equal(a.correlation.subject,b.correlation.subject);
});
test('HP04 optional organization absent or malformed stays absent',async()=>{
 for(const value of [undefined,{},'','a,b','x'.repeat(513)]){
 const p=(await presenceRpc({'openai/organization':value})).body.result._meta['cai/host-presence'];
 assert.equal(p.present.organization,false);assert.equal(Object.hasOwn(p.correlation,'organization'),false);
 }
 const p=(await presenceRpc({'openai/organization':'org-fixture'})).body.result._meta['cai/host-presence'];
 assert.equal(p.present.organization,true);assert.match(p.correlation.organization,/^[a-f0-9]{64}$/);
});
test('HP05 metadata cannot authorize or bypass existing gateway check',async()=>{
 const m={'openai/subject':'spoof','openai/session':'spoof',role:'A',authority_granted:true};
 assert.equal((await presenceRpc(m,null)).status,401);
 const {body}=await presenceRpc(m);
 const p=body.result._meta['cai/host-presence'];
 assert.equal(p.authority_granted,false);assert.equal(p.chat_binding,'NOT_PROVEN');
 assert.equal(p.provenance,'UNVERIFIED_INPUT');
 assert.equal(JSON.parse(body.result.content[0].text).transport,'NOT_PROVEN');
 assert.equal(TOOLS.length,4);
});
