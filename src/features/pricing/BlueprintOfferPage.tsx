import { brandKitDescriptor, brandIdentityGeometry } from '../../../shared/hub-branding.mjs';
import { useEffect } from 'react';
import { updatePageSEO } from '../../utils/analytics';
import { BlueprintGeneratorPreview } from './BlueprintGeneratorPreview';
const productBrand = brandKitDescriptor('product');
const spectrum = brandIdentityGeometry();
export function BlueprintOfferPage() {
  useEffect(() => { updatePageSEO({ title: 'Blueprints | CAPITAL-AI', description: 'Synthetische Architekturbeispiele für nachvollziehbare Analysen. Ohne Kauf und ohne Live-Daten.', canonicalPath: '/blueprints' }); }, []);
  return <section aria-labelledby="blueprint-offer-heading" className="mx-auto max-w-4xl space-y-6 px-[12px] sm:px-6 py-12 text-slate-100">
    <h1 id="blueprint-offer-heading" className="break-words text-2xl font-bold sm:text-3xl">Blueprints für deine Analyse</h1>
    <p className="text-base leading-7">Erkunde Datenquellen, Filter und Gewichtungen anhand synthetischer Beispiele. Die Vorschau ist kein Kaufangebot und enthält keine Live-Daten.</p>
    <div aria-hidden="true" data-brand-kit={productBrand.kit} className="grid grid-cols-7 gap-1">{spectrum.map(p=><span key={p.family} className="h-1 rounded" style={{backgroundColor:p.color}} />)}</div>
    <BlueprintGeneratorPreview />
    <section aria-labelledby="blueprint-current-products" className="space-y-2 rounded-xl border border-slate-600 p-4">
      <h2 id="blueprint-current-products" className="text-lg font-semibold">Aktuelle PDF-Bundles</h2>
      <p className="text-sm leading-6 text-slate-300">Die separat angebotenen Compact-PDF-Bundles findest du unter Preise.</p>
      <a href="/pricing" className="inline-flex min-h-11 items-center underline focus-visible:outline-2 focus-visible:outline-amber-200">Zu Preisen und PDF-Bundles</a>
    </section>
    <a href="/" className="inline-flex min-h-11 items-center underline focus-visible:outline-2 focus-visible:outline-amber-200">Zur Startseite</a>
  </section>;
}
