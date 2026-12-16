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
    assert.deepEqual(handshake.body.result.capabilities,{tools:{},resources:{}});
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

test('FR01 release UI and stable tool schemas with no host authority',async t=>{
 const {request}=await fixture(t);
 for(const modern of [false,true]){
  const list=(await request('tools/list',{},modern)).body.result.tools;
  const uri=list[0]._meta.ui.resourceUri;
  assert.equal(list[1]._meta.ui.resourceUri,uri);
  const r=(await request('resources/read',{uri},modern)).body.result.contents[0];
  assert.equal(r.mimeType,'text/html;profile=mcp-app');
  const {createHash}=await import('node:crypto');
  assert.ok(uri.endsWith(createHash('sha256').update(r.text).digest('hex')+'.html'));
  assert.match(r.text,/ACTION INTELLIGENCE CENTER/);assert.match(r.text,/NOT_PROVEN/);assert.doesNotMatch(r.text,/<script|<iframe|https?:[/][/]/i);
  const call=(await request('tools/call',{name:'cai_act_list_workflows'},modern)).body.result;
  assert.equal(call._meta.releaseIdentity.version,'0.2.0');assert.equal(call._meta.releaseIdentity.hostState,'NOT_PROVEN');
  assert.equal((await request('resources/read',{uri:'ui://foreign'},modern)).status,400);
 }
});

test('R04 branded native controls and no private data',async t=>{const {request}=await fixture(t);const list=(await request('tools/list')).body.result.tools;const html=(await request('resources/read',{uri:list[0]._meta.ui.resourceUri})).body.result.contents[0].text;for(const label of ['Overview','Update Manager','Evidence','Persönliches Profil'])assert.ok(html.includes('<summary>'+label+'</summary>'));const {createHash}=await import('node:crypto');const images=[...html.matchAll(/src="data:image[/]png;base64,([A-Za-z0-9+/=]+)"/g)];assert.equal(images.length,2);assert.deepEqual(images.map(x=>createHash('sha256').update(Buffer.from(x[1],'base64')).digest('hex')),['804b71578e43d0b36d988d87a9d183ecde93496460211e158416c7ba7bc27f4b','dd62bf75c21644e894561a65e366f5890e72158bd023f909c6d068c721e7e322']);assert.doesNotMatch(html,/<script|<iframe|https?:[/][/]/i);});

test('R05 public update panel derives version and catalog from actual package and tools',async t=>{const {request}=await fixture(t);const tools=(await request('tools/list')).body.result.tools;const html=(await request('resources/read',{uri:tools[0]._meta.ui.resourceUri})).body.result.contents[0].text;const {createHash}=await import('node:crypto');const digest=createHash('sha256').update(JSON.stringify(tools.map(t=>[t.name,t.inputSchema]))).digest('hex');assert.ok(html.includes(digest));assert.match(html,/Release-Admission<[/]dt><dd>NOT_PROVEN/);assert.doesNotMatch(html,/profileId|GITHUB_TOKEN|RENDER_API_KEY/);});

test('ChatGPT outputTemplate mirrors the standard UI resource for both MCP protocols',async t=>{
  const {request}=await fixture(t);
  for(const modern of [false,true]){
    const tools=(await request('tools/list',{},modern)).body.result.tools;
    assert.deepEqual(tools.map(tool=>tool.name),['cai_act_list_workflows','cai_act_plan_integration']);
    for(const tool of tools){
      const uri=tool._meta.ui.resourceUri;
      assert.equal(tool._meta['openai/outputTemplate'],uri);
      const response=await request('resources/read',{uri},modern);
      assert.equal(response.status,200);
      const resource=response.body.result.contents[0];
      assert.equal(resource.mimeType,'text/html;profile=mcp-app');
      assert.equal(resource.uri,uri);
      assert.deepEqual(resource._meta.ui.csp.connectDomains,[]);
      assert.deepEqual(resource._meta.ui.csp.resourceDomains,[]);
    }
  }
});
