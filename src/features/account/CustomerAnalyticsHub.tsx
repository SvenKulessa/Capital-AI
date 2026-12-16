import {projectCustomerUpdateHistory,type UpdateHistory} from './analyticsHubModel';
import {useEffect,useState} from 'react';
export function CustomerAnalyticsHub({userId}:{userId:string}){
 const [status,setStatus]=useState('NOT_PROVEN');
 const [history,setHistory]=useState<UpdateHistory|null>(null);
 useEffect(()=>{
  let disposed=false,seq=0;let controller:AbortController|null=null;
  const clear=()=>{seq++;controller?.abort();setStatus('NOT_PROVEN');setHistory(null);};
  const load=async()=>{clear();if(disposed||document.visibilityState==='hidden')return;const n=seq;controller=new AbortController();const signal=controller.signal;
   try{const response=await fetch('/api/profile/analytics-hub/customer',{credentials:'same-origin',cache:'no-store',signal});const b=response.ok?await response.json():null;
    const projected=projectCustomerUpdateHistory(b,userId,Date.now());
    if(!disposed&&n===seq&&!signal.aborted&&projected){setStatus('Produktberechtigung: '+projected.productEntitlement);setHistory(projected.history);}
   }catch{/* fail closed */}
  };const visibility=()=>{if(document.visibilityState==='visible')void load();else clear();};
  void load();window.addEventListener('focus',load);window.addEventListener('blur',clear);document.addEventListener('visibilitychange',visibility);
  return()=>{disposed=true;controller?.abort();window.removeEventListener('focus',load);window.removeEventListener('blur',clear);document.removeEventListener('visibilitychange',visibility);};
 },[userId]);
 return <section aria-label="Persönlicher Analytics Hub" className="space-y-3 rounded-xl border border-slate-700 p-4"><h2 className="text-xl font-bold">Mein Analytics Hub</h2><p role="status">{status}</p><h3 className="font-semibold">Eigene Plugin-Update-Historie</h3>{history?.state==='READ_ONLY'&&history.rows.length>0?<ul className="space-y-2">{history.rows.map(row=><li key={row.receiptId} className="break-all text-sm">{row.version} · {row.state}<br/>{row.sourceSha}<br/>SHA256: {row.artifactDigest}<br/><time dateTime={new Date(row.observedAt).toISOString()}>{new Date(row.observedAt).toLocaleString('de-DE')}</time></li>)}</ul>:<p>Keine verifizierten Receipts verfügbar.</p>}<p>Keine internen Owner-Daten.</p></section>;
}
