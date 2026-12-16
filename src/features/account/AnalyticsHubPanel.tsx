import { useEffect, useState } from 'react';
import { projectCaiActUpdateStatus, type CaiActUpdateStatus, analyticsHubFreshness, projectAnalyticsHub, projectPluginRows, projectEngineEvidence, projectUpdateHistory, type UpdateHistory, type EngineEvidence, type PluginIntelligenceRow, type AnalyticsSnapshot, type AnalyticsEvent } from './analyticsHubModel';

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
  const [plugins, setPlugins] = useState<PluginIntelligenceRow[] | null>(null);
  const [engineEvidence,setEngineEvidence]=useState<EngineEvidence|null>(null);
  const [updateStatus,setUpdateStatus]=useState<CaiActUpdateStatus|null>(null);
  const [history,setHistory]=useState<UpdateHistory|null>(null);
  const [status, setStatus] = useState('Analytics werden geladen …');
  const [revision, setRevision] = useState(0);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    let disposed = false;
    let version = 0;
    let request: AbortController | null = null;
    const invalidate = () => {
      version++;
      request?.abort();
      setSnapshot(null); setPlugins(null); setEngineEvidence(null); setHistory(null); setUpdateStatus(null);
      setNow(Date.now());
    };
    const load = async () => {
      invalidate();
      if (disposed || document.visibilityState === 'hidden') return;
      const controller = new AbortController();
      request = controller;
      const current = version;
      setStatus('Analytics werden geladen …');
      const active = () => !disposed && !controller.signal.aborted && current === version;
      try {
        const session = async () => {
          const response = await fetch('/api/auth/session', {credentials:'same-origin',cache:'no-store',signal:controller.signal});
          const body = response.ok ? await response.json() : null;
          if (!active() || body?.authenticated !== true || body?.mfaRequired !== false || body?.user?.id !== userId ||
              body?.account?.available !== true || body?.account?.iamRole !== 'owner') throw Error('ACCESS');
        };
        await session();
        if (!active()) return;
        const response = await fetch('/api/profile/google-analytics-readback',{credentials:'same-origin',cache:'no-store',signal:controller.signal});
        const result = response.ok ? projectAnalyticsHub(await response.json(), Date.now()) : null;
        if (!active()) return;
        await session();
        // Plugin readback remains independent of GA4 availability.
        let pluginRows: PluginIntelligenceRow[] | null = null;
        let evidence:EngineEvidence|null=null;
        let updates:UpdateHistory|null=null;
        let update:CaiActUpdateStatus|null=null;
        try {
          const pluginResponse = await fetch('/api/profile/analytics-hub/plugin-intelligence',{credentials:'same-origin',cache:'no-store',signal:controller.signal});
          if (pluginResponse.status === 404 || pluginResponse.status === 401 || pluginResponse.status === 403) throw Error('PLUGIN_ACCESS');
          if (pluginResponse.ok) {const body=await pluginResponse.json();pluginRows=projectPluginRows(body);evidence=projectEngineEvidence(body,Date.now());updates=projectUpdateHistory(body,Date.now());update=projectCaiActUpdateStatus(body,Date.now());}
        } catch { /* No plugin evidence is displayed on failure. */ }
        if (!active()) return;
        await session();
        if (active()) { setSnapshot(result); setPlugins(pluginRows); setEngineEvidence(evidence); setHistory(updates); setUpdateStatus(update); setNow(Date.now()); setStatus(result?'Provider-Readback bestätigt':'GA4-Evidence nicht verfügbar; Plugin-Readback separat.'); }
      } catch {
        if (active()) { setSnapshot(null); setPlugins(null); setEngineEvidence(null); setHistory(null); setUpdateStatus(null); setStatus('Keine autorisierte oder verifizierte Analytics-Evidence verfügbar.'); }
      }
    };
    const onFocus = () => { void load(); };
    const onBlur = () => { invalidate(); setStatus('Sitzung wird bei Rückkehr erneut geprüft.'); };
    const onVisibility = () => { if (document.visibilityState === 'visible') void load(); else onBlur(); };
    void load();
    window.addEventListener('focus', onFocus);
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibility);
    return () => { disposed = true; version++; request?.abort(); window.removeEventListener('focus',onFocus); window.removeEventListener('blur',onBlur); document.removeEventListener('visibilitychange',onVisibility); };
  },[userId,revision]);
  // Local display clock only: no provider calls, background job or persistent scheduler.
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, []);
  return <section className="min-w-0 space-y-4 rounded-2xl border border-slate-700 bg-brand-canvas p-4" aria-labelledby="analytics-hub-title">
    <h2 id="analytics-hub-title" className="text-xl font-bold text-white">Analytics HUB</h2>
    <p className="text-sm text-slate-300">Privater GA4-Readback · Aktualitätsziel 4 Stunden. Abruf beim Öffnen, erneuten Fokus oder manuell; kein Hintergrund-Scheduler.</p>
    <button type="button" className="min-h-11 rounded-lg border border-amber-400/50 px-3 text-amber-200" onClick={()=>{setSnapshot(null); setPlugins(null); setEngineEvidence(null); setHistory(null); setUpdateStatus(null);setRevision(v=>v+1);}}>Daten aktualisieren</button>
    <p role="status" className="text-sm text-slate-300">{status}</p>
    <p className="text-sm text-slate-300">Aktualität: {analyticsHubFreshness(snapshot,now)}</p>
    <section className="rounded-xl border border-slate-700 p-3" aria-label="Plugin Intelligence">
      <h3 className="font-semibold">Plugin Intelligence</h3>
      <p className="text-sm text-slate-300">Server-Readback, keine Host-Aktualisierung oder Freigabe.</p>
      {!plugins && <p>Plugin-Evidence: NOT_PROVEN</p>}
      {plugins && <ul className="space-y-2">{plugins.map(row=><li key={row.product} className="break-all text-sm">
        <strong>{row.product}</strong> · {row.state}<br/>{row.sourceSha ?? 'NOT_PROVEN'} · {row.sourceEvidence}
      </li>)}</ul>}
      <section className="mt-3 rounded-xl border border-slate-700 p-3 break-all" aria-label="CAI-ACT Update Manager">
        <h4 className="font-semibold">CAI-ACT Update Manager</h4>
        {updateStatus&&now-Date.parse(updateStatus.observedAt)<=86400000?<><p>Serverversion: {updateStatus.serverVersion??'NOT_PROVEN'} · Release: {updateStatus.releaseVersion??'NOT_PROVEN'}</p><p>Versionsvergleich: {updateStatus.versionState}</p><p>Release SHA: {updateStatus.releaseSourceSha??'NOT_PROVEN'}</p><p>UI: {updateStatus.uiIntegrity} · {updateStatus.uiSha256??'NOT_PROVEN'}</p><p>ZIP: {updateStatus.artifactIntegrity} · {updateStatus.artifactSha256??'NOT_PROVEN'}</p><p>Katalog SHA256: {updateStatus.catalogSha256??'NOT_PROVEN'}</p><p>Security: {updateStatus.securityState} · {updateStatus.securityState==='ADVISORIES_FOUND'||updateStatus.artifactIntegrity==='DIGEST_MISMATCH'||updateStatus.uiIntegrity==='DIGEST_MISMATCH'?'SECURITY HOLD':'Keine Installationsfreigabe'}</p><p>Host: {updateStatus.hostState} · Admission: {updateStatus.reconciliation}</p><p>Beobachtet: {new Date(updateStatus.observedAt).toLocaleString('de-DE')}</p></>:<p>Update-Evidence: NOT_PROVEN oder STALE</p>}
        <p>Server- und Host-Evidence getrennt. Keine automatische Aktualisierung.</p>
      </section>
      <h4 className="mt-3 font-semibold">Action Intelligence Center · Update-Historie</h4>
      <p className="text-sm">Bestehende Verbindung · keine Neuinstallation. Host-Übernahme nur mit verifiziertem Readback.</p>
      {history?.state==='READ_ONLY' && history.rows.length>0 ? <ul className="space-y-2">{history.rows.map(row=><li key={row.receiptId} className="break-all text-sm">{row.version} · {row.state}<br/>{row.sourceSha}<br/><time dateTime={new Date(row.observedAt).toISOString()}>{new Date(row.observedAt).toLocaleString('de-DE')}</time></li>)}</ul>:<p className="text-sm">Update-Historie: NOT_PROVEN · keine verifizierten Host-Receipts verfügbar.</p>}
      <h4 className="mt-3 font-semibold">Engine Release Evidence</h4>
      {engineEvidence && now-Date.parse(engineEvidence.observedAt)<=86400000 ? <><p className="break-all text-sm">Quelle: {engineEvidence.sourceSha} · {new Date(engineEvidence.observedAt).toLocaleString('de-DE')} · CAI-ACT MCP: {engineEvidence.remoteCatalog}</p><ul className="space-y-2">{engineEvidence.candidates.map(c=><li key={c.repository} className="break-all text-sm"><strong>{c.engines.join(' / ')} · {c.repository}</strong><br/>Release: {c.version ?? 'NOT_PROVEN'} · {c.releaseSha ?? 'NOT_PROVEN'}<br/>Lizenz: {c.license ?? 'NOT_PROVEN'} · OSV: {c.cveState} {c.cveIds.join(', ')}<br/>{c.securityBlocked?'Security HOLD · ':''}Keine Installationsfreigabe.</li>)}</ul></>:<p className="text-sm">Engine-Evidence: NOT_PROVEN oder STALE</p>}
    </section>
    {snapshot && <><p className="text-sm text-slate-300">Beobachtet: <time dateTime={snapshot.observedAt}>{new Date(snapshot.observedAt).toLocaleString('de-DE')}</time></p>
      <div className="grid min-w-0 gap-4 lg:grid-cols-2"><EventBars title="Realtime" rows={snapshot.realtime}/><EventBars title="Letzte 7 Tage" rows={snapshot.sevenDay}/></div></>}
  </section>;
}
