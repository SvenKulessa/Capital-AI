// Restricted YAML receipt profile; no general YAML semantics.
const MAX=262144,DEPTH=16;
function bad(){throw Error('RECEIPT_SYNTAX');}
export function strictJson(raw){
 if(typeof raw!=='string'||Buffer.byteLength(raw)>MAX)throw Error('RECEIPT_SIZE');
 let i=0,n=0;const ws=()=>{while(/[\x20\t\r\n]/.test(raw[i]||''))i++;};
 function value(d){
  if(d>DEPTH||++n>20000)bad();ws();const c=raw[i];
  if(c==='"'){const m=/^"(?:[^"\\\x00-\x1f]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*"/.exec(raw.slice(i));if(!m)bad();i+=m[0].length;const s=JSON.parse(m[0]);if(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/u.test(s))bad();return s;}
  if(c==='{'||c==='['){
   i++;ws();const obj=c==='{',end=obj?'}':']',out=obj?{}:[],keys=new Set();
   if(raw[i]===end){i++;return out;}
   while(true){ws();if(obj){if(raw[i]!=='"')bad();const k=value(d+1);if(keys.has(k)||['__proto__','constructor','prototype'].includes(k))bad();keys.add(k);ws();if(raw[i++]!==':')bad();out[k]=value(d+1);}else out.push(value(d+1));
    ws();const next=raw[i++];if(next===end)return out;if(next!==',')bad();}
  }
  const m=/^(?:true|false|null|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?)/.exec(raw.slice(i));if(!m)bad();i+=m[0].length;const v=JSON.parse(m[0]);if(typeof v==='number'&&(!/^(?:0|-?[1-9]\d*)$/.test(m[0])||!Number.isSafeInteger(v)))bad();return v;
 }
 const v=value(0);ws();if(i!==raw.length)bad();return v;
}
export function normalizeYamlReceipt(raw){
 if(typeof raw!=='string'||Buffer.byteLength(raw)>MAX)throw Error('RECEIPT_SIZE');
 if(raw.trimStart().startsWith('{')||raw.trimStart().startsWith('['))return strictJson(raw);
 if(/[\t\r\u0000]/.test(raw))bad();
 const lines=raw.split('\n').filter(x=>x.trim()!==''&&!/^ *#/.test(x));if(lines.length>10000)bad();let i=0;
 function scalar(s){
  if(s.startsWith('"')||s.startsWith('[')||s.startsWith('{')||/^(?:null|true|false|-?\d+)$/.test(s))return strictJson(s);
  if(!/^[A-Za-z_][A-Za-z0-9_@./:-]*$/.test(s)||/^(?:yes|no|on|off|true|false|null)$/i.test(s))bad();return s;
 }
 function block(indent,depth){
  if(depth>DEPTH)bad();const out={},keys=new Set();
  while(i<lines.length){const line=lines[i],spaces=/^ */.exec(line)[0].length;if(spaces<indent)break;if(spaces!==indent)bad();
   const match=/^([A-Za-z_][A-Za-z0-9_]*):(?: (.+))?$/.exec(line.slice(indent));if(!match)bad();const [,key,s]=match;
   if(keys.has(key)||['__proto__','constructor','prototype'].includes(key))bad();keys.add(key);i++;
   if(s!==undefined)out[key]=scalar(s);else{if(i===lines.length||!lines[i].startsWith(' '.repeat(indent+2)))bad();out[key]=block(indent+2,depth+1);}
  }return out;
 }
 if(!lines.length)bad();const result=block(0,0);if(i!==lines.length)bad();return result;
}
