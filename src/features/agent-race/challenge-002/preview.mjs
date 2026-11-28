// #Agentrunner — isolated loopback server, never mounted on production.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
const routes=Object.freeze({'/':['index.html','text/html; charset=utf-8'],'/style.css':['style.css','text/css; charset=utf-8'],'/app.mjs':['app.mjs','text/javascript; charset=utf-8'],'/providers.mjs':['providers.mjs','text/javascript; charset=utf-8'],'/local-location-challenge.mjs':['../local-location-challenge.mjs','text/javascript; charset=utf-8']});
export function createPreviewServer(){
 return createServer(async(req,res)=>{
  const host='127.0.0.1:'+res.socket.localPort;
  res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Frame-Options','DENY');
  res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=(self)');
  res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'none'; img-src 'none'; font-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
  const deny=code=>{res.writeHead(code,{'Content-Type':'text/plain; charset=utf-8'});res.end('Request denied');};
  if(req.headers.host!==host)return deny(421);
  if(req.method!=='GET')return deny(405);
  if(!Object.hasOwn(routes,req.url))return deny(404);
  const [path,type]=routes[req.url];try{const data=await readFile(new URL(path,import.meta.url));res.writeHead(200,{'Content-Type':type});res.end(data);}catch{deny(500);}
 });
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const port=Number(process.argv[2]??8765);
 if(!Number.isInteger(port)||port<1024||port>65535)throw Error('PORT_INVALID');
 createPreviewServer().listen(port,'127.0.0.1',()=>console.log('Local preview: http://127.0.0.1:'+port));
}
