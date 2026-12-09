import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Layers, BookOpen, NotebookPen, Workflow, ShieldCheck, Pencil, Trash2, Sparkles } from 'lucide-react';
import { addNoteCard, changeNoteCard, decodeNoteCards, optimizeNotePrompt } from './privateNoteCards';
import { AccountPageShell } from './AccountPageShell';
import { OwnerAgentOperationsPanel } from '../../components/OwnerAgentOperationsPanel';
import { LearningFavoritesPanel } from '../learning/LearningFavorites';
import { VocabularyAchievementPanel } from '../learning/VocabularyGame';
import { readNotes, saveNotes, NotesClientError, type NotesConflict, type NotesSnapshot } from './privateNotesOcc';
import { NotesConflictPanel } from './NotesConflictPanel';
import { SkillRoutingPanel } from './SkillRoutingPanel';

const dashboardTabs = [
  { id: 'learning', label: 'Lernfeld', icon: Layers },
  { id: 'vocabulary', label: 'Vocabulary', icon: BookOpen },
  { id: 'notes', label: 'Notizen', icon: NotebookPen },
  { id: 'routing', label: 'Skill-Routing', icon: Workflow },
  { id: 'operations', label: 'Owner Operations', icon: ShieldCheck },
] as const;
type DashboardTab = (typeof dashboardTabs)[number]['id'];
const changedSessionMessage = 'Deine Anmeldung hat sich geändert. Lade die Seite erneut, bevor du Notizen bearbeitest.';

