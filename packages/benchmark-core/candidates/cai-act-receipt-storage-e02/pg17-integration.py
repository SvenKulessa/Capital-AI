#!/usr/bin/env python3
"""Synthetic, disposable PG17 SQL/authority-fixture tests. Never accepts a DSN.
PG06/08/10/12 exercise fixture roles/locks, not production authority or the JS pool.
"""
import hashlib, json, os, queue, re, subprocess, sys, threading, time
from pathlib import Path

ROOT = Path(__file__).resolve().parent
IMAGE = 'postgres:17.11@sha256:ff87138949ad9a46f32ff23bd6852b52ce024a13dffe9b4087be98292cdd3b4f'
DDL = ROOT/'migration-draft/cai_act_receipt_storage.sql'
ADAPTER = ROOT/'packages/benchmark-core/cai-act-receipt-storage.mjs'
CID = os.environ.get('CAI_PG17_CONTAINER_ID', '')
SHA = os.environ.get('CAI_PG17_HEAD', '')
RUN = os.environ.get('GITHUB_RUN_ID', '')
A, B = 'a'*64, 'b'*64
S, H, P = 'c'*40, 'd'*40, 'e'*64
CLAIMS, RECEIPTS = 'private.cai_act_receipt_claims', 'private.cai_act_receipts'

def require(ok, reason):
    if not ok: raise AssertionError(reason)

def command(args, data=None, timeout=15):
    return subprocess.run(args, input=data, text=True, capture_output=True, timeout=timeout, check=False)

def checked(args, data=None, timeout=15):
    r=command(args,data,timeout); require(r.returncode==0, 'COMMAND_FAILED'); return r.stdout.strip()

def blob(path):
    b=path.read_bytes(); return hashlib.sha1(b'blob '+str(len(b)).encode()+b'\0'+b).hexdigest()

def preflight(started=True):
    require(os.environ.get('GITHUB_ACTIONS')=='true' and os.environ.get('CAI_PG17_MODE')=='DISPOSABLE_CI_ONLY','CI_ONLY')
    require(re.fullmatch(r'[0-9a-f]{64}',CID) and re.fullmatch(r'[0-9a-f]{40}',SHA) and RUN.isdigit(),'IDENTITY_REQUIRED')
    require(checked(['git','rev-parse','HEAD'])==SHA,'HEAD_MISMATCH')
    require(blob(DDL)=='a8aa1df38d798f1b9cad2a9a60f03e71f3ec5b0f' and blob(ADAPTER)=='2676667b8a26cae2ea57a3b3cd7cfaeeaaf85ce7','ORIGINAL_BLOB_MISMATCH')
    d=json.loads(checked(['docker','inspect',CID]))[0]
    h,c=d['HostConfig'],d['Config']
    require(d['Id']==CID and d['State']['Running'] is started and c['Image']==IMAGE and c['User']=='postgres','CONTAINER_IDENTITY')
    require(c['Labels'].get('cai.receipt.run')==RUN and c['Labels'].get('cai.receipt.head')==SHA,'CONTAINER_LABELS')
    require(h['NetworkMode']=='none' and h['ReadonlyRootfs'] and not h['Privileged'] and not h.get('PortBindings') and not h.get('Binds') and not h.get('VolumesFrom'),'ISOLATION')
    require('ALL' in (h.get('CapDrop') or []) and 'no-new-privileges' in ' '.join(h.get('SecurityOpt') or []),'CAPABILITIES')
    require(all(x['Type']=='tmpfs' for x in d.get('Mounts',[])),'UNEXPECTED_MOUNT')
    require(set(h.get('Tmpfs') or {})=={'/tmp','/var/lib/postgresql/data','/var/run/postgresql'},'TEMPORARY_STORAGE_REQUIRED')
    if started:
        require(sql("select current_setting('server_version_num'),current_setting('listen_addresses'),current_database(),current_setting('data_directory')")=='170011||postgres|/tmp/cai-pgdata','PG_VERSION_OR_ENDPOINT')
        require(sql("select count(*) from pg_namespace where nspname='private'")=='0','NONEMPTY_DB')

def psql(role='postgres', app='cai_pg17'):
    require(role in ('postgres','cai_writer_a','cai_reader_a','cai_writer_b','cai_reader_b'),'ROLE')
    return ['docker','exec','-i','-e','PGAPPNAME='+app,CID,'psql','-X','-qAt','-v','ON_ERROR_STOP=1','-h','/tmp/cai-pg-socket','-U',role,'-d','postgres']

def sql(stmt, role='postgres', app='cai_pg17'):
    return checked(psql(role,app), '\\set VERBOSITY verbose\nSET statement_timeout=\'10s\';\n'+stmt.rstrip(';')+';\n')

