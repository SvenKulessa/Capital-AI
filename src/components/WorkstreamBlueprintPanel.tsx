import React, { useId, useState } from 'react';
import { AGENTS, SENDERS, HANDOFF_ACTIONS, MODULE_CATALOG, createWorkstreamHandoff, generateEnterpriseBlueprint, type AgentId, type SenderId, type HandoffAction, type ModuleId } from '../contracts/enterpriseBlueprint';

/** Existing chat surface: user-controlled JSON export, not a second scheduler or agent transport. */
export function WorkstreamBlueprintPanel(): React.ReactElement {
  const id=useId();
  const [sender,setSender]=useState<SenderId>('OWNER');
  const [recipient,setRecipient]=useState<AgentId>('SUNNY');
  const [action,setAction]=useState<HandoffAction>('AUDIT');
  const [kind,setKind]=useState<'PR'|'ISSUE'>('PR');
  const [number,setNumber]=useState('');
  const [head,setHead]=useState('');
  const [main,setMain]=useState('');
  const [selected,setSelected]=useState<ModuleId[]>(MODULE_CATALOG.map(x=>x.id));
  const [copy,setCopy]=useState('');
  let handoff='';
  try { handoff=JSON.stringify(createWorkstreamHandoff({sender,recipient,action,subject:{type:kind,number:Number(number)},headSha:head,mainSha:main}),null,2); } catch { /* Invalid inputs never produce an envelope. */ }
  const blueprint=JSON.stringify(generateEnterpriseBlueprint(selected),null,2);
  const field='w-full min-h-11 rounded-md border border-slate-600 bg-slate-950 px-2 text-slate-100';
  async function copyText(value:string) {
    setCopy('');
    try { await navigator.clipboard.writeText(value); setCopy('JSON kopiert – nichts gesendet.'); }
    catch { setCopy('Zwischenablage nicht verfügbar. JSON manuell markieren und kopieren.'); }
  }
  return <details className="mt-3 rounded-lg border border-violet-400/40 p-3 text-xs">
    <summary className="min-h-11 cursor-pointer py-2 font-semibold text-violet-200 focus-visible:outline focus-visible:outline-2">CAI-ACT · Workstream-Handoff und Enterprise Blueprint (Prototyp)</summary>
    <p className="mb-2 text-slate-300">Strukturierter Aufgabenentwurf. Rollen und SHA-Angaben sind nicht authentifiziert; kein automatischer Versand, keine Rechteübertragung.</p>
    <div className="grid gap-2 sm:grid-cols-2">
      <label htmlFor={id+'-sender'}>Absender<select id={id+'-sender'} className={field} value={sender} onChange={e=>setSender(e.target.value as SenderId)}>{SENDERS.map(x=><option key={x}>{x}</option>)}</select></label>
      <label htmlFor={id+'-recipient'}>Empfänger<select id={id+'-recipient'} className={field} value={recipient} onChange={e=>setRecipient(e.target.value as AgentId)}>{AGENTS.map(x=><option key={x}>{x}</option>)}</select></label>
      <label htmlFor={id+'-action'}>Auftrag<select id={id+'-action'} className={field} value={action} onChange={e=>setAction(e.target.value as HandoffAction)}>{HANDOFF_ACTIONS.map(x=><option key={x}>{x}</option>)}</select></label>
      <label htmlFor={id+'-kind'}>Ressource<select id={id+'-kind'} className={field} value={kind} onChange={e=>setKind(e.target.value as 'PR'|'ISSUE')}><option>PR</option><option>ISSUE</option></select></label>
      <label htmlFor={id+'-number'}>PR-/Issue-Nummer<input id={id+'-number'} className={field} inputMode="numeric" maxLength={10} value={number} onChange={e=>setNumber(e.target.value)}/></label>
      <label htmlFor={id+'-head'}>Source / Head SHA<input id={id+'-head'} className={field} maxLength={40} value={head} onChange={e=>setHead(e.target.value)} autoComplete="off" spellCheck={false}/></label>
      <label htmlFor={id+'-main'}>Main SHA<input id={id+'-main'} className={field} maxLength={40} value={main} onChange={e=>setMain(e.target.value)} autoComplete="off" spellCheck={false}/></label>
    </div>
    {!handoff&&<p className="mt-2 text-slate-300">Vollständige, zulässige Route und exakte SHAs erforderlich. Sunny: AUDIT, VERIFY oder PLAN; MERGE_REVIEW nur an D.</p>}
    <button type="button" disabled={!handoff} className="mt-2 min-h-11 rounded-lg border border-violet-400/50 px-3 disabled:opacity-50" onClick={()=>void copyText(handoff)}>Handoff-JSON kopieren</button>
    {handoff&&<textarea readOnly aria-label="Workstream-Handoff JSON" rows={6} className="mt-2 w-full rounded-md bg-slate-950 p-2" value={handoff}/>}
    <h5 className="mt-4 font-semibold text-violet-200">B2B Enterprise Architecture Blueprint</h5>
    <p className="text-slate-300">Git-Snapshot und Zielarchitektur, keine Live- oder Lizenzfreigabe. CAI-EIF bleibt immer enthalten.</p>
    <fieldset className="mt-2 grid gap-1 sm:grid-cols-2"><legend className="sr-only">Blueprint-Module auswählen</legend>
      {MODULE_CATALOG.map(x=><label key={x.id} className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={selected.includes(x.id)} disabled={x.id==='CAI-EIF'} onChange={e=>setSelected(prev=>e.target.checked?[...prev,x.id]:prev.filter(y=>y!==x.id))}/>{x.name}</label>)}
    </fieldset>
    <button type="button" className="mt-2 min-h-11 rounded-lg border border-violet-400/50 px-3" onClick={()=>void copyText(blueprint)}>Blueprint-JSON kopieren</button>
    <textarea readOnly aria-label="Enterprise Blueprint JSON" rows={8} className="mt-2 w-full rounded-md bg-slate-950 p-2" value={blueprint}/>
    <p role="status" aria-live="polite">{copy}</p>
  </details>;
}
