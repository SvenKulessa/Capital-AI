import { useCallback, useEffect, useState } from 'react';
import { classifyXRefreshResponse } from './xOwnerRefreshModel';
import { Loader2, RefreshCw, ShieldCheck } from 'lucide-react';

// CAPITAL_AI_X_OWNER_REFRESH_PANEL@1
// Owner-only manual X token refresh, selectable in the private dashboard.
// Uses the existing server endpoints backed by
// server/social-media/owner-token-refresh.mjs. No token, secret or
// credential ever reaches the browser; the server returns only a status
// (connected / reconnect_required / retry_later). This panel never
// activates a publisher adapter and never posts anything.

type ChannelId = 'X' | 'X_PUBLISH';

type Channel = {
  id: ChannelId;
  label: string;
  purpose: string;
  statusPath: string;
  refreshPath: string;
};

const CHANNELS: Channel[] = [
  {
    id: 'X',
    label: 'X · Lesen / Zuhören',
    purpose: 'Owner-Kanal für Lesen und gezieltes Zuhören (tweet.read, users.read).',
    statusPath: '/api/social-media/x/account/status',
    refreshPath: '/api/social-media/x/account/refresh',
  },
  {
    id: 'X_PUBLISH',
    label: 'X · Publishing',
    purpose: 'Publisher-App für Beiträge und Medien (inkl. media.write).',
    statusPath: '/api/social-media/x/publish/account/status',
    refreshPath: '/api/social-media/x/publish/account/refresh',
  },
];

type ChannelState = {
  status: string;
  handle: string | null;
  expiresAt: string | null;
  checkedAt: string | null;
};

const UNKNOWN: ChannelState = {
  status: 'not_checked',
  handle: null,
  expiresAt: null,
  checkedAt: null,
};

function statusLabel(status: string): string {
  switch (status) {
    case 'connected': return 'connected · verbunden';
    case 'reconnect_required': return 'reconnect_required · Neu-Verbindung nötig';
    case 'retry_later': return 'retry_later · später erneut versuchen';
    case 'token_expired': return 'token_expired · Refresh auslösen';
    case 'permissions_missing': return 'permissions_missing · Scopes fehlen';
    case 'not_connected': return 'not_connected · nicht verbunden';
    case 'paid_read_not_approved': return 'Kostenfreigabe für X fehlt';
    case 'not_refreshed': return 'not_refreshed · nicht erneuert';
    case 'unavailable': return 'unavailable · Status nicht verfügbar (NOT_PROVEN)';
    default: return 'noch nicht geprüft (NOT_PROVEN)';
  }
}

async function readStatus(channel: Channel): Promise<ChannelState> {
  const response = await fetch(channel.statusPath, {
    method: 'GET',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: { Accept: 'application/json' },
  });
  const body = await response.json().catch(() => null);
  if (!response.ok || !body || typeof body.status !== 'string') {
    return { ...UNKNOWN, status: 'unavailable', checkedAt: new Date().toISOString() };
  }
  return {
    status: body.status,
    handle: typeof body.handle === 'string' ? body.handle : null,
    expiresAt: typeof body.expiresAt === 'string' ? body.expiresAt : null,
    checkedAt: new Date().toISOString(),
  };
}

