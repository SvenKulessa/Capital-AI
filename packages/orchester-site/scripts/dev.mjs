// Local preview only. Never copied into the deployable Worker artifact.
import {createServer} from 'node:http';
import worker from '../worker/index.js';
const args=process.argv.slice(2),at=args.indexOf('--port');
const port=Number(process.env.PORT??(at>=0?args[at+1]:4173));
if(!Number.isSafeInteger(port)||port<1||port>65535)throw Error('INVALID_PORT');
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://localhost:'+port);
  if(url.pathname==='/__qa/mobile'){
   res.writeHead(200,{'content-type':'text/html; charset=utf-8'});
   res.end('<!doctype html><html lang="de"><head><meta name="viewport" content="width=device-width"><title>390px iframe · lokale QA</title></head><body style="margin:0;background:#111827;color:white;font:16px system-ui"><p>Lokale QA · echte 390px Iframe-Viewport · kein Produktionsnachweis</p><iframe title="Orchester 390px" src="/" style="width:390px;height:1100px;border:0;max-width:100%"></iframe></body></html>');return;
  }
  const request=new Request(url,{method:req.method,headers:req.headers,...(!['GET','HEAD'].includes(req.method)?{body:req,duplex:'half'}:{})});
  const response=await worker.fetch(request);res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));
 }catch{res.writeHead(500);res.end('PREVIEW_ERROR');}
});
server.listen(port,'0.0.0.0',()=>console.log('Local preview: http://localhost:'+port));
