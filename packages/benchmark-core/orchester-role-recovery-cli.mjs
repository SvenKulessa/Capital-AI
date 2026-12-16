// Explicit operator invocation only. Stage a new private file, never replace the
// live registry. Storage adapter owns CAS/versioning and subsequent readback.
import { constants, openSync, closeSync, fstatSync, readFileSync, writeFileSync, fsyncSync, realpathSync, statSync } from 'node:fs';
import { join, relative, isAbsolute, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { prepareRoleRecovery, verifyRoleRecoveryReadback } from './orchester-role-recovery.mjs';

const root = realpathSync(fileURLToPath(new URL('../..',import.meta.url)));
const registryName = 'ORCHESTER_TARGET_CHAT_REGISTRY.json';
const max = 256 * 1024;
function check(ok) { if (!ok) throw new Error('PRIVATE_FILE_REQUIREMENT'); }
function privateDirectory(path) {
  check(typeof path === 'string' && isAbsolute(path) && typeof process.getuid === 'function' &&
    typeof constants.O_NOFOLLOW === 'number');
  const dir = realpathSync(path);
  const rel = relative(root,dir);
  check(rel !== '' && (rel === '..' || rel.startsWith('..'+(process.platform==='win32'?'\\':'/')) || isAbsolute(rel)));
  const stat = statSync(dir);
  check(stat.isDirectory() && stat.uid === process.getuid() && !(stat.mode & 0o077));
  return dir;
}
function readPrivate(dir,name) {
  const fd = openSync(join(dir,name),constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  try {
    const s = fstatSync(fd);
    check(s.isFile() && s.uid === process.getuid() && !(s.mode & 0o077) && s.nlink === 1 &&
      s.size > 0 && s.size <= max);
    const bytes = readFileSync(fd);
    check(bytes.length > 0 && bytes.length <= max);
    return bytes;
  } finally { closeSync(fd); }
}
function json(bytes) {
  try { return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes)); }
  catch { throw new Error('PRIVATE_JSON_INVALID'); }
}
function stage(dir,bytes) {
  const fd = openSync(join(dir,'ORCHESTER_TARGET_CHAT_REGISTRY.next.json'),
    constants.O_WRONLY|constants.O_CREAT|constants.O_EXCL|constants.O_NOFOLLOW,0o600);
  try { writeFileSync(fd,bytes); fsyncSync(fd); } finally { closeSync(fd); }
}
export function runRecoveryCli(args) {
  check(args.length === 2 && ['prepare','verify'].includes(args[0]));
  const dir = privateDirectory(args[1]);
  const bytes = readPrivate(dir,registryName);
  if (args[0] === 'prepare') {
    const request = json(readPrivate(dir,'recovery-request.json'));
    const {candidateBytes,receipt} = prepareRoleRecovery(bytes,request,Date.now());
    stage(dir,candidateBytes);
    return receipt;
  }
  return verifyRoleRecoveryReadback(bytes,json(readPrivate(dir,'recovery-receipt.json')));
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { console.log(JSON.stringify(runRecoveryCli(process.argv.slice(2)))); }
  catch (error) {
    // Never print file paths, raw URLs, JSON payloads or stack traces.
    const code = error?.message;
    console.error(typeof code === 'string' && /^[A-Z][A-Z_]{1,63}$/.test(code) ? code : 'RECOVERY_FAILED');
    process.exitCode = 1;
  }
}
