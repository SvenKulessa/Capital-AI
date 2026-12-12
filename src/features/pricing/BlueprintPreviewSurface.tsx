import React, { useId, useState } from 'react';

// Public presentation only: fixed synthetic examples, no proprietary generator,
// internal module graph, repository paths, customer information or execution.
export const EXAMPLE_MANIFESTS = [
  { id:'consulting', label:'IT-Consulting', summary:'Ein geplanter Kundenauftrag wird in überprüfbare Ergebnisse gegliedert.' },
  { id:'operations', label:'IT-Betrieb', summary:'Ein Verbesserungsprojekt erhält klare Ziele und Abnahmekriterien.' },
  { id:'agency', label:'Agentur & Projektmanagement', summary:'Ein Projektbriefing wird zu einer nachvollziehbaren Entscheidungsgrundlage.' },
] as const;
export const EXAMPLE_SECTIONS = [
  { id:'summary', label:'Executive Summary', sample:'Ziel, Nutzen und erwartetes Ergebnis.' },
  { id:'metrics', label:'Kennzahlen', sample:'Beispiel: Zeitbedarf, Ergebnisqualität und offene Messpunkte. Keine gemessenen Kundendaten.' },
  { id:'process', label:'Prozess-Blueprint', sample:'Auftrag klären → Ergebnis erstellen → Ergebnis abnehmen.' },
  { id:'risk', label:'Risiko & Compliance', sample:'Offene Anforderungen und erforderliche Freigaben dokumentieren.' },
  { id:'actions', label:'Action Items', sample:'Nächste Schritte, Verantwortlichkeiten und Abnahme festlegen.' },
] as const;
export type ExampleId=typeof EXAMPLE_MANIFESTS[number]['id'];
export type SectionId=typeof EXAMPLE_SECTIONS[number]['id'];
export function buildPublicBlueprintExample(example:ExampleId, sections:SectionId[], format:'PDF'|'MANIFEST') {
  const item=EXAMPLE_MANIFESTS.find(x=>x.id===example);
  if(!item||!['PDF','MANIFEST'].includes(format)||!Array.isArray(sections)||new Set(sections).size!==sections.length||sections.some(x=>!EXAMPLE_SECTIONS.some(y=>y.id===x))) throw Error('INVALID_PUBLIC_EXAMPLE');
  return { title:'CAI Action Intelligence Center — Blueprint Generator', example:item.label, outputFormat:format, status:'SYNTHETIC_PREVIEW_ONLY', sections:EXAMPLE_SECTIONS.filter(x=>sections.includes(x.id)).map(x=>({heading:x.label,text:x.id==='summary'?item.summary:x.sample})) };
}
// Common surface receives an optional host-specific export adapter.
// No PDF library or download primitive is imported here.
export function BlueprintPreviewSurface({onExportPdf}:{onExportPdf?:(example:ExampleId, sections:SectionId[])=>Promise<void>}) {
  const id=useId();
  const [example,setExample]=useState<ExampleId>('consulting');
  const [format,setFormat]=useState<'PDF'|'MANIFEST'>('PDF');
  const [sections,setSections]=useState<SectionId[]>(EXAMPLE_SECTIONS.map(x=>x.id));
  const [exporting,setExporting]=useState(false);
  const [exportStatus,setExportStatus]=useState('');
  const exportPdf=async()=>{
    if (!onExportPdf || exporting || !sections.length) return;
    setExporting(true);
    setExportStatus('');
    try {
      await onExportPdf(example,sections);
      setExportStatus('Beispiel-PDF erstellt.');
    } catch {
      setExportStatus('Beispiel-PDF konnte nicht erstellt werden.');
    } finally { setExporting(false); }
  };
  const result=buildPublicBlueprintExample(example,sections,format);
  const field='w-full min-w-0 min-h-11 rounded-lg border border-slate-500 bg-slate-900 px-2 text-slate-100';
  return <section aria-labelledby={id+'-heading'} className="min-w-0 space-y-3 rounded-xl border border-cyan-400/40 p-3 sm:p-5">
    <h2 id={id+'-heading'} className="text-xl font-semibold text-cyan-200">CAI Action Intelligence Center — Blueprint Generator</h2>
    <p>Konfiguriere eine Beispiel-Ausgabe für Entscheidungen, Projektplanung und Kundenbriefings. Diese Vorschau enthält ausschließlich fiktive Beispiele.</p>
    <label htmlFor={id+'-format'} className="block">Zielformat<select id={id+'-format'} className={field} value={format} onChange={e=>setFormat(e.target.value as 'PDF'|'MANIFEST')}><option value="PDF">PDF (Layoutvorschau)</option><option value="MANIFEST">Strukturiertes Manifest (JSON-Beispiel)</option></select></label>
    <label htmlFor={id+'-example'} className="block">Manifest-Beispiel<select id={id+'-example'} className={field} value={example} onChange={e=>setExample(e.target.value as ExampleId)}>{EXAMPLE_MANIFESTS.map(x=><option key={x.id} value={x.id}>{x.label}</option>)}</select></label>
    <fieldset className="grid min-w-0 gap-1 sm:grid-cols-2"><legend>Inhalte auswählen</legend>{EXAMPLE_SECTIONS.map(x=><label key={x.id} className="flex min-h-11 items-center gap-2"><input type="checkbox" className="size-5 shrink-0" checked={sections.includes(x.id)} onChange={e=>setSections(prev=>e.target.checked?[...prev,x.id]:prev.filter(y=>y!==x.id))}/>{x.label}</label>)}</fieldset>
    <article aria-label="Beispiel-Ausgabe" className="min-w-0 space-y-3 rounded-lg bg-slate-900 p-3">
      <h3 className="font-semibold">{result.example} · {format==='PDF'?'PDF-Layoutvorschau':'Manifest-Beispiel'}</h3>
      {format==='MANIFEST'?<pre className="whitespace-pre-wrap break-words text-xs">{JSON.stringify(result,null,2)}</pre>:result.sections.map(s=><section key={s.heading}><h4 className="font-semibold text-cyan-200">{s.heading}</h4><p>{s.text}</p></section>)}
      {!sections.length&&<p>Wähle mindestens einen Inhaltsblock.</p>}
    </article>
    {format==='PDF'&&onExportPdf&&<button type="button" disabled={exporting||!sections.length} onClick={exportPdf} className="min-h-11 rounded-lg border border-cyan-400 px-3 focus-visible:outline focus-visible:outline-2 disabled:opacity-50">Synthetisches Beispiel-PDF erstellen</button>}
    <p role="status" className="text-sm text-slate-300">{onExportPdf ? (exportStatus||'Nur fiktiver PDF-Export; kommerzielle Freigabe und Kunden-PDFs nicht verfügbar.') : 'PDF-Layoutvorschau; Download in dieser MCP-Ansicht nicht freigegeben. Keine Kundendaten oder kommerzielle Freigabe.'}</p>
  </section>;
}
