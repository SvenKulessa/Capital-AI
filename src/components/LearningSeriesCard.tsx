const ORBIT_COLORS = ['#FF2D55', '#FF7A00', '#FFD60A', '#2EE66B', '#00E5FF', '#2563EB', '#A855F7'] as const;

export function LearningSeriesCard() {
  return (
    <section lang="de" aria-labelledby="learning-series-title" className="mx-auto max-w-6xl px-4 pb-10 sm:px-6">
      <article className="rounded-3xl border border-amber-400/40 p-5 sm:p-8" style={{ backgroundColor: '#040A18' }}>
        <div aria-hidden="true" className="mb-4 flex gap-1.5">
          {ORBIT_COLORS.map((color) => (
            <span key={color} className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} />
          ))}
        </div>
        <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: '#F9BF21' }}>
          Lernvideo-Reihe A–E · Erwachsenenbildung
        </p>
        <h2 id="learning-series-title" className="mt-2 text-2xl font-bold text-white sm:text-3xl">
          Screener-Signale verstehen statt raten
        </h2>
        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-slate-300">
          Themen A–E: Sichtbarkeit, Struktur, Hype-Prüfung und Bilanz-Check mit
          Prüfpunkten statt Bauchgefühl. Auf Gumroad findest du fünf Lernvideos;
          auf eduki fünf Compact-Arbeitsblätter. Nur für Erwachsene, nicht für Kinder.
          KI-generierte Inhalte. Formeln und Komponenten sind NOT_PROVEN.
        </p>
        <p className="mt-4 text-lg font-semibold" style={{ color: '#F9BF21' }}>
          58,31 € inkl. MwSt. in Deutschland (49 € Grundpreis auf Gumroad; Endpreis je nach Land im Checkout)
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <a
            href="https://kulessa.gumroad.com/l/vguua"
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-xl px-4 py-3 text-sm font-bold text-slate-950 hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-4"
            style={{ backgroundColor: '#F9BF21' }}
          >
            5 Lernvideos auf Gumroad ansehen
          </a>
          <a
            href="https://eduki.com/de/material/2718443/capital-ai-lernvideo-reihe-a-e-compact-erwachsenenbildung"
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-xl border border-slate-500 px-4 py-3 text-sm font-bold text-white hover:border-slate-300 focus-visible:outline-2 focus-visible:outline-offset-4"
          >
            5 Compact-Arbeitsblätter auf eduki ansehen
          </a>
        </div>
        <p className="mt-4 text-xs text-slate-400">
          Preise und Angebotsdetails im jeweiligen Shop. 18+ · KI-Content · Keine Live-Daten · Keine Anlageberatung · Keine Renditeversprechen
        </p>
      </article>
    </section>
  );
}
