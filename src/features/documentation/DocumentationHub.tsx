import { ArrowLeft, ArrowRight } from 'lucide-react';

const licenses = [
  { title: 'Design und Bildrechte', href: '/lizenz' },
  { title: 'Datenprovider-Lizenzen', href: '/datenprovider-lizenzen' },
  { title: 'Open-Source-Lizenzen', href: '/opensource-lizenzen' },
  { title: 'Schriftlizenz', href: '/fonts/OFL.txt' },
];

export function DocumentationHub({ onBackToHome }: { onBackToHome: () => void }) {
  return (
    <main className="hub-universe hub-universe--documentation min-h-screen px-4 py-8 text-slate-100">
      <div className="mx-auto max-w-2xl">
        <button type="button" onClick={onBackToHome} className="inline-flex min-h-11 items-center gap-2">
          <ArrowLeft size={16} aria-hidden="true" /> Startseite
        </button>
        <h1 className="mb-6 mt-4 text-3xl font-bold">Lizenzen</h1>
        <ul className="space-y-3">
          {licenses.map(({ title, href }) => (
            <li key={href}>
              <a href={href} className="flex min-h-12 items-center justify-between gap-3 rounded-xl border border-slate-700 bg-slate-950 p-4 hover:border-cyan-400 focus-visible:outline-cyan-300">
                {title}<ArrowRight size={18} aria-hidden="true" />
              </a>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
