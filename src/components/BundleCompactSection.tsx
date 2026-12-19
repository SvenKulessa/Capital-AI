import type { CSSProperties } from 'react';
import { resolveWebsiteBackgroundTemplate } from '../data/websiteBackgroundTemplates';
import './BundleCompactSection.css';
import { COMPACT_BUNDLES, COMPACT_BUNDLE_BASE_CENTS } from '../../shared/compact-bundle-catalog.mjs';
import { CompactBundleBadge } from './CompactBundleBadge';
import { CompactSpaceLaunch } from './CompactSpaceLaunch';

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
  const Element = variant === 'homepage' ? 'section' : 'article';
  const background = resolveWebsiteBackgroundTemplate('ny-skyline', `bundle-compact:${variant}`);
  return (
    <Element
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
        {variant === 'homepage' && <CompactSpaceLaunch />}
      </div>
      <ul className="bundle-compact__grid">
        {COMPACT_BUNDLES.map((bundle) => (
          <li key={bundle.id} id={`bundle-compact-${variant}-${bundle.id.toLowerCase()}`} className="bundle-compact__card"
            style={{ '--bundle-accent': `var(--universe-${bundle.accent})` } as CSSProperties}>
            <CompactBundleBadge id={bundle.id} accent={bundle.accent} className="bundle-compact__badge" />
            <div className="bundle-compact__content">
              <h3 className="text-base font-bold leading-snug text-white">Bundle {bundle.id}: {bundle.title}</h3>
              <details name={`bundle-compact-details-${variant}`}>
                <summary>Im Bundle</summary>
                <p className="text-xs leading-5 text-slate-100">Komponenten {bundle.components}</p>
              </details>
            </div>
            <div className="bundle-compact__offer">
              <strong className="text-base text-amber-200">{COMPACT_BUNDLE_BASE_CENTS / 100} €</strong>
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
    </Element>
  );
}
