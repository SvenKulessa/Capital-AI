import { useState } from 'react';
import { BRAND_COLORS } from '../../../shared/hub-branding.mjs';
import { getUniverse7Sectors } from '../../../shared/agent-race-mission.mjs';
type Sector={role:string;station:string;domain:string;color:string};
const colors=BRAND_COLORS as Record<string,string>;
const sectors=getUniverse7Sectors() as Sector[];
export function Universe7SectorMap({selected,onSelect,onDiscover}:{selected:string;onSelect:(role:string)=>void;onDiscover:()=>void}){
 const [list,setList]=useState(false);
 const [zoom,setZoom]=useState(1);
 const current=sectors.find(s=>s.role===selected)??sectors[0];
 return <section aria-label="Universe 7 Spielfeld" className="mt-5 rounded-xl border border-cyan-400/30 p-3">
  <div className="flex flex-wrap gap-2">
   <button type="button" onClick={()=>setList(v=>!v)} className="min-h-11 rounded border px-3" aria-pressed={list}>{list?'Orbit anzeigen':'Listenansicht'}</button>
   {!list&&<><button type="button" onClick={()=>setZoom(v=>Math.max(.8,v-.2))} aria-label="Orbit verkleinern" className="min-h-11 min-w-11 rounded border">−</button><button type="button" onClick={()=>setZoom(v=>Math.min(1.4,v+.2))} aria-label="Orbit vergrößern" className="min-h-11 min-w-11 rounded border">+</button><button type="button" onClick={()=>setZoom(1)} className="min-h-11 rounded border px-3">Reset</button></>}
  </div>
  {!list&&<svg className="mx-auto block h-auto w-full max-w-sm" viewBox="0 0 320 300" aria-hidden="true">
   <rect width="320" height="300" rx="18" fill="#081229"/>
   <g transform={'translate(160 150) scale('+zoom+') translate(-160 -150)'}>
    <circle cx="160" cy="150" r="94" fill="none" stroke={colors.cyan} strokeOpacity=".45"/>
    <circle cx="160" cy="150" r="36" fill="#13243D" stroke={colors.gold} strokeWidth="2"/>
    {sectors.map((s,i)=>{const a=i*Math.PI*2/7-Math.PI/2;const x=160+94*Math.cos(a),y=150+94*Math.sin(a);return <g key={s.role}><circle cx={x} cy={y} r={s.role===selected?15:10} fill={colors[s.color]}/><text x={x} y={y+24} textAnchor="middle" fontSize="9" fill="#F8FAFC">{s.role}</text></g>;})}
   </g>
  </svg>}
  <div className="grid gap-2 sm:grid-cols-2">
   {sectors.map(s=><button key={s.role} type="button" aria-pressed={selected===s.role} onClick={()=>onSelect(s.role)} className="min-h-11 rounded-lg border border-slate-600 px-3 py-2 text-left aria-pressed:border-cyan-300"><strong>{s.role}</strong> · {s.station}</button>)}
  </div>
  <p role="status" className="mt-3 text-sm">{current.station} · {current.domain}</p>
  <button type="button" onClick={onDiscover} className="mt-3 flex min-h-12 w-full items-center gap-3 rounded-xl border border-amber-300/50 p-3 text-left">
   <svg viewBox="0 0 64 64" className="h-12 w-12 shrink-0" aria-hidden="true"><circle cx="32" cy="32" r="29" fill="#081229" stroke={colors.cyan}/><path d="M32 6 38 26 58 32 38 38 32 58 26 38 6 32 26 26Z" fill={colors.gold}/></svg>
   <span><strong>Fiktives Signal 007 entdecken</strong><span className="block text-sm">Private Profile-Hub-Mission · keine Punkte oder kommerzielle Freigabe</span></span>
  </button>
 </section>;
}