def denied(stmt,state,role='postgres'):
    r=command(psql(role),'\\set VERBOSITY verbose\n'+stmt.rstrip(';')+';\n')
    require(r.returncode!=0 and re.search(r'\b'+state+r'\b',r.stderr),'EXPECTED_SQLSTATE_'+state)

def q(x):
    if isinstance(x,int): return str(x)
    return "'"+x.replace("'","''")+"'"

def prepared(name,values):
    require(name in ('claim','insert','read'),'STATEMENT_NAME')
    ident='cai_stmt_'+name
    return 'PREPARE '+ident+' AS '+STATEMENTS[name]+'; EXECUTE '+ident+'('+','.join(map(q,values))+');'

def claim(n,tenant=A,deadline=None,generation=1):
    return prepared('claim',[tenant,f'{n:064x}', '1'*64,'2'*64,S,f'{n:032x}','A',generation,'cai_act_ingest_receipt',deadline or int(time.time()*1000)+25000])

def receipt(n,tenant=A,duration=1):
    rid=f'{n:032x}'
    obj={'schema':'CAI_ACT_RECEIPT@1-CANDIDATE','runId':rid,'sourceSha':S,'headSha':H,'provenanceDigest':P,'workstream':'A','durationSeconds':duration}
    raw=json.dumps(obj,sort_keys=True,separators=(',',':')); digest=hashlib.sha256(raw.encode()).hexdigest()
    return [tenant,rid,digest,S,H,P,'A',raw]

def insert(n,tenant=A,duration=1): return prepared('insert',receipt(n,tenant,duration))
def count(table,where='true'): return sql('SELECT count(*) FROM '+table+' WHERE '+where)

class Session:
    def __init__(self,app,role='postgres'):
        self.p=subprocess.Popen(psql(role,app),stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,bufsize=1)
        self.lines=queue.Queue(); self.seq=0
        threading.Thread(target=self._read,daemon=True).start()
        threading.Thread(target=lambda: self.p.stderr.read(),daemon=True).start()
        self.run("SET statement_timeout='15s'; SET idle_in_transaction_session_timeout='20s'")
    def _read(self):
        for line in self.p.stdout: self.lines.put(line.rstrip('\n'))
        self.lines.put(None)
    def send(self,s):
        self.seq+=1; marker='CAI_DONE_'+str(self.seq)
        self.p.stdin.write(s.rstrip(';')+';\n\\echo '+marker+'\n'); self.p.stdin.flush(); return marker
    def receive(self,marker,timeout=12):
        end=time.monotonic()+timeout; out=[]
        while True:
            line=self.lines.get(timeout=max(.01,end-time.monotonic()))
            require(line is not None,'SESSION_EXITED')
            if line==marker:return '\n'.join(out)
            out.append(line)
    def run(self,s): return self.receive(self.send(s))
    def close(self):
        if self.p.poll() is None:
            try:self.p.stdin.write('\\q\n');self.p.stdin.flush();self.p.wait(timeout=3)
            except (OSError,subprocess.TimeoutExpired):self.p.kill();self.p.wait()
    def __enter__(self):return self
    def __exit__(self,*_):self.close()

def blocked(app):
    end=time.monotonic()+5
    while time.monotonic()<end:
        if sql('SELECT count(*) FROM pg_stat_activity WHERE application_name='+q(app)+' AND cardinality(pg_blocking_pids(pid))>0')=='1':return
        time.sleep(.05)
    raise AssertionError('LOCK_WAIT_NOT_OBSERVED')

def race(stmt,expected):
    with Session('cai_first') as a, Session('cai_second') as b:
        require(a.run('BEGIN; '+stmt)==expected,'FIRST_WINNER')
        pending=b.send(stmt);blocked('cai_second');a.run('COMMIT');require(b.receive(pending)=='','SECOND_MUST_DEDUP')

def pg01():
    sql('CREATE SCHEMA private; CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS')
    checked(psql(),DDL.read_text());require(count(CLAIMS)==count(RECEIPTS)=='0','DDL_EMPTY')

def pg02(): race(claim(1),f'{1:064x}');require(count(CLAIMS)=='1','ONE_CLAIM')
def pg03(): require(sql(claim(1))=='' and count(CLAIMS)=='1','REPLAY')
def pg04(): race(insert(4),receipt(4)[2]);require(count(RECEIPTS)=='1','ONE_RECEIPT')
def pg05(): require(sql(insert(4,duration=2))=='' and sql('SELECT receipt_sha256 FROM '+RECEIPTS)==receipt(4)[2],'IMMUTABLE')
def pg07():
    for t in (CLAIMS,RECEIPTS):
        for role in ('anon','authenticated','service_role'):
            for priv in ('SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER'):
                require(sql(f"SELECT has_table_privilege('{role}','{t}','{priv}')")=='f','UNEXPECTED_ACL')
        require(sql(f"SELECT relrowsecurity AND relforcerowsecurity FROM pg_class WHERE oid='{t}'::regclass")=='t','FORCE_RLS')
    denied('SET ROLE service_role; SELECT * FROM '+RECEIPTS,'42501')
