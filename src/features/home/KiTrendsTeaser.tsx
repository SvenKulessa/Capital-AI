import { useEffect, useState } from 'react';
import { ArrowRight, Newspaper } from 'lucide-react';

type Item = {
  id: number; title: string; external_url: string; source: string; category: string;
  published_at: string | null;
};

/** Hero teaser with the latest KI-Trends items. Renders nothing while
 *  /api/news is empty or unavailable, so the homepage never shows fake news. */
export function KiTrendsTeaser({ onNavigate }: { onNavigate: (path: string) => void }) {
  const [items, setItems] = useState<Item[]>([]);
  useEffect(() => {
    fetch('/api/news?limit=3')
      .then(r => (r.ok ? r.json() : Promise.reject(new Error('news'))))
      .then(d => setItems(Array.isArray(d.items) ? d.items.slice(0, 3) : []))
      .catch(() => setItems([]));
  }, []);
  if (items.length === 0) return null;
  return (
    <section aria-labelledby="ki-trends-teaser-title" className="mx-auto my-5 max-w-7xl px-3 sm:px-6">
      <div className="rounded-3xl border border-amber-300/30 bg-[#040A18] p-4 text-slate-100 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#F9BF21]">
              <Newspaper aria-hidden="true" className="h-4 w-4" /> News Hub · KI-Trends
            </p>
            <h2 id="ki-trends-teaser-title" className="mt-1 text-xl font-bold">KI-Trends &amp; Produkt-Chancen</h2>
            <p className="mt-1 text-xs text-slate-300">
              18+ · KI-generierte Einordnung · Keine Live-Daten · Keine Anlageberatung
            </p>
          </div>
          <button type="button" onClick={() => onNavigate('/social/news')}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-amber-300/40 px-4 text-sm font-semibold text-amber-100">
            News Hub öffnen <ArrowRight aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          {items.map(i => (
            <article key={i.id} className="rounded-2xl border border-slate-700 bg-[#0b1527] p-3">
              <p className="text-xs text-slate-400">
                {i.category} · {i.published_at ?? 'Datum unbekannt'} · {i.source}
              </p>
              <h3 className="mt-1 text-sm font-semibold">
                <a href={i.external_url} target="_blank" rel="noreferrer"
                  className="underline-offset-4 hover:text-[#F9BF21] hover:underline">{i.title}</a>
              </h3>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
