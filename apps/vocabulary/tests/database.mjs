// Run only against an ephemeral PGlite instance. Stub Vault emulates the function signatures, not encryption.
import {PGlite} from '@electric-sql/pglite';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const db=new PGlite();
const a=crypto.randomUUID(),b=crypto.randomUUID();
const run=async(op,uid,arg={})=>(await db.query('select public.vocabulary_companion($1,$2,$3) as data',[op,uid,JSON.stringify(arg)])).rows[0].data;
await db.exec('create role anon;create role authenticated;create role service_role;create schema auth;create schema vault;'+
  'create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,deleted_at timestamptz,banned_until timestamptz);'+
  'create table vault.secrets(id uuid default gen_random_uuid(),decrypted_secret text);'+
  'create view vault.decrypted_secrets as select * from vault.secrets;'+
  'create function vault.create_secret(text) returns uuid language sql as $$insert into vault.secrets(decrypted_secret) values($1) returning id$$;'+
  'create function vault.update_secret(uuid,text) returns void language sql as $$update vault.secrets set decrypted_secret=$2 where id=$1$$;');
await db.exec(await readFile(new URL('../../../supabase/migration-candidates/20261211211000_vocabulary_companion.sql',import.meta.url),'utf8'));
await db.query("insert into auth.users(id,email,email_confirmed_at) values ($1,'a@example.org',now()),($2,'b@example.org',now())",[a,b]);
for(const role of ['anon','authenticated']){
  await db.exec('set role '+role);
  await assert.rejects(run('check',a),/permission denied/);
  await assert.rejects(db.exec('select * from vocabulary_private.card'),/permission denied/);
  await db.exec('reset role');
}
await db.exec('set role service_role');
for(const [uid,email] of [[a,'a@example.org'],[b,'b@example.org']]){
  assert.equal((await run('check',uid)).email,email);
  assert.equal(await run('list',uid),null);
  assert.equal(await run('grant',uid,{email:'wrong',sale:uid,license:'test'}),null);
  if(uid===b) await assert.rejects(run('grant',uid,{email,sale:a,license:'test'}),/unique/);
  assert.equal(await run('grant',uid,{email,sale:uid,license:'test'}),true);
}
const input={front:'example',back:'Beispiel',deck:'DE'};
const first=await run('add',a,input);
assert.deepEqual(first,await run('add',a,input));
assert.equal(await run('add',a,{...input,back:'wrong'}),null);
assert.deepEqual(await run('list',b),[]);
assert.equal(await run('get',b,first),null);
assert.equal(await run('review',b,first),null);
assert.equal((await run('review',a,{...first,box:2,nextReviewAt:100})).rev,1);
assert.equal(await run('review',a,first),null);
await run('issue',a,{digest:'abc',scope:'gpt'});
assert.equal((await run('identity',null,{digest:'abc'})).uid,a);
await run('revoke',a);
assert.equal(await run('identity',null,{digest:'abc'}),null);
await run('connect',a,{key:'first'});
await run('connect',a,{key:'replacement'});
assert.equal(await run('infer',b),null);
for(let i=0;i<12;i++) assert.equal(await run('infer',a),'replacement');
assert.equal(await run('infer',a),null);
await run('forget',a);
await db.exec("reset role;update vocabulary_private.account set valid_until=now()-interval '1 second';set role service_role;");
assert.equal(await run('list',a),null);
await db.exec('reset role;delete from auth.users');
assert.equal((await db.query('select * from vault.secrets')).rows.length,0);
await db.close();
console.log('PASS · ephemeral PostgreSQL · roles, actor, sale, conflict, token, quota, expiration, deletion');
