import { useState,useEffect,useMemo,useCallback,lazy,Suspense } from 'react';
import { BarChart,Bar,XAxis,YAxis,Tooltip,Legend,ResponsiveContainer } from 'recharts';
import { readWorkSnapshot,filterWorkRows,groupWorkRows } from './ownerWorkPackageAnalyticsModel';
const Chart3D=lazy(()=>import('./OwnerWorkPackageChart3D'));
export function OwnerWorkPackageAnalytics({source}:{source:unknown}){
  const [now,setNow]=useState<number|null>(null);
  const [mode,setMode]=useState('2D');const [query,setQuery]=useState('');const [workstream,setWorkstream]=useState('ALL');const [status,setStatus]=useState('ALL');
  useEffect(()=>{setNow(Date.now());const t=window.setInterval(()=>setNow(Date.now()),15000);return()=>window.clearInterval(t);},[]);
  const snapshot=useMemo(()=>now===null?null:readWorkSnapshot(source,now),[source,now]);
  const rows=useMemo(()=>filterWorkRows(snapshot?.rows??[],query,workstream,status),[snapshot,query,workstream,status]);
  const groups=useMemo(()=>groupWorkRows(rows),[rows]);
  const select=useCallback((id:string)=>setWorkstream(id),[]);
  const fallback=useCallback(()=>setMode('2D'),[]);
  const [page,setPage]=useState(0);
  useEffect(()=>setPage(0),[query,workstream,status]);
  if(!snapshot)return <p role="status">Work Package Evidence: NOT_PROVEN · kein frischer validierter Provider-Snapshot.</p>;
  return <section aria-label="Work Package Analytics" className="space-y-3 rounded-xl border border-white/10 p-3">
    <h3 className="font-bold text-cyan-200">Work Package Analytics</h3>
    <p className="text-xs text-slate-300">Issue-Status, keine verifizierte Fertigstellung · {new Date(snapshot.observedAt).toISOString()}</p>
    <div className="flex flex-wrap gap-2" role="group" aria-label="Diagrammtyp">
      {['2D','3D','STACK','TABLE'].map(m=><button type="button" key={m} aria-pressed={mode===m} onClick={()=>setMode(m)} className="min-h-11 rounded border border-cyan-300/30 px-3">{m}</button>)}
    </div>
    <div className="flex flex-wrap gap-2">
      <label className="text-xs">CAP / SSR / ACTI / PR <input value={query} maxLength={128} onChange={e=>setQuery(e.target.value)} className="block min-h-11 rounded bg-slate-900 px-2" placeholder="CAP-130, SSR05"/></label>
      <label className="text-xs">Workstream <select value={workstream} onChange={e=>setWorkstream(e.target.value)} className="block min-h-11 rounded bg-slate-900">{['ALL','A','B','C','D','NOT_PROVEN'].map(s=><option key={s}>{s}</option>)}</select></label>
      <label className="text-xs">Issue-Status <select value={status} onChange={e=>setStatus(e.target.value)} className="block min-h-11 rounded bg-slate-900">{['ALL','open','closed'].map(s=><option key={s}>{s}</option>)}</select></label>
    </div>
    <p className="text-sm">{rows.length} Issues · {rows.filter(r=>r.state==='open').length} offen · {rows.filter(r=>r.state==='closed').length} geschlossen · Fertigstellung NOT_PROVEN</p>
    {mode==='3D'&&<Suspense fallback={<p role="status">3D wird geladen …</p>}><Chart3D groups={groups} onSelect={select} onFailure={fallback}/><p className="text-xs">Gelb: offen · Cyan: geschlossen. Exakte Werte in der Tabelle.</p></Suspense>}
    {(mode==='2D'||mode==='STACK')&&<div className="h-[270px] w-full min-w-0"><ResponsiveContainer width="100%" height="100%"><BarChart data={groups}><XAxis dataKey="id"/><YAxis allowDecimals={false}/><Tooltip/><Legend/><Bar dataKey="open" name="Offen" fill="#F9BF21" stackId={mode==='STACK'?'status':undefined}/><Bar dataKey="closed" name="Geschlossen" fill="#67E8F9" stackId={mode==='STACK'?'status':undefined}/></BarChart></ResponsiveContainer></div>}
    <div className="flex flex-wrap gap-2">{groups.map(g=><button type="button" key={g.id} onClick={()=>select(g.id)} className="min-h-11 rounded border border-white/15 px-2">{g.id}: {g.open}/{g.closed}</button>)}<button type="button" onClick={()=>select('ALL')} className="min-h-11 px-2">Alle</button></div>
    <div className="overflow-x-auto"><table className="w-full text-left text-xs"><caption>Issue-Drilldown · PR-Referenzen sind Deklarationen</caption><thead><tr>{['Issue','Pakete','Workstream','Status','PR-Kandidaten'].map(t=><th key={t} scope="col" className="p-2">{t}</th>)}</tr></thead><tbody>{rows.slice(page*25,page*25+25).map(r=><tr key={r.number} className="border-t border-white/10"><td className="p-2"><a href={'https://github.com/SvenKulessa/Capital-AI/issues/'+r.number} target="_blank" rel="noopener noreferrer">#{r.number}</a></td><td className="p-2">{[...r.capIds,...r.packageIds].join(', ')||'NOT_PROVEN'}</td><td className="p-2">{r.workstream??'NOT_PROVEN'}</td><td className="p-2">{r.state}</td><td className="p-2">{r.prCandidates.map(n=><a key={n} className="mr-2 underline" href={'https://github.com/SvenKulessa/Capital-AI/pull/'+n} target="_blank" rel="noopener noreferrer">#{n}</a>)}</td></tr>)}</tbody></table></div>
    <div className="flex gap-3"><button type="button" disabled={page===0} onClick={()=>setPage(p=>p-1)} className="min-h-11 disabled:opacity-40">Zurück</button><button type="button" disabled={(page+1)*25>=rows.length} onClick={()=>setPage(p=>p+1)} className="min-h-11 disabled:opacity-40">Weiter</button></div>
  </section>;
}
