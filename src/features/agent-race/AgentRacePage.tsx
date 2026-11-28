import { useState } from 'react';
import { AgentRaceDashboard } from './AgentRaceDashboard';

import { getRaceMissionPreview } from '../../../shared/agent-race-mission.mjs';

const mission = getRaceMissionPreview();
const clues = mission.hints;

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
    <section lang="de" aria-labelledby="race-title" className="mx-auto w-full max-w-3xl px-4 py-8 text-slate-100 sm:px-6">
      <div className="rounded-3xl border border-cyan-400/40 bg-slate-950 p-5 sm:p-8">
        <p className="font-semibold text-cyan-200">UNIVERSE_7 · AGENT RACE</p>
        <h1 id="race-title" className="mt-3 text-3xl font-bold">{mission.title}</h1>
        <p className="mt-3 leading-7 text-slate-300">{mission.disclaimer} Finde das Signal mit dem bestätigten Prüfwert 7.</p>
        <ul aria-label="Spiel-Hashtags" className="mt-3 flex flex-wrap gap-2">
          {mission.hashtags.map(tag => <li key={tag} className="rounded-full border border-slate-600 px-3 py-1 text-sm text-cyan-200">{tag}</li>)}
        </ul>
        <p className="mt-4 rounded-xl border border-amber-300/40 p-3 text-amber-200">Lokale Vorschau. Keine Rangliste und keine Spielpunkte. Der Gastzugang ist standardmäßig gesperrt.</p>
        <button type="button" disabled={joining} onClick={() => void joinGuest()} className="mt-4 min-h-11 rounded-xl border border-cyan-400 px-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300">Gastzugang testen</button>
        <p className="mt-2 text-sm text-slate-300">Nur bei Freigabe: pseudonyme Zuordnung über ein notwendiges Sitzungscookie (24 Stunden). Keine Standortabfrage, keine Social-Anmeldung.</p>
        <p role="status" className="mt-2">{guest}</p>
        <fieldset className="mt-6 space-y-3">
          <legend className="font-semibold">Welche Spur ist bestätigt?</legend>
          {clues.map((clue, index) => (
            <button key={clue.label} type="button" aria-pressed={choice === index} onClick={() => setChoice(index)}
              className="block min-h-11 w-full rounded-xl border border-slate-600 bg-slate-900 p-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300">
              <strong>{clue.label}</strong><span className="block text-sm text-slate-300">{clue.text}</span>
            </button>
          ))}
        </fieldset>
        <p role="status" aria-live="polite" className="mt-5 min-h-12">
          {choice === null ? 'Wähle ein Signal.' : clues[choice].id === 'signal-b' ? 'Spur gefunden. Lokale Mission abgeschlossen; 0 belegte Spielpunkte.' : 'Diese Spur ist nicht bestätigt. Versuche es erneut.'}
        </p>
        <button type="button" onClick={() => setChoice(null)} className="min-h-11 rounded-lg border border-slate-600 px-4 focus-visible:outline focus-visible:outline-cyan-300">Neu starten</button>
        <a href="/" className="ml-4 inline-flex min-h-11 items-center text-cyan-200 underline">Zur Startseite</a>
      </div>
      <AgentRaceDashboard />
    </section>
  );
}
