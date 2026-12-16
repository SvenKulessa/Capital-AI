// Isolated MCP Apps view: mount the same public component as /blueprints.
import React from 'react';
import { createRoot } from 'react-dom/client';
import { BlueprintPreviewSurface } from '../../src/features/pricing/BlueprintPreviewSurface.tsx';
import '../../src/features/pricing/cai-act-widget.css';

const e=React.createElement;
function Center(){
  return e(React.Fragment,null,e('header',{className:'cai-center'},e('h1',null,'ACTION INTELLIGENCE CENTER'),e('p',null,'Privater Entwurf · Actions und Blueprints')),e(BlueprintPreviewSurface,{}));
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
