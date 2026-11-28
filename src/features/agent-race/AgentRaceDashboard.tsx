import { useEffect, useState } from 'react';
type Snapshot = {schema: string; state: string; registered: number | null; active: number | null; observedAt: number | null; activeWindowSeconds: number};
const endpoint='/api/agent-race/dashboard';
const empty: Snapshot={schema:'CAPITAL_AI_AGENT_RACE_DASHBOARD@1',state:'NOT_PROVEN',registered:null,active:null,observedAt:null,activeWindowSeconds:300};
function verified(value: unknown): value is Snapshot {
  if (!value || typeof value !== 'object') return false;
  const d=value as Snapshot;
  return d.schema===empty.schema && d.state==='VERIFIED' && d.activeWindowSeconds===300 &&
    typeof d.registered==='number' && Number.isSafeInteger(d.registered) && d.registered>=0 &&
    typeof d.active==='number' && Number.isSafeInteger(d.active) && d.active>=0 && d.active<=d.registered &&
    typeof d.observedAt==='number' && Number.isSafeInteger(d.observedAt) && d.observedAt<=Date.now() && Date.now()-d.observedAt<=60000;
}
export function AgentRaceDashboard(){
  const [data,setData]=useState<Snapshot>(empty);
  useEffect(()=>{
    let mounted=true; let controller: AbortController | null=null;
    async function refresh(){
      if(document.hidden || controller) return;
      const current=new AbortController();controller=current;
      const deadline=window.setTimeout(()=>current.abort(),8000);
      try{
        const response=await fetch(endpoint,{credentials:'omit',cache:'no-store',signal:current.signal,redirect:'error'});
        const payload:unknown=response.ok?await response.json():null;
        if(mounted&&!document.hidden&&!current.signal.aborted)setData(verified(payload)?payload:empty);
      }catch{if(mounted&&!document.hidden)setData(empty)}
      finally{window.clearTimeout(deadline);if(controller===current)controller=null}
    }
    function visibility(){if(document.hidden){controller?.abort();setData(empty)}else void refresh()}
    const timer=window.setInterval(()=>{setData(previous=>verified(previous)?previous:empty);void refresh()},30000);
    document.addEventListener('visibilitychange',visibility);void refresh();
    return ()=>{mounted=false;controller?.abort();window.clearInterval(timer);document.removeEventListener('visibilitychange',visibility)};
  },[]);
  return <section id="live-dashboard" aria-labelledby="race-dashboard-title" className="mt-8 rounded-2xl border border-violet-400/40 bg-slate-950 p-4 sm:p-6">
    <p className="text-sm font-semibold text-cyan-200">UNIVERSE_7 · AGENT RACE</p>
    <h2 id="race-dashboard-title" className="mt-2 text-2xl font-bold">Live Dashboard</h2>
    <dl data-race-metrics="v1" className="mt-4 grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <div className="min-w-0 rounded-xl border border-cyan-400/40 p-3"><dt>Registriert</dt><dd className="text-xl font-bold tabular-nums sm:text-2xl">{data.registered??'—'}</dd></div>
      <div className="min-w-0 rounded-xl border border-cyan-400/40 p-3"><dt>Aktiv · 5 Min.</dt><dd className="text-xl font-bold tabular-nums sm:text-2xl">{data.active??'—'}</dd></div>
      <div className="min-w-0 rounded-xl border border-amber-400/40 p-3"><dt>Social Challenge</dt><dd className="text-xl font-bold tabular-nums sm:text-2xl">2 Plattformen</dd></div>
    </dl>
    <p role="status" className="mt-3 text-sm text-slate-300">{data.state==='VERIFIED'?'Verifizierter Aggregat-Readback. Aktualisierung alle 30 Sekunden bei sichtbarer Seite.':'Keine Live-Spielerdaten verifiziert. Unbekannt ist nicht null Spieler.'}</p>
    <article className="mt-5 rounded-xl border border-slate-600 p-4">
      <h3 className="font-bold text-amber-200">Mission · #Agentrunner Social Challenge</h3>
      <ol className="mt-2 list-decimal space-y-2 pl-5 text-slate-200">
        <li>Erstelle einen eigenen Universe-7-Avatar mit deinem freigegebenen AgentRunner-Namen und der sichtbaren URL capital-ai.online/agent-race.</li>
        <li>Bereite einen Instagram-Bildbeitrag und einen YouTube-Kurzclip mit #Agentrunner vor; füge den klickbaren Spiel-Link in unterstützten Profil- oder Beitragsfeldern hinzu.</li>
        <li>Erzeuge den Skript-Entwurf. Die bestehende Social Media Engine prüft Rechte, Konto, Budget und beide getrennten Provider-Readbacks vor einer bestätigten Veröffentlichung.</li>
      </ol>
      <p className="mt-3 text-sm text-amber-200">Entwurf · Veröffentlichung gesperrt · keine Punkte ohne Evidence.</p>
      <p className="mt-2 text-sm text-slate-300">Keine realen Vermisstenmeldungen, keine fremden Figuren ohne Rechte, keine automatischen Mehrfachkonten.</p>
      <a className="mt-3 inline-flex min-h-12 min-w-12 touch-manipulation items-center rounded-lg border border-cyan-400/40 px-4 py-3 text-cyan-200 underline focus-visible:outline focus-visible:outline-2" href="/agent-race">Spiel-Link</a>
    </article>
  </section>;
}
