import { createYouTubeDescription as youtubeDescription } from '../../platform/SocialMediaEngine/Editing/MediaStudioTemplates';
import React from 'react';
import { BRAND_COLORS, brandKitDescriptor, brandIdentityGeometry, TERMINALCOPY_BRANDING } from '../../../shared/hub-branding.mjs';
import { BrandGlobeStudio } from './BrandGlobeStudio';
import { OWNER_OPERATIONS_VISUAL_KIT } from '../../platform/SocialMediaEngine/Editing/OwnerOperationsVisualKit';
import { InstagramLearningPilot } from './InstagramLearningPilot';
import { ChartLearningAtlas } from '../learning/ChartLearningAtlas';
import {
  BarChart3,
  CheckCircle2,
  FileCheck2,
  Layers3,
  Radio,
  Share2,
  ShieldCheck,
  Workflow,
} from 'lucide-react';

import {
  CONTENT_ENGINE_CONTRACT_VERSION,
  CONTENT_ENGINE_UNIVERSE,
  planContentCampaign,
} from '../../contracts/contentEngine.ts';
import { CONTENT_SOCIAL_PACKAGE_VERSION } from '../../contracts/contentSocialPackage.ts';
import {
  CONTENT_SOCIAL_PUBLISHER_ADAPTER_VERSION,
  CURRENT_SOCIAL_PUBLISHER_ADAPTERS,
} from '../../contracts/socialPublisherAdapter.ts';
import { CAPITAL_AI_SCORE_BUILDER_CAMPAIGN_20261007 } from '../../data/contentCampaigns.ts';
import {
  FIRST_X_PILOT_PACKAGE,
  FIRST_X_PILOT_PLAN,
  FIRST_X_PILOT_STATE,
  FIRST_X_PILOT_TEXT,
} from '../../data/growthMarketingPilot.ts';

const identityNodes = brandIdentityGeometry();
const brandPreviewTargets = ['web','game','chatgpt','product','profile'].map(brandKitDescriptor);
const campaign = CAPITAL_AI_SCORE_BUILDER_CAMPAIGN_20261007;
const plan = planContentCampaign(campaign.brief);

const stateLabel = {
  READY_FOR_DRAFT: 'Entwurf bereit',
  RESTRICTED: 'Begrenzt',
  BLOCKED: 'Blockiert',
  INTEGRATION_PENDING: 'Integration folgt',
} as const;

