import { ExecutionTelemetryDashboard } from './ExecutionTelemetryDashboard';
import { useEffect, useRef, useState } from 'react';
import { verifiedOwner } from '../../../shared/account-display.mjs';
import { MAX_PORTFOLIO_IMPORT_BYTES, parsePortfolioDashboard, projectPortfolioDashboard } from '../../../packages/benchmark-core/portfolio-dashboard.mjs';

const labels: Record<string,string> = {
  sourceIntegrity:'Quellintegrität',runtimeIdentity:'Runtime-Identität',testPassRate:'Test-Erfolgsquote',replaySafety:'Replay-Sicherheit',
  openHighCritical:'Offene High/Critical-Findings',remediationLatency:'Behebungsdauer',
  landingToLead:'Landing → Lead',leadToQualified:'Lead → qualifiziert',qualifiedToPaid:'Qualifiziert → bezahlt',
  paidRetention:'Kundenbindung',paidRefundRate:'Erstattungsquote',grossReceipts:'Brutto-Zahlungseingänge',
  netReceipts:'Netto-Zahlungseingänge',acquisitionCost:'Akquisekosten je Kunde',
};
type Projection = ReturnType<typeof projectPortfolioDashboard>;
type Row = Projection['rows'][number];
function formatValue(value: number|null, row: Row, delta = false) {
  if (value === null) return '—';
  if (row.unit === 'ratio') return new Intl.NumberFormat('de-DE',{maximumFractionDigits:2,signDisplay:delta?'exceptZero':'auto'}).format(value*100)+(delta?' PP':' %');
  if (row.currency) return new Intl.NumberFormat('de-DE',{style:'currency',currency:row.currency,signDisplay:delta?'exceptZero':'auto'}).format(value/100)+(row.unit.endsWith('/customer')?' / Kunde':'');
  return new Intl.NumberFormat('de-DE',{maximumFractionDigits:2,signDisplay:delta?'exceptZero':'auto'}).format(value)+(row.unit==='ms'?' ms':'');
}

export function PortfolioBenchmarkDashboard() {
  const [owner,setOwner] = useState(false);
  const [view,setView] = useState<Projection>(()=>projectPortfolioDashboard());
  const [group,setGroup] = useState('all');
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  const generation = useRef(0);
  useEffect(()=>{
    const controller = new AbortController();
    fetch('/api/auth/session',{credentials:'same-origin',cache:'no-store',signal:controller.signal})
      .then(r=>r.ok?r.json():null).then(s=>{if(!controller.signal.aborted)setOwner(verifiedOwner(s));}).catch(()=>{});
    return ()=>{controller.abort();generation.current++;};
  },[]);
  async function importFile(file: File) {
    const version = ++generation.current;
    setView(projectPortfolioDashboard());setError('');setBusy(true);
    try {
      if(file.size>MAX_PORTFOLIO_IMPORT_BYTES) throw Error('SIZE');
      const projected = parsePortfolioDashboard(await file.text());
      if(version===generation.current)setView(projected);
    } catch {if(version===generation.current)setError('Import abgelehnt: ungültiges Format oder unzulässige Messwerte.');}
    finally {if(version===generation.current)setBusy(false);}
  }
  if(!owner)return null;
  const rows = view.rows.filter(r=>group==='all'||group===r.group);
  return <section aria-labelledby="portfolio-benchmark-heading" className="rounded-3xl border border-violet-300/30 bg-slate-950/80 p-4 text-slate-100 sm:p-7">
    <p className="text-sm font-bold uppercase tracking-widest text-violet-200">Analytics Hub · Owner · CAIDS / BA / BI</p>
    <h2 id="portfolio-benchmark-heading" className="mt-2 text-2xl font-bold">Execution & Portfolio Intelligence</h2>
    <p className="mt-3 text-sm leading-6">Lokale Prüfansicht: importierte Messwerte bleiben REVIEW_REQUIRED. Keine Live-Synchronisation, keine Freigabe und keine Veröffentlichung. Dateien werden ausschließlich im Browser verarbeitet, nicht hochgeladen oder gespeichert.</p>
    <div className="mt-4 flex flex-wrap items-end gap-3">
      <label className="min-w-0 flex-1 text-sm">Lokale Portfolio-Beobachtungen (JSON, max. 256 KiB)
        <input type="file" accept=".json,application/json" disabled={busy} className="mt-2 block w-full min-w-0 rounded border border-slate-500 p-2" onChange={event=>{const file=event.target.files?.[0];event.target.value='';if(file)void importFile(file);}}/>
      </label>
      <button type="button" className="hub-tab min-h-11" onClick={()=>{generation.current++;setView(projectPortfolioDashboard());setError('');setBusy(false);}}>Zurücksetzen</button>
      <label className="text-sm">Bereich<select value={group} onChange={e=>setGroup(e.target.value)} className="mt-2 block min-h-11 rounded border border-slate-500 bg-slate-950 p-2"><option value="all">Alle</option><option value="CAIDS">CAIDS</option><option value="BA">Business Analytics</option></select></label>
    </div>
    {busy&&<p role="status">Import wird geprüft …</p>}{error&&<p role="alert" className="mt-3 text-rose-200">{error}</p>}
    <div className="mt-5 grid gap-3 sm:grid-cols-3">
      {[[ 'Technische Messwerte',view.coverage.caids,view.coverage.caidsTotal],['Business-Messwerte',view.coverage.businessAnalytics,view.coverage.businessAnalyticsTotal],['Vergleichbare Kennzahlen',view.coverage.comparable,view.rows.length]].map(([label,count,total])=><div key={label} className="rounded-xl border border-slate-600 p-3"><p className="text-sm">{label}</p><p className="text-2xl font-bold">{count}/{total}</p><p className="text-xs">Verfügbarkeit, keine Verifikation</p></div>)}
    </div>
    <p className="mt-4 text-sm text-amber-200">Chat-Laufzeiten: NOT_PROVEN – verifizierter Runtime-Collector nicht angebunden.</p>
    <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {rows.map(row=><article key={row.id} className="min-w-0 rounded-xl border border-slate-600 p-4"><h3 className="font-semibold">{labels[row.id]}</h3><p className="mt-2 text-2xl font-bold break-words">{formatValue(row.value,row)}</p>
      <p className="text-xs text-slate-300">{row.status}</p>
      {row.unit==='ratio'&&row.value!==null&&<meter min={0} max={1} value={row.value} aria-label={labels[row.id]} className="mt-3 w-full"/>}
      <p className="mt-3 text-sm">BI-Delta: {formatValue(row.delta,row,true)}</p>
      <p className="text-xs text-slate-300">{row.comparisonStatus}</p>
      {row.relative!==null&&<p className="text-sm">Relativ: {new Intl.NumberFormat('de-DE',{style:'percent',maximumFractionDigits:2,signDisplay:'exceptZero'}).format(row.relative)}</p>}
      {row.windowStart&&row.windowEnd&&<p className="mt-2 break-all text-xs text-slate-300">{row.windowStart} – {row.windowEnd}</p>}</article>)}
    </div>
    <ExecutionTelemetryDashboard />
  </section>;
}
