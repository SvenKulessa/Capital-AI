import { useState } from 'react';
import { AgentRaceDashboard } from './AgentRaceDashboard';

import { BRAND_COLORS } from '../../../shared/hub-branding.mjs';
import { getRaceMissionPreview } from '../../../shared/agent-race-mission.mjs';

const mission = getRaceMissionPreview();
const clues = mission.hints;

// Original decorative vector; all controls remain native HTML.
function MissionOrbit({ choice }: { choice: number | null }) {
  const nodes = [{ x: 64, y: 78 }, { x: 162, y: 32 }, { x: 260, y: 78 }];
  return <svg data-race-orbit="v1" aria-hidden="true" focusable="false" viewBox="0 0 324 152"
    preserveAspectRatio="xMidYMid meet" className="block h-auto w-full max-w-md pointer-events-none select-none">
    <rect x="1" y="1" width="322" height="150" rx="18" fill="#081229" stroke={BRAND_COLORS.violet} strokeOpacity=".35"/>
    <g data-race-brand-signature="v1">{Object.entries(BRAND_COLORS).map(([family,color],index)=><rect key={family} x={101+index*18} y="139" width="14" height="4" rx="2" fill={color}/>)}</g>
    <ellipse cx="162" cy="77" rx="125" ry="42" fill="none" stroke={BRAND_COLORS.cyan} strokeOpacity=".32"/>
    <ellipse cx="162" cy="77" rx="91" ry="62" fill="none" stroke={BRAND_COLORS.violet} strokeOpacity=".4" transform="rotate(-24 162 77)"/>
    <path d="M64 78 L162 32 L260 78 M64 78 L162 118 L260 78" fill="none" stroke={BRAND_COLORS.cyan} strokeOpacity=".45" strokeDasharray="4 5"/>
    <circle cx="162" cy="77" r="18" fill="#081229" stroke={BRAND_COLORS.cyan} strokeWidth="2"/>
    <path d="M152 77 H172 M162 67 V87" stroke={BRAND_COLORS.cyan} strokeWidth="2"/>
    {nodes.map((node, index) => <g key={index}>
      <circle cx={node.x} cy={node.y} r="17" fill="#081229" stroke={choice === index ? BRAND_COLORS.gold : BRAND_COLORS.cyan} strokeWidth={choice === index ? 3 : 1.5}/>
      <text x={node.x} y={node.y+4} textAnchor="middle" fontSize="12" fontWeight="700" fill="#edf2ff">{String.fromCharCode(65+index)}</text>
      {choice === index && <path d={`M${node.x-5} ${node.y+22} l4 4 7 -8`} fill="none" stroke={BRAND_COLORS.gold} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>}
    </g>)}
  </svg>;
}

export function AgentRacePage() {
  const [choice, setChoice] = useState<number | null>(null);
  const [guest, setGuest] = useState('Kein Online-Gastzugang bestätigt.');
  const [joining, setJoining] = useState(false);
  async function joinGuest() {
    if (joining) return;
    setJoining(true);
    try {
      const session = await fetch('/api/agent-race/session', { method: 'POST', credentials: 'same-origin', cache: 'no-store' });
      if (!session.ok) throw new Error('unavailable');
      const joined = await fetch('/api/agent-race/join', { method: 'POST', credentials: 'same-origin', cache: 'no-store' });
      if (!joined.ok) throw new Error('unavailable');
      const data = await joined.json();
      if (data.state !== 'JOINED_CANDIDATE' || typeof data.name !== 'string') throw new Error('unavailable');
      setGuest(data.name + ' · Test-Gastzuordnung bestätigt; keine Punkte.');
    } catch { setGuest('Gastzugang nicht verfügbar. Du kannst die lokale Mission spielen.'); }
    finally { setJoining(false); }
  }
  return (
    <section lang="de" aria-labelledby="race-title" data-race-layout="v1" className="mx-auto w-full min-w-0 max-w-5xl px-3 py-6 text-slate-100 sm:px-6 sm:py-8 [overflow-wrap:anywhere]">
      <div className="min-w-0 rounded-3xl border border-cyan-400/40 bg-slate-950 p-4 sm:p-8">
        <div className="grid min-w-0 grid-cols-1 items-center gap-4 md:grid-cols-2">
          <div className="min-w-0">
        <p className="font-semibold text-cyan-200">UNIVERSE_7 · AGENT RACE</p>
        <h1 id="race-title" className="mt-3 text-2xl font-bold leading-tight sm:text-3xl">{mission.title}</h1>
        <p className="mt-3 leading-7 text-slate-300">{mission.disclaimer} Finde das Signal mit dem bestätigten Prüfwert 7.</p>
          </div>
          <div className="grid min-w-0 justify-items-center"><MissionOrbit choice={choice}/></div>
        </div>
        <ul aria-label="Spiel-Hashtags" className="mt-3 flex flex-wrap gap-2">
          {mission.hashtags.map(tag => <li key={tag} className="rounded-full border border-slate-600 px-3 py-1 text-sm text-cyan-200">{tag}</li>)}
        </ul>
        <p className="mt-4 rounded-xl border border-amber-300/40 p-3 text-amber-200">Lokale Vorschau. Keine Rangliste und keine Spielpunkte. Der Gastzugang ist standardmäßig gesperrt.</p>
        <button type="button" disabled={joining} onClick={() => void joinGuest()} className="mt-4 w-full sm:w-auto min-h-12 min-w-12 touch-manipulation rounded-xl border border-cyan-400 px-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300">Gastzugang testen</button>
        <p className="mt-2 text-sm text-slate-300">Nur bei Freigabe: pseudonyme Zuordnung über ein notwendiges Sitzungscookie (24 Stunden). Keine Standortabfrage, keine Social-Anmeldung.</p>
        <p role="status" className="mt-2">{guest}</p>
        <fieldset className="mt-6 min-w-0">
          <legend className="font-semibold">Welche Spur ist bestätigt?</legend>
          <div data-race-signals="v1" className="mt-3 grid min-w-0 grid-cols-1 gap-3 md:grid-cols-3">
          {clues.map((clue, index) => (
            <button key={clue.label} type="button" aria-pressed={choice === index} onClick={() => setChoice(index)}
              className="flex min-h-12 min-w-0 w-full touch-manipulation flex-col gap-2 rounded-xl border border-slate-600 bg-slate-900 p-4 text-left aria-pressed:border-amber-300 aria-pressed:bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300">
              <strong>{clue.label}</strong><span className="block text-sm text-slate-300">{clue.text}</span><span className="mt-auto text-sm font-semibold text-cyan-200">{choice === index ? "Ausgewählt" : "Signal wählen"}</span>
            </button>
          ))}
          </div>
        </fieldset>
        <p data-race-feedback="v1" role="status" aria-live="polite" className="mt-5 min-h-12">
          {choice === null ? 'Wähle ein Signal.' : clues[choice].id === 'signal-b' ? 'Spur gefunden. Lokale Mission abgeschlossen; 0 belegte Spielpunkte.' : 'Diese Spur ist nicht bestätigt. Versuche es erneut.'}
        </p>
        <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
        <button data-race-reset="v1" type="button" onClick={() => setChoice(null)} className="min-h-12 min-w-12 touch-manipulation rounded-lg border border-slate-600 px-4 focus-visible:outline focus-visible:outline-cyan-300">Neu starten</button>
        <a href="/" className="flex min-h-12 min-w-12 touch-manipulation items-center justify-center rounded-lg border border-slate-600 px-4 py-3 text-cyan-200 underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2">Zur Startseite</a>
        </div>
      </div>
      <AgentRaceDashboard />
    </section>
  );
}
