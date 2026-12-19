import type { CSSProperties } from 'react';

const BUNDLES = [
  { id: 'A', title: 'Kontrolle, Ausführung & Ranking-Kern', components: '1, 2, 3, 4, 5, 11, 12, 15, 47, 50', href: 'https://kulessa.gumroad.com/l/bjbuo', color: '#67E8F9' },
  { id: 'B', title: 'Marktstruktur, Relative Stärke & Rotation', components: '6, 7, 8, 9, 10, 13, 14, 16, 17, 18', href: 'https://kulessa.gumroad.com/l/kwfjds', color: '#F9BF21' },
  { id: 'C', title: 'Makro, News & Katalysatoren', components: '19, 20, 21, 22, 23, 24, 29, 30, 31, 32', href: 'https://kulessa.gumroad.com/l/zuwzbk', color: '#B794F4' },
  { id: 'D', title: 'Sentiment, Narrative & Crowd-Verhalten', components: '25, 26, 27, 28, 33, 34, 35, 36, 37, 48', href: 'https://kulessa.gumroad.com/l/yhtnvo', color: '#F9A8D4' },
  { id: 'E', title: 'Fundamentals, Schätzungen & Positionierung', components: '38, 39, 40, 41, 42, 43, 44, 45, 46, 49', href: 'https://kulessa.gumroad.com/l/zzvid', color: '#7EE2A8' },
] as const;

const VARIANTS = {
  homepage: {
    eyebrow: 'Neu · Screener Blueprints Compact',
    title: 'Verstehen statt raten: 50 Komponenten in 5 Bundles',
    text: 'Jedes Bundle bündelt 10 Konfigurationskarten mit Interface-Blatt und Asset-Scope-Matrix – als Blueprint-Konzept zum Lernen und eigenen Umsetzen.',
  },
  analytics: {
    eyebrow: 'News HUB · Analytics',
    title: 'Erst prüfen, dann scoren: Gates und Datenqualität zuerst',
    text: 'Für den Analytics-Einstieg stehen Bundle A (Eingangsprüfungen und Ranking-Kern) und Bundle B (Marktstruktur und Relative Stärke) vorne. Danach vertiefen C bis E Makro, Sentiment und Fundamentals.',
  },
  studio: {
    eyebrow: 'News HUB · Studio',
    title: 'Baukasten für Builder: Blueprints in eigener Software umsetzen',
    text: 'Für Builder zählt die Schnittstelle: Interface-Blatt, Asset-Scope-Matrix und klare Gate-/Penalty-/Flag-Definitionen je Bundle – eigene Umsetzung auch kommerziell erlaubt, Weitergabe der Inhalte nicht.',
  },
} as const;

export function BundleCompactSection({ variant = 'homepage' }: { variant?: keyof typeof VARIANTS } = {}) {
  const copy = VARIANTS[variant];
  const titleId = `bundle-compact-${variant}-title`;
  return (
    <section
      lang="de"
      aria-labelledby={titleId}
      data-bundle-compact={variant}
      className="relative overflow-hidden rounded-3xl border border-cyan-300/25 bg-[#02050E] bg-cover bg-center px-4 py-10 sm:px-6"
      style={{ backgroundImage: 'linear-gradient(180deg, rgba(2,5,14,.55), rgba(2,5,14,.92) 78%), url(/assets/bundle-ny-skyline.svg)' }}
    >
      <p className="text-xs font-bold uppercase tracking-[0.18em] text-cyan-200">{copy.eyebrow}</p>
      <h2 id={titleId} className="mt-2 max-w-3xl text-2xl font-black text-white sm:text-3xl">{copy.title}</h2>
      <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-200">{copy.text}</p>
      <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {BUNDLES.map((bundle) => (
          <li key={bundle.id} className="min-w-0">
            <a
              href={bundle.href}
              target="_blank"
              rel="noopener noreferrer"
              style={{ '--bundle-glow': bundle.color } as CSSProperties}
              className="group flex h-full min-h-44 flex-col rounded-2xl border border-slate-600/70 bg-slate-950/85 p-4 backdrop-blur transition duration-300 hover:-translate-y-1 hover:border-[var(--bundle-glow)] hover:shadow-[0_0_32px_var(--bundle-glow)] focus-visible:-translate-y-1 focus-visible:border-[var(--bundle-glow)] focus-visible:shadow-[0_0_32px_var(--bundle-glow)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-300 motion-reduce:transform-none motion-reduce:transition-none"
            >
              <span className="text-xs font-black tracking-widest" style={{ color: bundle.color }}>BUNDLE {bundle.id} COMPACT</span>
              <span className="mt-2 text-base font-bold leading-6 text-white">{bundle.title}</span>
              <span className="mt-2 flex-1 text-xs leading-5 text-slate-300">Komponenten {bundle.components}</span>
              <span className="mt-4 flex items-center justify-between gap-2">
                <strong className="text-amber-200">49 €</strong>
                <span className="text-xs font-bold text-slate-100 underline underline-offset-4 group-hover:text-white">Auf Gumroad ansehen</span>
              </span>
            </a>
          </li>
        ))}
      </ul>
      <p className="mt-5 text-xs leading-5 text-slate-300">
        Nur für Erwachsene · KI-Content · Blueprint-Konzept · NOT_PROVEN · Keine Live-Daten · Keine Anlageberatung.
        Mehr auf <a href="https://capital-ai.online" className="font-semibold text-amber-200 underline underline-offset-4">capital-ai.online</a>.
      </p>
    </section>
  );
}
