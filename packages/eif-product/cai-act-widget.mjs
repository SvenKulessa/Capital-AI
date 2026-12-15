// Isolated MCP Apps view: mount the same public component as /blueprints.
import React from 'react';
import { createRoot } from 'react-dom/client';
import { BlueprintPreviewSurface } from '../../src/features/pricing/BlueprintPreviewSurface.tsx';
import '../../src/features/pricing/cai-act-widget.css';

import { planStoryboard, radarPreview, audioPreview } from './cai-act-cinematic.mjs';
const e=React.createElement;
function Center(){
  const [tab,setTab]=React.useState('blueprint');
  const [format,setFormat]=React.useState('9:16');
  const [seconds,setSeconds]=React.useState(30);
  const p=planStoryboard({format,seconds});
  return e(React.Fragment,null,
    e('header',{className:'cai-center'},e('h1',null,'ACTION INTELLIGENCE CENTER'),e('p',null,'Privater Entwurf · keine Ausführung')),
    e('nav',{'aria-label':'Produktbereiche',className:'cai-nav'},...['blueprint','cinematic','radar'].map((id,i)=>e('button',{key:id,type:'button','aria-pressed':tab===id,onClick:()=>setTab(id)},['Blueprint','Cinematic Studio','Technology Radar'][i]))),
    tab==='blueprint'?e(BlueprintPreviewSurface,{}):tab==='cinematic'?e('section',{className:'cai-center','aria-label':'Cinematic Studio'},e('h2',null,'Cinematic Studio'),e('label',null,'Format ',e('select',{value:format,onChange:v=>setFormat(v.target.value)},...['9:16','16:9','1:1'].map(v=>e('option',{key:v,value:v},v)))),e('label',null,'Dauer ',e('select',{value:seconds,onChange:v=>setSeconds(Number(v.target.value))},...[15,30,60,120].map(v=>e('option',{key:v,value:v},v+' s')))),e('ol',{className:'cai-scenes'},...p.tracks[0].layers.map(l=>e('li',{key:l.id},l.title+' · '+l.range.durationFrames/24+' s'))),e('p',{role:'status'},'MediaProjectV2 · '+p.durationFrames+' Frames · Offline · Audio HOLD'),e('h3',null,'Audio-Kandidaten (nicht installiert)'),e('ul',null,...audioPreview().map(c=>e('li',{key:c.id},c.id+' · '+c.task+' · HOLD')))):e('section',{className:'cai-center','aria-label':'Technology Radar'},e('h2',null,'Technology Radar'),...radarPreview().map(r=>e('article',{key:r.engine},e('h3',null,r.engine),e('p',null,r.topics.join(' · ')),e('p',null,'NOT_SCANNED · keine Installation oder Aktivierung')))));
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
