// Isolated MCP Apps view: mount the same public component as /blueprints.
import React from 'react';
import { createRoot } from 'react-dom/client';
import { BlueprintPreviewSurface } from '../../src/features/pricing/BlueprintPreviewSurface.tsx';
import '../../src/features/pricing/cai-act-widget.css';

import { planStoryboard, radarPreview, audioPreview, defaultScenes, CAMERAS, TRANSITIONS } from './cai-act-cinematic.mjs';
const e=React.createElement;
const radarEvidence=typeof __CAI_RADAR_EVIDENCE__==='undefined'?null:__CAI_RADAR_EVIDENCE__;
function Center(){
  const [tab,setTab]=React.useState('blueprint');
  const [format,setFormat]=React.useState('9:16');
  const [scenes,setScenes]=React.useState(()=>defaultScenes().map(s=>({...s,durationFrames:180})));
  const [error,setError]=React.useState('');
  const change=(i,key,value)=>{setError('');setScenes(old=>old.map((s,j)=>j===i?{...s,[key]:value}:s));};
  const move=(i,delta)=>{setError('');setScenes(old=>{const j=i+delta;if(j<0||j>=old.length)return old;const next=[...old];[next[i],next[j]]=[next[j],next[i]];return next;});};
  let p;try{p=planStoryboard({format,scenes});}catch{p=null;}
  const save=()=>setError(p?'Validierter lokaler Entwurf – keine Ausführung':'Szenentitel und Einstellungen prüfen');
  return e(React.Fragment,null,
    e('header',{className:'cai-center'},e('h1',null,'ACTION INTELLIGENCE CENTER'),e('p',null,'Privater Entwurf · keine Ausführung')),
    e('nav',{'aria-label':'Produktbereiche',className:'cai-nav'},...['blueprint','cinematic','radar'].map((id,i)=>e('button',{key:id,type:'button','aria-pressed':tab===id,onClick:()=>setTab(id)},['Blueprint','Cinematic Studio','Technology Radar'][i]))),
    tab==='blueprint'?e(BlueprintPreviewSurface,{}):tab==='cinematic'?e('section',{className:'cai-center','aria-label':'Cinematic Studio'},e('h2',null,'Cinematic Studio'),e('label',null,'Format ',e('select',{value:format,onChange:v=>{setError('');setFormat(v.target.value);}},...['9:16','16:9','1:1'].map(v=>e('option',{key:v,value:v},v)))),e('button',{type:'button',disabled:scenes.length>=12,onClick:()=>{setError('');setScenes(old=>[...old,{title:'Neue Szene',camera:'medium',transition:'cut',durationFrames:120}]);}},'Szene hinzufügen'),e('ol',{className:'cai-scenes'},...scenes.map((s,i)=>e('li',{key:i},e('label',null,'Szene '+(i+1),e('input',{value:s.title,maxLength:200,onChange:v=>change(i,'title',v.target.value)})),e('label',null,'Dauer in Frames (24 = 1 s)',e('input',{type:'number',min:24,max:2880,step:1,value:s.durationFrames,onChange:v=>change(i,'durationFrames',Number(v.target.value))})),e('button',{type:'button',disabled:i===0,onClick:()=>move(i,-1),'aria-label':'Szene '+(i+1)+' nach oben'},'Nach oben'),e('button',{type:'button',disabled:i===scenes.length-1,onClick:()=>move(i,1),'aria-label':'Szene '+(i+1)+' nach unten'},'Nach unten'),e('button',{type:'button',disabled:scenes.length===1,onClick:()=>{setError('');setScenes(old=>old.filter((_,j)=>j!==i));},'aria-label':'Szene '+(i+1)+' entfernen'},'Entfernen'),e('label',null,'Kamera',e('select',{value:s.camera,onChange:v=>change(i,'camera',v.target.value)},...CAMERAS.map(v=>e('option',{key:v,value:v},v)))),i<scenes.length-1?e('label',null,'Übergang',e('select',{value:s.transition,onChange:v=>change(i,'transition',v.target.value)},...TRANSITIONS.map(v=>e('option',{key:v,value:v},v)))):null,e('p',null,p?(p.tracks[0].layers[i].range.durationFrames/24).toFixed(2)+' s':'Ungültig')))),e('button',{type:'button',onClick:save},'Entwurf prüfen'),e('p',{role:'status'},error|| (p?'MediaProjectV2 · '+p.durationFrames+' Frames · Offline · Audio HOLD':'Ungültiger Entwurf')),e('h3',null,'Audio-Kandidaten (nicht installiert)'),e('ul',null,...audioPreview().map(c=>e('li',{key:c.id},c.id+' · '+c.task+' · HOLD')))):e('section',{className:'cai-center','aria-label':'Technology Radar'},e('h2',null,'Technology Radar'),radarEvidence?e('p',null,'Quelle '+radarEvidence.sourceSha+' · '+radarEvidence.observedAt):null,...radarPreview().map(r=>e('article',{key:r.engine},e('h3',null,r.engine),e('p',null,r.topics.join(' · ')),e('p',null,radarEvidence?'Metadaten · keine Installation oder Aktivierung':'NOT_SCANNED · keine Installation oder Aktivierung'),...(radarEvidence?.candidates||[]).filter(c=>c.engines.includes(r.engine)).map(c=>e('p',{key:c.repository},c.repository+' · '+c.state))))));
}

const root = document.getElementById('root');
createRoot(root).render(React.createElement(Center, {}));

// The UI is entirely local and has no tool calls, user data or network requests.
// Only lifecycle and height are communicated to the enclosing MCP Apps host.
if (window.parent !== window) {
  const parent = window.parent;
  const initId = 'cai-act-init';
  const version = '2026-01-26';
  let initialized = false;
  let lastHeight = 0;
  let observer;
  const send = (method, params) => parent.postMessage({jsonrpc:'2.0',method,params}, '*');
  const onMessage = event => {
    const message = event.data;
    if (event.source !== parent || !message || message.jsonrpc !== '2.0' ||
        message.id !== initId || initialized || message.error ||
        message.result?.protocolVersion !== version) return;
    initialized = true;
    window.removeEventListener('message', onMessage);
    send('ui/notifications/initialized', {});
    const report = () => {
      const height = Math.ceil(root.getBoundingClientRect().height + 24);
      if (height > 0 && height !== lastHeight) {
        lastHeight = height;
        send('ui/notifications/size-changed', {height});
      }
    };
    if (typeof ResizeObserver === 'function') {
      observer = new ResizeObserver(report);
      observer.observe(root);
    }
    report();
  };
  window.addEventListener('message', onMessage);
  window.addEventListener('pagehide', () => {
    window.removeEventListener('message', onMessage);
    observer?.disconnect();
  }, {once:true});
  parent.postMessage({jsonrpc:'2.0',id:initId,method:'ui/initialize',
    params:{appInfo:{name:'cai-act-blueprint',version:'0.1.0'},appCapabilities:{},protocolVersion:version}}, '*');
}
