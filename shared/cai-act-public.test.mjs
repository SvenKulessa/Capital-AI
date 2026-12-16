import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {createPublicCaiActEndpoint,publicMcpPath} from './cai-act-public.mjs';

async function fixture(t,env={CAI_ACT_PUBLIC_PLUGIN_ENABLED:'true'}) {
  const server=createServer(createPublicCaiActEndpoint(env));
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const url='http://127.0.0.1:'+server.address().port;
  const request=async(method,params={},modern=false,headers={},path=publicMcpPath)=>{
    const meta={'io.modelcontextprotocol/protocolVersion':'2026-07-28','io.modelcontextprotocol/clientCapabilities':{}};
    const r=await fetch(url+path,{method:'POST',headers:{'content-type':'application/json',
      ...(modern?{'mcp-protocol-version':'2026-07-28','mcp-method':method,...(method==='tools/call'?{'mcp-name':params.name}:{})}:{}),...headers},
      body:JSON.stringify({jsonrpc:'2.0',id:1,method,params:modern?{_meta:meta,...params}:params})});
    const text=await r.text();return {status:r.status,body:text?JSON.parse(text):null};
  };
  return {request,url};
}
test('public CAI-ACT defaults off and cannot be enabled by private transport flags',async t=>{
  const {request}=await fixture(t,{CAI_ACT_ENABLED:'true',CAI_ACT_OAUTH_BINDING_ENABLED:'true'});
  assert.equal((await request('tools/list')).status,404);
});
test('public CAI-ACT package and both protocols expose only two planning tools',async t=>{
  const {request}=await fixture(t);
  const manifest=JSON.parse(readFileSync(new URL('./cai-act-public-plugin/plugin.json',import.meta.url)));
  const mcp=JSON.parse(readFileSync(new URL('./cai-act-public-plugin/mcp.json',import.meta.url)));
  assert.equal(manifest.name,'cai-act');
  assert.equal(manifest.interface.displayName,'ACTION INTELLIGENCE CENTER');
  assert.equal(manifest.interface.composerIcon,'./assets/icon.png');
  assert.equal(manifest.interface.logo,'./assets/logo.png');
  assert.equal(mcp.mcpServers['cai-act'].extensions['com.openai'].auth.type,'none');
  assert.equal(new URL(mcp.mcpServers['cai-act'].url).pathname,publicMcpPath);
  assert.equal(manifest.extensions['com.openai'].review.test_cases.positive.length,5);
  assert.equal(manifest.extensions['com.openai'].review.test_cases.negative.length,3);
  for(const modern of [false,true]) {
    const handshake=await request(modern?'server/discover':'initialize',modern?{}:{protocolVersion:'2025-11-25'},modern);
    assert.deepEqual(handshake.body.result.capabilities,{tools:{}});
    const tools=(await request('tools/list',{},modern)).body.result.tools;
    assert.deepEqual(tools.map(x=>x.name),['cai_act_list_workflows','cai_act_plan_integration']);
    assert.ok(tools.every(x=>x.annotations.readOnlyHint&&!x.annotations.destructiveHint&&!x.annotations.openWorldHint));
    assert.equal((await request('tools/call',{name:'cai_act_list_workflows'},modern)).body.result.structuredContent.workflows.length,3);
    for(const workflow of ['m365','mcp','evidence']) {
      const r=await request('tools/call',{name:'cai_act_plan_integration',arguments:{workflow}},modern);
      assert.equal(r.status,200);assert.equal(r.body.result.structuredContent.execution,'NOT_EXECUTED');
      assert.ok(r.body.result.structuredContent.items.every(x=>x.evidence==='NOT_PROVEN'&&x.acceptance));
    }
  }
});
test('public CAI-ACT rejects private methods, role metadata, unsupported workflows and credential injection',async t=>{
  const {request}=await fixture(t,{CAI_ACT_PUBLIC_PLUGIN_ENABLED:'true',SUPABASE_SECRET_KEY:'synthetic-secret'});
  for(const modern of [false,true]) {
    for(const method of ['events/list','events/subscribe','events/unsubscribe','tasks/claim'])
      assert.equal((await request(method,{},modern)).body.error.code,-32601);
    for(const name of ['ack','offer','claim','cai_act_connection_status','cai_act_conversation_probe'])
      assert.equal((await request('tools/call',{name},modern)).body.error.code,-32602);
    for(const args of [{workflow:'other'},{workflow:'__proto__'},{workflow:'m365',token:'synthetic-secret'},['m365'],null]) {
      const r=await request('tools/call',{name:'cai_act_plan_integration',arguments:args},modern);
      assert.ok(r.body.error);assert.doesNotMatch(JSON.stringify(r.body),/synthetic-secret/);
    }
    const r=await request('tools/call',{name:'cai_act_list_workflows',_meta:{'openai/session':'synthetic-private-chat','openai/subject':'synthetic-owner'}},false);
    assert.doesNotMatch(JSON.stringify(r.body),/synthetic-private-chat|synthetic-owner|authorityGranted|sourceSha/);
    assert.equal((await request('tools/list',{},modern,{},'/api/cai-act/mcp')).status,404);
  }
});
test('public CAI-ACT validates origin, body size, protocol mirrors and exact path',async t=>{
  const {request,url}=await fixture(t);
  assert.equal((await request('tools/list',{},false,{origin:'https://attacker.example'})).status,403);
  assert.equal((await request('tools/list',{},false,{},publicMcpPath+'?role=A')).status,404);
  assert.equal((await request('tools/list',{},true,{'mcp-method':'events/list'})).body.error.code,-32020);
  assert.equal((await request('tools/call',{name:'cai_act_list_workflows'},true,{'mcp-name':'ack'})).body.error.code,-32020);
  assert.equal((await request('tools/list',{},false,{'mcp-protocol-version':'2099-01-01'})).body.error.code,-32022);
  assert.equal((await fetch(url+publicMcpPath)).status,405);
  assert.equal((await fetch(url+publicMcpPath,{method:'POST',headers:{'content-type':'text/plain'},body:'{}'})).status,415);
  assert.equal((await fetch(url+publicMcpPath,{method:'POST',headers:{'content-type':'application/json'},body:'x'.repeat(8193)})).status,413);
});
test('public CAI-ACT route is disabled in the real BFF by default',async t=>{
  const {createApp}=await import('../server/index.mjs');
  for(const enabled of [false,true]) {
    const server=createApp(undefined,{env:{CAI_ACT_PUBLIC_PLUGIN_ENABLED:String(enabled)}});
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    t.after(()=>new Promise(resolve=>server.close(resolve)));
    const url='http://127.0.0.1:'+server.address().port;
    const response=await fetch(url+publicMcpPath,{method:'POST',headers:{'content-type':'application/json'},
      body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/list',params:{}})});
    assert.equal(response.status,enabled?200:404);
    assert.equal((await fetch(url+'/api/cai-act/mcp',{method:'POST'})).status,404);
  }
});
