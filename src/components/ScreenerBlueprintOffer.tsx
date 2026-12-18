/** External educational download. No subscription, account grant or live data. */
export function ScreenerBlueprintOffer() {
  return (
    <section
      aria-label="Screener Blueprints 01"
      className="mt-5 flex min-w-0 flex-col gap-4 rounded-2xl border border-violet-300/40 bg-slate-950 p-4 sm:flex-row sm:items-center sm:p-5"
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-md bg-violet-200 px-2 py-1 text-xs font-black text-slate-950">
            PAKET 01
          </span>
          <span className="text-sm font-bold text-cyan-200">Screener Blueprints · 01–10</span>
        </div>
        <h3 className="mt-2 break-words text-lg font-bold text-white">Datenqualität &amp; Markttechnik</h3>
        <p className="mt-1 text-sm leading-6 text-slate-200">
          Prüfe, wann ein Screener Daten sperrt und wie er Trends bewertet.
          Zehn Baupläne, PDF-Handbuch und Offline-Rechner mit synthetischen Beispielen.
        </p>
        <p className="mt-1 text-xs leading-5 text-slate-300">
          Separater ZIP-Download ohne Abo. Keine Live-Daten oder Anlageberatung.
        </p>
      </div>
      <div className="flex min-w-0 flex-col gap-2 sm:items-center">
        <strong className="text-base text-amber-200">29 € einmalig</strong>
        <a
          href="https://kulessa.gumroad.com/l/qkmrri"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center justify-center rounded-xl bg-amber-300 px-4 py-3 text-center text-sm font-bold text-slate-950 hover:bg-amber-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-200"
        >
          Auf Gumroad kaufen
          <span className="sr-only"> – Screener Blueprints 01, öffnet einen neuen Tab</span>
        </a>
      </div>
    </section>
  );
}
