import test from 'node:test';
import assert from 'node:assert/strict';
import {getRaceDashboard,buildRaceSocialDraft} from './dashboard.mjs';
const good={raceId:'race-preview-001',scope:'PRODUCTION_RUNTIME',verified:true,publicAggregateAuthorized:true,activeWindowSeconds:300,registered:4,active:2,observedAt:100000};
test('dashboard defaults to unknown, not zero',async()=>{const d=await getRaceDashboard();assert.equal(d.registered,null);assert.equal(d.active,null);assert.equal(d.challenge.publicationAllowed,false)});
test('only fresh, explicitly approved production aggregate, strips private data',async()=>{const d=await getRaceDashboard({now:()=>100001,readAggregate:async()=>({...good,ownerId:'private',runners:['private']})});assert.equal(d.active,2);assert.equal(d.registered,4);assert.equal('ownerId' in d,false);assert.equal('runners' in d,false)});
test('foreign, stale, inconsistent, unapproved and local-only evidence fail closed',async()=>{for(const x of [{scope:'LOCAL_REFERENCE_STORE'},{raceId:'other'},{verified:false},{publicAggregateAuthorized:false},{active:5},{observedAt:0},{activeWindowSeconds:1}])assert.equal((await getRaceDashboard({readAggregate:async()=>({...good,...x}),now:()=>100001})).registered,null);assert.equal((await getRaceDashboard({readAggregate:async()=>{throw Error('unavailable')}})).state,'NOT_PROVEN')});
test('two distinct platform drafts with fixed brand link and no publish or score authority',()=>{const d=buildRaceSocialDraft({name:'RACE3',avatarSha256:'a'.repeat(64),videoSha256:'b'.repeat(64)});assert.deepEqual(d.posts.map(p=>p.channel),['INSTAGRAM','YOUTUBE']);assert.equal(d.providerCalls,0);assert.equal(d.publicationAllowed,false);assert.match(d.posts[0].caption,/#Agentrunner/);assert.match(d.posts[1].description,/https:\/\/capital-ai.online\/agent-race/);assert.throws(()=>buildRaceSocialDraft({name:'<script>',avatarSha256:'a'.repeat(64),videoSha256:'b'.repeat(64)}));assert.throws(()=>buildRaceSocialDraft({name:'RACE3',avatarSha256:'x',videoSha256:'b'.repeat(64)}))});


test('aggregate reader is disabled by default, reads only existing private store and ignores stale/orphan/foreign presence',async()=>{
 const {createRaceAggregateReader}=await import('./aggregate-reader.mjs');
 const {DatabaseSync}=await import('node:sqlite');
 const {mkdtemp,chmod,rm,stat}=await import('node:fs/promises');const {tmpdir}=await import('node:os');const {join}=await import('node:path');
 const dir=await mkdtemp(join(tmpdir(),'race-aggregate-'));const path=join(dir,'runner-genesis.sqlite');let db;
 try{
  await chmod(dir,0o700);const clock=()=>900000;const input={raceId:'race-preview-001'};
  assert.equal(await createRaceAggregateReader({enabled:true,directory:dir,clock})(input),null);
  await assert.rejects(stat(path));
  db=new DatabaseSync(path);await chmod(path,0o600);
  db.exec("CREATE TABLE runners(race TEXT,agent TEXT);CREATE TABLE race_presence(race TEXT,agent TEXT,seen INTEGER);INSERT INTO runners VALUES('race-preview-001','a'),('race-preview-001','b'),('other','c');INSERT INTO race_presence VALUES('race-preview-001','a',899999),('race-preview-001','b',500000),('race-preview-001','orphan',899999),('other','c',899999)");
  db.close();db=null;
  assert.equal(await createRaceAggregateReader({directory:dir,clock})(input),null);
  const reader=createRaceAggregateReader({enabled:true,directory:dir,clock});const v=await reader(input);
  assert.equal(v.registered,2);assert.equal(v.active,1);assert.equal(await reader({raceId:'other'}),null);
  assert.equal((await getRaceDashboard({readAggregate:reader,now:clock})).registered,2);
  await chmod(path,0o644);assert.equal(await reader(input),null);
 }finally{db?.close();await rm(dir,{recursive:true,force:true})}
});
