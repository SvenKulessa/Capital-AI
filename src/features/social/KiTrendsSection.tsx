import { useEffect, useState } from 'react';

type Item = {
  id: number; title: string; external_url: string; source: string; category: string;
  summary_de: string; opportunity_de: string; published_at: string | null;
};
type Poll = {
  id: string; question: string;
  options: Array<{ id: string; label: string }>;
  counts: Record<string, number>;
};

const LABELS = '18+ · KI-generierte Einordnung · Keine Live-Daten · Keine Anlageberatung';

/** KI-Trends & Produkt-Chancen from /api/news. Hidden while empty/unavailable:
 *  no fake items, no fake percentages, honest dates and source links only. */
export function KiTrendsSection() {
  const [items, setItems] = useState<Item[]>([]);
  const [poll, setPoll] = useState<Poll | null>(null);
  const [voted, setVoted] = useState(false);
  useEffect(() => {
    fetch('/api/news?limit=12')
      .then(r => (r.ok ? r.json() : Promise.reject(new Error('news'))))
      .then(d => setItems(Array.isArray(d.items) ? d.items : []))
      .catch(() => setItems([]));
    fetch('/api/polls/active')
      .then(r => (r.ok ? r.json() : Promise.reject(new Error('poll'))))
      .then(d => setPoll(d.poll ?? null))
      .catch(() => setPoll(null));
  }, []);
  if (items.length === 0 && !poll) return null;
  const totalVotes = poll ? Object.values(poll.counts).reduce((a, b) => a + b, 0) : 0;
  const vote = (optionId: string) => {
    if (!poll || voted) return;
    fetch(`/api/polls/${encodeURIComponent(poll.id)}/vote`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ optionId }),
    })
      .then(r => (r.ok ? r.json() : Promise.reject(new Error('vote'))))
      .then(d => { if (d.poll) setPoll(d.poll); setVoted(true); })
      .catch(() => setVoted(true));
  };
  return (
    <section aria-labelledby="ki-trends-title"
      className="rounded-3xl border border-amber-300/30 bg-[#040A18] p-5 text-slate-100 sm:p-7">
      <p className="text-xs font-bold uppercase tracking-widest text-[#F9BF21]">CAPITAL-AI · Universe 7</p>
      <h2 id="ki-trends-title" className="mt-2 text-2xl font-black">KI-Trends &amp; Produkt-Chancen</h2>
      <p className="mt-2 text-xs text-slate-300">{LABELS}</p>
      <div className="mt-5 grid gap-4 md:grid-cols-2">
        {items.map(i => (
          <article key={i.id} className="rounded-2xl border border-slate-700 bg-[#0b1527] p-4">
            <p className="text-xs text-slate-400">
              {i.category} · {i.published_at ?? 'Datum unbekannt'} · Quelle: {i.source}
            </p>
            <h3 className="mt-2 text-base font-bold">
              <a href={i.external_url} target="_blank" rel="noreferrer"
                className="underline-offset-4 hover:text-[#F9BF21] hover:underline">{i.title}</a>
            </h3>
            <p className="mt-2 text-sm leading-6 text-slate-300">{i.summary_de}</p>
            <p className="mt-2 text-sm leading-6 text-slate-200">
              <strong className="text-[#F9BF21]">Produkt-Chance:</strong> {i.opportunity_de}
            </p>
          </article>
        ))}
      </div>
      {poll && (
        <div className="mt-6 rounded-2xl border border-amber-300/25 bg-[#0b1527] p-4">
          <h3 className="text-base font-bold">{poll.question}</h3>
          <p className="mt-1 text-xs text-slate-400">
            {totalVotes} {totalVotes === 1 ? 'Stimme' : 'Stimmen'} · echte Zählung, keine Prozent-Show
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {poll.options.map(o => (
              <button key={o.id} type="button" disabled={voted} onClick={() => vote(o.id)}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-amber-300/40 px-4 text-sm font-semibold text-amber-100 disabled:opacity-60">
                {o.label} <span className="text-xs text-slate-300">({poll.counts[o.id] ?? 0})</span>
              </button>
            ))}
          </div>
          {voted && <p role="status" className="mt-2 text-xs text-slate-300">Danke, deine Stimme ist gezählt oder war es schon.</p>}
        </div>
      )}
    </section>
  );
}
