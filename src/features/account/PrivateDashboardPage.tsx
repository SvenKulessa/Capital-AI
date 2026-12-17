import { CustomerAnalyticsHub } from './CustomerAnalyticsHub';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AnalyticsHubPanel } from './AnalyticsHubPanel';
import { AccountPageShell } from './AccountPageShell';
import { OwnerAgentOperationsPanel } from '../../components/OwnerAgentOperationsPanel';
import { LearningFavoritesPanel } from '../learning/LearningFavorites';
import { VocabularyAchievementPanel } from '../learning/VocabularyGame';
import { readNotes, saveNotes, NotesClientError, type NotesConflict, type NotesSnapshot } from './privateNotesOcc';
import { NotesConflictPanel } from './NotesConflictPanel';
import { SkillRoutingPanel } from './SkillRoutingPanel';
import { Layers, BookOpen, NotebookPen, Workflow, ShieldCheck, Pencil, Trash2, Sparkles } from 'lucide-react';
import { decodeNoteCards, addNoteCard, changeNoteCard, optimizeNotePrompt, validConflictMerge, type NoteCard } from './privateNoteCardModel';

const dashboardTabs = [
  { id: 'learning', label: 'Lernfeld', icon: Layers },
  { id: 'vocabulary', label: 'Vocabulary', icon: BookOpen },
  { id: 'notes', label: 'Notizen', icon: NotebookPen },
  { id: 'routing', label: 'Skill-Routing', icon: Workflow },
  { id: 'operations', label: 'Owner Operations', icon: ShieldCheck },
  { id: 'analytics', label: 'Analytics HUB', icon: Layers },
] as const;
type DashboardTab = (typeof dashboardTabs)[number]['id'];
const changedSessionMessage = 'Deine Anmeldung hat sich geändert. Lade die Seite erneut, bevor du Notizen bearbeitest.';

