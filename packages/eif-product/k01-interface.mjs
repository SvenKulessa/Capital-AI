// K01/0.1 wire contract only. This function also runs inside the offline widget.
// An accepted shape does not authenticate evidence or endorse a decision.
export function reviewK01(x) {
 const keys=(...names)=>Object.keys(x).length===names.length && names.every(k=>Object.hasOwn(x,k));
 if(!x || x.mode!=='DEMO' || typeof x.evidenceId!=='string' || !/^sha256:[0-9a-f]{64}$/.test(x.evidenceId))return null;
 const common=['mode','gate','evidenceId'];
 if(x.status===422 && keys(...common,'type','title','status','detail') && x.gate==='BLOCKED' &&
    x.type==='urn:capital-ai:problem:k01:input' && x.title==='Ungültige K01-Eingabe' &&
    x.detail==='Die Eingabe verletzt den K01-Vertrag.')return {status:422,gate:x.gate};
 if(x.version!=='K01/0.1')return null;
 common.push('version');
 const result={status:200,gate:x.gate};
 if(keys(...common,'reason') && ((x.gate==='BLOCKED' && x.reason==='IDENTITY_UNRESOLVED') ||
    (x.gate==='NOT_APPLICABLE' && x.reason==='OUTSIDE_SCOPE')))return result;
 const factors=['provenance','contract','time','identity','unit','duplicates','sources','status'];
 if(x.gate==='PASS' && keys(...common,'score','flags','failed') && Number.isInteger(x.score) &&
    x.score>=0 && x.score<=100 && Array.isArray(x.flags) && x.flags.length<=1 &&
    x.flags.every(f=>f==='WARN') && Array.isArray(x.failed) && x.failed.every(f=>factors.includes(f)))
   return {...result,score:x.score,warn:x.flags.length>0,failed:x.failed.length};
 return null;
}

const limit=16384;
async function readInput(body) {
  const reader=body?.getReader();
  if(!reader)return {error:400};
  try {
    const decoder=new TextDecoder('utf-8',{fatal:true});
    let size=0, text='';
    for(;;){
      const {done,value}=await reader.read();
      if(done)break;
      size+=value.byteLength;
      if(size>limit){
        void reader.cancel().catch(()=>{});
        return {error:413};
      }
      text+=decoder.decode(value,{stream:true});
    }
    const input=JSON.parse(text+decoder.decode());
    const todo=[[input,0]];
    while(todo.length){
      const [v,depth]=todo.pop();
      if(depth>12 || (typeof v==='number' && !Number.isFinite(v)))return {error:400};
      if(v && typeof v==='object')for(const child of Object.values(v))todo.push([child,depth+1]);
    }
    return {input};
  } finally { reader.releaseLock(); }
}

// Fetch-style adapter for an already authorised private caller. No listener,
// upstream address, credentials or evaluation implementation are provided.
// The private evaluator owns input validation and generates the 422 evidence.
export async function handleK01(request,evaluate) {
  const reply=(status,text,extra={})=>new Response(text,{status,headers:{
    'Content-Type':status===200?'application/json':'application/problem+json',
    'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...extra
  }});
  const problem=(status,title,headers)=>reply(status,JSON.stringify({type:'about:blank',status,title}),headers);
  const url=new URL(request.url);
  if(url.pathname!=='/k01/evaluate' || url.search)return problem(404,'Unknown route');
  if(request.method!=='POST')return problem(405,'Method not allowed',{Allow:'POST'});
  if(!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(request.headers.get('content-type')||'') ||
    request.headers.has('content-encoding'))return problem(415,'Expected UTF-8 JSON');
  if(Number(request.headers.get('content-length'))>limit)return problem(413,'Input too large');
  if(typeof evaluate!=='function')return problem(503,'Evaluation unavailable');
  const parsed=await readInput(request.body).catch(()=>({error:400}));
  if(parsed.error)return problem(parsed.error,parsed.error===413?'Input too large':'Invalid JSON structure');
  try {
    const text=JSON.stringify(await evaluate(parsed.input));
    if(new TextEncoder().encode(text).length>limit)throw Error();
    const result=reviewK01(JSON.parse(text));
    if(!result || (result.status===200 && parsed.input?.mode!=='DEMO'))throw Error();
    return reply(result.status,text);
  } catch {
    return problem(502,'Invalid or unavailable evaluator response');
  }
}
