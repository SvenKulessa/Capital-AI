import { useState } from 'react';
import { AgentRaceDashboard } from './AgentRaceDashboard';
import { Universe7SectorMap } from './Universe7SectorMap';

import { BRAND_COLORS } from '../../../shared/hub-branding.mjs';
import { getRaceMissionPreview, getRaceWorlds, resolveRaceTraining } from '../../../shared/agent-race-mission.mjs';

const mission = getRaceMissionPreview();
const clues = mission.hints;
const worlds = getRaceWorlds();
const animals = ['fox','owl','wolf','cheetah','turtle','raven','dolphin'] as const;
const worldColors = BRAND_COLORS as Record<string,string>;
const avatarShapes: Record<string,string> = {
 fox:'M48 51 53 28 80 44 107 28 112 51 105 92 80 107 55 92Z',
 owl:'M39 50 Q40 22 61 35 L80 43 99 35 Q120 22 121 50 L115 92 80 110 45 92Z',
 wolf:'M39 51 46 17 72 38 88 38 114 17 121 51 111 94 80 114 49 94Z',
 cheetah:'M44 48 Q28 24 52 27 Q64 23 70 38 L90 38 Q96 23 108 27 Q132 24 116 48 L110 91 80 108 50 91Z',
 turtle:'M37 70 Q37 29 80 29 Q123 29 123 70 Q123 105 80 111 Q37 105 37 70Z',
 raven:'M49 41 80 23 111 41 105 83 80 114 55 83Z',
 dolphin:'M31 70 Q46 28 86 31 Q117 32 123 63 L111 80 133 91 105 100 65 102 Q41 94 31 70Z'
};
const trainingHints: Record<string,string> = {
 cyravox:'Suche einen reproduzierbaren Beleg für die Funktion.',
 veloris:'Vergleiche datierte und nachvollziehbare Quellen.',
 aurelix:'Reichweite allein ist keine bestätigte Nachfrage.',
 myravia:'Kontrolliere die Originalquelle im Kontext.',
 rubraven:'Geheimnisse gehören nicht in öffentliche Eingaben.',
 azuronex:'Fixierte Versionen erleichtern reproduzierbare Builds.',
 veridion:'Ein Testbericht ist stärker als eine Selbstaussage.'
};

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