export function XOwnerRefreshPanel() {
  const [states, setStates] = useState<Record<ChannelId, ChannelState>>({
    X: UNKNOWN,
    X_PUBLISH: UNKNOWN,
  });
  const [pending, setPending] = useState('');
  const [error, setError] = useState('');

  const refreshStatus = useCallback(async (channel: Channel) => {
    const next = await readStatus(channel).catch(() => ({
      ...UNKNOWN,
      status: 'unavailable',
      checkedAt: new Date().toISOString(),
    }));
    setStates(previous => ({ ...previous, [channel.id]: next }));
    return next;
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      for (const channel of CHANNELS) {
        if (cancelled) return;
        await refreshStatus(channel);
      }
    })();
    return () => { cancelled = true; };
  }, [refreshStatus]);

  async function runRefresh(channel: Channel) {
    // Manual, owner-initiated only. The server enforces same-origin,
    // owner IAM role, verified email and the paid-read approval flag;
    // a rotating grant is never retried automatically after ambiguity.
    setPending(channel.id);
    setError('');
    try {
      const response = await fetch(channel.refreshPath, {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { Accept: 'application/json' },
      });
      const body = await response.json().catch(() => null);
      const { status, expiresAt } = classifyXRefreshResponse(response.status, body);
      setStates(previous => ({
        ...previous,
        [channel.id]: {
          status,
          handle: previous[channel.id].handle,
          expiresAt,
          checkedAt: new Date().toISOString(),
        },
      }));
      if (status === 'connected') {
        // Read back the authoritative status after a successful refresh.
        await refreshStatus(channel);
      } else if (status === 'paid_read_not_approved') {
        setError('Refresh blockiert: Die kostenpflichtige Identitätsprüfung bei X ist nicht freigegeben.');
      } else if (status === 'reconnect_required') {
        setError('Refresh nicht möglich: Neu-Verbindung der X-App mit allen Scopes nötig (reconnect_required). Es wurde nichts veröffentlicht.');
      } else if (status === 'retry_later') {
        setError('X hat den Refresh vorübergehend begrenzt (retry_later). Bitte später manuell erneut auslösen.');
      } else {
        setError('Refresh-Status nicht nachgewiesen (NOT_PROVEN). Kein Adapter wurde aktiviert.');
      }
    } catch {
      setError('Refresh nicht erreichbar (NOT_PROVEN). Kein Adapter wurde aktiviert.');
    } finally {
      setPending('');
    }
  }

  return (
    <section
      aria-label="X Owner-Refresh"
      className="rounded-2xl border border-white/10 bg-[#070b19] p-4 sm:p-5"
    >
      <h2 className="flex items-center gap-2 text-sm font-bold text-white">
        <ShieldCheck className="h-4 w-4 text-amber-300" aria-hidden="true" />
        X Owner-Refresh (manuell)
      </h2>
      <p className="mt-2 text-xs leading-relaxed text-slate-400">
        Erneuert den hinterlegten X-Refresh-Token serverseitig über den bestehenden
        Owner-Refresh. Kein Token erreicht den Browser, es wird nichts gepostet und
        kein Publisher-Adapter per Schalter aktiviert. Beim Öffnen wird der gespeicherte
        Verbindungsstatus angezeigt. Nur der manuell gestartete Refresh kann durch die
        Identitätsprüfung bei X API-Credits kosten und ist ohne Kostenfreigabe blockiert.
      </p>
      {error && (
        <p role="alert" className="mt-3 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-100">
          {error}
        </p>
      )}
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {CHANNELS.map(channel => {
          const state = states[channel.id];
          const busy = pending === channel.id;
          return (
            <article key={channel.id} className="rounded-xl border border-white/10 bg-white/5 p-3">
              <h3 className="text-sm font-bold text-white">{channel.label}</h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">{channel.purpose}</p>
              <p role="status" className="mt-2 text-xs text-slate-200">
                Status: <span className="font-bold">{statusLabel(state.status)}</span>
                {state.handle ? <span className="ml-2 text-slate-400">{state.handle}</span> : null}
              </p>
              {state.expiresAt && (
                <p className="mt-1 text-xs text-slate-400">
                  Access-Token gültig bis {new Date(state.expiresAt).toLocaleString('de-DE')}
                </p>
              )}
              {state.checkedAt && (
                <p className="mt-1 text-xs text-slate-500">
                  Geprüft {new Date(state.checkedAt).toLocaleString('de-DE')}
                </p>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={!!pending}
                  onClick={() => void runRefresh(channel)}
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-amber-400/30 px-3 text-xs font-semibold text-amber-200 disabled:opacity-50"
                >
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                  Refresh auslösen
                </button>
                <button
                  type="button"
                  disabled={!!pending}
                  onClick={() => void refreshStatus(channel)}
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/15 px-3 text-xs font-semibold text-slate-200 disabled:opacity-50"
                >
                  Status rücklesen
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
