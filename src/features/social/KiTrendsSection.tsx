import { useEffect, useState } from 'react';
type Item={id:number;title:string;external_url:string;source:string;category:string;summary_de:string;opportunity_de:string;published_at:string|null};
export function KiTrendsSection(){
  const [items,setItems]=useState<Item[]>([]); const [error,setError]=useState(false);
  useEffect(()=>{ fetch('/api/news?limit=12').then(r=>r.ok?r.json():Promise.reject()).then(d=>setItems(d.items??[])).catch(()=>setError(true)); },[]);
  return <section aria-label="KI-Trends und Produkt-Chancen">
    <h2>KI-Trends &amp; Produkt-Chancen</h2>
    <p>18+ · KI-generierte Einordnung · Keine Live-Daten · Keine Anlageberatung</p>
    {error && <p>News gerade nicht ladbar. Quelle und Datum stehen an jeder Meldung.</p>}
    {items.map(i=><article key={i.id}>
      <p>{i.category} · {i.published_at ?? 'Datum unbekannt'} · Quelle: {i.source}</p>
      <h3><a href={i.external_url} target="_blank" rel="noreferrer">{i.title}</a></h3>
      <p>{i.summary_de}</p><p><strong>Produkt-Chance:</strong> {i.opportunity_de}</p>
    </article>)}
  </section>;
}
// Integration points (existing files, edit in PR):
// - src/features/social/SocialHubPage.tsx NewsHubPage: render <KiTrendsSection/> above BLOG_ARTICLES + poll widget
// - homepage hero: teaser with latest 3 items from /api/news?limit=3 (CompactSocialNews pattern)
