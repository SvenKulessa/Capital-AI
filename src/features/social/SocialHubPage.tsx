import type { CSSProperties } from 'react';
import { MAIN_HUBS_CONFIG } from '../../components/HubCatalog';
import { ContentEngineConcept } from '../home/ContentEngineConcept';
import { HubNavigationPanel } from '../../components/HubNavigationPanel';
import { BRAND_COLORS, NEWS_HUB_BRANDING } from '../../../shared/hub-branding.mjs';
import { BrandLogo } from '../../components/BrandLogo';
import { LearningArticles } from '../learning/LearningArticles';
import { BundleCompactSection } from '../../components/BundleCompactSection';
import { AnalyticsNewsOverview, AnalyticsNewsArchive } from '../analysis/AnalyticsNews';
import { lazy, Suspense, useState } from 'react';
import { useHubTab } from '../../hooks/useHubTab';
import { WebsiteContentBackdrop } from '../../components/WebsiteContentBackdrop';
import milestoneRecord from '../../data/milestoneNews.json';
import { MILESTONE_GRAPHIC, TOPICS, readPublicMilestone } from '../../data/milestoneNews';
import { BLOG_ARTICLES } from '../../../shared/blog-articles.mjs';
import { ArrowRight, BookOpen, FileCheck2, Image, Layers3, Newspaper, ShieldCheck, Sparkles, Workflow } from 'lucide-react';
import { KiTrendsSection } from './KiTrendsSection';

const pipeline = [
  { title: 'Pre-Analyse', detail: 'Briefing · Rechte · Quellen', color: BRAND_COLORS.blue },
  { title: 'Engine', detail: 'Eigene Texte und Layouts', color: BRAND_COLORS.violet },
  { title: 'Enrichment', detail: 'Metadaten · Nachweise', color: BRAND_COLORS.green },
  { title: 'Qualität', detail: 'Fakten · Accessibility', color: BRAND_COLORS.cyan },
  { title: 'Lizenzierung', detail: 'Asset-Rechte · Freigabe', color: BRAND_COLORS.gold },
  { title: 'Publish', detail: 'Nur nach Admission', color: BRAND_COLORS.rose },
] as const;
const visualTypes = [
  { label: 'Frontend', detail: 'UI und Dashboard', color: BRAND_COLORS.cyan },
  { label: 'Backend', detail: 'Datenfluss und Schema', color: BRAND_COLORS.gold },
  { label: 'Trust / Security', detail: 'Sicherheit und Belege', color: BRAND_COLORS.green },
  { label: 'Market', detail: 'Wissen und Research', color: BRAND_COLORS.violet },
  { label: 'Growth', detail: 'Content und Kampagnen', color: BRAND_COLORS.rose },
  { label: 'Platform', detail: 'Architektur und Betrieb', color: BRAND_COLORS.blue },
  { label: 'Product', detail: 'Features und Roadmap', color: BRAND_COLORS.pink },
] as const;
const licensing = [
  'Asset-Herkunft, Urheber und erlaubte Bearbeitungen nachweisen',
  'Original-Lizenztexte und kommerzielle Nutzungsrechte prüfen',
  'Metadaten, Hash und Quellenbezug dokumentieren',
  'Fakten, Barrierefreiheit und personenbezogene Daten prüfen',
  'CAIDS-/Qualitätsbefunde mit tatsächlichen Nachweisen verifizieren',
  'Freigabe erst vor einem ausdrücklich autorisierten Publisher-Lauf',
] as const;

const SOCIAL_TABS = ['overview', 'studio', 'news', 'licenses'] as const;
const EditorialNews = lazy(() => import('../home/HomeEditorialNews').then(module => ({ default: module.HomeEditorialNews })));

