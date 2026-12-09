import { useMemo, useRef, useState, useEffect } from 'react';
import { BRAND_COLORS } from '../../../shared/hub-branding.mjs';
import { DOMAINS, MAX_BYTES, parseExecutionSnapshot, projectExecution } from '../../../packages/benchmark-core/execution-dashboard.mjs';

type Events = ReturnType<typeof parseExecutionSnapshot>;
const palette = [BRAND_COLORS.cyan, BRAND_COLORS.violet, BRAND_COLORS.gold, BRAND_COLORS.rose];
const selectClass = 'mt-1 block max-w-full rounded border border-slate-500 bg-slate-950 p-2 text-sm';

export function ExecutionTelemetryDashboard() {
  const [events,setEvents] = useState<Events>([]);
  const [domain,setDomain] = useState('all');
  const [run,setRun] = useState('all');
  const [status,setStatus] = useState('all');
  const [period,setPeriod] = useState('all');
  const [clock,setClock] = useState(0);
  const [mode,setMode] = useState('graph');
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  const [page,setPage] = useState(0);
  const generation = useRef(0);
  const pending = useRef<AbortController|null>(null);
  const [syncEnabled,setSyncEnabled] = useState(false);
  const [source,setSource] = useState('NONE');
  useEffect(()=>()=>{generation.current++;pending.current?.abort();},[]);
  const runs = useMemo(()=>[...new Set(events.map(e=>e.run_id))].sort(),[events]);
  const statuses = useMemo(()=>[...new Set(events.map(e=>e.status))].sort(),[events]);
  const projection = useMemo(()=>projectExecution(events,{domain,run,status,since:period==='all'?0:clock-Number(period)*86400000}),[events,domain,run,status,period,clock]);
  function reset() {
    pending.current?.abort();pending.current=null;setSource('NONE');generation.current++;setEvents([]);setError('');setBusy(false);setDomain('all');setRun('all');setStatus('all');setPeriod('all');setPage(0);
  }
  async function load(file: File) {
    reset();const version= generation.current;setBusy(true);
    try {
      if(file.size>MAX_BYTES)throw Error('SIZE');
      const parsed=parseExecutionSnapshot(await file.text());
      if(version===generation.current){setEvents(parsed);setClock(Date.now());setSource('LOCAL_IMPORT');}
    } catch {if(version===generation.current)setError('Snapshot abgelehnt: Format, Größe oder Ereigniskette ungültig.');}
    finally {if(version===generation.current)setBusy(false);}
  }
  async function synchronize() {
    if(!syncEnabled)return;
    reset();
    const version=generation.current, controller=new AbortController();
    pending.current=controller;setBusy(true);
    const timeout=setTimeout(()=>controller.abort(),10000);
    try {
      const response=await fetch('/api/profile/evidence-dashboard-readback/ba-telemetry',
        {method:'GET',credentials:'same-origin',cache:'no-store',redirect:'error',signal:controller.signal});
      if(!response.ok||!response.body||Number(response.headers.get('content-length'))>MAX_BYTES)throw Error('UNAVAILABLE');
      const reader=response.body.getReader(), decoder=new TextDecoder('utf-8',{fatal:true});
      let bytes=0, raw='';
      try {
        while(true){
          const chunk=await reader.read();
          if(chunk.done)break;
          bytes+=chunk.value.byteLength;
          if(bytes>MAX_BYTES){controller.abort();throw Error('SIZE');}
          raw+=decoder.decode(chunk.value,{stream:true});
        }
        raw+=decoder.decode();
      } finally {reader.releaseLock();}
      const parsed=parseExecutionSnapshot(raw);
      if(version===generation.current&&!controller.signal.aborted){
        setEvents(parsed);setClock(Date.now());setSource('OWNER_READBACK');
      }
    } catch {if(version===generation.current)setError('Geschützter Snapshot nicht verfügbar: NOT_PROVEN.');}
    finally {clearTimeout(timeout);if(version===generation.current){pending.current=null;setBusy(false);}}
  }
  const maxStatus=Math.max(1,...projection.statuses.map(([,n])=>n));
  const edges=projection.edges;
  const maxEdge=Math.max(1,...edges.map(([,n])=>n));
  const items=mode==='graph'?edges.length:mode==='status'?projection.statuses.length:projection.rows.length;
  const pageSize=20;
  const start=Math.min(page,Math.max(0,Math.ceil(items/pageSize)-1))*pageSize;
  return <section aria-labelledby="execution-telemetry-heading" className="mt-6 rounded-xl border border-slate-600 p-4">
    <div aria-hidden="true" className="flex h-1 overflow-hidden rounded">{Object.entries(BRAND_COLORS).map(([name,color])=><span key={name} className="flex-1" style={{backgroundColor:color}}/>)}</div>
    <h3 id="execution-telemetry-heading" className="mt-4 text-xl font-bold">BA · Execution Telemetry</h3>
    <p className="mt-2 text-sm">REVIEW_REQUIRED · Lokaler Import oder letzter privat bereitgestellter Owner-Snapshot. Keine Live-Attestierung, keine Ausführungsberechtigung und keine dauerhafte Browserspeicherung.</p>
    <div className="mt-3 flex flex-wrap items-end gap-3">
      <label className="min-w-0 flex-1 text-sm">PR1156 Snapshot (JSON, max. 4 MiB)<input className="mt-1 block w-full min-w-0 rounded border border-slate-500 p-2" type="file" accept=".json,application/json" disabled={busy} onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)void load(f);}}/></label>
      <button type="button" className="hub-tab min-h-11" onClick={reset}>Snapshot löschen</button>
    </div>
    <div className="mt-3 flex flex-wrap items-center gap-3">
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={syncEnabled} onChange={e=>{setSyncEnabled(e.target.checked);if(!e.target.checked)reset();}}/> Geschützter Readback {syncEnabled?'ON':'OFF'}</label>
      <button type="button" className="hub-tab min-h-11" disabled={!syncEnabled||busy} onClick={()=>void synchronize()}>Snapshot synchronisieren</button>
    </div>
    <p className="mt-2 text-xs">Readback-Opt-in ändert keine Host-Konfiguration. Quelle: {source}. Aktualität der Worker-Bereitstellung: NOT_PROVEN.</p>
    {busy&&<p role="status">Snapshot wird geprüft</p>}{error&&<p role="alert">{error}</p>}
    <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
      <label>Domain<select className={selectClass} value={domain} onChange={e=>{setDomain(e.target.value);setPage(0);}}><option value="all">Alle</option>{DOMAINS.map(d=><option key={d}>{d}</option>)}</select></label>
      <label>Run<select className={selectClass} value={run} onChange={e=>{setRun(e.target.value);setPage(0);}}><option value="all">Alle</option>{runs.map(r=><option key={r} value={r}>{r}</option>)}</select></label>
      <label>Status<select className={selectClass} value={status} onChange={e=>{setStatus(e.target.value);setPage(0);}}><option value="all">Alle</option>{statuses.map(s=><option key={s}>{s}</option>)}</select></label>
      <label>Zeitraum<select className={selectClass} value={period} onChange={e=>{setPeriod(e.target.value);setPage(0);}}><option value="all">Alle</option><option value="1">24 Stunden</option><option value="7">7 Tage</option><option value="30">30 Tage</option></select></label>
    </div>
    <p className="mt-4" aria-live="polite">{projection.runs} Runs · {projection.rows.length} Ereignisse · {edges.length} Übergänge (importiert)</p>
    <div className="mt-3 flex flex-wrap gap-2">{[['graph','Prozessgraph'],['timeline','Timeline'],['status','Statusdiagramm']].map(([id,label])=><button type="button" key={id} aria-pressed={mode===id} className="hub-tab min-h-11" onClick={()=>{setMode(id);setPage(0);}}>{label}</button>)}</div>
    {!items&&<p className="mt-4 text-sm">Keine passenden Beobachtungen. Laufzeit und Erfolg bleiben NOT_PROVEN.</p>}
    {mode==='graph'&&edges.slice(start,start+pageSize).map(([edge,n],i)=>{const [from,to]=edge.split(' → ');return <div key={edge} className="mt-3 rounded border border-slate-600 p-2"><p className="break-words text-sm">{from} → {to}: {n}</p><svg viewBox="0 0 300 30" role="img" aria-label={edge+': '+n} className="w-full max-w-md"><rect x="2" y="7" width="32" height="16" rx="4" fill={palette[0]}/><path d="M34 15 H263" stroke={palette[i%4]} strokeWidth={2+8*n/maxEdge}/><path d="M255 8 L265 15 L255 22" fill="none" stroke={palette[1]} strokeWidth="2"/><rect x="267" y="7" width="31" height="16" rx="4" fill={palette[1]}/></svg></div>;})}
    {mode==='status'&&projection.statuses.slice(start,start+pageSize).map(([name,n],i)=><div key={name} className="mt-3"><p className="text-sm">{name}: {n}</p><svg viewBox="0 0 300 12" role="img" aria-label={name+': '+n} className="w-full"><rect width="300" height="12" rx="3" fill="#334155"/><rect width={300*n/maxStatus} height="12" rx="3" fill={palette[i%4]}/></svg></div>)}
    {mode==='timeline'&&<ol className="mt-4 space-y-3">{projection.rows.slice(start,start+pageSize).map(e=><li key={e.run_id+':'+e.sequence} className="border-l-2 pl-3" style={{borderColor:palette[0]}}><time className="text-xs" dateTime={e.timestamp}>{e.timestamp}</time><p className="break-all text-sm">{e.run_id} · #{e.sequence}</p><p>{e.step} · {e.status}</p></li>)}</ol>}
    {items>pageSize&&<div className="mt-4 flex items-center gap-3"><button type="button" className="hub-tab" disabled={start===0} onClick={()=>setPage(p=>Math.max(0,p-1))}>Zurück</button><span>{start+1}–{Math.min(start+pageSize,items)} / {items}</span><button type="button" className="hub-tab" disabled={start+pageSize>=items} onClick={()=>setPage(p=>p+1)}>Weiter</button></div>}
  </section>;
}
