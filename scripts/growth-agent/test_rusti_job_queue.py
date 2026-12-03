import sys, tempfile, unittest, os, sqlite3, multiprocessing
from pathlib import Path
from unittest.mock import patch
from types import SimpleNamespace
sys.path.insert(0,str(Path(__file__).resolve().parent))
import rusti_job_queue as q
S='a'*40; P='b'*64; R='c'*64; D='d'*64
class Tests(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory();self.path=Path(self.tmp.name)/'rusti-jobs.sqlite3';self.j=q.JobQueue(self.path)
  self.disk=patch.object(q.os,'statvfs',return_value=SimpleNamespace(f_blocks=100,f_bavail=50));self.disk.start()
  self.clock=patch.object(q.time,'time',return_value=100);self.now=self.clock.start()
 def tearDown(self):self.j.close();self.clock.stop();self.disk.stop();self.tmp.cleanup()
 def add(self,i=1,source=S,policy=P):return self.j.enqueue(request_sha256=R,source_sha=source,policy_sha256=policy,thread_id=str(i))
 def test_duplicate_persists(self):
  jid,_,new=self.add();self.assertTrue(new);self.assertEqual(self.add(),(jid,'QUEUED',False));self.j.close();self.j=q.JobQueue(self.path);self.assertEqual(self.add(),(jid,'QUEUED',False))
 def test_bound_and_disk_pressure(self):
  for i in range(16):self.add(i)
  with self.assertRaisesRegex(q.QueueError,'QUEUE_FULL'):self.add(17)
  self.assertFalse(self.add(0)[2])
 def test_disk_pressure(self):
  with patch.object(q.os,'statvfs',return_value=SimpleNamespace(f_blocks=100,f_bavail=15)):
   with self.assertRaisesRegex(q.QueueError,'DISK_PRESSURE'):self.add()
  self.assertEqual(self.j.counts(),{})
 def test_one_worker_and_result(self):
  self.add(1);self.add(2);l=self.j.claim(source_sha=S);self.assertIsNotNone(l)
  other=q.JobQueue(self.path)
  try:self.assertIsNone(other.claim(source_sha=S))
  finally:other.close()
  self.assertTrue(self.j.finish(l,result_sha256=D));self.assertFalse(self.j.finish(l,result_sha256=D));self.assertEqual(self.j.counts(),{'DONE':1,'QUEUED':1})
 def test_expired_fencing_and_restart(self):
  self.add();a=self.j.claim(source_sha=S,lease_seconds=10);self.j.close();self.j=q.JobQueue(self.path);self.now.return_value=110
  self.assertFalse(self.j.finish(a,result_sha256=D));b=self.j.claim(source_sha=S,lease_seconds=10);self.assertEqual(b.attempts,2);self.assertNotEqual(a.token,b.token);self.assertFalse(self.j.finish(a,result_sha256=D));self.assertTrue(self.j.finish(b,result_sha256=D))
 def test_retry_limit(self):
  self.add()
  for i in range(3):self.now.return_value=100+i*10;self.assertEqual(self.j.claim(source_sha=S,lease_seconds=10).attempts,i+1)
  self.now.return_value=130;self.assertIsNone(self.j.claim(source_sha=S));self.assertEqual(self.j.counts(),{'FAILED':1})
 def test_source_mismatch(self):
  self.add(source='e'*40);self.assertIsNone(self.j.claim(source_sha=S));self.assertEqual(self.j.counts(),{'BLOCKED':1})
 def test_policy_identity(self):self.assertNotEqual(self.add(policy=P)[0],self.add(policy='f'*64)[0])
 def test_invalid_identity(self):
  with self.assertRaises(ValueError):self.add(source='not-sha')
  with self.assertRaises(ValueError):self.add(i='../other')
 def test_wrong_lease(self):
  self.add();a=self.j.claim(source_sha=S);from dataclasses import replace
  self.assertFalse(self.j.finish(replace(a,token='f'*64),result_sha256=D))
 def test_unsafe_path(self):
  with tempfile.TemporaryDirectory() as t:
   p=Path(t)/'rusti-jobs.sqlite3';p.symlink_to(self.path)
   with self.assertRaises(OSError):q.JobQueue(p)
   p.unlink();os.chmod(t,0o755)
   with self.assertRaisesRegex(ValueError,'PRIVATE_DIRECTORY_REQUIRED'):q.JobQueue(p)
 def test_no_token_or_payload_persisted(self):
  self.add();a=self.j.claim(source_sha=S);self.assertNotIn(a.token.encode(),self.path.read_bytes());self.assertNotIn('token',str(self.j.counts()))
if __name__=='__main__':unittest.main(verbosity=2)
