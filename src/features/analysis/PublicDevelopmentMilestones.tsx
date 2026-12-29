import React from 'react';
import milestoneRecord from '../../data/milestoneNews.json';
import { projectPublicMilestone } from './publicMilestoneModel';

// Reuses only the existing News HUB editorial record, never the private Analytics HUB.
export function PublicDevelopmentMilestones() {
  const view = projectPublicMilestone(milestoneRecord);
  return (
    <section aria-labelledby="public-development-title" className="min-w-0 space-y-4 rounded-2xl border border-slate-700 bg-slate-950 p-4 sm:p-6">
      <header className="space-y-2">
        <p className="text-sm font-semibold text-amber-300">Öffentliche Produktentwicklung</p>
        <h2 id="public-development-title" className="text-xl font-bold text-white">Entwicklungsupdate</h2>
        <p className="text-sm text-slate-300">Redaktionelle Themen aus dem News HUB. Keine Live-Telemetrie oder Zusage produktiver Verfügbarkeit.</p>
      </header>
      {view ? <>
        <p className="text-sm text-slate-300">Ausgabe vom <time dateTime={view.edition}>{view.edition.split('-').reverse().join('.')}</time></p>
        <ul className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
          {view.cards.map(card => <li key={card.label} className="min-w-0 break-words rounded-xl border border-slate-700 bg-slate-900 p-4">
            <span aria-hidden="true" className="mb-3 block h-1 w-12 rounded" style={{ backgroundColor: card.color }} />
            <h3 className="font-semibold text-white">{card.label}</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">{card.detail}</p>
          </li>)}
        </ul>
        {view.securityMaintenance && <p className="text-sm text-slate-300">Geprüfte Sicherheitswartung ist Teil dieser Ausgabe.</p>}
      </> : <p className="rounded-xl border border-slate-700 p-4 text-slate-300">Kein bestätigtes redaktionelles Update verfügbar.</p>}
      <a href="/social/news#analytics-news-archive" className="inline-flex min-h-11 items-center rounded-md px-2 text-sm font-semibold text-amber-300 underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-300">Zum News HUB</a>
    </section>
  );
}
