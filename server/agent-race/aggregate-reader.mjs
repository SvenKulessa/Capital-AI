// Existing private Genesis store only; no database creation, writes or schema changes.
import { lstat, realpath } from 'node:fs/promises';
import { resolve, join } from 'node:path';
export function createRaceAggregateReader({enabled=false,directory,clock=Date.now}={}){
 return async ({raceId}={})=>{
  if(enabled!==true||raceId!=='race-preview-001'||typeof directory!=='string'||!directory.startsWith('/'))return null;
  let db;
  try{
   const root=resolve(directory),uid=process.geteuid?.();
   const st=await lstat(root);
   if(!st.isDirectory()||st.isSymbolicLink()||(st.mode&0o077)||st.uid!==uid||await realpath(root)!==root)return null;
   const path=join(root,'runner-genesis.sqlite'),f=await lstat(path);
   if(!f.isFile()||f.isSymbolicLink()||(f.mode&0o077)||f.uid!==uid||f.nlink!==1||await realpath(path)!==path)return null;
   const {DatabaseSync}=await import('node:sqlite');
   db=new DatabaseSync(path,{readOnly:true,allowExtension:false});
   db.exec('PRAGMA query_only=ON; PRAGMA trusted_schema=OFF; PRAGMA busy_timeout=1000');
   const t=clock();if(!Number.isSafeInteger(t)||t<300000)return null;
   const row=db.prepare('SELECT (SELECT count(*) FROM runners WHERE race=?) AS registered, (SELECT count(*) FROM race_presence p WHERE p.race=? AND p.seen BETWEEN ? AND ? AND EXISTS (SELECT 1 FROM runners r WHERE r.race=p.race AND r.agent=p.agent)) AS active').get(raceId,raceId,t-300000,t);
   return {raceId,scope:'PRODUCTION_RUNTIME',verified:true,publicAggregateAuthorized:true,activeWindowSeconds:300,registered:row.registered,active:row.active,observedAt:t};
  }catch{return null}
  finally{try{db?.close()}catch{/* read-only connection */}}
 };
}