function PrivateDashboardContent({ userId, isOwner, initialRoutingAccess }: {
  userId: string;
  isOwner: boolean;
  initialRoutingAccess: boolean;
}) {
  const [tab, setTab] = useState<DashboardTab>('learning');
  const [routingAccess, setRoutingAccess] = useState(initialRoutingAccess);
  const visibleTabs = dashboardTabs.filter(item =>
    (item.id !== 'operations' || isOwner) && (item.id !== 'routing' || routingAccess));
  const activeTab = visibleTabs.some(item => item.id === tab) ? tab : 'learning';
  const [text, setText] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [prompt, setPrompt] = useState('');
  const [deleteId, setDeleteId] = useState<string | null>(null);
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
    setText(''); setEditing(null); setPrompt(''); setDeleteId(null);
    setSavedText('');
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
        setText(''); setEditing(null); setPrompt(''); setDeleteId(null);
        setSavedText('');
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
          setText(''); setEditing(null); setPrompt(''); setDeleteId(null);
          setSavedText('');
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

  async function persist(submitted: string) {
    if (!loaded || savingRef.current || revoked.current || revision === null || conflict || writeLocked) return;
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
      // A new edit made during the request must not be overwritten.
      setText(''); setEditing(null); setDeleteId(null); setPrompt('');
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

  function submitCard(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!text.trim()) return;
    try {
      const next = editing === null ? addNoteCard(savedText, crypto.randomUUID(), text) : changeNoteCard(savedText, editing, text);
      void persist(next);
    } catch { setError('Notiz konnte nicht vorbereitet werden. Das gemeinsame Limit beträgt 10.000 Zeichen inklusive Kartenformat.'); }
  }

  function removeCard(id: string) {
    if (deleteId !== id) return;
    try { void persist(changeNoteCard(savedText, id, null)); }
    catch { setError('Notiz konnte nicht zum Löschen vorbereitet werden.'); }
  }

  function revokeSession() {
    revoked.current = true;
    setRoutingAccess(false);
    setTab(current => current === 'routing' ? 'learning' : current);
    setLoaded(false);
    setRevision(null);
    setConflict(null);
    setText(''); setEditing(null); setPrompt(''); setDeleteId(null);
    setSavedText('');
    setStatus('');
    setWriteLocked(false);
    setError(changedSessionMessage);
  }

  async function mergeConflict(merged: string) {
    if (!conflict || savingRef.current || revoked.current || writeLocked) return;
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
        setText(''); setEditing(null); setDeleteId(null); setPrompt('');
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
    setText(''); setEditing(null); setDeleteId(null); setPrompt('');
    setSavedText(conflict.serverNotes);
    setRevision(conflict.serverRevision);
    setConflict(null);
    setStatus('Serverfassung übernommen.');
    setError('');
  }

  return (
    <div className="min-w-0 max-w-full space-y-5">
      <div role="tablist" aria-label="Privates Dashboard" className="hub-tab-strip"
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
            <item.icon aria-hidden="true" className="h-4 w-4 shrink-0 text-brand-gold" /> {item.label}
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
          <form onSubmit={submitCard} className="mt-4 space-y-3">
            <label htmlFor="private-notes" className="block text-base text-slate-300">
              {editing === null ? 'Neue Notiz' : 'Notiz bearbeiten'} (gemeinsam maximal 10.000 Zeichen)
            </label>
            <textarea id="private-notes" rows={10} maxLength={10000} disabled={!loaded || busy || !!conflict}
              value={text} onChange={event => { setText(event.target.value); setStatus(''); }}
              className="w-full rounded-xl border border-slate-500 bg-slate-950 p-4 text-base leading-7 text-white focus-visible:outline-2 focus-visible:outline-brand-gold" />
            <button disabled={!loaded || busy || writeLocked || !!conflict}
              className="min-h-11 rounded-xl bg-brand-gold px-5 py-3 font-semibold text-black disabled:opacity-50">
              {busy ? 'Speichern …' : editing === null ? 'Notiz erstellen' : 'Änderungen speichern'}
            </button>
            {editing !== null && <button type="button" disabled={busy || !!conflict} onClick={() => {setEditing(null);setText('');}} className="min-h-11 rounded-xl border border-slate-500 px-4">Bearbeitung abbrechen</button>}
            {!loaded && !error && <p role="status" className="text-slate-300">Notizen werden geladen …</p>}
            {status && <p role="status" className="text-emerald-200">{status}</p>}
            {error && <p role="alert" className="text-rose-200">{error}</p>}
            {conflict && <NotesConflictPanel conflict={conflict} busy={busy || writeLocked}
              onUseServer={acceptServer} onMerge={text => void mergeConflict(text)} />}
          </form>
          {loaded && <div className="mt-5 grid min-w-0 gap-4 sm:grid-cols-2">
            {decodeNoteCards(savedText).map((card,index) => <article key={card.id} className="min-w-0 overflow-hidden rounded-2xl border border-amber-400/40 bg-slate-950">
              <div aria-hidden="true" className="h-24 bg-cover bg-center" style={{backgroundImage:'linear-gradient(0deg,#020617,transparent),url(/branding/universe/hero-universe-mobile.webp)'}} />
              <div className="space-y-3 p-4">
                <h3 className="break-words font-bold text-amber-200">Notiz {index+1}</h3>
                <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-slate-100">{card.text}</p>
                <div className="flex flex-wrap gap-2">
                  <button type="button" disabled={busy || !!conflict} onClick={()=>{setEditing(card.id);setText(card.text);setDeleteId(null);setPrompt('');document.getElementById('private-notes')?.focus();}} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-500 px-3"><Pencil aria-hidden="true" className="h-4 w-4"/> Bearbeiten</button>
                  <button type="button" disabled={busy || !!conflict || writeLocked} onClick={()=>setDeleteId(card.id)} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-rose-400 px-3 text-rose-200"><Trash2 aria-hidden="true" className="h-4 w-4"/> Löschen</button>
                  <button type="button" disabled={busy || !!conflict} onClick={()=>setPrompt(optimizeNotePrompt(card.text))} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-amber-400 px-3 text-amber-200"><Sparkles aria-hidden="true" className="h-4 w-4"/> Convert to Prompt</button>
                </div>
                {deleteId === card.id && <div role="group" aria-label="Löschen bestätigen" className="flex flex-wrap gap-2"><p className="w-full text-sm">Diese Notiz dauerhaft löschen?</p><button type="button" disabled={busy || !!conflict || writeLocked} onClick={()=>removeCard(card.id)} className="min-h-11 rounded-lg bg-rose-800 px-3">Endgültig löschen</button><button type="button" disabled={busy} onClick={()=>setDeleteId(null)} className="min-h-11 rounded-lg border px-3">Abbrechen</button></div>}
              </div>
            </article>)}
            {!savedText && <p role="status">Du hast noch keine Notizen gespeichert.</p>}
          </div>}
          {loaded && prompt && <section className="mt-5 space-y-2" aria-label="Lokale Prompt-Optimierung">
            <label htmlFor="note-prompt">Optimierter Prompt (lokal, ohne KI-Provider)</label>
            <textarea id="note-prompt" rows={8} value={prompt} onChange={event=>setPrompt(event.target.value)} className="w-full min-w-0 rounded-xl border border-amber-400 bg-slate-950 p-3"/>
            <button type="button" onClick={()=>setPrompt('')} className="min-h-11 rounded-lg border px-3">Prompt schließen</button>
          </section>}
        </section>
      </div>
      {routingAccess && <div hidden={activeTab !== 'routing'} id="dashboard-routing" role="tabpanel" aria-labelledby="dashboard-routing-tab">
        {activeTab === 'routing' && <SkillRoutingPanel userId={userId} />}
      </div>}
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
