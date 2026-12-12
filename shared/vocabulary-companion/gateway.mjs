import { createHash, randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { card, clean, nextLeitnerReview } from './core.mjs';
import { interpret } from './interpreter.mjs';

const path = '/api/vocabulary/v1/';
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const digest = s => createHash('sha256').update(s).digest('hex');
const failure = status => { throw Object.assign(Error('rejected'), {http:status}); };
const assets = ['/trainer.mjs','/core.mjs'];
const root = '/vocabulary/bubble';

async function page(req,res,url,env) {
  const part = url.pathname.slice(root.length);
  if (req.method !== 'GET' || !['','/embed',...assets].includes(part)) return false;
  const embed = part === '/embed';
  if (assets.includes(part)) {
    res.setHeader('Content-Type','text/javascript; charset=utf-8');
    res.end(await readFile(new URL('.'+part,import.meta.url)));
    return true;
  }
  res.setHeader('Content-Type','text/html; charset=utf-8');
  // No account controls, cookies, network requests or persisted state in the embed.
  if (embed) {
    res.removeHeader('X-Frame-Options');
    res.removeHeader('Content-Security-Policy-Report-Only');
    res.setHeader('Cross-Origin-Resource-Policy','cross-origin');
    res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; frame-ancestors https://notion.so https://*.notion.so https://*.notion.site; base-uri 'none'; form-action 'none'");
  }
  const checkout = env.VOCABULARY_CHECKOUT_URL;
  const offer = !embed && /^https:\/\/[a-z0-9-]+\.gumroad\.com\/l\/[a-zA-Z0-9_-]+$/.test(checkout)
    ? ' checkout="'+checkout+'"' : '';
  res.end('<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Vocabulary · CAPITAL-AI</title><body style="margin:0;background:#08121e"><cai-trainer '+(embed?'embed':'account')+offer+'></cai-trainer><script type="module" src="'+root+'/trainer.mjs"></script></body></html>');
  return true;
}

export function services(env, send) {
  const base = env.SUPABASE_URL || env.VITE_SUPABASE_URL;
  const key = env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY;
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(base) || !key) failure(503);
  async function post(route,body,headers) {
    const response = await send(new URL(route,base), {method:'POST',redirect:'error',
      headers:{'content-type':'application/json',...headers},body:JSON.stringify(body),signal:AbortSignal.timeout(7000)});
    if (!response.ok) failure(response.status===403 ? 403 : 503);
    return response.json();
  }
  return {
    rpc:(op,actor,arg={})=>post('/rest/v1/rpc/vocabulary_companion',{op,actor,arg},
      {apikey:key,...(key.startsWith('sb_secret_') ? {} : {Authorization:'Bearer '+key})}),
    check:(license,email)=>{
      if (!(env.VOCABULARY_BRIDGE_SECRET?.length>=40)) failure(503);
      return post('/functions/v1/vocabulary-license',{license,email},{Authorization:'Bearer '+env.VOCABULARY_BRIDGE_SECRET});
    }
  };
}

export async function execute({action, body, session, token, rpc, check, env, send, now=Date.now()}) {
  let actor = session?.emailVerified ? session.userId : null;
  if (token) {
    if (!/^Bearer vc_[a-f0-9]{64}$/.test(token)) failure(401);
    const principal = await rpc('identity',null,{digest:digest(token.slice(7))});
    if (!principal || !['device','gpt'].includes(principal.scope)) failure(401);
    if (!['list','add',...(principal.scope==='device' ? ['review','interpret'] : [])].includes(action)) failure(403);
    actor = principal.uid;
  }
  if (!uuid.test(actor)) failure(401);
  const call = (op,arg)=>rpc(op,actor,arg);
  if (['revoke','forget'].includes(action)) return {ok:(await call(action))===true};
  if (action==='activate' || await call('active')!==true) {
    const account = await call('check');
    if (!account) failure(429);
    const license = action==='activate' ? body.license : account.license;
    if (!clean(license,128)) failure(403);
    const {sale} = await check(license,account.email);
    if (!sale || (account.sale && sale!==account.sale) ||
        await call('grant',{email:account.email,sale,license})!==true) failure(403);
  }
  switch(action) {
    case 'activate': return {ok:true};
    case 'issue': {
      if (!['gpt','device'].includes(body.scope)) failure(400);
      const value = 'vc_'+randomBytes(32).toString('hex');
      if (await call('issue',{digest:digest(value),scope:body.scope})!==true) failure(403);
      return {token:value};
    }
    case 'connect':
      if (env.VOCABULARY_INTERPRETER!=='true') failure(503);
      if (!/^sk-[A-Za-z0-9_-]{20,250}$/.test(body.key)) failure(400);
      if (await call('connect',{key:body.key})!==true) failure(403);
      return {ok:true};
    case 'list': {
      if (body.after!==undefined && !uuid.test(body.after)) failure(400);
      const cards = await call('list',{after:body.after});
      if (!Array.isArray(cards)) failure(403);
      return {cards,after:cards.length===50?cards.at(-1).id:null};
    }
    case 'add': {
      let input;
      try {input=card(body);} catch {failure(400);}
      return {card:await call('add',input) || failure(409)};
    }
    case 'review': {
      if (!uuid.test(body.id) || !Number.isInteger(body.rev) || typeof body.correct!=='boolean') failure(400);
      const previous = await call('get',{id:body.id});
      if (!previous || previous.rev!==body.rev) failure(409);
      const schedule = nextLeitnerReview(previous,body.correct,now);
      return {card:await call('review',{id:body.id,rev:body.rev,...schedule}) || failure(409)};
    }
    case 'interpret': {
      if (env.VOCABULARY_INTERPRETER!=='true') failure(503);
      if (body.consent!==true || !clean(body.text,1200)) failure(400);
      const key = await call('infer');
      if (!key) failure(429);
      return interpret(body.text,key,send);
    }
    default: failure(404);
  }
}

export function createCompanion({auth,env,send=fetch}) {
  return async (req,res,url,json)=>{
    if (env.VOCABULARY_COMPANION!=='true') return false;
    if (url.pathname.startsWith(root)) return page(req,res,url,env);
    if (!url.pathname.startsWith(path)) return false;
    res.setHeader('Cache-Control','private, no-store');
    try {
      if (req.method!=='POST' || url.search || !/^application\/json(?:;|$)/i.test(req.headers['content-type'])) failure(400);
      const token=req.headers.authorization;
      if (!token && !auth.sameOrigin(req)) failure(403);
      const session=token ? null : await auth.verify(req,res);
      if (!token && !session?.emailVerified) failure(401);
      if (!token) {
        const binding=digest('vocabulary/v1/'+session.userId);
        const provided=req.headers['x-vocabulary-account'];
        if ((provided && provided!==binding) || (!provided &&
          ['add','review','interpret'].includes(url.pathname.slice(path.length)))) failure(409);
        res.setHeader('X-Vocabulary-Account',binding);
      }
      const chunks=[]; let bytes=0;
      for await (const chunk of req) {
        bytes+=chunk.length;
        if(bytes>12288) failure(413);
        chunks.push(chunk);
      }
      let body;
      try { body=JSON.parse(Buffer.concat(chunks).toString()); } catch { failure(400); }
      if (!body || typeof body!=='object' || Array.isArray(body)) failure(400);
      const result = await execute({action:url.pathname.slice(path.length),body,session,token,env,send,...services(env,send)});
      json(res,200,result);
    } catch (e) {
      json(res,e?.http || 503,{error:'vocabulary_request_failed'});
    }
    return true;
  };
}
