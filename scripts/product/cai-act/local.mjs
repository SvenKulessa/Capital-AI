import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';

const files=new Map(Object.entries({
  'index.html':'text/html; charset=utf-8','app.js':'text/javascript; charset=utf-8',
  'sw.js':'text/javascript; charset=utf-8','app.webmanifest':'application/manifest+json',
  '192.png':'image/png','512.png':'image/png'
}).map(([name,type])=>['/'+name,{type,data:readFileSync(new URL(name,import.meta.url))}]));
createServer((req,res)=>{
  const page=files.get(req.url==='/'?'/index.html':req.url);
  if(!page || !['HEAD','GET'].includes(req.method) || req.headers.host!=='127.0.0.1:47831') {
    res.writeHead(404);res.end();return;
  }
  res.writeHead(200,{'Content-Type':page.type,'X-Content-Type-Options':'nosniff',
    'Cache-Control':'no-cache','Cross-Origin-Resource-Policy':'same-origin',
    'Content-Security-Policy':"frame-ancestors 'none'",'Referrer-Policy':'no-referrer'});
  res.end(req.method==='HEAD'?undefined:page.data);
}).listen(47831,'127.0.0.1',()=>console.log('CAI-ACT · http://127.0.0.1:47831/ · Strg+C beendet den lokalen Server'));
