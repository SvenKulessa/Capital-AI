const PRODUCTS = [
  {
    title: 'Chartanalyse-Masterclass: 9 Lernvideos',
    description: '66 Minuten Chartanalyse verstehen statt raten, vom ersten Trading-Chart bis zum RSI/MACD/ATR-Finale.',
    price: '15 €',
    href: 'https://kulessa.gumroad.com/l/qhmch',
    cta: 'Masterclass ansehen',
  },
  {
    title: 'Vocabulary Karteikasten: KI Development & FinTech',
    description: '224 Karten mit Erklärung, Praxisbeispiel und Merksatz als Anki-CSV und PDF.',
    price: '12 €',
    href: 'https://kulessa.gumroad.com/l/fsjdth',
    cta: 'Karteikasten ansehen',
  },
  {
    title: 'Chartanalyse-Arbeitsheft: 27 Übungen',
    description: 'Übungen mit synthetischen Charts, Checklisten und getrennten Lösungen.',
    price: '12 €',
    href: 'https://kulessa.gumroad.com/l/jsppnw',
    cta: 'Arbeitsheft ansehen',
  },
] as const;

export function GumroadProductsSection({ compact = false }: { compact?: boolean } = {}) {
  if (compact) return <section aria-labelledby="gumroad-products-title" className="my-4 rounded-xl border border-amber-400/30 bg-slate-950 p-3"><h2 id="gumroad-products-title" className="text-sm font-bold text-amber-200">Optionale Lernprodukte</h2><ul className="mt-2 grid gap-2 md:grid-cols-3">{PRODUCTS.map(product => <li key={product.href}><a href={product.href} target="_blank" rel="noopener noreferrer" className="flex min-h-11 flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-700 px-3 py-2 text-sm text-slate-100 focus-visible:outline-2 focus-visible:outline-amber-300"><span className="min-w-0 break-words">{product.title}</span><strong className="text-amber-200">{product.price}</strong></a></li>)}</ul><p className="mt-2 text-xs text-slate-300">Keine Anlageberatung oder Renditeversprechen.</p></section>;
  return (
    <section lang="de" aria-labelledby="gumroad-products-title" className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <h2 id="gumroad-products-title" className="text-2xl font-bold text-white sm:text-3xl">Lernprodukte auf Gumroad</h2>
      <p className="mt-3 max-w-3xl text-sm leading-relaxed text-slate-300">
        Weiterlernen nach dem kostenlosen Learning Hub. Keine Anlageberatung, keine Kauf- oder Verkaufsempfehlungen, keine Renditeversprechen.
      </p>
      <div className="mt-6 grid gap-4 md:grid-cols-3">
        {PRODUCTS.map((product) => (
          <article key={product.href} className="flex min-w-0 flex-col rounded-2xl border border-slate-700 bg-slate-950 p-5">
            <h3 className="text-lg font-semibold text-white">{product.title}</h3>
            <p className="mt-3 text-lg font-semibold text-amber-200">{product.price}</p>
            <p className="mb-4 mt-2 flex-1 text-sm leading-relaxed text-slate-300">{product.description}</p>
            <a
              href={product.href}
              target="_blank"
              rel="noopener noreferrer"
              className="self-start rounded-xl bg-amber-300 px-4 py-3 text-sm font-bold text-slate-950 hover:bg-amber-200 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-300"
            >
              {product.cta}
            </a>
          </article>
        ))}
      </div>
    </section>
  );
}
