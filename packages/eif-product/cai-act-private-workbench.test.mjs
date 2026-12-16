import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
import {buildPrivateWorkbench,createPrivateWorkbenchHandler} from './cai-act-private-workbench.mjs';

const request=(handle,method,params)=>handle({jsonrpc:'2.0',id:1,method,params});
const ready=()=>{
  const h=createPrivateWorkbenchHandler();
  assert.equal(request(h,'tools/list').error.code,-32000);
  assert.equal(request(h,'initialize',{protocolVersion:'2025-11-25',clientInfo:{name:'test',version:'1'},capabilities:{}}).result.serverInfo.name,'cai-act-private-workbench');
  assert.equal(h({jsonrpc:'2.0',method:'notifications/initialized'}),null);
  return h;
};
test('private widget is content-addressed with both actions, brand icon and locked assets',()=>{
  const a=buildPrivateWorkbench();
  assert.equal(a.sha256,createHash('sha256').update(a.html).digest('hex'));
  assert.ok(a.uri.endsWith(a.sha256+'.html'));
  assert.match(a.html,/Prompt Intelligence/);
  assert.match(a.html,/Enterprise Scorer/);
  assert.match(a.html,/data:image\/png;base64,/);
  assert.doesNotMatch(a.html,/M365|unsafe-inline|https?:\/\//i);
  assert.match(a.html,/connect-src 'none'/);
  for(const tag of ['script','style']){
    const body=a.html.split('<'+tag+'>')[1].split('</'+tag+'>')[0];
    assert.ok(a.html.includes(tag+"-src 'sha256-"+createHash('sha256').update(body).digest('base64')+"'"));
  }
});
test('only the local private tool is advertised, with ChatGPT alias and actual HTML readback',()=>{
  const h=ready();
  const tools=request(h,'tools/list').result.tools;
  assert.deepEqual(tools.map(x=>x.name),['cai_act_open_private_workbench']);
  const uri=tools[0]._meta.ui.resourceUri;
  assert.equal(tools[0]._meta['openai/outputTemplate'],uri);
  const c=request(h,'resources/read',{uri}).result.contents[0];
  assert.equal(c.mimeType,'text/html;profile=mcp-app');
  assert.equal(c.text,buildPrivateWorkbench().html);
  assert.deepEqual(c._meta.ui.csp.connectDomains,[]);
});
test('unknown URI, M365, prompt parameters and execution are never exposed',()=>{
  const h=ready();
  assert.equal(request(h,'resources/read',{uri:'ui://other'}).error.code,-32602);
  for(const [name,args] of [['cai_act_plan_integration',{workflow:'m365'}],['cai_act_open_private_workbench',{prompt:'private'}],['eif_demo',{}]]){
    const res=request(h,'tools/call',{name,arguments:args});
    assert.equal(res.error.code,-32602);
    assert.doesNotMatch(JSON.stringify(res),/"private"|"m365"/);
  }
  assert.equal(request(h,'tools/call',{name:'cai_act_open_private_workbench',arguments:{}}).result.structuredContent.execution,'NOT_EXECUTED');
});
test('served browser bundle actually executes prompt and original scoring functions locally',()=>{
  const a=buildPrivateWorkbench();
  const js=a.html.split('<script>')[1].split('</script>')[0];
  const aNode=()=>({append(){},setAttribute(){},replaceChildren(){}});
  const nodes=new Map();
  const sandbox={document:{querySelectorAll:()=>[],getElementById:id=>{if(!nodes.has(id))nodes.set(id,aNode());return nodes.get(id);},createElement:aNode}};
  vm.runInNewContext(js,sandbox,{timeout:1000});
  assert.equal(vm.runInNewContext('buildPrompt({goal:"Planen"}).missing.join(",")',sandbox),'Ausgabeformat,Grenzen');
  assert.equal(vm.runInNewContext('buildPrompt({goal:"<x>"}).draft.includes("<x>")',sandbox),true);
  assert.equal(vm.runInNewContext('calculateMethodology({}).score',sandbox),null);
  assert.equal(vm.runInNewContext('calculateMethodology(METHODOLOGY_EXAMPLE).score',sandbox),74.08);
  assert.equal(vm.runInNewContext('calculateMethodology(METHODOLOGY_EXAMPLE).decisionEligible',sandbox),false);
  assert.throws(()=>vm.runInNewContext('calculateMethodology({trend:101})',sandbox),/INVALID_METHODOLOGY_VALUE/);
});
