import React from 'react';
import { useLocale } from '../../i18n/LocaleProvider';

const publicSteps = [
  ['Quellen prüfen', 'Check sources', 'Herkunft, Aktualität und Kontext bewerten.', 'Assess provenance, currency and context.'],
  ['Inhalte gestalten', 'Prepare content', 'Fachwissen verständlich und zugänglich erklären.', 'Explain concepts clearly and accessibly.'],
  ['Rechte klären', 'Review rights', 'Nutzungsrechte und Aussagen getrennt prüfen.', 'Review rights and claims separately.'],
  ['Freigabe prüfen', 'Review release', 'Nur freigegebene Inhalte veröffentlichen.', 'Release only reviewed and approved content.'],
] as const;

/** Public educational description only. Internal campaigns and operational data
 * are intentionally not imported, including into lazy public browser chunks. */
export const SocialContentEngineStatus: React.FC = () => {
  const { locale } = useLocale();
  const de = String(locale).startsWith('de');
  return <section aria-labelledby="social-content-engine-status" className="mt-5 space-y-4 rounded-2xl border border-white/15 bg-slate-950/75 p-4 text-slate-100 sm:p-5">
    <h3 id="social-content-engine-status" className="text-base font-bold text-white">{de ? 'Von der Quelle zum verständlichen Beitrag' : 'From source to accessible content'}</h3>
    <p className="text-sm leading-6 text-slate-300">{de ? 'Schematische Erläuterung eines redaktionellen Prozesses, keine Aussage zum Betriebs- oder Veröffentlichungsstatus.' : 'Illustrative editorial process, not a claim about live operations or publication status.'}</p>
    <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {publicSteps.map(([titleDe,titleEn,detailDe,detailEn],index)=><li key={titleEn} className="min-w-0 rounded-xl border border-white/10 bg-[#081326] p-3">
        <span className="text-xs font-bold text-amber-200">{index+1}</span>
        <h4 className="mt-2 text-sm font-bold">{de?titleDe:titleEn}</h4>
        <p className="mt-2 text-sm leading-6 text-slate-300">{de?detailDe:detailEn}</p>
      </li>)}
    </ol>
    <a className="inline-flex min-h-11 items-center text-sm font-semibold text-cyan-200 underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-300" href="/social/news">{de?'Redaktionelle Beiträge entdecken':'Explore editorial articles'}</a>
  </section>;
};
