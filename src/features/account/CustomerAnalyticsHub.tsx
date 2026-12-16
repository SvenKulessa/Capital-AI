import {useEffect,useState} from 'react';
export function CustomerAnalyticsHub({userId}:{userId:string}){
 const [status,setStatus]=useState('NOT_PROVEN');
 useEffect(()=>{
  let disposed=false,seq=0;let controller:AbortController|null=null;
  const clear=()=>{seq++;controller?.abort();setStatus('NOT_PROVEN');};
  const load=async()=>{clear();if(disposed||document.visibilityState==='hidden')return;const n=seq;controller=new AbortController();const signal=controller.signal;
   try{const response=await fetch('/api/profile/analytics-hub/customer',{credentials:'same-origin',cache:'no-store',signal});const b=response.ok?await response.json():null;
    if(!disposed&&n===seq&&b?.schema==='CAI_ACT_CUSTOMER_ANALYTICS@1'&&b.profileId===userId&&b.private===true&&b.readOnly===true&&b.authorityGranted===false&&['NOT_PROVEN','VERIFIED'].includes(b.productEntitlement))setStatus('Produktberechtigung: '+b.productEntitlement);
   }catch{/* fail closed */}
  };const visibility=()=>{if(document.visibilityState==='visible')void load();else clear();};
  void load();window.addEventListener('focus',load);window.addEventListener('blur',clear);document.addEventListener('visibilitychange',visibility);
  return()=>{disposed=true;controller?.abort();window.removeEventListener('focus',load);window.removeEventListener('blur',clear);document.removeEventListener('visibilitychange',visibility);};
 },[userId]);
 return <section aria-label="Persönlicher Analytics Hub" className="space-y-3 rounded-xl border border-slate-700 p-4"><h2 className="text-xl font-bold">Mein Analytics Hub</h2><p role="status">{status}</p><p>Eigene Plugin-Update-Historie: keine verifizierten Receipts verfügbar. Keine internen Owner-Daten.</p></section>;
}