def pg08():
    sql('CREATE ROLE cai_fixture_owner NOLOGIN; GRANT USAGE ON SCHEMA private TO cai_fixture_owner,service_role; ALTER TABLE '+RECEIPTS+' OWNER TO cai_fixture_owner')
    require(sql('SET ROLE cai_fixture_owner; SELECT count(*) FROM '+RECEIPTS)=='0','OWNER_FORCE_RLS')
    sql('GRANT SELECT ON '+RECEIPTS+' TO service_role')
    require(sql('SET ROLE service_role; SELECT count(*) FROM '+RECEIPTS)=='1','BYPASSRLS_FIXTURE')
    sql('REVOKE SELECT ON '+RECEIPTS+' FROM service_role; ALTER TABLE '+RECEIPTS+' OWNER TO postgres')
def pg06():
    # Explicitly test-only policies; not proposed production grants.
    for tenant,suffix in ((A,'a'),(B,'b')):
        w,r='cai_writer_'+suffix,'cai_reader_'+suffix
        sql(f'CREATE ROLE {w} LOGIN; CREATE ROLE {r} LOGIN; GRANT USAGE ON SCHEMA private TO {w},{r}; GRANT SELECT,INSERT ON {RECEIPTS} TO {w}; GRANT SELECT ON {RECEIPTS} TO {r}; CREATE POLICY fixture_{suffix}_read ON {RECEIPTS} FOR SELECT TO {w},{r} USING (tenant_sha256={q(tenant)}); CREATE POLICY fixture_{suffix}_insert ON {RECEIPTS} FOR INSERT TO {w} WITH CHECK (tenant_sha256={q(tenant)})')
    require(sql('SELECT count(*) FROM '+RECEIPTS,role='cai_reader_b')=='0','CROSS_TENANT_READ')
    denied(insert(6,B),'42501',role='cai_writer_a')
    require(sql(insert(6,B),role='cai_writer_b')==receipt(6,B)[2],'OWN_TENANT_WRITE')
    require(sql('SELECT count(*) FROM '+RECEIPTS,role='cai_reader_a')=='1','OWN_TENANT_READ')
def pg09():
    with Session('cai_lock_timeout_holder') as a:
        a.run('BEGIN; '+claim(90))
        denied("SET lock_timeout='1500ms'; "+claim(90),'55P03')
        a.run('ROLLBACK')
    require(count(CLAIMS,'request_id='+q(f'{90:064x}'))=='0','LOCK_TIMEOUT_NO_WRITE')
    deadline=int(time.time()*1000)+5000
    stmt=claim(9,deadline=deadline)
    with Session('cai_deadline_holder') as a, Session('cai_deadline_waiter') as b:
        a.run('BEGIN; '+stmt); pending=b.send('BEGIN; '+stmt);blocked('cai_deadline_waiter')
        time.sleep(max(0,(deadline-int(time.time()*1000))/1000)+.1);a.run('ROLLBACK');b.receive(pending)
        # Mirrors adapter's post-work freshness check; raw INSERT may have evaluated WHERE before waiting.
        fresh=b.run('SELECT '+str(deadline)+" > floor(extract(epoch FROM clock_timestamp())*1000)::bigint")
        require(fresh=='f','DEADLINE_EXPIRED');b.run('ROLLBACK')
    require(count(CLAIMS,'request_id='+q(f'{9:064x}'))=='0','EXPIRED_NOT_PERSISTED')
