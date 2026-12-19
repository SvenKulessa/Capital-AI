import { useEffect, useState } from 'react';
import { FileDown } from 'lucide-react';

const releases = {
  'CAP-BP-001': 'Market Integrity Gate',
  'CAP-BP-002': 'Data Quality Scorer',
} as const;
type Release = keyof typeof releases;
const focus = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-200';

const isRelease = (value: unknown): value is Release =>
  typeof value === 'string' && Object.hasOwn(releases, value);

/** Historical downloads only. Mounted after same-origin session verification in the Studio. */
export function BlueprintAccessPanel() {
  const [purchases, setPurchases] = useState<Release[]>([]);
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/billing/blueprints/access', { credentials: 'same-origin', cache: 'no-store', signal: controller.signal })
      .then(async response => {
        if (!response.ok) return [];
        const payload: { purchases?: unknown } = await response.json();
        if (!Array.isArray(payload?.purchases)) return [];
        return [...new Set(payload.purchases.flatMap((purchase: unknown) => {
          if (!purchase || typeof purchase !== 'object') return [];
          if (!('sku' in purchase) || !('version' in purchase) ||
            !isRelease(purchase.sku) || purchase.version !== '1.0.0') return [];
          return [purchase.sku];
        }))];
      })
      .then(items => { if (!controller.signal.aborted) setPurchases(items); })
      .catch(() => { if (!controller.signal.aborted) setPurchases([]); });
    return () => controller.abort();
  }, []);

  if (purchases.length === 0) return null;
  return <section aria-labelledby="blueprint-existing-purchases" className="space-y-3 rounded-2xl border border-slate-600 bg-slate-950/80 p-4 text-slate-100">
    <h2 id="blueprint-existing-purchases" className="text-lg font-bold">Bereits erworbene Dokumente</h2>
    <ul className="space-y-2">
      {purchases.map(sku => <li key={sku}>
        <a href={`/api/billing/blueprints/download/${sku}`} className={`inline-flex min-h-11 items-center gap-2 underline ${focus}`}>
          <FileDown size={18} aria-hidden="true" /> {releases[sku]} herunterladen
        </a>
      </li>)}
    </ul>
    <a href="/api/billing/blueprints/license" target="_blank" rel="noopener noreferrer"
      className={`inline-flex min-h-11 items-center underline ${focus}`}>Lizenz zum bestehenden Erwerb</a>
  </section>;
}