function RaceWorlds() {
  const [planet,setPlanet]=useState(worlds[0].id);
  const [discovery,setDiscovery]=useState('');
  const [discovering,setDiscovering]=useState(false);
  async function discover(){
    if(discovering)return;
    setDiscovering(true);setDiscovery('');
    try{const r=await fetch('/api/profile/agent-race/discover',{method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error'});const v=r.ok?await r.json():null;if(v?.state!=='GRANTED')throw Error('not verified');setDiscovery('Missionsfreigabe bestätigt. Öffne deinen privaten Profile Hub.');}
    catch{setDiscovery('Signal lokal entdeckt. Serverfreigabe nicht bestätigt; Anmeldung und Missionsnachweis erforderlich.');}
    finally{setDiscovering(false);}
  }
  const [avatar,setAvatar]=useState('AgentRunner');
  const [animal,setAnimal]=useState<string>('fox');
  const [claimed,setClaimed]=useState<string|null>(null);
  const [discovered]=useState(()=>typeof window!=='undefined'&&window.location.hash==='#race-vault');
  const [done,setDone]=useState<string[]>([]);
  const [feedback,setFeedback]=useState('');
  const world=worlds.find(p=>p.id===planet)??worlds[0];
  const color=worldColors[world.color];
  function answer(index:number){
    const r=resolveRaceTraining(done,planet,index);
    setDone(r.completed);
    setFeedback(r.correct?'Bestätigt. Trainingsfortschritt aktualisiert.':'Noch nicht bestätigt. Prüfe den Hinweis.');
  }
  return <section id="race-vault" aria-labelledby="race-world-title" className="mt-8 rounded-2xl border border-slate-700 bg-[#081229] p-4 sm:p-6">
    <p className="text-sm font-semibold text-cyan-200">RACE3 · UNIVERSE 7</p>
    <h2 id="race-world-title" className="mt-2 text-2xl font-bold">Entdecke die sieben Planeten</h2>
    <p className="mt-2 text-sm text-slate-300">Kostenlose lokale Trainings-Badges. Keine Kontogutschrift, keine Ranglistenpunkte, kein Zahlungswert.</p>
    <Universe7SectorMap selected={world.role} onSelect={role=>{const p=worlds.find(w=>w.role===role);if(p){setPlanet(p.id);setFeedback('')}}} onDiscover={()=>void discover()} />
    {discovery&&<p role="status" className="mt-3">{discovery} <a className="underline text-cyan-200" href="/profile/dashboard">Privater Profile Hub</a></p>}
    <div data-race-worlds="v1" className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {worlds.map(p=><button type="button" key={p.id} aria-pressed={planet===p.id} onClick={()=>{setPlanet(p.id);setFeedback('')}} style={{borderColor:worldColors[p.color]}} className="min-h-12 min-w-12 touch-manipulation rounded-2xl border bg-slate-950 p-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2">
        <svg viewBox="0 0 160 110" aria-hidden="true" className="mx-auto h-28 w-full">
          <defs><radialGradient id={'planet-'+p.id} cx=".28" cy=".24"><stop stopColor="#F8FAFC"/><stop offset=".25" stopColor={worldColors[p.color]}/><stop offset="1" stopColor="#081229"/></radialGradient></defs>
          <circle cx="80" cy="54" r="45" fill="none" stroke={worldColors[p.color]} strokeWidth="2"/>
          <circle cx="80" cy="54" r="38" fill={'url(#planet-'+p.id+')'}/>
          <ellipse cx="80" cy="54" rx="64" ry="18" transform="rotate(-19 80 54)" stroke={worldColors[p.color]} fill="none" strokeWidth="2"/>
          <path d="M42 58 Q74 27 119 49 M44 71 Q80 44 116 63" stroke="#F8FAFC" strokeOpacity=".35" fill="none"/>
        </svg>
        <strong className="block" style={{color:worldColors[p.color]}}>{p.name}</strong><span className="block text-sm">{p.station}</span><span className="block text-xs text-slate-300">{done.includes(p.id)?'Training abgeschlossen':p.perk}</span>
      </button>)}
    </div>
    <div className="mt-5 grid gap-4 md:grid-cols-2">
      <article className="rounded-xl border p-4" style={{borderColor:color}}>
        <h3 className="font-bold">{world.name} · Mission</h3>
        <button type="button" data-race-claim="v1" disabled={claimed!==null||!discovered} onClick={()=>{if(discovered&&claimed===null)setClaimed(world.id)}} className="mt-3 min-h-12 min-w-12 rounded-lg border border-amber-300 px-3 focus-visible:outline focus-visible:outline-2">{claimed?'Vorschau-Badge gewählt':discovered?'Gratis Vorschau-Badge wählen':'Entdecke das Signal auf der Homepage'}</button>
        {claimed===world.id&&<p className="mt-2 text-sm text-amber-200">{trainingHints[world.id]}</p>}
        <p className="mt-3">{world.question}</p>
        {world.answers.map((a,i)=><button type="button" key={a} data-race-training-answer="v1" onClick={()=>answer(i)} className="mt-2 block min-h-12 min-w-12 w-full rounded-lg border border-slate-600 px-3 text-left focus-visible:outline focus-visible:outline-2">{a}</button>)}
        <p role="status" className="mt-2 text-sm">{feedback}</p>
      </article>
      <article className="rounded-xl border border-slate-600 p-4">
        <h3 className="font-bold">Avatar-Studio</h3>
        <svg viewBox="0 0 160 140" aria-hidden="true" className="mx-auto h-36 w-36">
          <circle cx="80" cy="70" r="60" fill="#081229" stroke={color} strokeWidth="2"/>
          {Object.values(BRAND_COLORS).map((c,i)=><circle key={c} cx={80+56*Math.cos(i*2*Math.PI/7)} cy={70+56*Math.sin(i*2*Math.PI/7)} r="4" fill={c}/>)}
          <path data-race-avatar-shape="v1" d={avatarShapes[animal]??avatarShapes.fox} fill="#13243D" stroke={color} strokeWidth="2"/>
          <path d="M59 65 L73 72 L59 79 M101 65 L87 72 L101 79" fill={color}/>
        </svg>
        <label className="block text-sm" htmlFor="race-avatar-name">Avatar-Name (lokal)</label>
        <input id="race-avatar-name" maxLength={40} value={avatar} onChange={e=>setAvatar(e.target.value)} className="mt-1 min-h-12 w-full rounded-lg border border-slate-500 bg-slate-950 px-3"/>
        <label className="mt-3 block text-sm" htmlFor="race-avatar-animal">Tieridentität</label>
        <select id="race-avatar-animal" value={animal} onChange={e=>setAnimal(e.target.value)} className="mt-1 min-h-12 w-full rounded-lg border border-slate-500 bg-slate-950 px-3">{animals.map(a=><option key={a}>{a}</option>)}</select>
        <p className="mt-3 break-words font-semibold">{avatar||'AgentRunner'} · {animal} · {world.name}</p>
        <p className="mt-2">Trainingsscore: <strong data-race-training-score="v1" aria-live="polite">{done.length*10} / 70</strong></p>
        <p className="text-sm text-slate-300">Live-Score: — (nicht verifiziert)</p>
      </article>
    </div>
  </section>;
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
      <RaceWorlds />
      <AgentRaceDashboard />
    </section>
  );
}
