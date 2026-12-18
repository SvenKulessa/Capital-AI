import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {Script} from 'node:vm';
import {join} from 'node:path';
import assert from 'node:assert/strict';

const root=process.argv[2];
const read=file=>readFileSync(join(root,file),'utf8');
const json=file=>JSON.parse(read(file));
function toolCall(name,args){
  const dir='plugins/cai-'+name.split('_')[0]+'/';
  const plugin=json(dir+'plugin.json');
  assert.equal(json(dir+'mcp.json').mcpServers[plugin.name].type,'stdio');
  const lines=[
    {id:0,method:'tools/list'},
    {id:1,method:'initialize',params:{protocolVersion:'2025-11-25',clientInfo:{name:'QA',version:'1'},capabilities:{}}},
    {method:'notifications/initialized'},
    {id:2,method:'tools/list'},
    {id:3,method:'tools/call',params:{name,arguments:args}},
    {id:4,method:'tools/call',params:{name:'publish',arguments:{}}}
  ].map(m=>JSON.stringify({jsonrpc:'2.0',...m}));
  const r=spawnSync(process.execPath,[join(root,dir,'server.mjs')],{input:lines.join('\n')+'\n',timeout:8000,encoding:'utf8'});
  assert.equal(r.status,0,r.stderr);
  const [unready,init,list,call,bad]=r.stdout.trim().split('\n').map(l=>JSON.parse(l));
  assert.equal(unready.error.code,-32000);
  assert.equal(init.result.protocolVersion,'2025-11-25');
  assert.deepEqual(list.result.tools.map(t=>t.name),[name]);
  assert.equal(bad.error.code,-32602);
  return call.result;
}
const vie=args=>toolCall('vie_plan_storyboard',args);
const spe=args=>toolCall('spe_plan_export',args);
for(const format of ['9:16','1:1','16:9']) {
  const project=vie({format,seconds:30}).structuredContent;
  assert.equal(project.canvas.aspectRatio,format);
  const {cuts,plan}=spe({project,edit:{scene:2,title:'Test'}}).structuredContent;
  assert.equal(cuts[1].title,'Test');
  assert.equal(cuts.at(-1).endFrameExclusive,720);
  assert.equal(plan.publicationAllowed,false);
  assert.equal(plan.executionEnabled,false);
  assert.equal(spe({project,adapter:'publish'}).isError,true);
  project.renderRecipe.publishReady=true;
  assert.equal(spe({project}).isError,true);
}
assert.equal(vie({seconds:999}).isError,true);
assert.equal(vie({authorize:true}).isError,true);
const browser=json('Browser/manifest.json');
assert.equal(browser.manifest_version,3);
assert.ok(!browser.permissions && !browser.content_scripts && !browser.host_permissions);
assert.equal(json('App/app.webmanifest').display,'standalone');
for(const folder of ['App','Browser']) {
  const src=read(folder+'/app.js');
  new Script(src);
  assert.doesNotMatch(src,/postMessage|sendFollowUpMessage/);
  assert.match(read(folder+'/index.html'),/<script src="app.js"><\/script>/);
}
new Script(read('App/sw.js'));
assert.ok(!read('App/sw.js').includes('__RELEASE__'));
console.log('PASS VIE → SPE, MCP lifecycle and negative cases, PWA and MV3 bundle checks');
