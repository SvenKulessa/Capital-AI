// Isolated PostgreSQL verification. Install PGlite outside the repository and set
// CAPITAL_AI_PGLITE_MODULE to its absolute dist/index.js path. No production DB.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawn} from 'node:child_process';
// Optional native mode reuses the already provisioned PostgreSQL 17 CI service.
// It accepts only the disposable local synthetic DB and never a provider URL.
const native=process.env.CAPITAL_AI_LEARNING_PG17_CI==='1';
function nativeCommand(sql, database='learning_lifecycle_ci') {
  assert.ok(['learning_lifecycle_ci','learning_recovery_ci'].includes(database));
  return new Promise((resolve,reject)=>{
    const child=spawn('psql',['-X','-qAt','-v','ON_ERROR_STOP=1','-v','VERBOSITY=verbose'],{
      env:{PATH:process.env.PATH,PGHOST:'127.0.0.1',PGPORT:'5432',
        PGDATABASE:database,PGUSER:'postgres',
        PGPASSWORD:process.env.PGPASSWORD,PGCONNECT_TIMEOUT:'5',
        PGOPTIONS:'-c statement_timeout=15000 -c lock_timeout=10000 -c standard_conforming_strings=on'},
      stdio:['pipe','pipe','pipe']});
    let stdout='',diagnostic='';
    const timer=setTimeout(()=>child.kill('SIGKILL'),25000);
    child.stdout.setEncoding('utf8').on('data',s=>{stdout+=s;});
    // Retain bounded diagnostics privately; emit only allowlisted SQLSTATE labels.
    child.stderr.setEncoding('utf8').on('data',chunk=>{diagnostic=(diagnostic+chunk).slice(-4096);});
    child.on('error',e=>{clearTimeout(timer);reject(e);});
    child.on('close',code=>{
      clearTimeout(timer);
      if(code===0){resolve(stdout.trim());return;}
      const state=diagnostic.match(/^ERROR:\s+([0-9A-Z]{5}):/m)?.[1];
      const reason=code===3&&state==='25006'?'read-only transaction':
        code===3&&state==='42501'?'permission denied':'unclassified';
      reject(new Error('isolated psql failed: '+String(code)+' '+reason));
    });
    child.stdin.on('error',()=>{});
    child.stdin.end(sql+'\n');
  });
}
function bindFixtures(sql,params) {
  return sql.replace(/\$(\d+)/g,(_,n)=>{
    const i=Number(n)-1;
    assert.ok(i>=0&&i<params.length,'Missing fixture parameter');
    const v=params[i];
    if(v===null)return 'null';
    assert.ok(typeof v==='string'||(typeof v==='number'&&Number.isFinite(v)));
    return "'"+String(v).replaceAll("'","''")+"'";
  });
}
let db;
if(native){
  assert.equal(process.env.GITHUB_ACTIONS,'true');
  assert.equal(process.env.CI,'true');
  assert.equal(process.env.PGHOST,'localhost');
  assert.equal(process.env.PGPORT,'5432');
  assert.equal(process.env.PGUSER,'postgres');
  assert.equal(process.env.PGDATABASE,'learning_lifecycle_ci');
  assert.ok(/^[a-f0-9]{64}$/.test(process.env.PGPASSWORD??''),'Requires ephemeral CI credentials');
  assert.equal(await nativeCommand("select current_database() || ':' || (current_setting('server_version_num')::int/10000);"),'learning_lifecycle_ci:17');
  assert.equal(await nativeCommand("select count(*) from pg_roles where rolname in ('anon','authenticated','service_role');"),'3');
  assert.equal(await nativeCommand("select count(*) from pg_namespace where nspname in ('auth','private');"),'0');
  db={
    exec:nativeCommand,
    async query(sql,params=[]){
      const bound=bindFixtures(sql,params);
      if(!/^\s*select\b/i.test(bound)){await nativeCommand(bound+';');return {rows:[]};}
      return {rows:JSON.parse(await nativeCommand("select coalesce(json_agg(t),'[]'::json) from ("+bound+") t;"))};
    },
    async close(){}
  };
}else{
  if(!process.env.CAPITAL_AI_PGLITE_MODULE)throw new Error('CAPITAL_AI_PGLITE_MODULE is required');
  const {PGlite}=await import(process.env.CAPITAL_AI_PGLITE_MODULE);
  db=new PGlite();
}
let assertions=0;
const check=(actual,expected)=>{assert.deepEqual(actual,expected);assertions++;};
const query=async(sql,params=[])=> (await db.query(sql,params)).rows;
await db.exec(`create schema auth; create schema private;
${native?'':'create role anon;create role authenticated;create role service_role bypassrls;'}
create table auth.users(id uuid primary key);
create table public.profiles(id uuid primary key,iam_role text);
create table public.subscriptions(user_id uuid primary key,tier text,status text,current_period_end timestamptz);`);
for(const path of ['supabase/migrations/20261004073046_vocabulary_access_server_gates.sql','supabase/migrations/20261004074704_vocabulary_quant_pro_private_content.sql','supabase/migrations/20261009181208_learning_portal_access.sql']) await db.exec(readFileSync(path,'utf8'));
const ids=Array.from({length:8},(_,i)=>`00000000-0000-4000-8000-${String(i+1).padStart(12,'0')}`);
for(const id of ids) await query('insert into auth.users(id) values($1)',[id]);
for(const index of [1,4]) await query('select public.capital_ai_grant_vocabulary_entitlement($1,$2)',[ids[index],`cs_fixture_paid_${index}`]);
for(const [index,tier] of [[2,'Starter'],[3,'Pro'],[4,'Pro']]) await query("insert into public.subscriptions values($1,$2,'active',now()+interval '1 day')",[ids[index],tier]);
await query("insert into public.profiles values($1,'owner')",[ids[5]]);
const state=async(index)=>(await query('select public.capital_ai_get_vocabulary_access($1) as value',[ids[index]]))[0].value;
for(const [index,learning,atlas,chart] of [[0,false,false,false],[1,true,false,false],[2,false,false,false],[3,false,false,false],[4,true,true,true],[5,true,true,true]]) {
 const access=await state(index);check(access.quantProEntitled,learning);check(access.atlasEntitled,atlas);check(access.chartQuizEntitled,chart);
}
const consume=async(index)=>(await query('select public.capital_ai_consume_vocabulary_quiz($1) as value',[ids[index]]))[0].value;
check((await consume(0)).consumed,true);check((await consume(0)).consumed,false);
await query("update private.vocabulary_access set quiz_consumed_at=now()-interval '1 day' where user_id=$1",[ids[0]]);
check((await state(0)).quizUsed,false);check((await consume(0)).consumed,true);
await query("update public.subscriptions set current_period_end=now()-interval '1 hour' where user_id=$1",[ids[2]]);check((await state(2)).atlasEntitled,false);
for(let i=0;i<10;i++) await query("insert into private.vocabulary_quant_pro_content values($1,$2::jsonb,'fixture',now())",[`term-${i}`,JSON.stringify({id:`term-${i}`,term:`Fixture ${i}`,level:'Quant / Pro'})]);
const terms=async(id)=>(await query('select public.capital_ai_get_quant_pro_vocabulary($1) as value',[id]))[0].value;
check((await terms(null)).length,7);check((await terms(ids[0])).length,7);check((await terms(ids[1])).length,10);check((await terms(ids[5])).length,10);
const favorite=async(index,term,action)=>(await query('select public.capital_ai_learning_favorites($1,$2,$3) as value',[ids[index],term,action]))[0].value;
check(await favorite(0,'orderbuch','POST'),['orderbuch']);check(await favorite(0,'orderbuch','POST'),['orderbuch']);check(await favorite(7,null,'GET'),[]);check(await favorite(0,'orderbuch','DELETE'),[]);
const trial=async(index,action,session=null,end=null)=>(await query('select public.capital_ai_enterprise_trial($1,$2,$3,$4::timestamptz) as value',[ids[index],action,session,end]))[0].value;
check((await trial(6,'reserve')).reserved,true);check((await trial(6,'reserve')).reserved,false);await trial(6,'attach','cs_trial_fixture');
check((await state(6)).quantProEntitled,false);check((await trial(6,'activate','cs_wrong_fixture',new Date(Date.now()+2*86400000).toISOString())).activated,false);
check((await trial(6,'activate','cs_trial_fixture',new Date(Date.now()+2*86400000).toISOString())).activated,true);
check((await state(6)).quantProEntitled,true);check((await state(6)).atlasEntitled,true);check((await state(6)).chartQuizEntitled,true);
await query("update private.enterprise_learning_trials set ends_at=now()-interval '1 second' where user_id=$1",[ids[6]]);
check((await state(6)).quantProEntitled,false);check((await trial(6,'reserve')).reserved,false);
await query('select public.capital_ai_grant_vocabulary_entitlement($1,$2)',[ids[6],'cs_separate_paid_fixture']);check((await state(6)).quantProEntitled,true);
check((await trial(4,'reserve')).reserved,false);
for(const signature of ['capital_ai_get_vocabulary_access(uuid)','capital_ai_get_quant_pro_vocabulary(uuid)','capital_ai_consume_vocabulary_quiz(uuid)','capital_ai_learning_favorites(uuid,text,text)','capital_ai_enterprise_trial(uuid,text,text,timestamptz)']) {
 for(const role of ['anon','authenticated']) check((await query('select has_function_privilege($1,$2,\'execute\') as value',[role,signature]))[0].value,false);
 check((await query('select has_function_privilege(\'service_role\',$1,\'execute\') as value',[signature]))[0].value,true);
}
if(native){
  // Execute the exact documented inventory in the disposable pre-migration DB.
  const contract=readFileSync('docs/product/LEARNING-ENTITLEMENT-REVOCATION-CANDIDATE.md','utf8');
  const blocks=[...contract.matchAll(/```sql\n(BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;[\s\S]*?\nROLLBACK;)\n```/g)];
  check(blocks.length,1);
  const inventory=blocks[0][1];
  const select=inventory.slice(inventory.indexOf('WITH recorded AS'),inventory.lastIndexOf('ROLLBACK;'));
  assert.ok(select.startsWith('WITH recorded AS'));
  const readOnly=inventory.replace("SET LOCAL statement_timeout = '15s';","SET LOCAL statement_timeout = '15s'; SET LOCAL ROLE service_role;");
  check(await nativeCommand(readOnly),'3|0|3|0|0|0|0');
  await assert.rejects(nativeCommand('begin read only; update private.vocabulary_access set updated_at=now() where false; rollback;'),/read-only transaction/i);assertions++;
  const fixture=async sql=>nativeCommand('begin; '+sql+'; '+select+' rollback;');
  const first="update private.vocabulary_access set stripe_payment_intent_id='pi_fixture_duplicate' where user_id in ('"+ids[1]+"','"+ids[4]+"');";
  check(await fixture(first+" update private.vocabulary_access set stripe_checkout_session_id='',stripe_payment_intent_id='bad_intent' where user_id='"+ids[6]+"'"),'3|1|0|0|2|0|1');
  check(await fixture(first+" update private.vocabulary_access set stripe_checkout_session_id='invalid_session',stripe_payment_intent_id='pi_fixture_distinct' where user_id='"+ids[6]+"'"),'3|0|0|0|2|1|0');
  // A clean aggregate still cannot establish historical completeness: the legacy
  // one-row-per-user projection can silently retain only the first checkout.
  const hiddenPurchase="begin; update private.vocabulary_access set stripe_payment_intent_id='pi_fixture_'||replace(user_id::text,'-','') where entitled_at is not null; "+
    "do $fixture$ begin perform public.capital_ai_grant_vocabulary_entitlement('"+ids[1]+"','cs_fixture_second_unrecorded',null,'pi_fixture_second_unrecorded'); end $fixture$; "+
    select+" select count(*) from private.vocabulary_access where stripe_checkout_session_id='cs_fixture_second_unrecorded'; rollback;";
  check(await nativeCommand(hiddenPurchase),'3|0|0|0|0|0|0\n0');
  check(await nativeCommand(readOnly),'3|0|3|0|0|0|0');
  console.log('LEARNING_PG17_LEGACY_INVENTORY_FIXTURES_PASS=true');
}
const stagedMigration=readFileSync('supabase/migration-candidates/20261130050000_learning_entitlement_revocation.sql','utf8');
if(native){
  // Characterize the unsafe legacy-to-ledger boundary, not just concurrent
  // calls to the new RPC. All rows and locks here belong to the CI fixture.
  const cutoverUser='00000000-0000-4000-8000-000000000099';
  const cutoverSession='cs_cutover_late_fixture',cutoverIntent='pi_cutover_late_fixture';
  const marker='-- Keep existing access RPCs, quiz state and independent owner/trial rights intact.';
  check(stagedMigration.split(marker).length,2);
  const backfill=stagedMigration.split(marker)[0];
  const lateGrant="set role service_role; select public.capital_ai_grant_vocabulary_entitlement('"+cutoverUser+"','"+cutoverSession+"',null,'"+cutoverIntent+"');";
  const lateProjection="select count(*) from private.vocabulary_access where user_id='"+cutoverUser+"' and stripe_checkout_session_id='"+cutoverSession+"';";
  const lateLedger="select count(*) from private.learning_purchase_ledger where session_id='"+cutoverSession+"' and user_id='"+cutoverUser+"';";
  check(await nativeCommand("select count(*) from auth.users where id='"+cutoverUser+"';"),'0');
  await nativeCommand("insert into auth.users(id) values('"+cutoverUser+"');");
  try{
    // Use a separate fixture advisory lock as an observation barrier after the
    // real backfill statement. No production locking policy is changed here.
    const race=Promise.allSettled([nativeCommand('begin isolation level read committed; '+backfill+
      ' select pg_advisory_xact_lock(1279607118,2); select pg_sleep(3); '+lateProjection+lateLedger+' rollback;')]);
    let barrier=false;
    for(let i=0;i<60&&!barrier;i++){
      barrier=(await nativeCommand("select exists(select 1 from pg_locks where locktype='advisory' and classid=1279607118 and objid=2 and objsubid=2 and granted);"))==='t';
      if(!barrier)await new Promise(r=>setTimeout(r,40));
    }
    let legacyResult;
    try{
      check(barrier,true);
      legacyResult=JSON.parse(await nativeCommand(lateGrant));
      check(legacyResult.quantProEntitled,true);
    }finally{
      const [result]=await race;
      assert.equal(result.status,'fulfilled',result.status==='rejected'?String(result.reason):'');
      assertions++;
      // The late committed legacy row is visible but the earlier ledger copy
      // is missing it. Reproduce the gap; never claim an activation PASS.
      check(result.value.split('\n').slice(-2),['1','0']);
    }
    check(await nativeCommand(lateProjection),'1');
    check(await nativeCommand("select to_regclass('private.learning_purchase_ledger') is null;"),'t');
    // Contrast with a quiescent synthetic rerun after the late grant completed.
    // This does not establish a real ingress pause, drain, or production cutover.
    const quiescent=await nativeCommand('begin; '+stagedMigration+' '+lateLedger+' rollback;');
    check(quiescent.split('\n').slice(-1),['1']);
    check(await nativeCommand("select to_regclass('private.learning_purchase_ledger') is null;"),'t');
    console.log('LEARNING_PG17_LEGACY_CUTOVER_GAP_REPRODUCED=true');
    console.log('LEARNING_PG17_QUIESCENT_BACKFILL_FIXTURE_PASS=true');
  }finally{
    await nativeCommand("begin; delete from private.vocabulary_access where user_id='"+cutoverUser+"'; delete from auth.users where id='"+cutoverUser+"'; commit;");
  }
  check(await nativeCommand("select count(*) from auth.users where id='"+cutoverUser+"';"),'0');
}
// Apply the staged candidate only to this isolated fixture. Native mode uses
// one explicit transaction, not psql statement-by-statement autocommit.
await db.exec(native?'begin; '+stagedMigration+' commit;':stagedMigration);
// Check the exact aggregate that the cutover runbook requires before commit.
const cutoverDocs=readFileSync('docs/product/LEARNING-ENTITLEMENT-REVOCATION-CANDIDATE.md','utf8');
const ledgerGate=cutoverDocs.split('<!-- CUTOVER_LEDGER_MATCH_QUERY -->')[1]?.split('```')[1]?.replace(/^sql\n/,'').trim();
assert.match(ledgerGate??'',/^select count\(\*\)::int as legacy_rows_not_preserved\n/);
check((await query(ledgerGate))[0].legacy_rows_not_preserved,0);
const missingRow="delete from private.learning_purchase_ledger where session_id='cs_fixture_paid_1';";
const wrongOwner="update private.learning_purchase_ledger set user_id='"+ids[0]+"' where session_id='cs_fixture_paid_1';";
const compareWithPerturbation=async change=>{
  if(native)return Number(await nativeCommand('begin; '+change+' '+ledgerGate+'; rollback;'));
  await db.exec('begin; '+change);
  try{return (await query(ledgerGate))[0].legacy_rows_not_preserved;}finally{await db.exec('rollback;');}
};
check(await compareWithPerturbation(missingRow),1);
check(await compareWithPerturbation(wrongOwner),1);
check((await query(ledgerGate))[0].legacy_rows_not_preserved,0);

