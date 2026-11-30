import {useRef,useState} from 'react';
type Finding={id:string;domain:string;priority:string;status:string;text:string;path:string;digest:string;recommendation:string;reference:string;options:string[]};
type Report={sourceDigest:string;findings:Finding[]};
const hash=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
function parse(value:unknown):Report {
 const v=value as {schema?:unknown;authority?:unknown;runtime?:unknown;executionAllowed?:unknown;permissionExpansion?:unknown;sourceDigest?:unknown;findings?:unknown}|null;
 if(!v||v.schema!=='CAPITAL_AI_POLICY_CONFLICT_ADVISOR@1'||v.authority!=='ADVISORY_ONLY'||v.runtime!=='NOT_PROVEN'||v.executionAllowed!==false||v.permissionExpansion!==false||!hash(v.sourceDigest)||!Array.isArray(v.findings)||v.findings.length>6)throw Error('INVALID_REVIEW');
 const findings:Finding[]=v.findings.map((f:Finding)=>{
  if(!f||![f.id,f.domain,f.priority,f.status,f.text,f.path,f.recommendation,f.reference].every(x=>typeof x==='string'&&x.length>0&&x.length<=500)||!hash(f.digest)||!Array.isArray(f.options)||f.options.length<1||f.options.length>5||!f.options.every(x=>typeof x==='string'&&/^[A-Z_]{1,64}$/.test(x))||!f.options.includes(f.recommendation)||!['SOURCE_SIGNAL','POTENTIAL_CONFLICT','NOT_PROVEN'].includes(f.status))throw Error('INVALID_FINDING');
  return {id:f.id,domain:f.domain,priority:f.priority,status:f.status,text:f.text,path:f.path,digest:f.digest,recommendation:f.recommendation,reference:f.reference,options:[...f.options]};
 });
 if(new Set(findings.map(f=>f.id)).size!==findings.length)throw Error('DUPLICATE_FINDING');
 return {sourceDigest:v.sourceDigest,findings};
}
export function PolicyConflictAdvisor(){
 const [report,setReport]=useState<Report|null>(null);
 const [selected,setSelected]=useState<Record<string,string>>({});
 const [pending,setPending]=useState(false);
 const [message,setMessage]=useState('');
 const [proposal,setProposal]=useState('');
 const [receiptPending,setReceiptPending]=useState(false);
 const [receiptMessage,setReceiptMessage]=useState('');
 const inFlight=useRef(false);
 async function read(){
  if(pending||receiptPending)return;setPending(true);setReport(null);setSelected({});setProposal('');setMessage('');setReceiptMessage('');
  try{
   const response=await fetch('/api/profile/growth-intelligence/engine-readback',{credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(12000)});
   if(!response.ok)throw Error('READBACK_UNAVAILABLE');
   const snapshot=await response.json();setReport(parse(snapshot.policyReview));setMessage('Quellstand gelesen. Live-Regeln und Runtime separat prüfen.');
  }catch{setMessage('Prüfbericht nicht nachgewiesen. Keine Freigabe.');}
  finally{setPending(false);}
 }
 async function submitReceipt(){
  if(inFlight.current||receiptPending||!report||!proposal)return;
  inFlight.current=true;setReceiptPending(true);setReceiptMessage('');
  try{
   const {decisions,requestId}=JSON.parse(proposal);
   const response=await fetch('/api/profile/growth-intelligence/policy-decision',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({requestId,sourceDigest:report.sourceDigest,decisions}),signal:AbortSignal.timeout(12000)});
   if(!response.ok)throw Error('RECEIPT_UNAVAILABLE');
   const data=await response.json();
   if(data.schema!=='CAPITAL_AI_OWNER_DECISION_RECEIPT@1'||data.requestId!==requestId||data.sourceDigest!==report.sourceDigest||!hash(data.digest)||!['RECORDED_DOCUMENTATION','DUPLICATE_DOCUMENTATION'].includes(data.status)||data.authority!=='DOCUMENTATION_ONLY'||data.executionAllowed!==false)throw Error('INVALID_RECEIPT');
   setReceiptMessage('Dokumentarischer Receipt bestätigt: '+data.digest);
  }catch{setReceiptMessage('Receipt nicht nachgewiesen. Erneut senden verwendet dieselbe Request-ID dieses Entwurfs. Keine Ausführungsfreigabe.');}
  finally{inFlight.current=false;setReceiptPending(false);}
 }
 return <section aria-label="EIF / GIE Richtlinienprüfer" className="space-y-3 rounded-xl border border-violet-400/40 p-3">
  <h3 className="font-bold text-violet-200">EIF / GIE · Richtlinienprüfer</h3>
  <p className="text-sm">Beratung aus Build-Quellen; Live-Policy und native PR-Quality sind separat nachzuweisen. Keine Freigabe. Mehrere Konflikte auswählen, je Konflikt eine Entscheidung. Bestehende HOLDs bleiben erhalten.</p>
  <button type="button" disabled={pending||receiptPending} className="min-h-11 rounded-lg border border-cyan-400/40 px-3" onClick={()=>void read()}>Richtlinien-Readback</button>
  <p role="status" className="text-sm">{message}</p>
  {report&&<>
   <p className="break-all text-xs">Evidence SHA-256: {report.sourceDigest}</p>
   <div className="grid gap-3 sm:grid-cols-2">
   {report.findings.map(f=><fieldset key={f.id} className="space-y-2 rounded-lg border border-white/20 p-3">
     <legend className="px-1 font-semibold">{f.id}</legend>
     <p className={f.status==='POTENTIAL_CONFLICT'?'text-amber-200':'text-cyan-200'}>{f.priority} · {f.domain} · {f.status}</p>
     <p className="text-sm">{f.text}</p><p className="break-all text-xs">{f.path} · {f.digest}</p>
     <p className="break-all text-xs">Best Practice: {f.reference}</p>
     <p className="text-sm text-emerald-200">Empfehlung: {f.recommendation}</p>
     <label className="flex min-h-11 items-center gap-2"><input type="checkbox" disabled={receiptPending} checked={Object.hasOwn(selected,f.id)} onChange={e=>{const checked=e.target.checked;setProposal('');setReceiptMessage('');setSelected(old=>{const next={...old};if(checked)next[f.id]=f.recommendation;else delete next[f.id];return next;});}}/> In Entscheidungsentwurf aufnehmen</label>
     {Object.hasOwn(selected,f.id)&&<label className="block text-sm">Option<select disabled={receiptPending} className="min-h-11 w-full rounded bg-slate-900 p-2 text-white" value={selected[f.id]} onChange={e=>{const option=e.target.value;setProposal('');setReceiptMessage('');setSelected(old=>({...old,[f.id]:option}));}}>{f.options.map(o=><option key={o}>{o}</option>)}</select></label>}
   </fieldset>)}
   </div>
   <button type="button" className="min-h-11 rounded-lg border border-violet-400/40 px-3 disabled:opacity-50" disabled={receiptPending||!Object.keys(selected).length} onClick={()=>{if(!proposal)setProposal(JSON.stringify({schema:'CAPITAL_AI_OWNER_DECISION_DRAFT@1',requestId:crypto.randomUUID(),authority:'DOCUMENTATION_ONLY',sourceDigest:report.sourceDigest,decisions:report.findings.filter(f=>Object.hasOwn(selected,f.id)).map(f=>({id:f.id,option:selected[f.id]})),executionAllowed:false,merge:'HOLD',deploy:'HOLD',publication:'HOLD',rights:'HOLD',commercial:'HOLD',driveWrite:false,additionalBudgetEur:0},null,2));}}>Entscheidungsentwurf erzeugen</button>
   {proposal&&<><label className="block">Kopierbarer Entwurf (keine Autorisierung)<textarea readOnly className="mt-1 min-h-40 w-full rounded bg-slate-900 p-2 text-xs" value={proposal}/></label><button type="button" disabled={receiptPending} className="min-h-11 rounded-lg border border-violet-400/40 px-3" onClick={()=>void submitReceipt()}>Nur als Receipt dokumentieren</button></>}
   <p role="status" className="break-all text-sm">{receiptMessage}</p>
  </>}
 </section>;
}
