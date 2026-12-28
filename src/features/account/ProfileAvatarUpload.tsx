import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createAvatarDraft } from './profileAvatarDraft.mjs';

export function ProfileAvatarUpload({ userId }: { userId: string }) {
  // Remount even when used outside ProfilePage. Never retain a draft across identities.
  return <SubjectAvatarUpload key={userId} userId={userId} />;
}
function SubjectAvatarUpload({ userId }: { userId: string }) {
  const picker = useRef<HTMLInputElement>(null);
  const draft = useRef<ReturnType<typeof createAvatarDraft> | null>(null);
  const [uploaded, setUploaded] = useState(false);
  const [available, setAvailable] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [revision, setRevision] = useState(0);
  const [preview, setPreview] = useState<string | null>(null);
  const recheckAvailability = useCallback(async (current: ReturnType<typeof createAvatarDraft>, notify: boolean) => {
    if (draft.current !== current || current.isPending()) return;
    setAvailable(false); setBusy(true); setPreview(null); setMessage('');
    if (picker.current) picker.current.value = '';
    try {
      const result = await current.recheck();
      if (draft.current !== current) return;
      if (!result) {
        setMessage('Profilbild momentan nicht verfügbar. Bitte später erneut prüfen.');
        return;
      }
      setUploaded(result.uploaded);
      setAvailable(current.isAvailable());
      setRevision(x => x + 1);
      if (notify) {
        window.dispatchEvent(new Event('capital-ai:profile-avatar-updated'));
        setMessage('Gespeicherten Status erneut geprüft. Ein neuer Upload erfolgt nur nach erneuter Auswahl und Speichern.');
      }
    } finally { if (draft.current === current) setBusy(false); }
  }, []);
  useEffect(() => {
    const local = createAvatarDraft(userId);
    draft.current = local;
    void recheckAvailability(local, false);
    return () => { local.dispose(); draft.current = null; };
  }, [userId, recheckAvailability]);
  function select(file: File | undefined) {
    const next = draft.current?.select(file) ?? null;
    setPreview(next);
    if (picker.current) picker.current.value = '';
    setMessage(next ? 'Vorschau nur auf diesem Gerät. Erst „Speichern“ überträgt das Bild zur Sicherheitsprüfung.'
      : file ? 'Nur PNG, JPEG oder WebP bis 2 MB sind erlaubt.' : '');
  }
  function cancel() {
    draft.current?.clear();
    setPreview(null);
    if (picker.current) picker.current.value = '';
    setMessage('Auswahl verworfen. Es wurde nichts übertragen.');
  }
  async function mutate(remove = false) {
    const current = draft.current;
    if (!current || !available || busy || current.isPending() || (!remove && !preview)) return;
    setBusy(true); setMessage(''); setPreview(null);
    try {
      const response = await (remove ? current.remove() : current.save());
      if (draft.current !== current || !response) return;
      setAvailable(current.isAvailable());
      if (!response.ok || !current.isAvailable()) throw new Error('AVATAR_MUTATION_REJECTED');
      setUploaded(!remove); setRevision(x => x + 1);
      window.dispatchEvent(new Event('capital-ai:profile-avatar-updated'));
      setMessage(remove ? 'Gespeichertes Profilbild entfernt. Das Anmeldeanbieter-Bild wird wieder verwendet.'
        : 'Profilbild geprüft und gespeichert. Bei einem Seitenwechsel wird es auch im Profilkopf angezeigt.');
    } catch {
      if (draft.current !== current) return;
      setAvailable(current.isAvailable());
      setMessage(!current.isAvailable() ? 'Ergebnis nicht sicher bestätigt. Bitte gespeicherten Status erneut prüfen. Es wird nichts automatisch erneut übertragen.'
        : remove ? 'Profilbild konnte nicht gelöscht werden.' : 'Das Profilbild konnte nicht gespeichert werden.');
    } finally { if (draft.current === current) setBusy(false); }
  }
  return (
    <section className="mt-4 rounded-xl border border-violet-400/30 bg-violet-500/10 p-3" aria-label="Privates Profilbild">
      <p className="text-sm font-bold text-violet-100">Profilbild</p>
      {uploaded && <img src={'/api/profile/avatar/current?revision=' + revision} alt="Gespeichertes Profilbild" width={64} height={64} className="mt-2 h-16 w-16 rounded-xl object-cover" />}
      <input ref={picker} type="file" accept="image/png,image/jpeg,image/webp"
        disabled={busy || !available} className="mt-3 block w-full min-h-11 text-xs text-slate-200"
        aria-label="Profilbild auswählen" aria-describedby="avatar-upload-availability"
        onChange={e => select(e.target.files?.[0])} />
      <p id="avatar-upload-availability" className="mt-2 text-xs text-slate-300">{available ? 'PNG, JPEG oder WebP, maximal 2 MB. Speicherung nur nach serverseitiger Sicherheitsprüfung.' : 'Profilbild ändern derzeit nicht verfügbar.'}</p>
      {!available && <button type="button" disabled={busy} onClick={() => { const current = draft.current; if (current) void recheckAvailability(current, true); }}
        className="mt-3 min-h-11 rounded-lg border border-violet-300/50 px-3 py-2 text-xs text-white">Verfügbarkeit erneut prüfen</button>}
      {preview && <div className="mt-3 space-y-2">
        <img src={preview} alt="Lokale, noch nicht gespeicherte Profilbildvorschau" width={96} height={96}
          className="h-24 w-24 rounded-xl object-cover" onError={cancel} />
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy || !available} onClick={() => void mutate()}
            className="min-h-11 rounded-lg border border-violet-300/50 px-3 py-2 text-xs text-white">Speichern</button>
          <button type="button" disabled={busy} onClick={cancel}
            className="min-h-11 rounded-lg border border-white/30 px-3 py-2 text-xs text-white">Abbrechen</button>
        </div>
      </div>}
      {uploaded && <button type="button" disabled={busy || !available || !!preview} onClick={() => void mutate(true)}
        className="mt-3 min-h-11 rounded-lg border border-white/30 px-3 py-2 text-xs text-white">Profilbild entfernen</button>}
      {message && <p role="status" className="mt-2 text-xs text-slate-200">{message}</p>}
    </section>
  );
}