const grant=async(i,s,p)=>(await query('select public.capital_ai_grant_vocabulary_entitlement($1,$2,null,$3) as value',[ids[i],s,p]))[0].value;
const revoke=async(i,s,p,reason='refunded')=>(await query('select public.capital_ai_revoke_learning_entitlement($1,$2,$3,$4) as value',[ids[i],s,p,reason]))[0].value;
check((await state(1)).quantProEntitled,true); // historical purchase retained
check((await grant(0,'cs_lifecycle_a','pi_lifecycle_a')).granted,true);
check((await grant(0,'cs_lifecycle_b','pi_lifecycle_b')).granted,true);
check((await revoke(0,'cs_lifecycle_a','pi_lifecycle_a')).revoked,true);
check((await state(0)).quantProEntitled,true); // independent surviving purchase
check((await grant(0,'cs_lifecycle_a','pi_lifecycle_a')).granted,false);
check((await revoke(0,'cs_lifecycle_b','pi_lifecycle_b','disputed')).revoked,true);
check((await state(0)).quantProEntitled,false);
check((await revoke(0,'cs_lifecycle_b','pi_lifecycle_b','disputed')).revoked,true);
check((await state(0)).quizUsed,true);
check((await revoke(7,'cs_early_reversal','pi_early_reversal')).revoked,true);
check((await grant(7,'cs_early_reversal','pi_early_reversal')).revoked,true);
check((await state(7)).quantProEntitled,false);
await assert.rejects(()=>grant(1,'cs_early_reversal','pi_early_reversal'));assertions++;
await assert.rejects(()=>grant(1,'cs_other_purchase','pi_early_reversal'));assertions++;
await assert.rejects(()=>revoke(1,'cs_early_reversal','pi_early_reversal'));assertions++;
check((await grant(1,'cs_fixture_paid_1','pi_historical')).granted,true);
check((await revoke(1,'cs_fixture_paid_1','pi_historical')).revoked,true);
check((await state(1)).quantProEntitled,false);
check((await state(5)).quantProEntitled,true); // owner independent
for(const role of ['anon','authenticated']){
 check((await query("select has_function_privilege($1,'public.capital_ai_revoke_learning_entitlement(uuid,text,text,text)','execute') as value",[role]))[0].value,false);
 check((await query("select has_table_privilege($1,'private.learning_purchase_ledger','select') as value",[role]))[0].value,false);
}
check((await query("select has_function_privilege('service_role','public.capital_ai_revoke_learning_entitlement(uuid,text,text,text)','execute') as value"))[0].value,true);
if(native){
  // Exercise actual role-denial paths and two independent PostgreSQL clients.
  await assert.rejects(nativeCommand("set role anon; select public.capital_ai_revoke_learning_entitlement('"+ids[7]+"','cs_native_denied','pi_native_denied','refunded');"),/permission denied/i);assertions++;
  await assert.rejects(nativeCommand("set role authenticated; select count(*) from private.learning_purchase_ledger;"),/permission denied/i);assertions++;
  check(await nativeCommand("select has_table_privilege('service_role','private.learning_purchase_ledger','select');"),'f');
  const user=ids[7],session='cs_native_race',intent='pi_native_race';
  const sqlGrant="begin; set local role service_role; select public.capital_ai_grant_vocabulary_entitlement('"+user+"','"+session+"',null,'"+intent+"'); select pg_sleep(1.5); commit;";
  const sqlRevoke="begin; set local role service_role; select public.capital_ai_revoke_learning_entitlement('"+user+"','"+session+"','"+intent+"','refunded'); select pg_sleep(1.5); commit;";
  const both=Promise.allSettled([nativeCommand(sqlGrant),nativeCommand(sqlRevoke)]);
  let waited=false;
  for(let i=0;i<30&&!waited;i++){
    waited=(await nativeCommand("select exists(select 1 from pg_locks where locktype='advisory' and classid=1279607118 and objid=1 and objsubid=2 and not granted);"))==='t';
    if(!waited)await new Promise(r=>setTimeout(r,40));
  }
  const results=await both;
  for(const result of results)assert.equal(result.status,'fulfilled',result.status==='rejected'?String(result.reason):'');
  assertions+=2;
  check(waited,true);
  check(await nativeCommand("select count(*) from private.learning_purchase_ledger where session_id='"+session+"' and revoked_at is not null;"),'1');
  check((await state(7)).quantProEntitled,false);
  check((await grant(7,session,intent)).granted,false);
  console.log('LEARNING_PG17_CONCURRENT_LOCK_OBSERVED=true');

  // Reuse the pinned PG17 CI service's own matching dump/restore clients.
  // Never connect to a provider or a production database; roles are shared
  // within this disposable cluster. A separate-cluster restore is still open.
  const container=process.env.CAPITAL_AI_LEARNING_PG17_CONTAINER;
  assert.match(container??'',/^[a-f0-9]{64}$/,'Expected existing CI service container ID');
  function pgFixtureTool(tool,args,input='') {
    assert.ok(['pg_dump','psql','sh'].includes(tool));
    const toolArgs=tool==='sh'?['-s']:['--host=/var/run/postgresql','--username=postgres','-w',...args];
    return new Promise((resolve,reject)=>{
      const child=spawn('docker',['exec','--user','postgres','-i',container,tool,...toolArgs],{
        env:{PATH:process.env.PATH},stdio:['pipe','pipe','pipe']});
      let output='',size=0,overflow=false;
      const timer=setTimeout(()=>child.kill('SIGKILL'),30000);
      child.stdout.setEncoding('utf8').on('data',chunk=>{
        size+=Buffer.byteLength(chunk);
        if(size>2*1024*1024){overflow=true;child.kill('SIGKILL');return;}
        output+=chunk;
      });
      // Do not emit SQL dump contents or restore error text.
      child.stderr.resume();
      child.on('error',error=>{clearTimeout(timer);reject(error);});
      child.on('close',code=>{
        clearTimeout(timer);
        if(code!==0||overflow)reject(new Error('isolated '+tool+' failed: '+String(code)));
        else resolve(output);
      });
      child.stdin.on('error',()=>{});
      child.stdin.end(input);
    });
  }
  check((await grant(0,'cs_recovery_survivor','pi_recovery_survivor')).granted,true);
  check((await state(0)).quantProEntitled,true);
  const target='learning_recovery_ci';
  check(await nativeCommand("select count(*) from pg_database where datname='learning_recovery_ci';"),'0');
  const snapshotSql=`select jsonb_build_object(
    'ledger',(select jsonb_agg(to_jsonb(p) order by p.session_id) from private.learning_purchase_ledger p),
    'projection',(select jsonb_agg(to_jsonb(v) order by v.user_id) from private.vocabulary_access v),
    'acl',(select jsonb_agg(jsonb_build_array(role,
      has_table_privilege(role,'private.learning_purchase_ledger','select'),
      has_function_privilege(role,'public.capital_ai_grant_vocabulary_entitlement(uuid,text,text,text)','execute'),
      has_function_privilege(role,'public.capital_ai_revoke_learning_entitlement(uuid,text,text,text)','execute')) order by role)
      from (values ('anon'),('authenticated'),('service_role')) as roles(role)),
    'rls',(select relrowsecurity from pg_class where oid='private.learning_purchase_ledger'::regclass)
  );`;
  const sourceSnapshot=JSON.parse(await nativeCommand(snapshotSql));
  await nativeCommand('create database learning_recovery_ci template template0;');
  try{
    check(await nativeCommand("select current_database() || ':' || (current_setting('server_version_num')::int/10000);",target),target+':17');
    check(await nativeCommand("select count(*) from pg_namespace where nspname in ('auth','private');",target),'0');
    const dump=await pgFixtureTool('pg_dump',['--format=plain','--dbname=learning_lifecycle_ci']);
    assert.ok(dump.length>0&&dump.includes('learning_purchase_ledger'),'Missing fixture dump');assertions++;
    await pgFixtureTool('psql',['-X','-q','-v','ON_ERROR_STOP=1','--single-transaction','--dbname='+target,'--file=-'],dump);
    check(JSON.parse(await nativeCommand(snapshotSql,target)),sourceSnapshot);
    await assert.rejects(nativeCommand("set role authenticated; select count(*) from private.learning_purchase_ledger;",target),/permission denied/i);assertions++;
    await assert.rejects(nativeCommand("set role anon; select public.capital_ai_revoke_learning_entitlement('"+ids[7]+"','cs_native_denied','pi_native_denied','refunded');",target),/permission denied/i);assertions++;
    const late=JSON.parse(await nativeCommand("set role service_role; select public.capital_ai_grant_vocabulary_entitlement('"+ids[7]+"','cs_early_reversal',null,'pi_early_reversal');",target));
    check(late.revoked,true);check(late.granted,false);
    const restoredState=async i=>JSON.parse(await nativeCommand("set role service_role; select public.capital_ai_get_vocabulary_access('"+ids[i]+"');",target));
    check((await restoredState(7)).quantProEntitled,false);
    check((await restoredState(0)).quantProEntitled,true);
    check((await restoredState(5)).quantProEntitled,true);
    check(JSON.parse(await nativeCommand(snapshotSql,target)),sourceSnapshot);
  }finally{
    await nativeCommand('drop database learning_recovery_ci with (force);');
  }
  check(await nativeCommand("select count(*) from pg_database where datname='learning_recovery_ci';"),'0');
  console.log('LEARNING_PG17_RESTORE_SAME_CLUSTER_PASS=true');
  // Independent physical cluster, same pinned CI image, private Unix socket only.
  const roleSql="select jsonb_agg(jsonb_build_array(rolname,rolsuper,rolinherit,rolcreaterole,rolcreatedb,rolcanlogin,rolreplication,rolbypassrls) order by rolname) from pg_roles where rolname in ('anon','authenticated','service_role');";
  const sourceRoles=JSON.parse(await nativeCommand(roleSql));
  const sourceSystem=await nativeCommand('select system_identifier::text from pg_control_system();');
  const crossScript=[
    'set -eu',
    'umask 077',
    'test "$(id -u)" != 0',
    'scratch=$(mktemp -d /tmp/learning-recovery.XXXXXXXX)',
    'cleanup() { if test -f "$scratch/data/postmaster.pid"; then pg_ctl -D "$scratch/data" -m immediate -w stop >/dev/null 2>&1 || return 1; fi; rm -rf -- "$scratch"; }',
    'trap cleanup EXIT',
    'trap "exit 130" INT',
    'trap "exit 143" TERM',
    'initdb -D "$scratch/data" -U postgres -A trust --no-locale -E UTF8 >/dev/null',
    'pg_ctl -D "$scratch/data" -l "$scratch/postgres.log" -o "-h \'\' -k $scratch -p 55432" -w start >/dev/null',
    'createdb -w -h "$scratch" -p 55432 -U postgres learning_recovery_ci',
    'target() { psql -X -qAt -w -h "$scratch" -p 55432 -U postgres -d learning_recovery_ci -v ON_ERROR_STOP=1 "$@"; }',
    'target -c "create role anon nologin; create role authenticated nologin; create role service_role nologin;"',
    'pg_dump -w --host=/var/run/postgresql --username=postgres --format=plain --dbname=learning_lifecycle_ci > "$scratch/fixture.sql"',
    'target --single-transaction --file="$scratch/fixture.sql" >/dev/null',
    "target <<'LEARNING_SQL'",
    'select system_identifier::text from pg_control_system();',
    roleSql,
    snapshotSql,
    'LEARNING_SQL',
    'if target -c "set role authenticated; select count(*) from private.learning_purchase_ledger;" > "$scratch/denied" 2>&1; then exit 1; fi',
    'grep -qi "permission denied" "$scratch/denied"',
    "if target -c \"set role anon; select public.capital_ai_revoke_learning_entitlement('"+ids[7]+"','cs_native_denied','pi_native_denied','refunded');\" > \"$scratch/denied\" 2>&1; then exit 1; fi",
    'grep -qi "permission denied" "$scratch/denied"',
    'printf "%s\\n" ACL_DENIED',
    "target <<'LEARNING_REPLAY'",
    "set role service_role; select public.capital_ai_grant_vocabulary_entitlement('"+ids[7]+"','cs_early_reversal',null,'pi_early_reversal');",
    ...[7,0,5].map(i=>"select public.capital_ai_get_vocabulary_access('"+ids[i]+"');"),
    'reset role;',
    snapshotSql,
    'LEARNING_REPLAY',
  ].join('\n')+'\n';
  const cross=(await pgFixtureTool('sh',[],crossScript)).trim().split('\n');
  check(cross.length,9);
  assert.match(cross[0],/^\d+$/);assert.notEqual(cross[0],sourceSystem);assertions+=2;
  check(JSON.parse(cross[1]),sourceRoles);
  check(JSON.parse(cross[2]),sourceSnapshot);
  check(cross[3],'ACL_DENIED');
  const crossLate=JSON.parse(cross[4]);
  check(crossLate.revoked,true);check(crossLate.granted,false);
  check(JSON.parse(cross[5]).quantProEntitled,false);
  check(JSON.parse(cross[6]).quantProEntitled,true);
  check(JSON.parse(cross[7]).quantProEntitled,true);
  check(JSON.parse(cross[8]),sourceSnapshot);
  check(JSON.parse(await nativeCommand(snapshotSql)),sourceSnapshot);
  console.log('LEARNING_PG17_RESTORE_SEPARATE_CLUSTER_PASS=true');
}
await db.close();console.log((native?'LEARNING_PG17_PASS: ':'LEARNING_POSTGRES_PASS: ')+assertions+' isolated assertions');