/** The fourth public hub entry shares the existing Social route, palette and rights boundary. */
export function NewsHubPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const milestone = readPublicMilestone(milestoneRecord);
  const [hub,setHub]=useState<'all'|'learning'|'analytics'|'studio'|'social'|'documentation'>('all');
  const groups=[['all','Alle'],['learning','Learning HUB'],['analytics','Analytics HUB'],['studio','Studio HUB'],['social','Social HUB'],['documentation','Dokumentation HUB']] as const;
  const show=(id:string)=>hub==='all'||hub===id;
  const blogs=BLOG_ARTICLES.filter(article=>show(article.id==='datenkonzept-blueprint'?'studio':article.id==='x-api-expansions-kosten'?'analytics':['barrierefreie-finanzcharts','screener-scoring-lernen'].includes(article.id)?'learning':'documentation'));
  return <div lang="de" className="hub-universe hub-universe--news mx-auto w-full min-w-0 max-w-7xl min-h-screen space-y-6 px-3 py-6 text-slate-100 sm:px-6">
    <header className="flex flex-col gap-3 border-b border-slate-800 pb-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-center gap-2 text-xs font-mono text-slate-400">
        <BrandLogo variant="vendor" size="sm" onClick={() => onNavigate('/')} />
        <span aria-hidden="true">/</span>
        <span className="font-bold" style={{color:NEWS_HUB_BRANDING.color}}>{NEWS_HUB_BRANDING.name}</span>
      </div>
      <a href="/" className="inline-flex min-h-11 items-center rounded-xl bg-white/5 px-3 text-xs font-bold text-slate-300 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-amber-300">← Zurück zur Startseite</a>
    </header>
    <section aria-labelledby="news-hub-title" className="min-w-0 rounded-3xl border border-pink-300/35 bg-[radial-gradient(ellipse_at_75%_15%,rgba(249,168,212,.19),transparent_55%),linear-gradient(130deg,#071226,#0b0b22)] p-5 sm:p-8">
      <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest" style={{color:NEWS_HUB_BRANDING.color}}><Newspaper className="h-4 w-4 shrink-0" aria-hidden="true"/> CAPITAL-AI · Universe 7</p>
      <h1 id="news-hub-title" className="mt-2 text-3xl font-black sm:text-4xl">News HUB</h1>
      <p className="mt-3 max-w-2xl text-base leading-7 text-slate-200">Redaktionelle Beiträge, Marktnews und nachvollziehbare Quellen an einem Ort. Ein Merge ist noch kein Nachweis eines produktiven Rollouts.</p>
    </section>
    <div className="hub-navigation mx-auto my-2 w-full min-w-0 max-w-5xl"><div className="hub-tab-viewport relative min-w-0"><div role="group" aria-label="News nach HUB filtern" className="hub-tab-strip">{groups.map(([id,label])=>{
      const config=id==='all'?null:MAIN_HUBS_CONFIG[id==='analytics'?'marketscreener':id];
      return <button key={id} type="button" data-news-hub={id} aria-pressed={hub===id} onClick={()=>setHub(id)} className="hub-tab" style={{'--tab-accent':config?.color??NEWS_HUB_BRANDING.color} as CSSProperties}><span aria-hidden="true">{config?.icon??<Newspaper className="h-4 w-4"/>}</span>{label}</button>;
    })}</div></div></div>
    {hub==="all"&&<KiTrendsSection />}
    {show("analytics")&&<BundleCompactSection variant="analytics" />}
    {hub==="studio"&&<BundleCompactSection variant="studio" />}
    {show("analytics")&&<div data-news-section="analytics" className="space-y-6"><Suspense fallback={<p role="status">Redaktionelle Übersicht wird geladen …</p>}><EditorialNews /></Suspense><AnalyticsNewsOverview /><AnalyticsNewsArchive /></div>}
    {show("learning")&&<div data-news-section="learning"><LearningArticles /></div>}
    {hub!=="all"&&hub!=="learning"&&hub!=="analytics"&&blogs.length===0&&<p role="status">Keine freigegebenen Beiträge für diesen HUB.</p>}
    {blogs.length>0&&<section aria-labelledby="social-news-title" className="rounded-2xl border border-slate-700 bg-[#0b1527] p-5">
      <h2 id="social-news-title" className="flex items-center gap-2 text-xl font-bold"><Newspaper className="h-5 w-5 text-pink-300" aria-hidden="true" /> News & Blog</h2>
      <p className="mt-2 text-sm text-slate-300">Bestehende eigene redaktionelle Beiträge. Keine ungeprüften Fremdtexte oder automatische Veröffentlichung.</p>
      <div className="mt-5 grid gap-4 md:grid-cols-2">{blogs.map(article => <article key={article.id} className="rounded-xl border border-pink-300/20 p-4">
        <p className="text-xs text-slate-400"><time dateTime={article.date}>{article.date}</time> · Eigene Redaktion</p>
        <h3 className="mt-2 text-base font-bold"><a href={article.path} className="underline-offset-4 hover:underline">{article.title}</a></h3>
        <p className="mt-2 text-sm text-slate-300">{article.description}</p>
      </article>)}</div>
    </section>}
    {hub==="all"&&<section aria-labelledby="news-hub-release-title" className="min-w-0 rounded-2xl border border-pink-300/25 bg-slate-950/60 p-5 sm:p-7">
      <h2 id="news-hub-release-title" className="text-xl font-bold text-white">Release-Berichte & Roadbooks</h2>
      {milestone ? <article className="relative isolate mt-4 grid min-w-0 items-center gap-5 rounded-xl p-3 lg:grid-cols-2">
        <WebsiteContentBackdrop templateId={milestone.backgroundTemplateId} />
        <img src={MILESTONE_GRAPHIC} width={720} height={430} className="h-auto w-full rounded-xl" loading="lazy"
          alt={`Schematische Themenübersicht: ${milestone.topics.map(topic => TOPICS[topic].label).join(', ')}`} />
        <div>
          <p className="text-sm text-slate-300"><time dateTime={milestone.edition}>{milestone.edition.split('-').reverse().join('.')}</time> · Entwicklungsupdate</p>
          <h3 className="mt-2 text-lg font-bold">Was sich bei CAPITAL-AI weiterentwickelt</h3>
          <ul className="mt-3 space-y-3">{milestone.topics.map(topic => <li key={topic}><strong>{TOPICS[topic].label}.</strong> {TOPICS[topic].detail}</li>)}</ul>
          {milestone.dependencyNote === 'verified-security-maintenance' ?
            <p className="mt-3 text-sm text-slate-300">Diese Runde enthält auch geprüfte Sicherheitsupdates für verwendete Bibliotheken.</p> : null}
          <p className="mt-3 text-xs text-slate-400">Entwicklungsstand, keine Zusage für Live-Funktionen.</p>
        </div>
      </article> : <p role="status" className="mt-2 text-sm leading-6 text-slate-300">Derzeit ist kein neuer Entwicklungsbericht freigegeben.</p>}
    </section>}
  </div>;
}

