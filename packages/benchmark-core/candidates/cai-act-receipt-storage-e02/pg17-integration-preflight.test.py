"""Offline guard and SQL construction tests; no Docker, DB, or network."""
import importlib.util, unittest, os, json
from pathlib import Path
from unittest.mock import patch
p=Path(__file__).with_name('pg17-integration.py')
spec=importlib.util.spec_from_file_location('pg17_harness',p)
h=importlib.util.module_from_spec(spec);spec.loader.exec_module(h)

class Guard(unittest.TestCase):
    def setUp(self):
        self.cid='a'*64;self.sha='b'*40;self.run='123'
        self.env=patch.dict(os.environ,{'GITHUB_ACTIONS':'true','CAI_PG17_MODE':'DISPOSABLE_CI_ONLY'},clear=True);self.env.start();self.addCleanup(self.env.stop)
        self.vars=patch.multiple(h,CID=self.cid,SHA=self.sha,RUN=self.run);self.vars.start();self.addCleanup(self.vars.stop)
        self.inspection={'Id':self.cid,'State':{'Running':True},'Config':{'Image':h.IMAGE,'User':'postgres','Labels':{'cai.receipt.run':self.run,'cai.receipt.head':self.sha}},'HostConfig':{'NetworkMode':'none','ReadonlyRootfs':True,'Privileged':False,'PortBindings':{},'Binds':None,'VolumesFrom':None,'CapDrop':['ALL'],'SecurityOpt':['no-new-privileges'],'Tmpfs':{'/tmp':'rw','/var/lib/postgresql/data':'rw','/var/run/postgresql':'rw'}},'Mounts':[]}
    def checked(self,args,*a,**k):
        if args[:2]==['git','rev-parse']:return self.sha
        if args[:2]==['docker','inspect']:return json.dumps([self.inspection])
        raise AssertionError('UNEXPECTED_COMMAND')
    def verify(self):
        with patch.object(h,'checked',side_effect=self.checked),patch.object(h,'blob',side_effect=['a8aa1df38d798f1b9cad2a9a60f03e71f3ec5b0f','2676667b8a26cae2ea57a3b3cd7cfaeeaaf85ce7']),patch.object(h,'sql',side_effect=['170011||postgres|/tmp/cai-pgdata','0']) as sql:
            h.preflight();self.assertEqual(sql.call_count,2)
    def reject(self,reason):
        with patch.object(h,'checked',side_effect=self.checked),patch.object(h,'blob',side_effect=['a8aa1df38d798f1b9cad2a9a60f03e71f3ec5b0f','2676667b8a26cae2ea57a3b3cd7cfaeeaaf85ce7']),patch.object(h,'sql') as sql:
            with self.assertRaisesRegex(AssertionError,reason):h.preflight()
            sql.assert_not_called()
    def test_valid_fixture(self):self.verify()
    def test_no_ci(self):os.environ['GITHUB_ACTIONS']='false';self.reject('CI_ONLY')
    def test_no_mode(self):os.environ.pop('CAI_PG17_MODE');self.reject('CI_ONLY')
    def test_prestart(self):
        self.inspection['State']['Running']=False
        with patch.object(h,'checked',side_effect=self.checked),patch.object(h,'blob',side_effect=['a8aa1df38d798f1b9cad2a9a60f03e71f3ec5b0f','2676667b8a26cae2ea57a3b3cd7cfaeeaaf85ce7']),patch.object(h,'sql') as sql:
            h.preflight(started=False);sql.assert_not_called()
    def test_tmpfs_missing(self):self.inspection['HostConfig']['Tmpfs']={};self.reject('TEMPORARY_STORAGE_REQUIRED')
    def test_bad_container_id(self):
        with patch.object(h,'CID','bad'):self.reject('IDENTITY_REQUIRED')
    def test_wrong_image(self):self.inspection['Config']['Image']='other';self.reject('CONTAINER_IDENTITY')
    def test_root_user(self):self.inspection['Config']['User']='root';self.reject('CONTAINER_IDENTITY')
    def test_wrong_head_label(self):self.inspection['Config']['Labels']['cai.receipt.head']='c'*40;self.reject('CONTAINER_LABELS')
    def test_network(self):self.inspection['HostConfig']['NetworkMode']='bridge';self.reject('ISOLATION')
    def test_ports(self):self.inspection['HostConfig']['PortBindings']={'5432/tcp':[{}]};self.reject('ISOLATION')
    def test_writable_root(self):self.inspection['HostConfig']['ReadonlyRootfs']=False;self.reject('ISOLATION')
    def test_privileged(self):self.inspection['HostConfig']['Privileged']=True;self.reject('ISOLATION')
    def test_bind(self):self.inspection['Mounts']=[{'Type':'bind'}];self.reject('UNEXPECTED_MOUNT')
    def test_capabilities(self):self.inspection['HostConfig']['CapDrop']=[];self.reject('CAPABILITIES')
    def test_no_external_role(self):
        with self.assertRaisesRegex(AssertionError,'ROLE'):h.psql('service_role')
    def test_no_external_connection(self):
        a=h.psql('cai_reader_a');self.assertIn('/tmp/cai-pg-socket',a);self.assertNotIn('PGHOST',str(a));self.assertIn('postgres',a)
    def test_quote(self):self.assertEqual(h.q("a'b"),"'a''b'")
    def test_bad_statement(self):
        with self.assertRaisesRegex(AssertionError,'STATEMENT_NAME'):h.prepared('bad',[])
    def test_receipt_digest(self):
        r=h.receipt(12);self.assertEqual(h.hashlib.sha256(r[7].encode()).hexdigest(),r[2]);self.assertEqual(json.loads(r[7])['runId'],r[1])

if __name__=='__main__':unittest.main(verbosity=2)
