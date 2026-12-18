import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { vocabularyMetadataById } from '../../../shared/vocabulary-metadata.mjs';

export function useLearningFavorites(expectedUserId?: string) {
  const [ids,setIds] = useState<string[]>([]);
  const [error,setError] = useState('');
  const [pending,setPending] = useState(false);
  const [loaded,setLoaded] = useState(false);
  const [authenticated,setAuthenticated] = useState(true);
  const [userId,setUserId] = useState<string | null>(null);
  const boundUser = useRef<string | null>(null);
  const lock = useRef(false);
  const revision=useRef(0);
  useEffect(() => {
    const controller = new AbortController();
    const pinned = expectedUserId ?? boundUser.current;
    function invalidate() { setIds([]); setUserId(null); setAuthenticated(false); setLoaded(true); }
    fetch('/api/learning/favorites',{signal:controller.signal,cache:'no-store',credentials:'same-origin',
      headers:pinned?{'X-Capital-AI-Expected-User':pinned}:undefined})
      .then(async response => {
        if(controller.signal.aborted)return;
        if(response.status===401||response.status===409) {invalidate();return;}
        if(!response.ok) throw new Error();
        const body=await response.json();
        if(!Array.isArray(body.favorites)||!body.favorites.every((id:unknown)=>typeof id==='string')) throw new Error();
        const subject = typeof body.userId==='string' && body.userId ? body.userId : null;
        if(controller.signal.aborted)return;
        if(pinned && subject!==pinned) {invalidate();return;}
        if(revision.current===0) {
          boundUser.current=subject;setUserId(subject);setIds(body.favorites);setAuthenticated(true);setLoaded(true);
        }
      })
      .catch(() => { if(!controller.signal.aborted) setError('Lernbegriffe konnten nicht geladen werden. Bitte lade die Seite erneut.'); });
    return () => controller.abort();
  },[expectedUserId]);
  async function update(id:string,method:'POST'|'DELETE'):Promise<boolean> {
    if(lock.current) return false;
    if(!authenticated) {setError('Bitte Sitzung erneut bestätigen, um Begriffe im privaten Lernfeld zu speichern.');return false;}
    const pinned=expectedUserId??boundUser.current;
    lock.current=true;revision.current+=1;setPending(true);setError('');
    try {
      const response=await fetch(`/api/learning/favorites?id=${encodeURIComponent(id)}`,{method,cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(10000),
        headers:pinned?{'X-Capital-AI-Expected-User':pinned}:undefined});
      if(response.status===401||response.status===409) {setIds([]);setUserId(null);setAuthenticated(false);setError('Bitte Sitzung erneut bestätigen, um Begriffe im privaten Lernfeld zu speichern.');return false;}
      if(!response.ok) throw new Error();
      const body=await response.json();
      if(!Array.isArray(body.favorites)||!body.favorites.every((value:unknown)=>typeof value==='string')) throw new Error();
      const subject=typeof body.userId==='string'&&body.userId?body.userId:null;
      if(pinned&&subject!==pinned) {setIds([]);setUserId(null);setAuthenticated(false);setError('Sitzung geändert. Bitte Seite erneut laden.');return false;}
      boundUser.current=subject;setUserId(subject);setIds(body.favorites);setLoaded(true);return true;
    } catch {setError('Lernbegriff konnte nicht gespeichert oder entfernt werden. Bitte erneut versuchen.');return false;}
    finally {lock.current=false;setPending(false);}
  }
  return {ids,error,pending,loaded,authenticated,userId,
    add:(id:string)=>update(id,'POST'),remove:(id:string)=>update(id,'DELETE'),
    toggle:(id:string)=>update(id,ids.includes(id)?'DELETE':'POST')};
}
export function LearningFavoritesPanel() {
  const favorites=useLearningFavorites();
  const [exportStatus,setExportStatus]=useState('');
  async function exportDeck() {
    const subject=favorites.userId;
    if(!subject || !favorites.authenticated || favorites.pending) return;
    try {
      // Re-read the current, account-bound list. Never put the account ID, login
      // state or paid card data in the portable local exercise.
      const res=await fetch('/api/learning/favorites',{cache:'no-store',credentials:'same-origin',
        headers:{'X-Capital-AI-Expected-User':subject},signal:AbortSignal.timeout(10000)});
      if(!res.ok) throw Error();
      const data=await res.json();
      if(data.userId!==subject || !Array.isArray(data.favorites) ||
        !data.favorites.every((id:unknown)=>typeof id==='string')) throw Error();
      const terms=new Set<string>();
      const cards=[...new Set<string>(data.favorites)].flatMap(id=>{
        const item=vocabularyMetadataById.get(id);
        const term=item?.term?.trim(), answer=item?.description?.replace(/\s+/g,' ').trim();
        if(!term || !answer || term.length>160 || answer.length>800 || terms.has(term)) return [];
        terms.add(term);
        return [{term,answer}];
      }).slice(0,100);
      if(!cards.length) throw Error();
      const link=document.createElement('a');
      const blob=new Blob([JSON.stringify({schema:'CAI-LEARN-1',cards,events:[]})],{type:'application/json'});
      const url=URL.createObjectURL(blob);
      link.href=url;link.download='CAI-ACT-Lernfeld.json';link.click();
      setTimeout(()=>URL.revokeObjectURL(url),15000);
      setExportStatus(cards.length+' von '+data.favorites.length+' Begriffen vorbereitet. Download prüfen.');
    } catch {setExportStatus('Export nicht möglich. Sitzung und Begriffe prüfen.');}
  }
  return <section className="rounded-2xl border border-amber-400/25 bg-slate-950 p-5 md:col-span-3" aria-labelledby="learning-favorites-title">
    <h2 id="learning-favorites-title" className="text-lg font-bold text-amber-300">Mein Lernfeld</h2>
    <p className="mt-2 text-sm leading-7 text-slate-300">Hier findest du nach links gewischte und mit einem Stern markierte Wörter. Entferne einen Begriff mit dem X, sobald du ihn gelernt hast.</p>
    {favorites.authenticated && favorites.loaded && favorites.userId && favorites.ids.length>0 && <div>
      <button type="button" disabled={favorites.pending} onClick={()=>void exportDeck()}
        className="min-h-11 rounded-xl border border-cyan-300 px-3 text-cyan-200">Karten für CAI-ACT sichern</button>
      <p className="text-sm text-slate-300">Bis zu 100 öffentliche Begriffe mit Kurzdefinition als Klartextdatei. In CAI-ACT unter Learning Hub öffnen.</p>
      <p role="status">{exportStatus}</p>
    </div>}
    {favorites.error && <p role="alert" className="text-sm text-rose-300">{favorites.error}</p>}
    {!favorites.authenticated ? <a className="inline-flex min-h-11 items-center text-amber-200 underline" href="/login">Zum Speichern anmelden</a>
      : !favorites.loaded ? <p role="status">{favorites.error ? 'Lernfeld derzeit nicht verfügbar.' : 'Lernfeld wird geladen …'}</p>
      : favorites.ids.length===0 ? <p role="status" className="mt-3 text-sm text-slate-300">Dein Lernfeld ist leer. Wische im Karteikasten nach links oder markiere ein Wort mit einem Stern.</p>
      : <ul className="mt-3 space-y-2">{favorites.ids.map(id => {
        const term=vocabularyMetadataById.get(id)?.term ?? id;
        return <li key={id} className="flex items-center justify-between gap-3">
          <a className="min-w-0 break-words text-sm text-cyan-200 underline" href={`/learning?tab=glossar&term=${encodeURIComponent(id)}`}>{term}</a>
          <button type="button" disabled={favorites.pending} aria-label={`${term}: aus dem Lernfeld entfernen`} onClick={()=>void favorites.remove(id)} className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg border border-rose-400/30 text-rose-200 hover:bg-rose-400/10 focus-visible:outline-2 focus-visible:outline-amber-200 disabled:opacity-50"><X className="h-5 w-5" /></button>
        </li>;
      })}</ul>}
  </section>;
}
