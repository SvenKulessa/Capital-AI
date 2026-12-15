import { useEffect, useState } from 'react';
import { analyticsHubFreshness, projectAnalyticsHub, type AnalyticsSnapshot, type AnalyticsEvent } from './analyticsHubModel';

function EventBars({ title, rows }: { title: string; rows: AnalyticsEvent[] }) {
  const max = Math.max(1, ...rows.map(row => row.eventCount));
  return <section className="min-w-0 rounded-xl border border-slate-700 bg-slate-950 p-4">
    <h3 className="font-semibold text-white">{title}</h3>
    <p className="text-sm text-slate-400">Gemeldete Ereignisse (maximal 25 Typen), keine Nutzerzahl.</p>
    {!rows.length && <p className="mt-3 text-sm text-slate-300">Keine Ereigniszeilen gemeldet.</p>}
    <ul className="mt-3 space-y-3">{rows.map(row => <li key={row.eventName} className="min-w-0">
      <div className="flex flex-wrap justify-between gap-2 text-sm"><span className="break-all">{row.eventName}</span><span>{row.eventCount.toLocaleString('de-DE')}</span></div>
      <svg viewBox="0 0 100 5" preserveAspectRatio="none" className="mt-1 h-2 w-full" aria-hidden="true">
        <rect width="100" height="5" fill="#334155"/><rect width={100 * row.eventCount / max} height="5" fill="#d7b56d"/>
      </svg>
    </li>)}</ul>
  </section>;
}
export function AnalyticsHubPanel({ userId }: { userId: string }) {
  const [snapshot, setSnapshot] = useState<AnalyticsSnapshot | null>(null);
  const [status, setStatus] = useState('Analytics werden geladen …');
  const [revision, setRevision] = useState(0);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const controller = new AbortController();
    let version = 0;
    const load = async () => {
      const current = ++version;
      setSnapshot(null);
      setStatus('Analytics werden geladen …');
      const active = () => !controller.signal.aborted && current === version;
      try {
        const session = async () => {
          const response = await fetch('/api/auth/session', {credentials:'same-origin',cache:'no-store',signal:controller.signal});
          const body = response.ok ? await response.json() : null;
          if (body?.authenticated !== true || body?.mfaRequired === true || body?.user?.id !== userId ||
              body?.account?.available !== true || body?.account?.iamRole !== 'owner') throw Error('ACCESS');
        };
        await session();
        const response = await fetch('/api/profile/google-analytics-readback',{credentials:'same-origin',cache:'no-store',signal:controller.signal});
        if (!response.ok) throw Error('READBACK');
        const result = projectAnalyticsHub(await response.json(), Date.now());
        await session();
        if (!result) throw Error('EVIDENCE');
        if (active()) { setSnapshot(result); setNow(Date.now()); setStatus('Provider-Readback bestätigt'); }
      } catch {
        if (active()) { setSnapshot(null); setStatus('Keine autorisierte oder verifizierte Analytics-Evidence verfügbar.'); }
      }
    };
    void load();
    const onFocus = () => { void load(); };
    const onVisibility = () => { if (document.visibilityState === 'visible') void load(); };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    return () => { controller.abort(); window.removeEventListener('focus',onFocus); document.removeEventListener('visibilitychange',onVisibility); };
  },[userId,revision]);
  return <section className="min-w-0 space-y-4 rounded-2xl border border-slate-700 bg-brand-canvas p-4" aria-labelledby="analytics-hub-title">
    <h2 id="analytics-hub-title" className="text-xl font-bold text-white">Analytics HUB</h2>
    <p className="text-sm text-slate-300">Privater GA4-Readback · Aktualitätsziel 4 Stunden. Abruf beim Öffnen, erneuten Fokus oder manuell; kein Hintergrund-Scheduler.</p>
    <button type="button" className="min-h-11 rounded-lg border border-amber-400/50 px-3 text-amber-200" onClick={()=>setRevision(v=>v+1)}>Daten aktualisieren</button>
    <p role="status" className="text-sm text-slate-300">{status}</p>
    <p className="text-sm text-slate-300">Aktualität: {analyticsHubFreshness(snapshot,now)}</p>
    {snapshot && <><p className="text-sm text-slate-300">Beobachtet: <time dateTime={snapshot.observedAt}>{new Date(snapshot.observedAt).toLocaleString('de-DE')}</time></p>
      <div className="grid min-w-0 gap-4 lg:grid-cols-2"><EventBars title="Realtime" rows={snapshot.realtime}/><EventBars title="Letzte 7 Tage" rows={snapshot.sevenDay}/></div></>}
  </section>;
}
