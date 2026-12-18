// Private build, run from the repo root with Node 24+ and ImageMagick 7.
// No publishing, installation, signing or remote host registration.
import {mkdirSync,readFileSync,writeFileSync,mkdtempSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {buildPrivateWorkbench} from '../../../packages/eif-product/cai-act-private-workbench.mjs';
import {hostLifecycle} from '../../../packages/eif-product/cai-act-private-workbench.assets.mjs';
import {buildMedia} from './media.mjs';

const root=mkdtempSync(join(tmpdir(),'cai-act-'));
const write=(name,body)=>writeFileSync(join(root,name),body,{flag:'wx'});
const read=name=>readFileSync(new URL(name,import.meta.url),'utf8');
const json=obj=>JSON.stringify(obj,null,2)+'\n';
const digest=body=>createHash('sha256').update(body).digest('hex');
const widget=buildPrivateWorkbench();
const script=widget.html.split('<script>')[1].split('</script>')[0];
if(!script.endsWith(hostLifecycle)) throw Error('HOST_ADAPTER_CHANGED');
const app=script.slice(0,-hostLifecycle.length)+hostLifecycle.split('  if (window.parent === window) return;')[0]+'})();\n';
if(app.includes('postMessage') || app.includes('sendFollowUpMessage')) throw Error('EMBEDDED_ONLY');
const title='CAI-ACT · Action Intelligence Center';
const source=widget.html.replace('<script>'+script+'</script>','<script src="app.js"></script>')
  .replace(/script-src 'sha256-[^']+'/,"script-src 'self'")
  .replace('<main>', '<main><p id="device-info" role="status">Lokaler Modus · Folgeprompts zum Kopieren. Keine Verbindung zu ChatGPT.</p>');
mkdirSync(join(root,'Browser'));mkdirSync(join(root,'App'));
write('Browser/manifest.json',json({manifest_version:3,version:'0.3.3',name:title,
  description:'Privater Prozesspilot mit Prompt Intelligence, Learning Hub und Lernanalyse im eigenen Tab.',
  action:{default_title:'CAI-ACT öffnen'},background:{service_worker:'open.js'},icons:{128:'icon.png'}}));
write('Browser/open.js',"chrome.action.onClicked.addListener(()=>chrome.tabs.create({url:chrome.runtime.getURL('index.html')}));\n");
write('Browser/index.html',source);
write('Browser/app.js',app);
const icon=readFileSync('shared/cai-act-public-plugin/cai-act-icon.png');
const size=n=>execFileSync('magick',['png:-','-resize',n+'x'+n,'-strip','png:-'],{input:icon});
write('Browser/icon.png',size(128));
const icons=[192,512].map(n=>{
  write('App/'+n+'.png',size(n));
  return {src:n+'.png',type:'image/png',sizes:n+'x'+n};
});
write('App/app.webmanifest',json({name:title,short_name:'CAI-ACT',lang:'de',id:'./',scope:'./',
  start_url:'./index.html',display:'standalone',background_color:'#060b14',theme_color:'#0d1b32',icons}));
write('App/index.html',source.replace("img-src data:;", "img-src data: 'self'; worker-src 'self'; manifest-src 'self';")
  .replace('</head>','<link rel="manifest" href="app.webmanifest"><link rel="icon" href="192.png"><meta name="theme-color" content="#0d1b32"></head>'));
const boot=`
if(window.isSecureContext && 'serviceWorker' in navigator && location.protocol!=='file:'){
  navigator.serviceWorker.register('./sw.js').then(()=>navigator.serviceWorker.ready).then(()=>{
    document.getElementById('device-info').textContent='Offline verfügbar · Folgeprompts zum Kopieren. Keine Verbindung zu ChatGPT.';
  }).catch(()=>{document.getElementById('device-info').textContent='Offline-Start nicht verfügbar. Folgeprompts zum Kopieren.';});
}`;
write('App/app.js',app+boot);
const sw=read('sw.js');
const revision=digest(['index.html','app.js','app.webmanifest','192.png','512.png']
  .map(name=>digest(readFileSync(join(root,'App',name)))).join('')+sw);
write('App/sw.js',sw.replace('__RELEASE__',revision));
write('App/local.mjs',read('local.mjs'));
write('App/Start.cmd','@echo off\r\ncd /d "%~dp0"\r\nnode local.mjs\r\npause\r\n');
await buildMedia(root);
console.log(root);
