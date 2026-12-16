// Test-only, disposable CI fixture. No DSN or external connection accepted.
import {spawn,execFileSync} from 'node:child_process';
import {createInterface} from 'node:readline';
import {randomBytes} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {TX_IDENTITY_SQL,TX_SETTINGS} from './transaction-runner-v2.mjs';
const image='postgres:17.11@sha256:ff87138949ad9a46f32ff23bd6852b52ce024a13dffe9b4087be98292cdd3b4f';
const roles=new Set(['cai_writer_a','cai_reader_a','cai_writer_b','cai_reader_b']);
const ctl=new Set(['BEGIN ISOLATION LEVEL READ COMMITTED READ WRITE','BEGIN ISOLATION LEVEL READ COMMITTED READ ONLY','COMMIT','ROLLBACK',TX_IDENTITY_SQL,...TX_SETTINGS,'SELECT pg_backend_pid() AS pid']);
const args=(id,role,app)=>['exec','-i','-e','PGAPPNAME='+app,id,'psql','-X','-w','-q','-v','ON_ERROR_STOP=1','-h','/tmp/cai-pg-socket','-U',role,'-d','postgres'];
function exec(cmd,argv,input){try{return execFileSync(cmd,argv,{input,encoding:'utf8',timeout:7000,maxBuffer:131072,stdio:['pipe','pipe','pipe']}).trim();}catch{throw Error('FIXTURE_COMMAND_FAILED');}}
export function verifyContainer(env=process.env){
 const id=env.CAI_PG17_CONTAINER_ID,head=env.CAI_PG17_HEAD,run=env.GITHUB_RUN_ID;
 if(env.GITHUB_ACTIONS!=='true'||env.CAI_PG17_MODE!=='DISPOSABLE_CI_ONLY'||!/^[a-f0-9]{64}$/.test(id??'')||!/^[a-f0-9]{40}$/.test(head??'')||!/^\d+$/.test(run??''))throw Error('CI_ONLY');
 if(exec('git',['rev-parse','HEAD'])!==head)throw Error('HEAD_MISMATCH');
 const [d]=JSON.parse(exec('docker',['inspect',id]));const h=d.HostConfig,c=d.Config;
 if(d.Id!==id||!d.State.Running||c.Image!==image||c.User!=='postgres'||c.Labels?.['cai.receipt.run']!==run||c.Labels?.['cai.receipt.head']!==head||h.NetworkMode!=='none'||!h.ReadonlyRootfs||h.Privileged||Object.keys(h.PortBindings??{}).length||h.Binds?.length||h.VolumesFrom?.length||h.CapAdd?.length||h.PidMode==='host'||h.IpcMode==='host'||!h.CapDrop?.includes('ALL')||!h.SecurityOpt?.some(s=>s.includes('no-new-privileges'))||h.SecurityOpt?.some(s=>s.includes('unconfined'))||d.Mounts?.some(m=>m.Type!=='tmpfs')||Object.keys(h.Tmpfs??{}).sort().join(',')!=='/tmp,/var/lib/postgresql/data,/var/run/postgresql')throw Error('CONTAINER_ISOLATION');
 const observed=exec('docker',[...args(id,'postgres','cai_e06_preflight'),'-A','-t','-c',"SELECT current_setting('server_version_num'),current_setting('listen_addresses'),current_database(),current_setting('data_directory'),current_setting('server_encoding'),current_user"]);
 if(observed!=='170011||postgres|/tmp/cai-pgdata|UTF8|postgres')throw Error('DATABASE_IDENTITY');
 return id;
}
export function initializePg17Fixture(env=process.env){
 const id=verifyContainer(env);
 exec('docker',args(id,'postgres','cai_e06_bootstrap'),readFileSync(new URL('./pg17-authority-fixture.sql',import.meta.url)));
}
// psql 17 extended query protocol. Each UTF-8 byte is represented by a fixed
// three-digit octal escape inside one quoted meta-command argument. No user
// bytes, variable substitutions, backticks or SQL literals enter the query.
export function encodeParameter(v){
 if(typeof v==='number'&&Number.isSafeInteger(v))v=String(v);
 if(typeof v!=='string'||v.includes('\0')||Buffer.byteLength(v)>8192||Buffer.from(v,'utf8').toString('utf8')!==v)throw Error('INVALID_PARAMETER');
 return "'"+Array.from(Buffer.from(v,'utf8'),b=>'\\'+b.toString(8).padStart(3,'0')).join('')+"'";
}
export function bindCommand(sql,params){
 if(typeof sql!=='string'||/[;\\]/.test(sql)||!Array.isArray(params)||params.length>16)throw Error('UNSAFE_SQL');
 const slots=[...new Set([...sql.matchAll(/\$(\d+)/g)].map(m=>Number(m[1])))].sort((a,b)=>a-b);
 if(slots.length!==params.length||slots.some((n,i)=>n!==i+1))throw Error('PARAMETER_COUNT');
 if(!params.length)return sql+';';
 return sql+'\n\\bind '+params.map(encodeParameter).join(' ')+'\n\\g';
}
export function createPg17Pool({role,max=2,statements=[],env=process.env,adminFixture=false}={}){
 if(!(roles.has(role)||(role==='postgres'&&adminFixture===true))||!Number.isInteger(max)||max<1||max>4||!Array.isArray(statements)||statements.some(s=>typeof s!=='string'||/[;\\]/.test(s)))throw Error('FIXTURE_CONFIG');
 const id=verifyContainer(env),allowed=new Set(statements);let active=0,closed=false;const sessions=new Set();
 function connect(){
  if(closed||active>=max)return Promise.reject(Error('POOL_EXHAUSTED'));
  active++;
  const child=spawn('docker',[...args(id,role,'cai_js_e06_'+randomBytes(8).toString('hex')),'--csv','-P','footer=off'],{stdio:['pipe','pipe','pipe']});
  let released=false,pending=null,releasePromise,exited=false;
  const lines=createInterface({input:child.stdout,crlfDelay:Infinity});child.stderr.resume();
  const done=new Promise(resolve=>child.once('close',()=>{exited=true;resolve();}));
  const fail=()=>{if(pending){clearTimeout(pending.timer);pending.reject(Error('SESSION_FAILED'));pending=null;}};
  child.on('error',fail);child.on('exit',fail);child.stdin.on('error',fail);
  lines.on('line',line=>{
   if(!pending)return;
   if(line===pending.marker){const p=pending;pending=null;clearTimeout(p.timer);p.resolve(p.lines);return;}
   pending.bytes+=Buffer.byteLength(line)+1;if(pending.bytes>65536){fail();child.kill();return;}pending.lines.push(line);
  });
  function raw(command){
   if(released||pending||exited||child.exitCode!==null||child.signalCode!==null)return Promise.reject(Error('SESSION_UNAVAILABLE'));
   return new Promise((resolve,reject)=>{
    const marker='CAI_'+randomBytes(16).toString('hex');const timer=setTimeout(()=>{fail();child.kill();},8000);
    pending={marker,resolve,reject,timer,lines:[],bytes:0};child.stdin.write(command+'\n\\echo '+marker+'\n');
   });
  }
  const client={async query(sql,params=[]){
   if(!allowed.has(sql)&&!ctl.has(sql))throw Error('SQL_NOT_ALLOWLISTED');
   const command=bindCommand(sql,params);
   if(sql==='COMMIT'||sql==='ROLLBACK'||sql.startsWith('BEGIN ISOLATION LEVEL READ COMMITTED ')){
    // Capture actual server command tags, not a locally assumed ACK.
    const out=await raw('\\set QUIET off\n'+command+'\n\\set QUIET on');
    if(out.length!==1||!['BEGIN','COMMIT','ROLLBACK'].includes(out[0]))throw Error('TRANSACTION_ACK_MISSING');
    return {rows:[],command:out[0]};
   }
   return {rows:parseCsv((await raw(command)).join('\n'))};
  },release(){
   if(releasePromise)return releasePromise;
   released=true;fail();
   releasePromise=(async()=>{
    if(!exited){child.stdin.end('\\q\n');let killTimer,deadline;try{
     killTimer=setTimeout(()=>child.kill('SIGKILL'),1500);
     await Promise.race([done,new Promise((_,reject)=>{deadline=setTimeout(()=>reject(Error('SESSION_CLEANUP_UNCERTAIN')),4000);})]);
    }finally{clearTimeout(killTimer);clearTimeout(deadline);}}
   })().finally(()=>{const finish=()=>{if(sessions.delete(client))active--;};if(exited)finish();else child.once('close',finish);});
   return releasePromise;
  }};
  sessions.add(client);return Promise.resolve(client);
 }
 return Object.freeze({connect,async close(){closed=true;await Promise.all([...sessions].map(c=>c.release()));},get active(){return active;}});
}
function parseCsv(s){
 if(!s)return [];const records=[];let row=[],field='',quoted=false;
 for(let i=0;i<s.length;i++){const c=s[i];if(c==='"'){if(quoted&&s[i+1]==='"'){field+='"';i++;}else quoted=!quoted;}else if(!quoted&&(c===','||c==='\n')){row.push(field);field='';if(c==='\n'){records.push(row);row=[];}}else field+=c;}
 if(quoted)throw Error('INVALID_CSV');row.push(field);records.push(row);const header=records.shift();
 return records.map(r=>{if(r.length!==header.length)throw Error('INVALID_ROW');return Object.fromEntries(header.map((k,i)=>[k,r[i]]));});
}