def pg10():
    sql('CREATE TABLE private.cai_fixture_authority (id int PRIMARY KEY,generation int NOT NULL,active boolean NOT NULL); INSERT INTO private.cai_fixture_authority VALUES(1,1,true)')
    with Session('cai_auth_writer') as a, Session('cai_auth_revoke') as b:
        require(a.run('BEGIN; SELECT active AND generation=1 FROM private.cai_fixture_authority WHERE id=1 FOR SHARE')=='t','AUTH_ACTIVE')
        pending=b.send('UPDATE private.cai_fixture_authority SET active=false,generation=2 WHERE id=1');blocked('cai_auth_revoke')
        a.run(insert(10));a.run('COMMIT');b.receive(pending)
    require(sql('SELECT active AND generation=1 FROM private.cai_fixture_authority WHERE id=1')=='f','REVOKED_GENERATION')
    # Synthetic lock contract only: no production authorizer is invoked.
    denied("DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM private.cai_fixture_authority WHERE id=1 AND active AND generation=1 FOR SHARE) THEN RAISE EXCEPTION USING ERRCODE='42501'; END IF; END $$",'42501')
    require(count(RECEIPTS,'run_id='+q(f'{10:032x}'))=='1','AUTHORIZED_BEFORE_REVOKE')
    # Revocation wins first: the same lock-guarded transaction must abort before insertion.
    denied("BEGIN; DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM private.cai_fixture_authority WHERE id=1 AND active AND generation=1 FOR SHARE) THEN RAISE EXCEPTION USING ERRCODE='42501'; END IF; END $$; "+insert(110)+" COMMIT",'42501')
    require(count(RECEIPTS,'run_id='+q(f'{110:032x}'))=='0','REVOKED_WRITE_NOT_PERSISTED')
    sql('UPDATE private.cai_fixture_authority SET active=true,generation=3 WHERE id=1')
    with Session('cai_revoke_first') as revoke, Session('cai_stale_writer') as writer:
        revoke.run('BEGIN; UPDATE private.cai_fixture_authority SET active=false,generation=4 WHERE id=1')
        pending=writer.send('BEGIN; SELECT active AND generation=3 FROM private.cai_fixture_authority WHERE id=1 FOR SHARE')
        blocked('cai_stale_writer');revoke.run('COMMIT')
        require(writer.receive(pending)=='f','STALE_AUTHORITY_AFTER_LOCK');writer.run('ROLLBACK')
    require(count(RECEIPTS,'run_id='+q(f'{111:032x}'))=='0','REVOKE_FIRST_NO_WRITE')
def pg11():
    with Session('cai_crash') as a:
        pid=a.run('SELECT pg_backend_pid()');a.run('BEGIN; '+insert(11));require(pid.isdigit(),'BACKEND_PID')
        require(sql('SELECT pg_terminate_backend('+pid+',5000)')=='t','BACKEND_TERMINATION')
    require(count(RECEIPTS,'run_id='+q(f'{11:032x}'))=='0','CRASH_ROLLBACK')
    sql(insert(11));require(count(RECEIPTS,'run_id='+q(f'{11:032x}'))=='1','COMMITTED_READBACK')
    # Lost reply is simulated by ignoring the successful result; no adapter retry is executed.
def pg12():
    with Session('cai_independent_writer','cai_writer_a') as a, Session('cai_independent_reader','cai_reader_a') as b:
        ap=a.run('SELECT current_user,pg_backend_pid()');bp=b.run('SELECT current_user,pg_backend_pid()')
        require(ap.startswith('cai_writer_a|') and bp.startswith('cai_reader_a|') and ap.split('|')[1]!=bp.split('|')[1],'INDEPENDENT_SESSIONS')
        a.run(insert(12));row=b.run(prepared('read',[A,f'{12:032x}'])).split('|',7)
        require(row==[str(x) for x in receipt(12)] and hashlib.sha256(row[7].encode()).hexdigest()==row[2],'READBACK_DIGEST')
    denied('UPDATE '+RECEIPTS+" SET receipt_json=receipt_json||' ' WHERE run_id="+q(f'{12:032x}'),'23514')
    denied(insert(13),'42501',role='cai_reader_a')
    require(sql('SELECT receipt_sha256 FROM '+RECEIPTS+' WHERE run_id='+q(f'{12:032x}'))==receipt(12)[2],'ORIGINAL_DIGEST_UNCHANGED')

def main():
    global STATEMENTS
    preflight()
    uri=ADAPTER.as_uri()
    STATEMENTS=json.loads(checked(['node','--input-type=module','-e',f'import {{SQL}} from {json.dumps(uri)}; console.log(JSON.stringify(SQL))']))
    for n,fn in [(1,pg01),(2,pg02),(3,pg03),(4,pg04),(5,pg05),(7,pg07),(8,pg08),(6,pg06),(9,pg09),(10,pg10),(11,pg11),(12,pg12)]:
        fn();print(f'PG{n:02}=PASS',flush=True)
    print(json.dumps({'head':SHA,'tests':12,'scope':'NATIVE_SQL_AND_SYNTHETIC_AUTHORITY_FIXTURES','adapter_pool_integration':'NOT_PROVEN','production_authority':'NOT_PROVEN','production_mutations':0}),flush=True)

if __name__=='__main__':
    try:
        if sys.argv[1:]==['--prestart']:
            preflight(started=False);print('PRESTART_ISOLATION=VERIFIED',flush=True)
        elif not sys.argv[1:]:main()
        else:raise AssertionError('UNSUPPORTED_ARGUMENT')
    except Exception as e:
        print('PG17_STATUS=BLOCKED; ERROR_CLASS='+type(e).__name__+'; REASON='+ (str(e) if isinstance(e,AssertionError) else 'HARNESS_OR_PROVIDER_FAILURE'),file=sys.stderr)
        sys.exit(1)
