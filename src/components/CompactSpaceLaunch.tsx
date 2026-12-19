import { useEffect, useRef, useState } from 'react';
import { Rocket } from 'lucide-react';

const BASE = '/api/billing/compact-bundles/';

export function CompactSpaceLaunch() {
  const [offer, setOffer] = useState<{ code: string; days: number } | null>(null);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState('');
  const active = useRef<AbortController | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch(BASE + 'readiness', { signal: controller.signal, credentials: 'same-origin', cache: 'no-store' })
      .then(async response => {
        if (!response.ok) return;
        const data = await response.json();
        if (!controller.signal.aborted && data.live === false && data.test === true &&
          data.trialTest?.days === 7 && typeof data.trialTest?.code === 'string') setOffer(data.trialTest);
      })
      .catch(() => undefined);
    return () => { controller.abort(); active.current?.abort(); };
  }, []);

  async function launchTest() {
    if (!offer || active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setPending(true);
    setNotice('');
    try {
      const response = await fetch(BASE + 'trial-checkout', {
        method: 'POST', credentials: 'same-origin',
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(14000)]),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: offer.code }),
      });
      if (!response.ok) throw new Error('test_unavailable');
      const data = await response.json();
      const target = new URL(data.url);
      if (data.mode !== 'test' || data.amountTotal !== 0 || target.origin !== 'https://checkout.stripe.com' ||
        target.username || target.password || !/^\/c\/pay\/cs_test_[a-zA-Z0-9]{12,200}$/u.test(target.pathname)) {
        throw new Error('test_redirect_unverified');
      }
      if (!controller.signal.aborted) window.location.assign(target.href);
    } catch {
      if (!controller.signal.aborted) setNotice('Der Coupon-Test ist nicht verfügbar. Es wurde keine echte Zahlung gestartet.');
    } finally {
      if (active.current === controller) active.current = null;
      if (!controller.signal.aborted) setPending(false);
    }
  }

  const glyph = <span className="bundle-compact__launch-icon"><Rocket size={19} aria-hidden="true" /></span>;
  return <div className="mt-4">
    {offer
      ? <button className="bundle-compact__launch" type="button" disabled={pending} onClick={() => void launchTest()}>
          {glyph}<span>{pending ? 'Test öffnet …' : `Mission 7 · ${offer.code} im Test einlösen`}</span>
        </button>
      : <a className="bundle-compact__launch" href="#bundle-compact-homepage-a">{glyph}<span>Bundle A entdecken</span></a>}
    {offer && <p className="mt-2 text-sm text-slate-100">Nur Stripe-Sandbox: 0 €. Die Freischaltung von Bundle A und Learning Hub findet hier noch nicht statt.</p>}
    {notice && <p className="mt-2 text-sm text-slate-100" role="status">{notice}</p>}
  </div>;
}
