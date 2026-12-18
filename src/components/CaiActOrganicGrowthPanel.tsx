import {useState} from 'react';
import plan from '../../contracts/growth/CAI_ACT_ORGANIC_GTM@1.json';
import {projectOrganicDrafts,evaluateCaiActOrganicKpis} from '../contracts/caiActOrganicProjection.mjs';
type OrganicDraft={id:string;weekly:number;format:string;copy:string;shortsWeekly?:number};
type OrganicSeo={keyword:string;title:string;intent:string;target:string};
const bundle: {drafts:OrganicDraft[];seo:OrganicSeo[]}=projectOrganicDrafts(plan);
const names:Record<string,string>={linkedin:'LinkedIn',youtube:'YouTube',gumroad:'Gumroad','product-hunt':'Product Hunt',x:'X',seo:'SEO'};
const keys=['visits','previewStarts','qualifiedInquiries'] as const;
const labels=['Website-Besuche','Produktvorschauen','Qualifizierte Anfragen'];
const control='min-h-11 min-w-0 max-w-full w-full rounded-lg border border-white/30 bg-slate-950 px-3 py-2 text-sm text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300';
export function CaiActOrganicGrowthPanel(){
 const [channel,setChannel]=useState('linkedin');
 const [counts,setCounts]=useState({visits:'',previewStarts:'',qualifiedInquiries:''});
 const [message,setMessage]=useState('');
 const selected=bundle.drafts.find(d=>d.id===channel);
 const kpi=evaluateCaiActOrganicKpis(Object.fromEntries(keys.map(k=>[k,/^\d+$/.test(counts[k])?Number(counts[k]):NaN])));
 const rate=(v:number|null)=>v===null?'—':new Intl.NumberFormat('de-DE',{style:'percent',maximumFractionDigits:1}).format(v);
 return <section aria-label="CAI-ACT Organic Content Factory" className="relative isolate w-full max-w-full min-w-0 [overflow-wrap:anywhere] overflow-hidden rounded-xl border border-cyan-300/40 bg-slate-950 p-3 sm:p-5">
 <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-cover bg-center opacity-40" style={{backgroundImage:"url('/branding/universe/owner-nebula-v4.webp')"}}/>
 <div aria-hidden="true" className="mb-3 h-1 rounded bg-gradient-to-r from-cyan-300 via-violet-400 via-amber-300 to-emerald-400"/>
 <h3 className="text-lg font-bold text-cyan-200">CAI-ACT · Organic Content Factory</h3>
 <p className="text-sm text-slate-200">DRAFT_ONLY · 0 EUR · Keine Veröffentlichung, keine Gumroad-Änderung. Vorlagen aus dem GIE-Quellvertrag; Rechteprüfung offen.</p>
 <label className="mt-3 block text-sm">Vertriebskanal<select className={control} value={channel} onChange={e=>{setChannel(e.target.value);setMessage('');}}>{bundle.drafts.map(d=><option key={d.id} value={d.id}>{names[d.id]}</option>)}</select></label>
 {selected&&<div className="mt-3 space-y-2 rounded-lg bg-slate-950/90 p-3">
 <p className="text-sm">{selected.format} · {selected.weekly} pro Woche geplant{selected.shortsWeekly?' + '+selected.shortsWeekly+' Shorts':''}</p>
 <p className="break-words text-sm">{selected.copy}</p>
 <button type="button" className={control} onClick={async()=>{try{await navigator.clipboard.writeText(selected.copy);setMessage('Entwurf kopiert.');}catch{setMessage('Kopieren nicht verfügbar; Text manuell auswählen.');}}}>Entwurf kopieren</button>
 <p role="status" className="text-xs">{message}</p></div>}
 <h4 className="mt-4 font-semibold text-amber-200">SEO-Plan · Hypothesen</h4>
 <ul className="mt-2 space-y-2">{bundle.seo.map(s=><li key={s.keyword} className="break-words rounded-lg bg-slate-950/90 p-2 text-sm"><strong>{s.keyword}</strong><p>{s.title}</p><p>{s.intent} · {s.target}</p></li>)}</ul>
 <fieldset className="mt-4 w-full max-w-full min-w-0 space-y-2"><legend className="font-semibold text-emerald-300">Manuelle KPI-Auswertung</legend>
 <p className="text-xs">Nur aggregierte Zahlen, keine Speicherung oder Telemetrie.</p>
 {keys.map((k,i)=><label key={k} className="block text-sm">{labels[i]}<input className={control} inputMode="numeric" maxLength={16} value={counts[k]} onChange={e=>setCounts(prev=>({...prev,[k]:e.target.value}))}/></label>)}
 <div role="status" className="rounded-lg bg-slate-950/90 p-3 text-sm"><p>{kpi.state==='NOT_PROVEN'?'Vollständige gültige Funnel-Zahlen erforderlich.':'UNVERIFIED_MANUAL_AGGREGATE'}</p><p>Preview Conversion: {rate(kpi.previewRate)}</p><p>Inquiry Conversion: {rate(kpi.inquiryRate)}</p></div>
 </fieldset></section>;
}
