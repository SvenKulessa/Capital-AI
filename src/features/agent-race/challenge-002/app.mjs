// #Agentrunner — no storage, telemetry, external APIs or remote scripts.
import {createLocalLocationChallenge} from '/local-location-challenge.mjs';
import {PROVIDERS,createMockIdentityAdapters,bindLocationLifecycle} from './providers.mjs';
const el=id=>document.getElementById(id);
const consent=el('consent'),start=el('start'),stop=el('stop'),status=el('location-status'),position=el('position');
consent.checked=false;
let controller=null,epoch=0,permission=null,permissionListener=null;
const enabled=()=>Boolean(controller&&window.isSecureContext&&document.visibilityState==='visible');
function refresh(){start.disabled=!enabled()||!consent.checked||!stop.disabled;}
function clear(){epoch++;if(permission&&permissionListener)permission.removeEventListener('change',permissionListener);permission=null;permissionListener=null;controller?.stop();consent.checked=false;position.textContent='';status.textContent='Aus · keine Position';stop.disabled=true;refresh();}
if(navigator.geolocation){
 controller=createLocalLocationChallenge({geolocation:navigator.geolocation,onPosition:p=>{position.textContent=p.latitude.toFixed(2)+'°, '+p.longitude.toFixed(2)+'° · grobe Anzeige (keine genaue Ortung)';status.textContent='Aktiv · nur lokal';},onClear:()=>{position.textContent='';},onError:()=>{clear();status.textContent='Standort nicht verfügbar oder nicht erlaubt.';}});
}
consent.addEventListener('change',()=>{if(!consent.checked)clear();refresh();});
start.addEventListener('click',async()=>{
 if(!enabled()||!consent.checked||!stop.disabled)return;
 const current=++epoch;position.textContent='';stop.disabled=false;refresh();status.textContent='Browser-Freigabe ausstehend';
 try{
  controller.start({consent:true,secureContext:window.isSecureContext});
  if(navigator.permissions){const p=await navigator.permissions.query({name:'geolocation'}).catch(()=>null);
   if(p&&current===epoch){permission=p;permissionListener=()=>{if(p.state!=='granted')clear();};p.addEventListener('change',permissionListener);if(p.state==='denied')clear();}
  }
 }catch{clear();status.textContent='Standort nicht verfügbar.';}
});
stop.addEventListener('click',clear);
el('demo').addEventListener('click',()=>{clear();status.textContent='Synthetische Demo · keine Ortung';position.textContent='12.35°, 45.68° · Testdaten';stop.disabled=false;refresh();});
const adapters=createMockIdentityAdapters({random:()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('')});
const views=new Map();
for(const p of PROVIDERS){
 const card=document.createElement('article'),h=document.createElement('h3'),desc=document.createElement('p'),s=document.createElement('p'),b=document.createElement('button'),d=document.createElement('button');
 h.textContent=p.label;desc.textContent=p.protocol;s.setAttribute('role','status');s.textContent='Nicht verbunden';b.textContent='Simulieren';d.textContent='Trennen';d.disabled=true;
 b.addEventListener('click',()=>{try{const t=adapters.begin(p.id);adapters.finish(p.id,t.state);s.textContent='Simuliert · nicht angemeldet';d.disabled=false;b.disabled=true;}catch{s.textContent='Simulation abgelehnt';}});
 const reset=()=>{adapters.disconnect(p.id);s.textContent='Nicht verbunden';d.disabled=true;b.disabled=false;};
 d.addEventListener('click',reset);views.set(p.id,reset);card.append(h,desc,s,b,d);el('providers').append(card);
}
function resetAll(){adapters.clear();for(const reset of views.values())reset();}
el('reset').addEventListener('click',resetAll);
bindLocationLifecycle({document,window,stop:()=>{clear();resetAll();}});
refresh();
