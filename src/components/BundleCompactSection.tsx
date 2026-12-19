import type { CSSProperties } from 'react';
import { resolveWebsiteBackgroundTemplate } from '../data/websiteBackgroundTemplates';
import './BundleCompactSection.css';

const BUNDLES = [
  { id: 'A', title: 'Kontrolle, Ausführung & Ranking-Kern', components: '1, 2, 3, 4, 5, 11, 12, 15, 47, 50', href: 'https://kulessa.gumroad.com/l/bjbuo', accent: 'cyan' },
  { id: 'B', title: 'Marktstruktur, Relative Stärke & Rotation', components: '6, 7, 8, 9, 10, 13, 14, 16, 17, 18', href: 'https://kulessa.gumroad.com/l/kwfjds', accent: 'gold' },
  { id: 'C', title: 'Makro, News & Katalysatoren', components: '19, 20, 21, 22, 23, 24, 29, 30, 31, 32', href: 'https://kulessa.gumroad.com/l/zuwzbk', accent: 'violet' },
  { id: 'D', title: 'Sentiment, Narrative & Crowd-Verhalten', components: '25, 26, 27, 28, 33, 34, 35, 36, 37, 48', href: 'https://kulessa.gumroad.com/l/yhtnvo', accent: 'pink' },
  { id: 'E', title: 'Fundamentals, Schätzungen & Positionierung', components: '38, 39, 40, 41, 42, 43, 44, 45, 46, 49', href: 'https://kulessa.gumroad.com/l/zzvid', accent: 'green' },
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
  const background = resolveWebsiteBackgroundTemplate('ny-skyline', `bundle-compact:${variant}`);
  return (
    <section
      lang="de"
      aria-labelledby={titleId}
      data-bundle-compact={variant}
      data-background-template={background?.id}
      className="bundle-compact"
      style={background ? { '--bundle-background': `url("${background.imagePath}")` } as CSSProperties : undefined}
    >
      <div className="bundle-compact__intro">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-cyan-200">{copy.eyebrow}</p>
        <h2 id={titleId} className="mt-2 text-2xl font-extrabold text-white sm:text-3xl">{copy.title}</h2>
        <p className="mt-3 text-sm leading-6 text-slate-100">{copy.text}</p>
      </div>
      <ul className="bundle-compact__grid">
        {BUNDLES.map((bundle) => (
          <li key={bundle.id} className="bundle-compact__card"
            style={{ '--bundle-accent': `var(--universe-${bundle.accent})` } as CSSProperties}>
            <span className="bundle-compact__badge" aria-hidden="true">{bundle.id}</span>
            <div className="bundle-compact__content">
              <h3 className="text-base font-bold leading-snug text-white">Bundle {bundle.id}: {bundle.title}</h3>
              <details name={`bundle-compact-details-${variant}`}>
                <summary>Im Bundle</summary>
                <p className="text-xs leading-5 text-slate-100">Komponenten {bundle.components}</p>
              </details>
            </div>
            <div className="bundle-compact__offer">
              <strong className="text-base text-amber-200">49 €</strong>
              <a href={bundle.href} target="_blank" rel="noopener noreferrer"
                aria-label={`Bundle ${bundle.id} auf Gumroad ansehen (neuer Tab)`}>
                Auf Gumroad ansehen
              </a>
            </div>
          </li>
        ))}
      </ul>
      <p className="bundle-compact__note text-xs leading-5 text-slate-100">
        Nur für Erwachsene · KI-Content · Blueprint-Konzept · NOT_PROVEN · Keine Live-Daten · Keine Anlageberatung.
        Mehr auf <a href="https://capital-ai.online" className="font-semibold text-amber-200 underline underline-offset-4">capital-ai.online</a>.
      </p>
    </section>
  );
}
