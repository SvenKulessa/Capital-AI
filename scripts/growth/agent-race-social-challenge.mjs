#!/usr/bin/env node
// Offline PLAN only; never reads tokens, calls a provider or asserts identity/rights.
import { readFile, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { buildRaceSocialDraft } from '../../server/agent-race/dashboard.mjs';
const args=process.argv.slice(2);
try{
 if(args.length!==6)throw Error('USAGE');
 const opts=new Map();for(let i=0;i<args.length;i+=2){if(!['--name','--avatar','--video'].includes(args[i])||opts.has(args[i]))throw Error('USAGE');opts.set(args[i],args[i+1]);}
 async function fileHash(path,kind){
  if(!path)throw Error('ASSET_REQUIRED');
  const s=await stat(path);if(!s.isFile()||s.size<16||s.size>50_000_000)throw Error('ASSET_SIZE');
  const b=await readFile(path);if(b.length!==s.size||b.length>50_000_000)throw Error('ASSET_CHANGED');
  if(kind==='png'?b.subarray(0,8).toString('hex')!=='89504e470d0a1a0a':b.subarray(4,8).toString()!=='ftyp')throw Error('ASSET_FORMAT');
  return createHash('sha256').update(b).digest('hex');
 }
 const output=buildRaceSocialDraft({name:opts.get('--name'),avatarSha256:await fileHash(opts.get('--avatar'),'png'),videoSha256:await fileHash(opts.get('--video'),'mp4')});
 console.log(JSON.stringify(output,null,2));
}catch{console.error('RACE_SOCIAL_PLAN_BLOCKED: use --name NAME --avatar FILE.png --video FILE.mp4');process.exitCode=2}
