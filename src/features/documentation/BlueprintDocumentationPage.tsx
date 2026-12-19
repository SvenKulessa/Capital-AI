import { SentimentBlueprintDemo } from './SentimentBlueprintDemo';
import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  ExternalLink,
  FileText,
  Layers3,
  Search,
  Share2,
  ShieldCheck,
} from 'lucide-react';
import { STUDIO_BLUEPRINTS } from '../../data/studioData';

import { buildPublicBlueprintShareUrl, buildPublicBlueprintSocialDraft, readPublicBlueprintShareId, type PublicBlueprintDraftChannel } from '../../contracts/publicBlueprintShare';
import { ScreenerBlueprintYamlPreview } from './ScreenerBlueprintYamlPreview';
import { ScreenerBlueprintAudienceSection } from './ScreenerBlueprintAudienceSection';
import { MarketBlueprintShowcase } from '../home/MarketBlueprintShowcase';

type BlueprintDocumentationPageProps = {
  onNavigate?: (path: string) => void;
};

export const BlueprintDocumentationPage: React.FC<BlueprintDocumentationPageProps> = ({ onNavigate }) => {
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState(() =>
    readPublicBlueprintShareId(typeof window === 'undefined' ? '' : window.location.hash)
    ?? STUDIO_BLUEPRINTS[0]?.id ?? 'TIER_1_4_LIVE');
  const [shareStatus, setShareStatus] = useState<'idle' | 'copied' | 'dialog' | 'unavailable' | 'draft-copied' | 'draft-unavailable'>('idle');
  const [socialDraftFallback, setSocialDraftFallback] = useState<string | null>(null);
  const [privateEvidenceState, setPrivateEvidenceState] = useState<'idle' | 'checking' | 'verified-context' | 'unavailable'>('idle');

  const filteredBlueprints = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return STUDIO_BLUEPRINTS;
    return STUDIO_BLUEPRINTS.filter((blueprint) =>
      [blueprint.name, blueprint.id, blueprint.category, blueprint.primaryUseCase, ...blueprint.dataConceptsUsed]
        .join(' ')
        .toLowerCase()
        .includes(needle),
    );
  }, [query]);

  const selected = STUDIO_BLUEPRINTS.find((blueprint) => blueprint.id === selectedId) ?? STUDIO_BLUEPRINTS[0];

  const verifyPrivateEvidenceContext = async () => {
    setPrivateEvidenceState('checking');
    try {
      const response = await fetch('/api/profile/provider-connections', {
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { Accept: 'application/json' },
      });
      if (!response.ok) {
        setPrivateEvidenceState('unavailable');
        return;
      }
      const payload = await response.json();
      const hasVerifiedContext = Array.isArray(payload?.connections)
        && payload.connections.some((connection: { status?: string }) => connection?.status === 'VERIFIED');
      setPrivateEvidenceState(hasVerifiedContext ? 'verified-context' : 'unavailable');
    } catch {
      setPrivateEvidenceState('unavailable');
    }
  };

  const sharePublicBlueprint = async () => {
    const url = buildPublicBlueprintShareUrl(selected?.id);
    if (!url || typeof navigator === 'undefined') {
      setShareStatus('unavailable');
      return;
    }
    // Browser-native sharing is user-initiated only. No provider/API post is sent.
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'CAPITAL-AI Blueprint-Vorschau',
          text: 'Öffentliches Architekturkonzept, keine Live-Daten oder Produktfreigabe.',
          url,
        });
        setShareStatus('dialog');
        return;
      } catch (error) {
        if ((error as Error)?.name === 'AbortError') {
          setShareStatus('idle');
          return;
        }
      }
    }
    try {
      if (!navigator.clipboard?.writeText) throw new Error('clipboard_unavailable');
      await navigator.clipboard.writeText(url);
      setShareStatus('copied');
    } catch {
      setShareStatus('unavailable');
    }
  };

  const copyPublicSocialDraft = async (channel: PublicBlueprintDraftChannel) => {
    const draft = buildPublicBlueprintSocialDraft(selected?.id, channel);
    if (!draft) {
      setShareStatus('unavailable');
      setSocialDraftFallback(null);
      return;
    }
    // Explicit user interaction. The clipboard is the only write; no API/provider post.
    if (typeof navigator !== 'undefined' && typeof navigator.clipboard?.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(draft);
        setSocialDraftFallback(null);
        setShareStatus('draft-copied');
        return;
      } catch { /* Insecure contexts or denied permissions use selectable fallback. */ }
    }
    setSocialDraftFallback(draft);
    setShareStatus('draft-unavailable');
  };

  return (
    <main className="min-h-screen bg-[#030712] px-3 py-5 text-slate-100 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-[1480px] space-y-5">
        <header className="rounded-3xl border border-amber-400/20 bg-[radial-gradient(circle_at_top_left,rgba(245,176,20,0.12),transparent_38%),#061024] p-5 sm:p-7">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="max-w-4xl">
              <div className="mb-3 flex flex-wrap items-center gap-2 text-xs font-mono text-slate-400">
                <button type="button" onClick={() => onNavigate?.('/marketscreener')} className="inline-flex items-center gap-1 rounded-full border border-slate-700 px-3 py-1.5 hover:border-amber-400/60 hover:text-white">
                  <ArrowLeft className="h-3.5 w-3.5" /> Market Screener Hub
                </button>
                <span>/</span>
                <span className="font-bold text-amber-300">Vorschau</span>
              </div>
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-400/30 bg-amber-400/10">
                  <BookOpen className="h-6 w-6 text-amber-300" />
                </div>
                <div>
                  <h1 className="text-2xl font-black tracking-tight text-white sm:text-3xl">Blueprint-Vorschau</h1>
                  <p className="mt-1 text-sm text-slate-300">Synthetische Beispiele zur Bewertung von Marktdaten</p>
                </div>
              </div>
            </div>
          </div>
        </header>

        <ScreenerBlueprintAudienceSection />
        <ScreenerBlueprintYamlPreview />
        <SentimentBlueprintDemo />
        <MarketBlueprintShowcase variant="documentation" onNavigate={onNavigate} />


        <div className="grid gap-5 lg:grid-cols-[320px_minmax(0,1fr)]">
          <aside className="space-y-3 lg:sticky lg:top-4 lg:self-start">
            <label className="relative block">
              <Search className="absolute left-3 top-3.5 h-4 w-4 text-slate-500" />
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Blueprint oder Datenkonzept suchen" className="h-11 w-full rounded-xl border border-slate-800 bg-[#071127] pl-10 pr-3 text-sm text-white outline-none focus:border-amber-400/50" />
            </label>
            <div className="space-y-2">
              {filteredBlueprints.map((blueprint) => (
                <button key={blueprint.id} type="button" onClick={() => { setSelectedId(blueprint.id); setShareStatus('idle'); setSocialDraftFallback(null); }} className={`w-full rounded-2xl border p-3 text-left transition ${selected?.id === blueprint.id ? 'border-amber-400/50 bg-amber-400/10' : 'border-slate-800 bg-[#071127]/80 hover:border-slate-700'}`}>
                  <div className="text-[10px] font-mono text-amber-300">{blueprint.badge}</div>
                  <div className="mt-1 text-sm font-bold text-white">{blueprint.name}</div>
                  <div className="mt-1 text-xs text-slate-500">{blueprint.category}</div>
                </button>
              ))}
            </div>
          </aside>

          {selected ? (
            <article className="space-y-4">
              <section className="overflow-hidden rounded-3xl border border-slate-800 bg-[#061024]">
                <div className="p-5 sm:p-6">
                  <div className="flex flex-wrap gap-2 text-[10px] font-mono">
                    <span className="rounded-full border border-amber-400/30 bg-amber-400/10 px-2.5 py-1 text-amber-200">{selected.id}</span>
                    <span className="rounded-full border border-cyan-400/30 bg-cyan-400/10 px-2.5 py-1 text-cyan-200">{selected.category}</span>
                    <span className="rounded-full border border-slate-700 px-2.5 py-1 text-slate-400">Designziel {selected.targetLatency}</span>
                    <span className="rounded-full border border-slate-700 px-2.5 py-1 text-slate-400">SLA-Ziel {selected.sla}</span>
                  </div>
                  <h2 className="mt-4 text-xl font-black text-white sm:text-2xl">{selected.name}</h2>
                  <p className="mt-2 text-sm leading-relaxed text-slate-300">{selected.description}</p>

                  <div className="mt-5 grid gap-3 sm:grid-cols-3">
                    <div className="rounded-xl border border-slate-800 bg-black/20 p-3"><div className="text-[10px] uppercase tracking-wider text-slate-500">Use Case</div><div className="mt-1 text-sm text-white">{selected.primaryUseCase}</div></div>
                    <div className="rounded-xl border border-slate-800 bg-black/20 p-3"><div className="text-[10px] uppercase tracking-wider text-slate-500">Plan-Kosten</div><div className="mt-1 text-sm text-white">{selected.monthlyCostEur.toFixed(2)} € / Monat</div><div className="mt-1 text-[11px] text-slate-500">kein gemessener Ist-Wert</div></div>
                    <div className="rounded-xl border border-slate-800 bg-black/20 p-3"><div className="text-[10px] uppercase tracking-wider text-slate-500">Kaufstatus</div><div className="mt-1 text-sm text-amber-200">kein separates Stripe-SKU verifiziert</div></div>
                  </div>

                  <div className="mt-4 flex flex-wrap gap-2">
                    {selected.dataConceptsUsed.map((concept) => <span key={concept} className="rounded-lg border border-cyan-400/20 bg-cyan-400/5 px-2 py-1 text-xs text-cyan-200">{concept}</span>)}
                  </div>

                  <div className="mt-5 rounded-2xl border border-cyan-400/25 bg-cyan-400/5 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="text-xs font-bold text-cyan-200">Blueprint Evidence Gate</div>
                        <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-400">
                          Vollständiger Blueprint-Code und Dateien bleiben gesperrt, solange kein Blueprint-spezifisches
                          Evidence-Set, kein separates Entitlement und kein freigegebener Commerce-Pfad vorliegen.
                          Ein verifizierter privater Key-Vault-Kontext ist nur ein Eingangsbeleg und keine Production-Freigabe.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void verifyPrivateEvidenceContext()}
                        disabled={privateEvidenceState === 'checking'}
                        className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-cyan-400/40 bg-cyan-400/10 px-4 text-sm font-bold text-cyan-100 hover:bg-cyan-400/15 disabled:cursor-wait disabled:opacity-60"
                      >
                        <ShieldCheck className="h-4 w-4" />
                        {privateEvidenceState === 'checking' ? 'Privaten Kontext prüfen…' : 'Private Evidence prüfen'}
                      </button>
                    </div>
                    <div className="mt-3 text-xs" role="status">
                      {privateEvidenceState === 'idle' && <span className="text-slate-500">Status: OFFEN</span>}
                      {privateEvidenceState === 'verified-context' && (
                        <span className="text-emerald-300">
                          PRIVATE_CONTEXT_VERIFIED · Blueprint-Download bleibt bis Blueprint-Evidence + Entitlement gesperrt.
                        </span>
                      )}
                      {privateEvidenceState === 'unavailable' && (
                        <span className="text-amber-300">
                          PRIVATE_CONTEXT_UNAVAILABLE · Key Vault oder verifizierte Provider-Verbindung fehlt.
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled
                      title="Blueprint-Datei erst nach Evidence-, Entitlement- und Commerce-Freigabe"
                      className="inline-flex min-h-11 cursor-not-allowed items-center gap-2 rounded-xl bg-slate-800 px-4 text-sm font-bold text-slate-500"
                    >
                      <FileText className="h-4 w-4" /> Blueprint-Datei gesperrt
                    </button>
                    <button
                      type="button"
                      onClick={() => void sharePublicBlueprint()}
                      className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-amber-400/40 bg-amber-400/10 px-4 text-sm font-bold text-amber-100 hover:bg-amber-400/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
                      aria-label="Öffentlichen Blueprint teilen"
                    >
                      <Share2 className="h-4 w-4" /> Konzeptionellen Blueprint teilen
                    </button>
                    <button
                      type="button"
                      onClick={() => void copyPublicSocialDraft('X')}
                      className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-cyan-400/40 bg-cyan-400/10 px-4 text-sm font-bold text-cyan-100 hover:bg-cyan-400/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
                      aria-label="X-Textentwurf für öffentliches Blueprint-Konzept kopieren"
                    >
                      <FileText className="h-4 w-4" /> X-Entwurf kopieren
                    </button>
                    <button
                      type="button"
                      onClick={() => void copyPublicSocialDraft('LINKEDIN')}
                      className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-cyan-400/40 bg-cyan-400/10 px-4 text-sm font-bold text-cyan-100 hover:bg-cyan-400/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
                      aria-label="LinkedIn-Textentwurf für öffentliches Blueprint-Konzept kopieren"
                    >
                      <FileText className="h-4 w-4" /> LinkedIn-Entwurf kopieren
                    </button>
                    <a href="/studio?tab=blueprints" onClick={(event) => { event.preventDefault(); onNavigate?.('/studio?tab=blueprints'); }} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-cyan-400/30 bg-cyan-400/10 px-4 text-sm font-bold text-cyan-200 hover:bg-cyan-400/15"><Layers3 className="h-4 w-4" /> Blueprint im Studio</a>
                  </div>
                  <div className="mt-2 text-xs text-slate-400" role="status" aria-live="polite">
                    {shareStatus === 'dialog' && 'Teilen-Dialog abgeschlossen; keine Veröffentlichung durch CAPITAL-AI bestätigt.'}
                    {shareStatus === 'copied' && 'Öffentlicher Konzept-Link kopiert; kein Beitrag veröffentlicht.'}
                    {shareStatus === 'draft-copied' && 'Öffentlicher Social-Textentwurf kopiert. Keine Freigabe oder Veröffentlichung durch CAPITAL-AI.'}
                    {shareStatus === 'draft-unavailable' && socialDraftFallback && (
                      <label className="block max-w-xl">
                        Öffentlichen Entwurf manuell auswählen:
                        <textarea
                          readOnly
                          aria-label="Öffentlicher Social-Textentwurf"
                          value={socialDraftFallback}
                          onFocus={(event) => event.currentTarget.select()}
                          rows={5}
                          className="mt-1 block w-full rounded-lg border border-slate-600 bg-slate-900 p-2 text-sm text-white"
                        />
                      </label>
                    )}
                    {shareStatus === 'unavailable' && (
                      <label className="block max-w-lg">
                        Link manuell kopieren:
                        <input
                          readOnly
                          aria-label="Öffentlicher Blueprint-Link"
                          value={buildPublicBlueprintShareUrl(selected.id) ?? ''}
                          onFocus={(event) => event.currentTarget.select()}
                          className="mt-1 block w-full rounded-lg border border-slate-600 bg-slate-900 p-2 text-sm text-white"
                        />
                      </label>
                    )}
                  </div>
                </div>
              </section>

            </article>
          ) : (
            <div className="rounded-2xl border border-slate-800 bg-[#071127] p-8 text-center text-slate-400">Kein Blueprint gefunden.</div>
          )}
        </div>

      </div>
    </main>
  );
};
