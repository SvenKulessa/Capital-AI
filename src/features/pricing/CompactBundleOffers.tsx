import { useEffect, useRef, useState } from 'react';
import { COMPACT_BUNDLES, COMPACT_BUNDLE_BASE_CENTS, COMPACT_COLLECTION, readCompactStripeReview } from '../../../shared/compact-bundle-catalog.mjs';
import { CompactBundleBadge } from '../../components/CompactBundleBadge';

const BASE = '/api/billing/compact-bundles/';
const formatPrice = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });
const priceLabel = formatPrice.format(COMPACT_BUNDLE_BASE_CENTS / 100);

function StripeReviewLink({ readiness, id, label }: { readiness: unknown; id: string; label: string }) {
  const review = readCompactStripeReview(readiness, id);
  if (!review) return null;
  return <a className="block min-h-11 rounded-lg border border-cyan-400/40 px-2 py-2 text-sm font-semibold text-cyan-200 focus-visible:outline-2"
    href={review} aria-label={`Stripe-Kauf für ${label} prüfen`}>Stripe-Kauf prüfen</a>;
}

export function CompactBundleOffers() {
  const request = useRef<AbortController | null>(null);
  const [readiness, setReadiness] = useState<unknown>(null);
  const [canTest, setCanTest] = useState(false);
  const [selected, setSelected] = useState('');
  const [message, setMessage] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    fetch(BASE + 'readiness', { credentials: 'same-origin', cache: 'no-store', signal: controller.signal })
      .then(async response => {
        if (!response.ok) return;
        const data = await response.json();
        if (!controller.signal.aborted) {
          setReadiness(data);
          setCanTest(data?.live === false && data?.test === true);
        }
      })
      .catch(() => undefined);
    return () => { controller.abort(); request.current?.abort(); };
  }, []);

  async function startTest(bundle: string) {
    if (!canTest || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setSelected(bundle);
    setMessage('');
    try {
      const response = await fetch(BASE + 'checkout', {
        method: 'POST', credentials: 'same-origin',
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(14000)]),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bundle }),
      });
      if (!response.ok) throw new Error('test_unavailable');
      const data = await response.json();
      const target = new URL(data.url);
      if (data.mode !== 'test' || target.origin !== 'https://checkout.stripe.com' ||
        target.username || target.password || !/^\/c\/pay\/cs_test_[a-zA-Z0-9]{12,200}$/u.test(target.pathname)) {
        throw new Error('test_redirect_unverified');
      }
      if (!controller.signal.aborted) window.location.assign(target.href);
    } catch {
      if (!controller.signal.aborted) setMessage('Stripe-Test nicht verfügbar. Es wurde keine echte Zahlung gestartet.');
    } finally {
      if (request.current === controller) request.current = null;
      if (!controller.signal.aborted) setSelected('');
    }
  }

  return (
    <section aria-labelledby="compact-offer-title" className="rounded-2xl border border-cyan-300/30 bg-[#071126] p-4 sm:p-5">
      <h3 id="compact-offer-title" className="text-lg font-extrabold text-white">Screener Blueprints · Compact</h3>
      <p className="mt-1 text-sm text-slate-200">Fünf eigenständige PDF-Handbücher. Stripe erscheint nur bei freigegebenen Angeboten. Gumroad ist weiterhin verfügbar.</p>
      <a href="/agent-hub" className="inline-flex min-h-11 items-center text-sm font-semibold text-brand-gold underline underline-offset-4 focus-visible:outline-2">
        Agent HUB · Compact-Katalog als JSON lesen
      </a>
      {canTest && <p className="mt-2 text-sm text-cyan-200">Inhaber-Test: Stripe-Sandbox ohne echte Zahlungen oder PDF-Auslieferung.</p>}
      <ul className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2" data-compact-price-catalog>
        {COMPACT_BUNDLES.map(bundle => (
          <li key={bundle.id} data-compact-offer={bundle.id} className="flex min-w-0 items-start gap-3 rounded-xl border border-slate-600 bg-slate-950/60 p-3">
            <CompactBundleBadge id={bundle.id} accent={bundle.accent} className="h-16 w-16 shrink-0 sm:h-20 sm:w-20" />
            <div className="min-w-0">
              <h4 id={'compact-offer-' + bundle.id} tabIndex={-1} className="break-words text-sm font-bold text-white focus:outline focus:outline-2 focus:outline-cyan-300">Bundle {bundle.id}: {bundle.title}</h4>
              <p className="mt-1 text-sm text-slate-100"><strong>{priceLabel}</strong> Grundpreis · einmalig</p>
              <p className="text-xs text-slate-300">Ggf. zzgl. USt. im Gumroad-Checkout.</p>
              <a className="inline-flex min-h-11 items-center text-sm font-semibold text-cyan-200 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-cyan-200"
                href={bundle.href} target="_blank" rel="noopener noreferrer"
                aria-label={`Bundle ${bundle.id} auf Gumroad ansehen (neuer Tab)`}>Auf Gumroad ansehen</a>
              <StripeReviewLink readiness={readiness} id={bundle.id} label={`Bundle ${bundle.id}`} />
              {canTest && (
                <button className="block min-h-11 rounded-lg border border-cyan-400/40 px-2 text-sm font-semibold text-cyan-200 focus-visible:outline-2"
                  type="button" disabled={selected !== ''} onClick={() => void startTest(bundle.id)}
                  aria-label={`Stripe-Test für Bundle ${bundle.id} starten`}>
                  {selected === bundle.id ? 'Sandbox öffnet …' : 'Stripe-Test starten'}
                </button>
              )}
            </div>
          </li>
        ))}
        <li data-compact-offer={COMPACT_COLLECTION.id} className="rounded-xl border border-amber-400/40 bg-slate-950/60 p-4 md:col-span-2">
          <h4 id={'compact-offer-' + COMPACT_COLLECTION.id} tabIndex={-1}
            className="break-words text-sm font-bold text-white focus:outline focus:outline-2 focus:outline-cyan-300">{COMPACT_COLLECTION.title}</h4>
          <p className="mt-1 text-sm text-slate-100"><strong>{formatPrice.format(COMPACT_COLLECTION.baseCents / 100)}</strong> inkl. USt. im Gumroad-Checkout für Deutschland (bei 19 % USt.) · fünf Compact-PDFs · einmalig</p>
          <p className="text-xs text-slate-300">Gumroad-Grundpreis: 209,24 €. Der Endpreis variiert je nach Käuferland und Steuern; verbindlicher Betrag im Checkout.</p>
          {readCompactStripeReview(readiness, COMPACT_COLLECTION.id) && <p className="text-xs text-slate-300">249 € inkl. USt. im Stripe-Direktkauf.</p>}
          <a className="inline-flex min-h-11 items-center text-sm font-semibold text-cyan-200 underline underline-offset-4 focus-visible:outline-2"
            href={COMPACT_COLLECTION.href} target="_blank" rel="noopener noreferrer"
            aria-label="Gesamtpaket A–E auf Gumroad ansehen (neuer Tab)">Auf Gumroad ansehen</a>
          <StripeReviewLink readiness={readiness} id={COMPACT_COLLECTION.id} label="Gesamtpaket A–E" />
        </li>
      </ul>
      {message && <p className="mt-3 text-sm text-slate-200" role="status">{message}</p>}
      <p className="mt-3 text-xs text-slate-300">Blueprint-Konzepte · keine Live-Daten · keine Anlageberatung.</p>
    </section>
  );
}