export const ContentStudioPanel: React.FC = () => {
  return (
    <div className="space-y-5">
      <BrandGlobeStudio />
      <section aria-labelledby="terminalcopy-brand-preview" className="rounded-2xl border border-slate-700 bg-slate-950 p-4 sm:p-6">
        <h2 id="terminalcopy-brand-preview" className="text-lg font-bold text-white">{TERMINALCOPY_BRANDING.name} · Branding</h2>
        <img src={TERMINALCOPY_BRANDING.assetRef} alt="TerminalCopy: Smartphone mit Code und Android-Roboter im Universe-7-Design" width={1536} height={1536} loading="lazy" decoding="async" className="mt-3 h-auto w-full max-w-xs rounded-xl" />
        <p className="mt-2 text-sm text-slate-300">Produktentwurf · Keine Verkaufs- oder Publikationsfreigabe.</p>
      </section>
      <section aria-labelledby="brand-os-preview" className="rounded-2xl border border-slate-700 bg-slate-950 p-4 sm:p-6">
        <h2 id="brand-os-preview" className="text-lg font-bold text-white">Universe 7 · Branding-Kits</h2>
        <p className="mt-2 text-sm text-slate-300">Gemeinsame Designbasis. Vorschau, keine Produkt- oder Anbieterfreigabe.</p>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {brandPreviewTargets.map(kit => <article key={kit.target} data-brand-kit={kit.kit} className="min-w-0 rounded-xl border border-slate-700 p-3">
            <svg aria-hidden="true" focusable="false" viewBox="0 0 100 100" className="mx-auto h-24 w-24">
              <circle cx="50" cy="50" r="32" stroke="#F8FAFC" strokeOpacity=".7" fill="none" />
              {identityNodes.map(p=><circle key={p.family} cx={p.x} cy={p.y} r="3.5" fill={p.color}/>)}
            </svg>
            <h3 className="break-words text-sm font-semibold text-white">{kit.kit}</h3>
            <p className="text-xs text-slate-300">{kit.target} · DRAFT_ONLY</p>
            <div className="mt-2 grid grid-cols-7 gap-1" aria-hidden="true">{identityNodes.map(p=><span key={p.family} className="h-1 rounded" style={{backgroundColor:p.color}}/>)}</div>
          </article>)}
        </div>
      </section>
      <section aria-labelledby="capital-universe-profile" className="relative isolate overflow-hidden rounded-2xl border border-violet-400/30 bg-[#050914] p-4 sm:p-6">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 opacity-60" style={{
          backgroundImage: 'radial-gradient(ellipse at 86% 13%, rgba(183,148,244,.22), transparent 36%), radial-gradient(ellipse at 8% 92%, rgba(103,232,249,.14), transparent 46%)',
        }} />
        <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-cyan-200">CAPITAL-AI / Universe Design</p>
        <h2 id="capital-universe-profile" className="mt-2 text-xl font-bold text-white">Finanzwissen als eigenes Universum</h2>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-200">
          Orbital-HUD, Datenkonstellationen und sieben Markenfarben für neue Grafiken,
          Artikelillustrationen, Video-Frames und Podcast-Cover. Inhalte bleiben bis zur
          Quellen-, Rechte- und Redaktionsprüfung Entwürfe.
        </p>
        <div className="mt-4 grid grid-cols-7 gap-1 sm:gap-3" aria-label="Sieben CAPITAL-AI-Markenfarben">
          {CONTENT_ENGINE_UNIVERSE.palette.map((family) => (
            <div key={family} className="min-w-0 text-center">
              <span aria-hidden="true" className="mx-auto block h-3 w-3 rounded-full ring-2 ring-white/10 sm:h-5 sm:w-5" style={{ backgroundColor: BRAND_COLORS[family] }} />
              <span className="mt-2 block text-[8px] capitalize text-slate-300 sm:text-[11px]">{family}</span>
            </div>
          ))}
        </div>
        <p className="mt-3 text-[11px] text-slate-400">
          {CONTENT_ENGINE_UNIVERSE.id} · Originale Sci-Fi-Elemente · Keine externen Franchise-Assets · DRAFT_ONLY
        </p>
      </section>
      <section aria-labelledby="studio-owner-ops-kit" className="rounded-2xl border border-amber-400/30 bg-[#070b19] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="studio-owner-ops-kit" className="text-base font-bold text-white">Owner Operations Visual Kit</h2>
          <span className="rounded-full border border-amber-400/40 px-3 py-1 text-[10px] font-bold text-amber-200">DRAFT_ONLY</span>
        </div>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-300">
          Die Owner-Farb- und Diagrammgestaltung ist als eigenständige Social-Media-Entwurfsvorlage
          verfügbar. Das öffentliche Template enthält weder Owner-Snapshots noch GitHub-/Render-/GA4-Werte.
          Es erzeugt keine Medienrechtsfreigabe und keinen Social-Publishing-Receipt.
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Übernommene Designmodule">
          {(['GitHub', 'Render', 'Analytics', 'Evidence'] as const).map((name, index) =>
            <div key={name} className="min-w-0 rounded-xl border border-white/10 bg-slate-900 p-3">
              <span className="block h-2 w-9 rounded-full" style={{ background: [
                OWNER_OPERATIONS_VISUAL_KIT.palette.violet,
                OWNER_OPERATIONS_VISUAL_KIT.palette.blue,
                OWNER_OPERATIONS_VISUAL_KIT.palette.gold,
                OWNER_OPERATIONS_VISUAL_KIT.palette.green,
              ][index] }} aria-hidden="true" />
              <strong className="mt-2 block text-xs text-white">{name}</strong>
              <span className="mt-1 block text-[11px] text-amber-200">KEINE LIVE-DATEN</span>
            </div>)}
        </div>
        <p className="mt-3 break-words text-xs text-slate-400">
          {OWNER_OPERATIONS_VISUAL_KIT.schema} · {OWNER_OPERATIONS_VISUAL_KIT.width} × {OWNER_OPERATIONS_VISUAL_KIT.height} SVG
          · vorhandenes resvg-wasm 2.6.2 · Quellen-, Asset- und kommerzielle Rechteprüfung erforderlich.
        </p>
      </section>
      <ChartLearningAtlas studio />
      <InstagramLearningPilot />
      <section className="rounded-2xl border border-cyan-400/30 p-5">
        <h2 className="text-lg font-bold">YouTube-Beschreibung · Capital-AI Tour</h2>
        <p className="mt-2 text-sm text-slate-300">Wiederverwendbares Template mit Referral-Kennzeichnung und rechtlichen Hinweisen.</p>
        <label htmlFor="youtube-description" className="mt-3 block text-sm">Beschreibung zum Kopieren</label>
        <textarea id="youtube-description" readOnly rows={12} value={youtubeDescription({title:'Capital-AI Tour',summary:'Learning Portal und 50 Komponenten der Finanzanalyse entdecken. Blueprint-Bundles in Vorbereitung. Demo-Werte sind synthetisch.',chapters:'00:00 Learning Portal\n00:05 Analysekomponenten\n00:10 Analyse-Demo\n00:15 Hero Buddy'})} className="mt-2 w-full rounded-xl border border-slate-500 bg-slate-950 p-3 text-sm text-white" />
      </section>
      <section aria-labelledby="studio-x-first-pilot" className="rounded-2xl border border-amber-400/30 bg-[#11101b] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="studio-x-first-pilot" className="text-base font-bold text-amber-200">
            X · erster Lernartikel als Content-/Social-Package
          </h2>
          <span className="rounded border border-amber-400/30 px-2 py-1 text-[10px] font-semibold text-amber-200">
            {FIRST_X_PILOT_STATE.status} · {FIRST_X_PILOT_STATE.review}
          </span>
        </div>
        <p className="mt-2 text-sm text-slate-300">
          Quellgebundener Text-Prototyp über die vorhandenen
          {' '}<code className="text-amber-200">Content Engine</code> und
          {' '}<code className="text-amber-200">Social Package</code>-Verträge.
          Er besitzt keine Publikationsfreigabe und keinen Provider-Readback.
        </p>
        <dl className="mt-3 grid gap-2 text-xs sm:grid-cols-3">
          <div className="rounded-lg border border-white/10 p-3">
            <dt className="text-slate-400">Zielkonto</dt>
            <dd className="mt-1 font-semibold text-white">{FIRST_X_PILOT_STATE.targetHandle}</dd>
          </div>
          <div className="rounded-lg border border-white/10 p-3">
            <dt className="text-slate-400">Content-Module</dt>
            <dd className="mt-1 font-semibold text-white">{FIRST_X_PILOT_PLAN.modules.length} · TECHNICAL DRAFT</dd>
          </div>
          <div className="rounded-lg border border-white/10 p-3">
            <dt className="text-slate-400">Provider-Status</dt>
            <dd className="mt-1 font-semibold text-white">{FIRST_X_PILOT_STATE.published}</dd>
          </div>
        </dl>
        <label htmlFor="capital-ai-first-x-draft" className="mt-4 block text-sm font-semibold text-white">
          Beitragstext · prüfbarer Entwurf, nicht automatisch veröffentlicht
        </label>
        <textarea id="capital-ai-first-x-draft" readOnly rows={5} value={FIRST_X_PILOT_TEXT}
          className="mt-2 w-full resize-y rounded-lg border border-white/20 bg-slate-950 p-3 text-sm leading-relaxed text-white" />
        <p className="mt-2 break-all font-mono text-[10px] text-slate-400">
          Asset SHA-256: {FIRST_X_PILOT_PACKAGE.assets[0]?.sha256}
        </p>
        <p className="mt-2 text-xs leading-relaxed text-slate-300">
          Vor einem ersten öffentlichen Artikel: Claims, Rechte und X-Console-Guthaben prüfen.
          Der separierte Owner-only Browser-Pfad verwendet OAuth-Refresh bei Bedarf; keine
          autonome Terminierung, kein massenhaftes Folgen oder Antworten.
        </p>
        <a href={FIRST_X_PILOT_STATE.manualOwnerArticleRoute}
          className="mt-3 inline-flex min-h-11 items-center rounded-xl border border-amber-400/40 px-4 py-2 text-xs font-bold text-amber-200 hover:bg-amber-400/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-300">
          Owner-only Artikeltest öffnen (kein automatischer Post)
        </a>
        <a href="/api/social-media/x/milestone"
          className="ml-0 mt-3 inline-flex min-h-11 items-center rounded-xl border border-amber-400/40 px-4 py-2 text-xs font-bold text-amber-200 hover:bg-amber-400/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-300">
          X-OAuth2-Meilenstein einmalig veröffentlichen (Owner)
        </a>
        <a href="/api/social-media/x/url-context"
          className="ml-0 mt-3 inline-flex min-h-11 items-center rounded-xl border border-violet-400/40 px-4 py-2 text-xs font-bold text-violet-200 hover:bg-violet-400/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300 sm:ml-3">
          X-Post als URL Context prüfen · Owner-only, kein Publish
        </a>
      </section>

      <section className="rounded-2xl border border-violet-400/20 bg-gradient-to-br from-violet-500/10 via-[#0b1020] to-amber-500/5 p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="max-w-3xl">
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-violet-200">
              <Workflow className="h-4 w-4" />
              Content Studio · Contract Binding
            </div>
            <h2 className="mt-2 text-xl sm:text-2xl font-bold text-white">
              Content Engine, Review und Social Delivery auf einer Identität
            </h2>
            <p className="mt-2 text-xs sm:text-sm leading-relaxed text-slate-300">
              Das Studio visualisiert die bestehenden Content-Engine- und Growth-Contracts.
              Es erzeugt keine eigene Provider- oder Publishing-Authority. Öffentliche
              Veröffentlichung bleibt an einen hashgebundenen Approval-Ref und einen
              tatsächlich portierten Social-Publisher gebunden.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 text-[10px] sm:min-w-[330px]">
            {[
              ['Engine', CONTENT_ENGINE_CONTRACT_VERSION],
              ['Package', CONTENT_SOCIAL_PACKAGE_VERSION],
              ['Publisher', CONTENT_SOCIAL_PUBLISHER_ADAPTER_VERSION],
              ['Publish', 'FAIL-CLOSED'],
              ['Qualität', plan.cadsQuality.technicalStatus === 'PASS' ? 'TECHNICAL_DRAFT_PASS' : 'BLOCKED'],

            ].map(([label, value]) => (
              <div key={label} className="rounded-xl border border-white/10 bg-black/20 p-3">
                <div className="uppercase tracking-[0.12em] text-slate-500">{label}</div>
                <div className="mt-1 break-all font-mono text-slate-200">{value}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section aria-labelledby="cads-growth-status" className="rounded-2xl border border-cyan-400/25 bg-cyan-400/5 p-4">
        <h3 id="cads-growth-status" className="text-sm font-bold text-cyan-100">Content-/Social-Qualitätsprüfung</h3>
        <p className="mt-2 text-xs text-slate-300">
          Die Content Engine erzeugt einen Qualitätsnachweis. Medienprojekte und
          Asset-Identitäten werden zusätzlich in der SocialMediaEngine-Bridge geprüft.
          Externe Rechte, echte Asset-Bytes, redaktionelle Qualität und Live-Publishing bleiben separat offen.
        </p>
        <ul className="mt-3 grid gap-2 text-xs sm:grid-cols-2" aria-label="Qualitätsprüfungen">
          {plan.cadsQuality.checks.map(check => (
            <li key={check.code} className="flex items-center justify-between gap-3 rounded-lg border border-slate-700 px-3 py-2">
              <span className="break-all text-slate-200">{check.code.replaceAll('_', ' ')}</span>
              <span className={check.status === 'PASS' ? 'text-emerald-200' : 'text-rose-200'}>{check.status}</span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs font-semibold text-amber-200">
          CONTENT_DRAFT_ONLY · PUBLISH_APPROVAL: FALSE · RIGHTS: NOT_PROVEN
        </p>
      </section>

      <div className="grid gap-4 lg:grid-cols-[1fr_1.25fr]">
        <section className="rounded-2xl border border-white/10 bg-[#080d1c] p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <FileCheck2 className="h-4 w-4 text-amber-300" />
            <h3 className="text-sm font-bold text-white">Campaign Identity</h3>
          </div>

          <dl className="mt-4 space-y-3 text-xs">
            <div>
              <dt className="text-slate-500">Kampagne</dt>
              <dd className="mt-0.5 font-semibold text-slate-100">{campaign.name}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Campaign-ID</dt>
              <dd className="mt-0.5 break-all font-mono text-slate-300">
                {campaign.brief.campaignId}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Source-SHA</dt>
              <dd className="mt-0.5 break-all font-mono text-slate-300">
                {campaign.brief.sourceSha}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Canonical</dt>
              <dd className="mt-0.5 break-all text-slate-300">
                {campaign.brief.canonicalUrl}
              </dd>
            </div>
          </dl>

          <div className="mt-4 rounded-xl border border-emerald-400/20 bg-emerald-400/[0.06] p-3">
            <div className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
              <p className="text-[11px] leading-relaxed text-slate-300">
                Freigaben werden später an die exakten Asset-Bytes über
                <code className="mx-1 text-emerald-200">assetSha256</code>
                und
                <code className="mx-1 text-emerald-200">approvalRef</code>
                gebunden.
              </p>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-white/10 bg-[#080d1c] p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <Layers3 className="h-4 w-4 text-violet-300" />
            <h3 className="text-sm font-bold text-white">Content Engine Module</h3>
          </div>

          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {plan.modules.map((module) => (
              <div
                key={module.module}
                className="rounded-xl border border-white/[0.08] bg-white/[0.025] px-3 py-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-100">{module.module}</span>
                  <span className="text-[9px] font-bold uppercase tracking-[0.08em] text-slate-400">
                    {stateLabel[module.state]}
                  </span>
                </div>
                <p className="mt-1 line-clamp-2 text-[10px] leading-relaxed text-slate-500">
                  {module.reason}
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="rounded-2xl border border-white/10 bg-[#080d1c] p-4 sm:p-5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Share2 className="h-4 w-4 text-cyan-300" />
            <h3 className="text-sm font-bold text-white">Social Publisher Adapter</h3>
          </div>
          <div className="inline-flex w-fit items-center gap-1.5 rounded-full border border-rose-400/25 bg-rose-400/[0.07] px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.1em] text-rose-200">
            <Radio className="h-3 w-3" />
            Public Publish gesperrt
          </div>
        </div>

        <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          {Object.entries(CURRENT_SOCIAL_PUBLISHER_ADAPTERS).map(([channel, state]) => (
            <div
              key={channel}
              className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-3"
            >
              <div className="text-xs font-bold text-slate-100">{channel}</div>
              <div className="mt-1 text-[9px] font-bold uppercase tracking-[0.08em] text-amber-300">
                {state === 'READY'
                  ? 'Ready'
                  : state === 'IMPLEMENTED_DISABLED'
                    ? 'Implementiert · Live-Evidence offen'
                    : 'Integration folgt'}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-3">
          <div className="rounded-xl border border-white/[0.08] bg-black/20 p-3">
            <CheckCircle2 className="h-4 w-4 text-emerald-300" />
            <p className="mt-2 text-xs font-semibold text-white">1 · Review</p>
            <p className="mt-1 text-[10px] leading-relaxed text-slate-500">
              Konkrete Asset-Bytes, Claims, Rechte und Kanäle werden geprüft.
            </p>
          </div>
          <div className="rounded-xl border border-white/[0.08] bg-black/20 p-3">
            <Share2 className="h-4 w-4 text-violet-300" />
            <p className="mt-2 text-xs font-semibold text-white">2 · Delivery</p>
            <p className="mt-1 text-[10px] leading-relaxed text-slate-500">
              Nur READY-Adapter erhalten einen hashgebundenen Publisher-Handoff.
            </p>
          </div>
          <div className="rounded-xl border border-white/[0.08] bg-black/20 p-3">
            <BarChart3 className="h-4 w-4 text-amber-300" />
            <p className="mt-2 text-xs font-semibold text-white">3 · Attribution</p>
            <p className="mt-1 text-[10px] leading-relaxed text-slate-500">
              Provider-Delivery-ID wird auf Campaign-ID und Content-ID zurückgeführt.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};