export function PrivateDashboardContent({ userId, isOwner, initialRoutingAccess }: {
  userId: string;
  isOwner: boolean;
  initialRoutingAccess: boolean;
}) {
  const [tab, setTab] = useState<DashboardTab>('learning');
  const [routingAccess, setRoutingAccess] = useState(initialRoutingAccess);
  const visibleTabs = dashboardTabs.filter(item =>
    (!['operations'].includes(item.id) || isOwner) && (item.id !== 'routing' || routingAccess));
  const activeTab = visibleTabs.some(item => item.id === tab) ? tab : 'learning';
  const [text, setText] = useState('');
  const [editing, setEditing] = useState<NoteCard | null>(null);
  const [prompt, setPrompt] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<NoteCard | null>(null);
  const [savedText, setSavedText] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [revision, setRevision] = useState<string | null>(null);
  const [conflict, setConflict] = useState<NotesConflict | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [writeLocked, setWriteLocked] = useState(false);
  const revoked = useRef(false);
  const savingRef = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    revoked.current = false;
    setText('');
    setSavedText(''); setEditing(null); setPrompt(''); setDeleteTarget(null);
    setLoaded(false);
    setRevision(null);
    setConflict(null);
    setStatus('');
    setError('');
    setWriteLocked(false);
    readNotes(userId, controller.signal).then(body => {
      if (!controller.signal.aborted && !revoked.current) {
        setText('');
        setSavedText(body.notes);
        setRevision(body.revision);
        setLoaded(true);
      }
    }).catch(() => {
      if (!controller.signal.aborted && !revoked.current) {
        setText('');
        setSavedText(''); setEditing(null); setPrompt(''); setDeleteTarget(null);
        setRevision(null);
        setLoaded(false);
        setError('Notizen konnten nicht sicher geladen werden. Bitte lade die Seite erneut.');
      }
    });
    return () => controller.abort();
  }, [userId]);

  // Browser cookies can change in another tab. Clear private state on a stale identity.
  useEffect(() => {
    const controller = new AbortController();
    let checkVersion = 0;
    const checkIdentity = async () => {
      const version = ++checkVersion;
      try {
        const response = await fetch('/api/auth/session', {
          credentials: 'same-origin', cache: 'no-store', signal: controller.signal,
        });
        const body = response.ok ? await response.json() : null;
        if (!response.ok || body?.authenticated !== true ||
            body?.mfaRequired === true || body?.user?.id !== userId) {
          throw new Error('SESSION_CHANGED');
        }
        if (!controller.signal.aborted && version === checkVersion && !revoked.current) {
          setRoutingAccess(body.skillRoutingAvailable === true);
          if (body.skillRoutingAvailable !== true) setTab(current => current === 'routing' ? 'learning' : current);
        }
      } catch {
        if (!controller.signal.aborted && version === checkVersion) {
          setRoutingAccess(false);
          setTab(current => current === 'routing' ? 'learning' : current);
          revoked.current = true;
          setLoaded(false);
          setRevision(null);
          setConflict(null);
          setText('');
          setSavedText(''); setEditing(null); setPrompt(''); setDeleteTarget(null);
          setStatus('');
          setError(changedSessionMessage);
        }
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void checkIdentity();
    };
    window.addEventListener('focus', checkIdentity);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      controller.abort();
      window.removeEventListener('focus', checkIdentity);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [userId]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!text.trim()) return;
    await persistCard(editing, text);
  }

  async function persistCard(card: NoteCard | null, replacement: string) {
    if (!loaded || savingRef.current || revoked.current || revision === null || conflict || writeLocked) return;
    let submitted: string;
    try { submitted = card ? changeNoteCard(savedText, card.id, replacement === '' ? null : replacement) : addNoteCard(savedText, crypto.randomUUID(), replacement); }
    catch { setError('Notiz konnte nicht geändert werden. Speichergrenze 10.000 Zeichen oder veraltete Karte.'); return; }
    savingRef.current = true;
    setBusy(true);
    setError('');
    setStatus('');
    const base: NotesSnapshot = { userId, notes: savedText, revision };
    try {
      const result = await saveNotes(base, submitted);
      if (revoked.current) return;
      if (result.kind === 'conflict') {
        setConflict(result.conflict);
        setTab('notes');
        setError('Notizen wurden in einem anderen Fenster geändert. Dein Entwurf bleibt erhalten.');
        return;
      }
      setRevision(result.snapshot.revision);
      setSavedText(result.snapshot.notes);
      // The editor and card mutation actions are disabled while a write is pending.
      setText(''); setEditing(null); setDeleteTarget(null); setPrompt('');
      setStatus('Notizen gespeichert.');
    } catch (reason) {
      if (reason instanceof NotesClientError && reason.code === 'SESSION_CHANGED') {
        revokeSession();
      } else if (!revoked.current && reason instanceof NotesClientError &&
                 reason.code === 'NOTES_WRITE_LOCKED') {
        setWriteLocked(true);
        setError('Notizen sind serverseitig schreibgeschützt. Dein Entwurf bleibt hier zum Kopieren erhalten.');
      } else if (!revoked.current) {
        setError('Speichern nicht bestätigt. Deine Eingabe bleibt erhalten. Bitte Serverstand prüfen.');
      }
    } finally {
      savingRef.current = false;
      setBusy(false);
    }
  }

  function revokeSession() {
    revoked.current = true;
    setRoutingAccess(false);
    setTab(current => current === 'routing' ? 'learning' : current);
    setLoaded(false);
    setRevision(null);
    setConflict(null);
    setText('');
    setSavedText(''); setEditing(null); setPrompt(''); setDeleteTarget(null);
    setStatus('');
    setWriteLocked(false);
    setError(changedSessionMessage);
  }

  async function mergeConflict(merged: string) {
    if (!conflict || savingRef.current || revoked.current || writeLocked) return;
    if (!validConflictMerge(merged, conflict.localDraft, conflict.serverNotes)) { setError('Ungültiges Kartenformat. Bitte korrigieren.'); return; }
    savingRef.current = true;
    setBusy(true);
    setError('');
    const base: NotesSnapshot = { userId, notes: conflict.serverNotes, revision: conflict.serverRevision };
    try {
      const result = await saveNotes(base, merged);
      if (revoked.current) return;
      if (result.kind === 'conflict') {
        setConflict(result.conflict);
        setError('Weitere Änderung erkannt. Bitte neue Serverfassung prüfen.');
      } else {
        setRevision(result.snapshot.revision);
        setSavedText(result.snapshot.notes);
        setText(''); setEditing(null); setDeleteTarget(null); setPrompt('');
        setConflict(null);
        setStatus('Zusammenführung gespeichert.');
      }
    } catch (reason) {
      if (reason instanceof NotesClientError && reason.code === 'SESSION_CHANGED') {
        revokeSession();
      } else if (reason instanceof NotesClientError && reason.code === 'NOTES_WRITE_LOCKED') {
        setWriteLocked(true);
        setError('Zusammenführung ist serverseitig gesperrt. Bitte kopiere deinen Entwurf.');
      } else {
        setError('Zusammenführung nicht bestätigt. Dein Entwurf bleibt erhalten.');
      }
    } finally {
      savingRef.current = false;
      setBusy(false);
    }
  }

  function acceptServer() {
    if (!conflict || revoked.current || savingRef.current) return;
    setText(''); setEditing(null); setDeleteTarget(null); setPrompt('');
    setSavedText(conflict.serverNotes);
    setRevision(conflict.serverRevision);
    setConflict(null);
    setStatus('Serverfassung übernommen.');
    setError('');
  }

  return (
    <div className="min-w-0 w-full space-y-5">
      <div role="tablist" aria-label="Privates Dashboard" className="hub-tab-strip max-w-full overflow-x-auto"
        onKeyDown={event => {
          if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
          event.preventDefault();
          const index = visibleTabs.findIndex(item => item.id === activeTab);
          const next = event.key === 'Home' ? visibleTabs[0].id :
            event.key === 'End' ? visibleTabs[visibleTabs.length - 1].id :
            visibleTabs[(index + (event.key === 'ArrowRight' ? 1 : -1) + visibleTabs.length) % visibleTabs.length].id;
          setTab(next);
          document.getElementById('dashboard-' + next + '-tab')?.focus();
        }}>
        {visibleTabs.map(item => (
          <button key={item.id} type="button" id={'dashboard-' + item.id + '-tab'}
            role="tab" tabIndex={activeTab === item.id ? 0 : -1}
            aria-selected={activeTab === item.id} aria-controls={'dashboard-' + item.id}
            className="hub-tab" onClick={() => setTab(item.id)}>
            <item.icon aria-hidden="true" className="h-4 w-4 shrink-0 text-brand-gold" />{item.label}
          </button>
        ))}
      </div>
      <div hidden={activeTab !== 'learning'} id="dashboard-learning" role="tabpanel" aria-labelledby="dashboard-learning-tab">
        <LearningFavoritesPanel />
      </div>
      <div hidden={activeTab !== 'vocabulary'} id="dashboard-vocabulary" role="tabpanel" aria-labelledby="dashboard-vocabulary-tab" className="hub-universe hub-universe--learning">
        {activeTab === 'vocabulary' && <VocabularyAchievementPanel key={userId} userId={userId} />}
      </div>
      <div hidden={activeTab !== 'notes'} id="dashboard-notes" role="tabpanel" aria-labelledby="dashboard-notes-tab">
        <section className="rounded-2xl border border-slate-700 bg-brand-canvas p-5" aria-labelledby="private-notes-heading">
          <h2 id="private-notes-heading" className="text-xl font-bold text-white">Meine Notizen</h2>
          <p className="mt-2 text-sm text-slate-300">Gespeicherte Notizen als Karten. Änderungen werden erst nach Serverbestätigung übernommen.</p>
          {loaded && <div className="mt-4 grid min-w-0 gap-3 lg:grid-cols-2">{decodeNoteCards(savedText).map(card => <article key={card.id} className="min-w-0 overflow-hidden rounded-2xl border border-amber-400/40 bg-slate-950 p-4" style={{backgroundImage:'linear-gradient(100deg, #020617 55%, #020617cc), url(/branding/learning-universe/flashcards.svg)',backgroundSize:'cover, 110px',backgroundPosition:'center, right top',backgroundRepeat:'no-repeat'}}>
            <h3 className="break-words font-bold text-amber-200">{card.text.trim().split(/\r?\n/)[0].slice(0,100)}</h3>
            <p className="mt-2 whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-slate-100">{card.text}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" disabled={busy || !!conflict || writeLocked} className="min-h-11 rounded-lg border border-amber-400/50 px-3 text-amber-200" onClick={()=>{if(text !== '' || editing !== null){setError('Bitte zuerst den offenen Entwurf speichern oder verwerfen.');return;}setEditing(card);setText(card.text);setDeleteTarget(null);setPrompt('');document.getElementById('private-notes')?.focus();}}><Pencil aria-hidden="true" className="mr-1 inline h-4 w-4"/>Bearbeiten</button>
              <button type="button" disabled={busy || !!conflict || writeLocked} className="min-h-11 rounded-lg border border-rose-400/50 px-3 text-rose-200" onClick={()=>setDeleteTarget(card)}><Trash2 aria-hidden="true" className="mr-1 inline h-4 w-4"/>Löschen</button>
              <button type="button" disabled={busy || !!conflict} className="min-h-11 rounded-lg border border-amber-400/50 px-3 text-amber-200" onClick={()=>setPrompt(optimizeNotePrompt(card.text))}><Sparkles aria-hidden="true" className="mr-1 inline h-4 w-4"/>Convert to Prompt</button>
            </div>
          </article>)}</div>}
          {loaded && !decodeNoteCards(savedText).length && <p role="status">Du hast noch keine Notizen gespeichert.</p>}
          {deleteTarget && <div role="group" aria-label="Löschen bestätigen" className="mt-3 rounded-xl border border-rose-400/50 p-3"><p>Diese Notiz löschen? {deleteTarget.text.slice(0,100)}</p><button type="button" disabled={busy || !!conflict || writeLocked || text !== '' || editing !== null} onClick={()=>void persistCard(deleteTarget,'')} className="min-h-11 px-3 text-rose-200">Löschen bestätigen</button><button type="button" onClick={()=>setDeleteTarget(null)} className="min-h-11 px-3">Abbrechen</button>{(text !== '' || editing !== null) && <p>Bitte zuerst den offenen Entwurf speichern oder verwerfen.</p>}</div>}
          {prompt && loaded && <div className="mt-3 space-y-2"><label htmlFor="note-prompt">Automatische Prompt-Optimierung (lokal, keine KI-Anfrage)</label><textarea id="note-prompt" className="w-full min-w-0 rounded-xl bg-slate-950 p-3" rows={8} value={prompt} onChange={e=>setPrompt(e.target.value)}/><button type="button" className="min-h-11 px-3" onClick={()=>{void navigator.clipboard.writeText(prompt).then(()=>setStatus('Prompt kopiert.'),()=>setError('Kopieren nicht verfügbar. Bitte manuell markieren.'));}}>Prompt kopieren</button><button type="button" className="min-h-11 px-3" onClick={()=>setPrompt('')}>Schließen</button></div>}
          <form onSubmit={save} className="mt-4 space-y-3">
            <label htmlFor="private-notes" className="block text-base text-slate-300">
              {editing ? 'Notiz bearbeiten' : 'Neue Notiz'} (maximal 10.000 Zeichen insgesamt)
            </label>
            <textarea id="private-notes" rows={10} maxLength={10000} disabled={!loaded || busy || !!conflict}
              value={text} onChange={event => { setText(event.target.value); setStatus(''); }}
              className="w-full rounded-xl border border-slate-500 bg-slate-950 p-4 text-base leading-7 text-white focus-visible:outline-2 focus-visible:outline-brand-gold" />
            <button disabled={!loaded || busy || writeLocked || !!conflict}
              className="min-h-11 rounded-xl bg-brand-gold px-5 py-3 font-semibold text-black disabled:opacity-50">
              {busy ? 'Speichern …' : 'Notiz speichern'}
            </button>
            <button type="button" disabled={busy || !!conflict} className="min-h-11 px-3" onClick={()=>{setEditing(null);setText('');setDeleteTarget(null);}}>Entwurf verwerfen</button>
            {!loaded && !error && <p role="status" className="text-slate-300">Notizen werden geladen …</p>}
            {status && <p role="status" className="text-emerald-200">{status}</p>}
            {error && <p role="alert" className="text-rose-200">{error}</p>}
            {conflict && <NotesConflictPanel conflict={conflict} busy={busy || writeLocked}
              onUseServer={acceptServer} onMerge={text => void mergeConflict(text)} />}
          </form>
        </section>
      </div>
      {routingAccess && <div hidden={activeTab !== 'routing'} id="dashboard-routing" role="tabpanel" aria-labelledby="dashboard-routing-tab">
        {activeTab === 'routing' && <SkillRoutingPanel userId={userId} />}
      </div>}
      {activeTab === 'analytics' && <div id="dashboard-analytics" role="tabpanel" aria-labelledby="dashboard-analytics-tab">{isOwner ? <AnalyticsHubPanel key={userId} userId={userId} /> : <CustomerAnalyticsHub key={userId} userId={userId} />}</div>}
      {isOwner && activeTab === 'operations' && <div id="dashboard-operations" role="tabpanel" aria-labelledby="dashboard-operations-tab">
        <OwnerAgentOperationsPanel userId={userId} />
      </div>}

    </div>
  );
}

export function PrivateDashboardPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  return (
    <AccountPageShell active="/profile/dashboard" title="Privates Dashboard"
      description="Dein persönliches Lernfeld sowie bearbeitete und gespeicherte Notizen." onNavigate={onNavigate}>
      {session => <PrivateDashboardContent key={session.user!.id} userId={session.user!.id}
        initialRoutingAccess={session.skillRoutingAvailable === true}
        isOwner={session.account?.available === true && session.account.iamRole === 'owner'} />}
    </AccountPageShell>
  );
}