/** Responsive reconstruction of the supplied Engine-Asset overview, not an approved asset export. */
export function SocialHubPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const [page] = useHubTab(SOCIAL_TABS, 'overview');
  if (page === 'news') return <NewsHubPage onNavigate={onNavigate} />;
  return <main lang="de" className="mx-auto max-w-7xl px-3 pb-12 pt-5 text-slate-100 sm:px-6">
    <header className="rounded-3xl border border-pink-300/35 bg-[radial-gradient(ellipse_at_75%_15%,rgba(249,168,212,.19),transparent_55%),linear-gradient(130deg,#071226,#0b0b22)] p-5 sm:p-8">
      <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.15em] text-pink-200"><Sparkles className="h-4 w-4" aria-hidden="true" /> Visual Intelligence · Social HUB</p>
      <h1 className="mt-2 text-3xl font-black sm:text-4xl">Engine Asset-Konzept</h1>
      <p className="mt-2 max-w-2xl text-base text-slate-200">Visuals mit System. Wirkung mit Vertrauen. Social Content Engine, eigene Visual Assets und nachweisbare Lizenzierung in einer Oberfläche.</p>
      <p className="mt-3 text-xs text-slate-300">Responsive Konzeptübersicht nach der bereitgestellten Designvorlage · kein Nachweis produktiv freigegebener Publishing-Rechte.</p>
    </header>
    <HubNavigationPanel hubId="social" onNavigate={onNavigate} />
    {page === 'studio' ? <section aria-label="Content Studio" className="space-y-5">
      <div className="rounded-2xl border border-pink-400/30 bg-[#0b152c] p-5">
        <h2 className="text-xl font-bold">Content Studio</h2>
        <p className="mt-2 text-sm text-slate-300">Ein neuer GUI-Editor mit individuellen Assets, Quellenbelegen und Freigabeworkflow ist in Vorbereitung. Vorhandene Entwurfsfunktionen bleiben zugänglich.</p>
        <button type="button" onClick={() => onNavigate('/studio?tab=content')} className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl bg-pink-300 px-4 text-sm font-bold text-slate-950">Bestehendes Content Studio öffnen <ArrowRight className="h-4 w-4" aria-hidden="true" /></button>
      </div>
      <ContentEngineConcept onNavigate={onNavigate} />
    </section> : page === 'licenses' ? <section aria-labelledby="social-license-title" className="rounded-2xl border border-amber-400/30 bg-[#0b1527] p-5">
      <h2 id="social-license-title" className="flex items-center gap-2 text-xl font-bold"><FileCheck2 className="h-5 w-5 text-amber-300" aria-hidden="true"/> Lizenzierungsprozess</h2>
      <p className="mt-2 text-sm text-slate-300">Rechteprüfung und dokumentierte Freigabe gehen jedem Export und jedem Publishing voraus.</p>
      <ol className="mt-5 grid gap-3 sm:grid-cols-2">{licensing.map((step,index)=><li key={step} className="rounded-xl border border-white/10 p-4"><span className="text-xs font-bold text-amber-200">Schritt {index+1}</span><p className="mt-1 text-sm">{step}</p></li>)}</ol>
      <p className="mt-4 text-sm font-semibold text-amber-200">Ohne belastbaren Rechte- und CAIDS-Nachweis: HOLD, nicht publishen.</p>
    </section> : <div className="space-y-5">
      <section aria-labelledby="social-pipeline-title" className="rounded-2xl border border-cyan-300/25 bg-[#081a2d] p-5">
        <p className="text-xs font-semibold uppercase tracking-widest text-cyan-300">Transparenz · Auditierbarkeit · Reproduzierbarkeit</p>
        <h2 id="social-pipeline-title" className="mt-2 flex items-center gap-2 text-xl font-bold"><Workflow className="h-5 w-5 text-cyan-300" aria-hidden="true" /> Engine Pipeline</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">{pipeline.map((step,index)=><div key={step.title} className="min-w-0 rounded-xl border p-3" style={{borderColor:step.color+'77',backgroundColor:step.color+'12'}}>
          <p className="text-xs font-bold" style={{color:step.color}}>{index+1} · {step.title}</p>
          <p className="mt-3 text-xs leading-5 text-slate-200">{step.detail}</p>
        </div>)}</div>
        <p className="mt-4 flex items-center gap-2 text-xs text-amber-200"><ShieldCheck className="h-4 w-4" aria-hidden="true"/> Engine- und Lizenzstatus sind als Konzept dargestellt, nicht als bestätigte Freigabe.</p>
      </section>
      <section aria-labelledby="social-colors-title" className="rounded-2xl border border-white/10 bg-[#0a1226] p-5">
        <h2 id="social-colors-title" className="flex items-center gap-2 text-xl font-bold"><Image className="h-5 w-5 text-pink-300" aria-hidden="true" /> Sieben Brandingfarben · sieben Asset-Kategorien</h2>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-7">{visualTypes.map(item=><article key={item.label} className="min-w-0 rounded-xl border p-3" style={{borderColor:item.color+'90',backgroundColor:item.color+'12'}}>
          <div className="mb-3 h-1.5 w-14 rounded-full" style={{backgroundColor:item.color}} aria-hidden="true" />
          <h3 className="break-words text-sm font-semibold" style={{color:item.color}}>{item.label}</h3>
          <p className="mt-2 text-xs leading-5 text-slate-300">{item.detail}</p>
        </article>)}</div>
      </section>
      <section className="grid gap-4 md:grid-cols-2" aria-label="Weiterarbeiten und Freigaben">
        <div className="rounded-2xl border border-pink-300/25 bg-[#0b1527] p-5">
          <h2 className="flex items-center gap-2 text-lg font-bold"><Layers3 className="h-5 w-5 text-pink-300" aria-hidden="true" /> Eigenen Content planen</h2>
          <p className="mt-2 text-sm text-slate-300">Texte, Grafiken, Videos und Kampagnen später per GUI erstellen. Das vorhandene Content Studio ist bereits separat erreichbar.</p>
          <button type="button" onClick={() => onNavigate('/social/studio')} className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl border border-pink-300/40 px-4 text-sm font-semibold">Studio ansehen <ArrowRight className="h-4 w-4" aria-hidden="true" /></button>
        </div>
        <div className="rounded-2xl border border-amber-300/25 bg-[#0b1527] p-5">
          <h2 className="flex items-center gap-2 text-lg font-bold"><BookOpen className="h-5 w-5 text-amber-300" aria-hidden="true" /> Rechte vor Reichweite</h2>
          <p className="mt-2 text-sm text-slate-300">Quellen, Lizenztexte, Eigenleistung, Metadaten, Freigaben und CAIDS-Evidence bleiben getrennte Prüfungen.</p>
          <button type="button" onClick={() => onNavigate('/social/lizenzen')} className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl border border-amber-300/40 px-4 text-sm font-semibold">Lizenzierungsprozess <ArrowRight className="h-4 w-4" aria-hidden="true" /></button>
        </div>
      </section>
    </div>}
  </main>;
}
