import { useEffect, useState } from 'react';

type Status = {state:string; logoAvailable:boolean; skillUploadAvailable:boolean};
const locked:Status={state:'NOT_PROVEN',logoAvailable:false,skillUploadAvailable:false};
export function AgentRaceProfilePanel(){
 const [status,setStatus]=useState<Status>(locked);
 const [message,setMessage]=useState('');
 const [busy,setBusy]=useState(false);
 useEffect(()=>{
  const controller=new AbortController();
  let revision=0;
  const refresh=async()=>{
   const current=++revision;setStatus(locked);
   try{
    const response=await fetch('/api/profile/agent-race/status',{credentials:'same-origin',cache:'no-store',signal:controller.signal,redirect:'error'});
    const data=response.ok?await response.json():null;
    if(!controller.signal.aborted&&current===revision&&data?.state==='GRANTED'&&data.logoAvailable===true)
      setStatus({state:'GRANTED',logoAvailable:true,skillUploadAvailable:data.skillUploadAvailable===true});
   }catch{/* fail closed */}
  };
  const onFocus=()=>void refresh();
  const onBlur=()=>{revision++;setStatus(locked);};
  void refresh();window.addEventListener('focus',onFocus);window.addEventListener('blur',onBlur);
  return()=>{controller.abort();window.removeEventListener('focus',onFocus);window.removeEventListener('blur',onBlur);};
 },[]);
 async function upload(file:File){
  if(busy||!status.skillUploadAvailable)return;
  if(file.type!=='application/json'||file.size<1||file.size>16384){setMessage('Nur JSON-Skill-Entwürfe bis 16 KiB.');return;}
  setBusy(true);setMessage('');
  try{
   const r=await fetch('/api/profile/agent-race/skill',{method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',headers:{'Content-Type':'application/json'},body:file});
   const v=r.ok?await r.json():null;
   if(v?.state!=='QUARANTINED'||v.executionAllowed!==false)throw Error('not verified');
   setMessage('Datei in privater Quarantäne. Keine Ausführungsfreigabe.');
  }catch{setMessage('Upload nicht bestätigt. Kein Skill aktiviert.');}
  finally{setBusy(false);}
 }
 return <section aria-label="Privater AgentRunner Profile Hub" className="rounded-2xl border border-cyan-400/40 bg-brand-canvas p-4">
  <h2 className="font-bold text-cyan-200">AgentRunner · Profile Hub</h2>
  <p role="status" className="mt-2 text-sm">{status.logoAvailable?'Serverseitige Missionsfreigabe bestätigt.':'Logo-Generator gesperrt: serverseitiger Missionsnachweis fehlt.'}</p>
  {status.logoAvailable&&<a className="mt-2 block min-h-11 underline text-cyan-200" href="/api/profile/agent-race/logo.svg" target="_blank" rel="noopener noreferrer">Privates Universe-7 Logo generieren</a>}
  <h3 className="mt-3 font-semibold">Deep File Protection · Agent Skill Upload</h3>
  <p className="mt-1 text-sm">JSON-Entwürfe werden serverseitig geprüft, privat quarantänisiert und niemals automatisch ausgeführt.</p>
  <input type="file" aria-label="Agent Skill als JSON auswählen" accept="application/json,.json" disabled={busy||!status.skillUploadAvailable} className="mt-3 block w-full text-sm" onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)void upload(file);}}/>
  {!status.skillUploadAvailable&&<p className="text-sm">Upload gesperrt: Quarantäne- und Scan-Readback erforderlich.</p>}
  {message&&<p role="status" className="mt-2 text-sm">{message}</p>}
 </section>;
}
