function buildPrompt(values){
 const fields=[['role','Rolle',false],['goal','Ziel',true],['context','Kontext',false],['format','Ausgabeformat',true],['limits','Grenzen',true]];
 const rows=fields.map(([id,label,required])=>({label,required,value:String(values[id]??'').trim().slice(0,2000)}));
 return {missing:rows.filter(r=>r.required&&!r.value).map(r=>r.label),draft:rows.filter(r=>r.value).map(r=>'## '+r.label+'\n'+r.value).join('\n\n')};
}
const q=id=>document.getElementById(id);
for(const b of document.querySelectorAll('[data-tab]'))b.onclick=()=>{ for(const k of document.querySelectorAll('[data-tab]'))k.setAttribute('aria-pressed',String(k===b));for(const id of ['prompt','score'])q(id).hidden=id!==b.dataset.tab; };
q('pf').onsubmit=e=>{e.preventDefault();const p=buildPrompt(Object.fromEntries(new FormData(e.target)));q('draft').textContent=p.draft;q('pd').textContent=p.missing.length?'Bitte ergänzen: '+p.missing.join(', '):'Pflichtfelder ausgefüllt. Inhalt vor dem Kopieren prüfen.';};
q('select').onclick=()=>{if(!q('draft').textContent)return;const r=document.createRange();r.selectNodeContents(q('draft'));const s=window.getSelection();s.removeAllRanges();s.addRange(r);q('draft').focus();};
for(const f of METHODOLOGY_FACTORS){const l=document.createElement('label'),i=document.createElement('input');l.textContent=f.label+' · '+Math.round(f.weight*100)+' %';Object.assign(i,{type:'number',name:f.id,min:'0',max:'100',step:'any'});l.append(i);q('factors').append(l);}
q('sample').onclick=()=>{for(const [k,v] of Object.entries(METHODOLOGY_EXAMPLE))q('sf').elements[k].value=v;q('sf').requestSubmit();};
q('sf').onsubmit=e=>{e.preventDefault();const vals=Object.fromEntries([...new FormData(e.target)].map(([k,v])=>[k,v===''?null:Number(v)]));q('contributions').replaceChildren();try{const r=calculateMethodology(vals);q('sd').textContent=(r.complete?'Demo-Wert: '+r.score.toFixed(2)+' / 100':'Kein Gesamtwert: Eingaben unvollständig')+' · '+r.availableCount+'/'+r.factors.length+' Faktoren · '+Math.round(r.weightCoverage*100)+' % Gewichtsabdeckung.';for(const f of r.factors){const li=document.createElement('li');li.textContent=f.label+': '+(f.input===null?'fehlt':f.input+' / 100'+(r.complete?' · '+f.contribution.toFixed(2)+' Punkte':''));q('contributions').append(li);}}catch{q('sd').textContent='Nur Zahlen zwischen 0 und 100 eingeben.';}};
