// Fixed widget assets; packaged as a module to respect the existing Docker allowlist.
export const template="<!doctype html><html lang=\"de\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"><meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; script-src 'sha256-__HASH__'; style-src 'sha256-__STYLE_HASH__'; img-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'\"><title>CAI-ACT · Privater Funktionsentwurf</title><style>\n*{box-sizing:border-box}body{margin:0;background:#060b14;color:#f5f6fb;font:16px/1.5 system-ui}main{max-width:760px;margin:auto;padding:20px}header{display:flex;gap:14px;align-items:center;margin-bottom:18px}header img{width:28px;height:28px;flex:none;border-radius:5px}h1{font-size:clamp(1.25rem,5vw,2rem);line-height:1.15;margin:.15rem 0}h2{font-size:1.3rem}small,.hint{color:#c5cfdf}button{background:#e8c66f;color:#151100;font:inherit;font-weight:650;border:0;border-radius:10px;padding:10px 14px;min-height:44px;cursor:pointer}button:focus-visible,textarea:focus-visible,input:focus-visible{outline:2px solid #65d8ff;outline-offset:3px}input,textarea{width:100%;border:1px solid #738097;border-radius:8px;color:#fff;background:#151d2a;font:inherit;padding:8px}textarea{resize:vertical;min-height:68px}label{display:block;margin:10px 0}.card{background:#101827;border:1px solid #3e4d63;border-radius:14px;padding:16px;margin:12px 0}nav{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px}nav button[aria-pressed=false]{background:#263449;color:#fff}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#070e19;padding:10px;border-radius:8px;min-height:55px}.factors{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:5px 12px}.gold{color:#f3cd69}.tools{display:flex;gap:8px;flex-wrap:wrap}[hidden]{display:none}select{display:block;width:100%;font:inherit;color:#fff;background:#151d2a;padding:8px;border:1px solid #738097;border-radius:8px}dt{font-weight:650}dd{margin:0 0 8px;overflow-wrap:anywhere}select:focus-visible{outline:2px solid #65d8ff;outline-offset:3px}\n/* Universe 7: local CSS nebula, no remote assets. */\nbody{background:#060b14;isolation:isolate}body::before{content:\"\";position:absolute;inset:0;z-index:-1;pointer-events:none;opacity:.4;background:radial-gradient(ellipse at 0% 12%,#B794F4,transparent 45%),radial-gradient(ellipse at 100% 35%,#67E8F9,transparent 45%),radial-gradient(ellipse at 0% 70%,#60A5FA,transparent 48%),radial-gradient(ellipse at 100% 95%,#F9A8D4,transparent 45%)}main{padding:12px;min-width:0}header{gap:10px;margin-bottom:12px}header img{width:28px;height:28px}h1{font-size:clamp(1.05rem,4vw,1.5rem)}h2{font-size:1.15rem;margin:0 0 8px}nav{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}nav button{min-width:0;overflow-wrap:anywhere;font-size:.875rem;padding:8px}button{background:#9be7b9;color:#092719;border-radius:4px}nav button[aria-pressed=true]{border:2px solid #9be7b9;background:#123629;color:#e5fff0}nav button[aria-pressed=false]{border:2px solid #52647a;background:#172335}input[type=checkbox]{width:auto}input,textarea,select,pre,.card{border-radius:4px;min-width:0}.card{padding:12px;margin:8px 0;background:#101827}.trust{color:#9be7b9;font-size:.75rem;font-weight:650}summary{min-height:44px;padding:10px 0;cursor:pointer}summary:focus-visible{outline:2px solid #65d8ff;outline-offset:3px}.factors{grid-template-columns:repeat(auto-fit,minmax(min(100%,170px),1fr))}@media(prefers-reduced-motion:reduce){*,*::before,*::after{animation:none;transition:none;scroll-behavior:auto}}\nbody{position:relative;background:#081229}main{padding:10px}header{border-top:3px solid transparent;border-image:linear-gradient(90deg,#67E8F9,#B794F4,#F9BF21,#F9A8D4,#F87171,#60A5FA,#4ADE80) 1;padding-top:8px}h1{color:#67E8F9}.card{background:rgba(8,18,41,.70);border-color:#B794F4}nav button[aria-pressed=false]{background:#172335;border-color:#B794F4}nav button[aria-pressed=true]{border-color:#67E8F9;background:#123629}.trust{color:#4ADE80}fieldset{min-width:0;margin:0;padding:8px;border:1px solid #67E8F9}#skill-options{display:grid;gap:4px}.skill-row{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:4px;border:1px solid #52647a;padding:4px 6px;background:#101827}.skill-row label{display:flex;align-items:center;gap:6px;min-height:44px;margin:0;overflow-wrap:anywhere;font-size:.875rem}.skill-row button{font-size:.75rem;padding:6px}.skill-description{grid-column:1/-1;margin:0;padding:4px 6px;color:#e1e9fa;font-size:.875rem;overflow-wrap:anywhere}.skill-row input{flex-shrink:0}.skill-row:focus-within{border-color:#67E8F9}@media(forced-colors:active){body::before{display:none}.card,.skill-row,fieldset{border:1px solid CanvasText}}nav button{display:flex;align-items:center;gap:6px;min-height:44px;text-align:left}nav svg{flex-shrink:0}#display-controls{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0}#display-controls button,#compact-toggle{min-width:44px;min-height:44px;font-size:.875rem}#display-controls button[hidden]{display:none}#display-status{font-size:.875rem;margin:4px 0}#display-controls button[aria-pressed=true]{background:#123629;color:#e5fff0;border:2px solid #67E8F9}main[data-compact=true] .card{display:none}main[data-compact=true] nav{display:grid}main[data-mode=pip] header img{width:24px;height:24px}main[data-mode=pip] header h1{font-size:1rem}main[data-mode=pip]{padding:6px}#compact-toggle{margin:4px 0}nav button span{min-width:0;overflow-wrap:anywhere}#analytics-list{list-style:none;padding:0;display:grid;gap:8px}#analytics-list li{border:1px solid #52647a;padding:8px;overflow-wrap:anywhere}#analytics-list strong{display:block}#analytics-asset{min-height:44px}.intelligence-switch{display:flex;align-items:center;gap:8px;min-height:44px}.adaptive-options{display:grid;gap:8px}.adaptive-options button{text-align:left;overflow-wrap:anywhere;min-height:44px}.adaptive-options button[aria-pressed=true]{outline:2px solid #67E8F9}#adaptive-panel input,#adaptive-panel textarea{min-height:44px}</style></head>\n<body><main><header><img src=\"data:image/png;base64,__ICON__\" alt=\"CAI-ACT\"><div><small>PRIVATER WORKBENCH · UNIVERSE 7 · V__VERSION__</small><h1>ACTION INTELLIGENCE CENTER</h1><span class=\"trust\">LOKALE PLANUNG · KEINE AUSFÜHRUNG</span></div></header>\n<div id=\"display-controls\" role=\"group\" aria-label=\"Host-Ansicht\"><button type=\"button\" data-display=\"inline\" hidden>Im Chat</button><button type=\"button\" data-display=\"pip\" hidden>Bild im Bild</button><button type=\"button\" data-display=\"fullscreen\" hidden>Vollbild</button></div><p id=\"display-status\" role=\"status\">Inline-Ansicht. Host-Unterstützung nicht bestätigt.</p><button id=\"compact-toggle\" type=\"button\" aria-expanded=\"true\" aria-controls=\"prompt blueprint actions score analytics\">Workbench einklappen</button><nav aria-label=\"Funktionen\"><button type=\"button\" data-tab=\"prompt\" aria-pressed=\"true\"><svg aria-hidden=\"true\" focusable=\"false\" width=\"22\" height=\"22\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"#67E8F9\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><rect x=\"5\" y=\"5\" width=\"14\" height=\"14\" rx=\"3\"/><path d=\"M9 9h6v6H9zM2 9h3M19 9h3M2 15h3M19 15h3\"/></svg><span>Prompt Intelligence</span></button><button type=\"button\" data-tab=\"blueprint\" aria-pressed=\"false\"><svg aria-hidden=\"true\" focusable=\"false\" width=\"22\" height=\"22\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"#B794F4\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><rect x=\"9\" y=\"2\" width=\"6\" height=\"6\"/><rect x=\"2\" y=\"16\" width=\"6\" height=\"6\"/><rect x=\"16\" y=\"16\" width=\"6\" height=\"6\"/><path d=\"M12 8v4M5 16v-4h14v4\"/></svg><span>Enterprise Blueprint</span></button><button type=\"button\" data-tab=\"actions\" aria-pressed=\"false\"><svg aria-hidden=\"true\" focusable=\"false\" width=\"22\" height=\"22\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"#F9BF21\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><circle cx=\"5\" cy=\"5\" r=\"3\"/><circle cx=\"19\" cy=\"19\" r=\"3\"/><path d=\"M8 5h11v7M16 9l3 3 3-3M5 8v11h8\"/></svg><span>Action Intelligence</span></button><button type=\"button\" data-tab=\"analytics\" aria-pressed=\"false\"><svg aria-hidden=\"true\" focusable=\"false\" width=\"22\" height=\"22\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"#B794F4\" stroke-width=\"2\"><path d=\"M3 20h18M5 17V9M12 17V4M19 17v-6\"/></svg><span>Analytics HUB</span></button></nav>\n<section id=\"prompt\" class=\"card\"><h2>Prompt Intelligence</h2><p class=\"hint\">Aus deinen Angaben entsteht ein kopierbarer Prompt. Die Prüfung kontrolliert, ob die relevanten Felder ausgefüllt sind. Keine KI-Ausführung, keine Speicherung.</p><label class=\"intelligence-switch\"><input type=\"checkbox\" id=\"intelligence-active\"> Adaptive Prompt Intelligence aktivieren</label><p class=\"hint\">Nur diese Workbench-Sitzung. Folgeprompts werden zur Übernahme in den Chat vorbereitet; keine automatische Ausführung.</p><form id=\"pf\"><fieldset><legend><svg aria-hidden=\"true\" focusable=\"false\" width=\"22\" height=\"22\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"#60A5FA\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"m3 7 9-5 9 5-9 5zM3 12l9 5 9-5M3 17l9 5 9-5\"/></svg> Master Skills · lokale Planung</legend><label>Arbeitsprofil <select id=\"skill-mode\" name=\"skillMode\"><option value=\"standard\">Standard – direkter Entwurf</option><option value=\"self\">Self-Optimizing – Nachweis und Reflexion</option><option value=\"enterprise\">Enterprise – Scope, Risiken und Abnahme</option><option value=\"adaptive\">Adaptive – Kontext und Skill-Routing</option><option value=\"review\">Evidence Review – Nachweise und Risiken</option></select></label><label>Primärskill <select id=\"skill-primary\" name=\"skillPrimary\"><option value=\"\">Automatisch / offen</option></select></label><p>Skills auswählen. Favoriten bleiben lokal.</p><label>Skills suchen <input id=\"skill-search\" type=\"search\"></label><div id=\"skill-options\"></div><p id=\"skill-primary-description\" class=\"skill-description\" hidden></p><p id=\"skill-status\" role=\"status\"></p><button type=\"button\" id=\"skill-recommend\">Skills empfehlen</button><label>Reflection-Nachweis <textarea id=\"skill-evidence\" maxlength=\"1000\"></textarea></label><button type=\"button\" id=\"skill-reflect\">Prompt vergleichen</button><pre id=\"skill-diff\" role=\"status\"></pre><button type=\"button\" id=\"skill-reuse\">Nachweis in Folgeentwurf übernehmen</button></fieldset><label>Rolle <input name=\"role\" maxlength=\"2000\"></label><label>Ziel <textarea name=\"goal\" maxlength=\"2000\"></textarea></label><label>Kontext <textarea name=\"context\" maxlength=\"2000\"></textarea></label><label>Ausgabeformat <input name=\"format\" maxlength=\"2000\"></label><label>Grenzen <textarea name=\"limits\" maxlength=\"2000\"></textarea></label><div class=\"tools\"><button>Entwurf erstellen</button><button type=\"button\" id=\"select\">Entwurf markieren</button></div></form><p id=\"pd\" role=\"status\"></p><pre id=\"draft\" tabindex=\"0\"></pre><section id=\"adaptive-panel\" hidden aria-labelledby=\"adaptive-heading\"><h3 id=\"adaptive-heading\">Intelligente Folgeprompts</h3><label>Letzter Chat-Checkpoint (freiwillig)<textarea id=\"adaptive-context\" maxlength=\"1000\"></textarea></label><label>Vergleichbare abgeschlossene Dauer in Minuten (optional, eigener Nachweis)<input id=\"adaptive-minutes\" type=\"number\" min=\"1\" max=\"10080\" step=\"1\"></label><label>Nachweisreferenz zur Dauer<input id=\"adaptive-proof\" maxlength=\"200\"></label><p id=\"adaptive-estimate\" role=\"status\"></p><div id=\"adaptive-options\" class=\"adaptive-options\"></div><p id=\"adaptive-status\" role=\"status\"></p><pre id=\"adaptive-output\" tabindex=\"0\"></pre><button type=\"button\" id=\"adaptive-select\">Folgeprompt markieren</button><button type=\"button\" id=\"adaptive-reset\">Sitzungskontext zurücksetzen</button></section></section>\n<section id=\"blueprint\" class=\"card\" hidden>\n<h2>Enterprise Blueprint</h2>\n<p class=\"hint\">Aus Ziel und Geltungsbereich entsteht ein Architekturentwurf auf Basis des vorhandenen Capital-AI-Modulkatalogs. Quellenreferenzen stammen aus einem festen Snapshot; sie belegen keinen Produktivstatus.</p>\n<form id=\"bpform\">\n<label>Geltungsbereich <textarea name=\"scope\" maxlength=\"1000\"></textarea></label>\n<label>Erforderlicher Nachweis (z. B. Test-ID oder Commit-SHA) <input name=\"proof\" maxlength=\"300\"></label>\n<label>Abnahmekriterium <textarea name=\"acceptance\" maxlength=\"1000\"></textarea></label>\n<label>Rückweg <textarea name=\"rollback\" maxlength=\"1000\"></textarea></label>\n<label>Architekturprofil <select name=\"profile\"><option value=\"core\">Governance und CAI-ACT</option><option value=\"development\">Development und Growth</option><option value=\"learning\">Learning und News</option></select></label>\n<button>Blueprint entwerfen</button></form>\n<p id=\"bpstatus\" role=\"status\"></p><pre id=\"bpresult\" tabindex=\"0\"></pre></section>\n<section id=\"actions\" class=\"card\" hidden><h2>Action Intelligence</h2>\n<p class=\"hint\">Plant den nächsten Schritt. Ein angegebener Nachweis ist noch kein verifizierter Nachweis. Es wird nichts ausgeführt, gemergt oder deployed.</p>\n<button type=\"button\" id=\"plan\">Aktionsplan erstellen</button>\n<p id=\"planstatus\" role=\"status\"></p><pre id=\"planresult\" tabindex=\"0\"></pre></section>\n\n<section id=\"score\" class=\"card\" hidden><details><summary><svg aria-hidden=\"true\" focusable=\"false\" width=\"22\" height=\"22\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"#4ADE80\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M3 20h18M5 17v-6M12 17V4M19 17V8\"/></svg> Enterprise Scorer · Simulation</summary><h2>Enterprise Scorer <small>· Simulation</small></h2><p class=\"hint\">Originale Capital-AI-Demo-Methodik, synthetische Eingaben. Keine Live-Kurse, kein Ranking und keine Anlageempfehlung. Leere Faktoren bleiben fehlend.</p><form id=\"sf\"><div id=\"factors\" class=\"factors\"></div><div class=\"tools\"><button>Berechnen</button><button id=\"sample\" type=\"button\">Beispiel laden</button></div></form><p id=\"sd\" class=\"gold\" role=\"status\"></p><details><summary>Faktorbeiträge und Datenabdeckung</summary><ul id=\"contributions\"></ul></details></details></section>\n<section id=\"analytics\" class=\"card\" hidden><h2>Analytics HUB · Werkzeugkatalog</h2><p class=\"hint\">Quellstand des Analysevertrags. Kein Live-Datenzugriff, keine Kundenfreigabe und keine Ausführung. Auch kanonische Einträge sind keine MCP-Freigabe.</p><label>Asset-Klasse <select id=\"analytics-asset\"><option value=\"\">Alle</option><option value=\"crypto\">Krypto</option><option value=\"stock\">Aktien</option><option value=\"forex\">Forex</option><option value=\"index\">Indizes</option><option value=\"commodity\">Rohstoffe</option><option value=\"bond\">Anleihen</option><option value=\"portfolio\">Portfolio</option><option value=\"multi-asset\">Multi-Asset</option></select></label><p id=\"analytics-count\" role=\"status\"></p><ul id=\"analytics-list\"></ul><p class=\"hint\">MCP-Zugriff: nicht freigegeben · Tool-Katalog manuell aktualisieren.</p></section></main><script>__JS__</script></body></html>";
export const clientSource="function buildPrompt(values){\n const fields=[['role','Rolle',false],['goal','Ziel',true],['context','Kontext',false],['format','Ausgabeformat',true],['limits','Grenzen',true]];\n const rows=fields.map(([id,label,required])=>({label,required,value:String(values[id]??'').trim().slice(0,2000)}));\n return {missing:rows.filter(r=>r.required&&!r.value).map(r=>r.label),draft:rows.filter(r=>r.value).map(r=>'## '+r.label+'\\n'+r.value).join('\\n\\n')};\n}\nconst q=id=>document.getElementById(id);\nfor(const b of document.querySelectorAll('[data-tab]'))b.onclick=()=>{ for(const k of document.querySelectorAll('[data-tab]'))k.setAttribute('aria-pressed',String(k===b));for(const id of ['prompt','blueprint','actions','score','analytics'])q(id).hidden=id==='score'?b.dataset.tab!=='actions':id!==b.dataset.tab; };\n\nconst selectedSkills=new Set(),favorites=new Set();let previousDraft='',reflectionEvidence='';\nconst profiles={standard:'Direkter Entwurf; Ergebnis und Grenzen prüfen.',self:'READBACK → EXECUTE → VERIFY → REFLECT → OPTIMIZE → RESUME; nur belegte Ergebnisse übernehmen.',enterprise:'Scope, Autorisierung, Risiken, Abnahme und Rückweg explizit prüfen.',adaptive:'Kontext, Ziel und passende Skills adaptiv korrelieren; nur belegte Ergebnisse fortsetzen.',review:'Evidence Review: Nachweise, Risiken und offene Prüfpunkte vor Änderungen priorisieren.'};\nfunction composeSkillPrompt(base,mode,primary,ids,evidence){const chosen=masterCatalog.filter(x=>activeDomains.includes(x.domain)&&ids.includes(x.id));const first=masterCatalog.find(x=>activeDomains.includes(x.domain)&&x.id===primary);return base+'\\n\\n## Arbeitsprofil\\n'+(Object.hasOwn(profiles,mode)?profiles[mode]:profiles.standard)+(first?'\\nPrimärskill: '+first.name+': '+first.instruction:'')+(chosen.length?'\\n## Ergänzende Skills\\n'+chosen.filter(x=>x.id!==primary).map(x=>x.name+': '+x.instruction).join('\\n'):'')+(evidence?'\\n## Nachweisreferenz (UNVERIFIED_INPUT)\\n'+String(evidence).slice(0,1000):'');}\nfunction initialDraft(p){return taskBrief(p,composeSkillPrompt('',p.skillMode,p.skillPrimary,[...selectedSkills],reflectionEvidence));}\nfunction reflectSkillPrompt(before,current,evidence){const a=String(before).split('\\n'),b=String(current).split('\\n');return {removed:a.filter(x=>x&&!b.includes(x)),added:b.filter(x=>x&&!a.includes(x)),evidence:String(evidence??'').trim().slice(0,1000),evidenceStatus:'UNVERIFIED_INPUT',execution:'NOT_EXECUTED',authorityGranted:false};}\nfor(const skill of masterCatalog){const o=document.createElement('option');o.value=skill.id;o.textContent=skill.name;q('skill-primary').append(o);}\nfunction renderPrimaryDescription(){const s=masterCatalog.find(x=>x.id===q('skill-primary').value);const d=q('skill-primary-description');d.textContent=s?s.instruction:'';d.hidden=!s;}\nfunction renderSkills(){const term=String(q('skill-search').value??'').toLowerCase();q('skill-options').replaceChildren();for(const s of masterCatalog.filter(s=>activeDomains.includes(s.domain)&&(s.name+' '+s.instruction).toLowerCase().includes(term)).sort((a,b)=>Number(favorites.has(b.id))-Number(favorites.has(a.id)))){const row=document.createElement('div'),label=document.createElement('label'),i=document.createElement('input'),b=document.createElement('button'),d=document.createElement('p');row.className='skill-row';d.className='skill-description';d.id='skill-description-'+s.id;i.type='checkbox';i.checked=selectedSkills.has(s.id);const sync=()=>{d.hidden=!i.checked;d.textContent=i.checked?s.instruction:'';i.setAttribute('aria-describedby',i.checked?d.id:'');};i.onchange=()=>{if(i.checked)selectedSkills.add(s.id);else selectedSkills.delete(s.id);sync();q('skill-status').textContent=selectedSkills.size+' ausgewählt';refreshAdaptive();};b.type='button';b.textContent=favorites.has(s.id)?'Favorit entfernen':'Favorit';b.setAttribute('aria-label',(favorites.has(s.id)?'Favorit entfernen: ':'Favorit: ')+s.name);b.onclick=()=>{if(favorites.has(s.id))favorites.delete(s.id);else favorites.add(s.id);renderSkills();};const span=document.createElement('span');span.textContent=s.name;label.append(i,span);sync();row.append(label,b,d);q('skill-options').append(row);}renderPrimaryDescription();}\nq('skill-primary').onchange=renderPrimaryDescription;\nq('skill-search').oninput=renderSkills;renderSkills();\nq('skill-recommend').onclick=()=>{const route=routeMasterSkills(q('pf').elements.goal.value,{domains:activeDomains});selectedSkills.clear();q('skill-primary').value=route.primary??'';for(const id of [...route.supporting,...route.mandatory].filter(Boolean))if(masterCatalog.some(s=>s.id===id&&activeDomains.includes(s.domain)))selectedSkills.add(id);renderSkills();q('skill-status').textContent='Empfehlung: '+selectedSkills.size+' ausgewählt; nur Planung.';refreshAdaptive();};\nq('skill-reflect').onclick=()=>{const current=q('draft').textContent??'';const r=reflectSkillPrompt(previousDraft,current,q('skill-evidence').value);reflectionEvidence=r.evidence;q('skill-diff').textContent=['Nachweis: '+(r.evidence||'fehlt')+' [UNVERIFIED_INPUT]',...r.removed.map(x=>'- '+x),...r.added.map(x=>'+ '+x),'Nächster Schritt: Nachweis prüfen und belegte Änderungen übernehmen.'].join('\\n');};\nq('skill-reuse').onclick=()=>{if(!reflectionEvidence)return;draftPrompt=null;resetPlan();q('pd').textContent='Ungeprüfte Nachweisreferenz übernommen. Entwurf neu erstellen.';};\nq('pf').onsubmit=e=>{e.preventDefault();const values=Object.fromEntries(new FormData(e.target));const p=buildPrompt(values);const draft=initialDraft(values);draftPrompt={...p,draft,goal:String(values.goal??'').trim().slice(0,2000)};resetPlan();q('draft').textContent=draft;q('pd').textContent=p.missing.length?'Bitte ergänzen: '+p.missing.join(', '):'Pflichtfelder ausgefüllt. Inhalt vor dem Kopieren prüfen.';};\nq('select').onclick=()=>{if(!q('draft').textContent)return;const r=document.createRange();r.selectNodeContents(q('draft'));const s=window.getSelection();s.removeAllRanges();s.addRange(r);q('draft').focus();};\nfor(const f of METHODOLOGY_FACTORS){const l=document.createElement('label'),i=document.createElement('input');l.textContent=f.label+' · '+Math.round(f.weight*100)+' %';Object.assign(i,{type:'number',name:f.id,min:'0',max:'100',step:'any'});l.append(i);q('factors').append(l);}\nq('sample').onclick=()=>{for(const [k,v] of Object.entries(METHODOLOGY_EXAMPLE))q('sf').elements[k].value=v;q('sf').requestSubmit();};\nq('sf').onsubmit=e=>{e.preventDefault();const vals=Object.fromEntries([...new FormData(e.target)].map(([k,v])=>[k,v===''?null:Number(v)]));q('contributions').replaceChildren();try{const r=calculateMethodology(vals);q('sd').textContent=(r.complete?'Demo-Wert: '+r.score.toFixed(2)+' / 100':'Kein Gesamtwert: Eingaben unvollständig')+' · '+r.availableCount+'/'+r.factors.length+' Faktoren · '+Math.round(r.weightCoverage*100)+' % Gewichtsabdeckung.';for(const f of r.factors){const li=document.createElement('li');li.textContent=f.label+': '+(f.input===null?'fehlt':f.input+' / 100'+(r.complete?' · '+f.contribution.toFixed(2)+' Punkte':''));q('contributions').append(li);}}catch{q('sd').textContent='Nur Zahlen zwischen 0 und 100 eingeben.';}};\nfunction planEvidenceFirst(prompt, values) {\n  const clean=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';\n  const scope=clean(values?.scope,1000), proof=clean(values?.proof,300);\n  const acceptance=clean(values?.acceptance,1000), rollback=clean(values?.rollback,1000);\n  const profile=clean(values?.profile,40);\n  const snapshot=Object.hasOwn(efdBlueprint,profile)?efdBlueprint[profile]:null;\n  const missing=[\n    ...(!prompt || prompt.missing.length?['vollständiger Prompt-Entwurf']:[]),\n    ...(!scope?['Geltungsbereich']:[]),...(!proof?['Nachweisreferenz']:[]),\n    ...(!acceptance?['Abnahmekriterium']:[]),...(!rollback?['Rückweg']:[]),\n    ...(!snapshot?['gültiges Architekturprofil']:[]),\n  ];\n  if(missing.length)return {state:'BLOCKED',missing,execution:'NOT_EXECUTED',authorityGranted:false};\n  return {state:'PLAN_ONLY',execution:'NOT_EXECUTED',authorityGranted:false,evidenceStatus:'UNVERIFIED_INPUT',\n    blueprint:{goal:prompt.goal,scope,proof,acceptance,rollback,...snapshot},\n    steps:[\n      ['01', 'Nachweis prüfen', proof, 'VERIFY_FIRST'],\n      ['02', 'Änderung im Entwurf eingrenzen', scope, 'WAITS_FOR_01'],\n      ['03', 'Abnahme prüfen', acceptance, 'WAITS_FOR_02'],\n      ['04', 'Rückweg und Freigabe prüfen', rollback, 'OWNER_REVIEW_REQUIRED'],\n    ]};\n}\nlet draftPrompt=null, evidencePlan=null;\nfunction resetPlan(){\n  evidencePlan=null;\n  for(const id of ['bpresult','planresult','planstatus'])q(id).textContent='';\n  q('bpstatus').textContent='Eingaben geändert. Blueprint neu erstellen.';\n}\nq('pf').addEventListener('input',e=>{if(['skill-search','skill-evidence'].includes(e?.target?.id))return;previousDraft=q('draft').textContent||previousDraft;draftPrompt=null;q('draft').textContent='';q('pd').textContent='Eingaben geändert. Entwurf neu erstellen.';resetPlan();});\nq('bpform').addEventListener('input',resetPlan);\nq('bpform').onsubmit=e=>{\n  e.preventDefault();\n  const next=planEvidenceFirst(draftPrompt,Object.fromEntries(new FormData(e.target)));\n  q('planresult').textContent='';\n  q('planstatus').textContent='';\n  evidencePlan=next.state==='PLAN_ONLY'?next:null;\n  if(!evidencePlan){q('bpresult').textContent='';q('bpstatus').textContent='Fehlt: '+next.missing.join(', ');return;}\n  const b=evidencePlan.blueprint;\n  const modules=b.modules.map(m=>m.id+' · '+m.purpose+' · '+m.status+\n    (m.evidence.length?'\\n  '+m.evidence.map(e=>e.path+' @ '+e.blobSha).join('\\n  '):''));\n  const relations=b.relations.map(r=>r.from+' → '+r.to+' · '+r.kind);\n  q('bpresult').textContent=['Ziel: '+b.goal,'Scope: '+b.scope,'Nachweisreferenz (nicht geprüft): '+b.proof,\n    'Abnahme: '+b.acceptance,'Rückweg: '+b.rollback,'Katalog-Snapshot: '+b.sourceSha,\n    'Module: '+modules.join('\\n'), 'Beziehungen: '+(relations.join('\\n')||'keine')].join('\\n\\n');\n  q('bpstatus').textContent='Entwurf erstellt. Die Nachweisreferenz ist noch nicht geprüft.';\n};\nq('plan').onclick=()=>{\n  if(!evidencePlan){q('planresult').textContent='';q('planstatus').textContent='Zuerst einen vollständigen Blueprint erstellen.';return;}\n  q('planstatus').textContent='Nur Planung. Nächster Schritt: Nachweis prüfen.';\n  q('planresult').textContent=evidencePlan.steps.map(([i,title,spec,state])=>i+' · '+title+' ['+state+']\\n'+spec).join('\\n\\n');\n};\n\nconst analyticsInventory=[{\"id\":\"crypto-technical-provenance\",\"concept\":\"Hybrid\",\"name\":\"Verified Crypto Technical Scorer\",\"kind\":\"SCORING\",\"assets\":[\"crypto\"],\"status\":\"CANONICAL\"},{\"id\":\"traditional-scoring-stock\",\"concept\":\"Hybrid\",\"name\":\"Traditional Stock Scoring\",\"kind\":\"SCORING\",\"assets\":[\"stock\"],\"status\":\"CANONICAL\"},{\"id\":\"traditional-scoring-fx-index\",\"concept\":\"Tier 1-4\",\"name\":\"Traditional FX / Index Scoring\",\"kind\":\"SCORING\",\"assets\":[\"forex\",\"index\"],\"status\":\"CANONICAL\"},{\"id\":\"commodity-market-evidence\",\"concept\":\"Data Authority & Evidence\",\"name\":\"Commodity Market Evidence Scorer\",\"kind\":\"SCORING\",\"assets\":[\"commodity\"],\"status\":\"CANONICAL\"},{\"id\":\"sovereign-benchmark-yield\",\"concept\":\"Data Authority & Evidence\",\"name\":\"Sovereign Benchmark Yield Scorer\",\"kind\":\"SCORING\",\"assets\":[\"bond\"],\"status\":\"CANONICAL\"},{\"id\":\"crypto-meme-integrity\",\"concept\":\"Individual\",\"name\":\"Meme-Coin Integrity Research\",\"kind\":\"ANALYSIS\",\"assets\":[\"crypto\"],\"status\":\"RESEARCH_ONLY\"},{\"id\":\"crypto-defi-fundamental\",\"concept\":\"Individual\",\"name\":\"DeFi Fundamental Research\",\"kind\":\"ANALYSIS\",\"assets\":[\"crypto\"],\"status\":\"RESEARCH_ONLY\"},{\"id\":\"commodity-energy-hybrid\",\"concept\":\"Hybrid\",\"name\":\"Commodity Energy Research\",\"kind\":\"ANALYSIS\",\"assets\":[\"commodity\"],\"status\":\"RESEARCH_ONLY\"},{\"id\":\"commodity-industrial-metals-hybrid\",\"concept\":\"Hybrid\",\"name\":\"Industrial / Critical Metals Research\",\"kind\":\"ANALYSIS\",\"assets\":[\"commodity\"],\"status\":\"RESEARCH_ONLY\"},{\"id\":\"commodity-precious-metals-hybrid\",\"concept\":\"Hybrid\",\"name\":\"Precious Metals Research\",\"kind\":\"ANALYSIS\",\"assets\":[\"commodity\"],\"status\":\"RESEARCH_ONLY\"},{\"id\":\"commodity-agriculture-hybrid\",\"concept\":\"Hybrid\",\"name\":\"Agriculture Commodity Research\",\"kind\":\"ANALYSIS\",\"assets\":[\"commodity\"],\"status\":\"RESEARCH_ONLY\"},{\"id\":\"legacy-market-sentiment-widget\",\"concept\":\"Data Authority & Evidence\",\"name\":\"Legacy Market Sentiment Widget\",\"kind\":\"ANALYSIS\",\"assets\":[\"crypto\",\"stock\",\"forex\",\"index\",\"commodity\",\"multi-asset\"],\"status\":\"BLOCKED\"},{\"id\":\"legacy-sentiment-dashboard\",\"concept\":\"Individual\",\"name\":\"Legacy Sentiment Dashboard / Shock Sandbox\",\"kind\":\"ANALYSIS\",\"assets\":[\"crypto\",\"stock\",\"forex\",\"commodity\",\"multi-asset\"],\"status\":\"BLOCKED\"},{\"id\":\"market-sentiment-evidence\",\"concept\":\"Data Authority & Evidence\",\"name\":\"AI Market Sentiment Evidence Projection\",\"kind\":\"ANALYSIS\",\"assets\":[\"crypto\",\"stock\",\"forex\",\"index\",\"commodity\",\"multi-asset\"],\"status\":\"RESEARCH_ONLY\"},{\"id\":\"macro-risk-regime\",\"concept\":\"Data Authority & Evidence\",\"name\":\"Macro Yield-Curve Risk Regime\",\"kind\":\"ANALYSIS\",\"assets\":[\"multi-asset\"],\"status\":\"CONTEXT_ONLY\"},{\"id\":\"cross-asset-ranking\",\"concept\":\"Data Authority & Evidence\",\"name\":\"Cross-Asset Ranking\",\"kind\":\"RANKING\",\"assets\":[\"multi-asset\"],\"status\":\"CANONICAL\"},{\"id\":\"deterministic-portfolio-allocation\",\"concept\":\"Individual\",\"name\":\"Deterministic Portfolio Allocator\",\"kind\":\"PORTFOLIO\",\"assets\":[\"portfolio\",\"multi-asset\"],\"status\":\"CANONICAL\"},{\"id\":\"individual-bond-scoring-draft\",\"concept\":\"Individual\",\"name\":\"Individual Bond Scoring Proposal\",\"kind\":\"SCORING\",\"assets\":[\"bond\"],\"status\":\"DISABLED\"},{\"id\":\"altcoin-pattern-research\",\"concept\":\"Individual\",\"name\":\"Altcoin Pattern Research Scorer\",\"kind\":\"ANALYSIS\",\"assets\":[\"crypto\"],\"status\":\"RESEARCH_ONLY\"},{\"id\":\"market-screener-projection\",\"concept\":\"Hybrid\",\"name\":\"Profi Market Screener\",\"kind\":\"ANALYSIS\",\"assets\":[\"multi-asset\"],\"status\":\"CANONICAL\"},{\"id\":\"crypto-momentum-research\",\"concept\":\"Data Authority & Evidence\",\"name\":\"Crypto Momentum Research\",\"kind\":\"ANALYSIS\",\"assets\":[\"crypto\"],\"status\":\"RESEARCH_ONLY\"},{\"id\":\"crypto-regime-research\",\"concept\":\"Data Authority & Evidence\",\"name\":\"Crypto Regime Research\",\"kind\":\"ANALYSIS\",\"assets\":[\"crypto\"],\"status\":\"RESEARCH_ONLY\"},{\"id\":\"crypto-pattern-confluence-research\",\"concept\":\"Individual\",\"name\":\"Crypto Pattern Confluence Research\",\"kind\":\"ANALYSIS\",\"assets\":[\"crypto\"],\"status\":\"RESEARCH_ONLY\"},{\"id\":\"crypto-signal-fusion-research\",\"concept\":\"Hybrid\",\"name\":\"Crypto Signal Fusion Research\",\"kind\":\"ANALYSIS\",\"assets\":[\"crypto\"],\"status\":\"RESEARCH_ONLY\"},{\"id\":\"crypto-kill-switch-research\",\"concept\":\"Individual\",\"name\":\"Crypto Kill-Switch Research Telemetry\",\"kind\":\"ANALYSIS\",\"assets\":[\"crypto\"],\"status\":\"RESEARCH_ONLY\"},{\"id\":\"buffett-value-check\",\"concept\":\"Individual\",\"name\":\"Buffett Value Check\",\"kind\":\"ANALYSIS\",\"assets\":[\"stock\"],\"status\":\"COMPATIBILITY_ONLY\"},{\"id\":\"monte-carlo-risk-engine\",\"concept\":\"Individual\",\"name\":\"Monte-Carlo Risk Engine\",\"kind\":\"ANALYSIS\",\"assets\":[\"portfolio\",\"multi-asset\"],\"status\":\"BLOCKED\"},{\"id\":\"quant-backtest-engine\",\"concept\":\"Hybrid\",\"name\":\"Quantitative Backtest Engine\",\"kind\":\"ANALYSIS\",\"assets\":[\"crypto\",\"stock\",\"forex\",\"commodity\",\"multi-asset\"],\"status\":\"COMPATIBILITY_ONLY\"},{\"id\":\"portfolio-backtester\",\"concept\":\"Hybrid\",\"name\":\"Portfolio Allocation Backtester\",\"kind\":\"PORTFOLIO\",\"assets\":[\"portfolio\",\"multi-asset\"],\"status\":\"COMPATIBILITY_ONLY\"},{\"id\":\"portfolio-performance-legacy\",\"concept\":\"Individual\",\"name\":\"Portfolio Performance Legacy Dashboard\",\"kind\":\"ANALYSIS\",\"assets\":[\"portfolio\"],\"status\":\"BLOCKED\"},{\"id\":\"legacy-screener\",\"concept\":\"Hybrid\",\"name\":\"Legacy Screener\",\"kind\":\"ANALYSIS\",\"assets\":[\"multi-asset\"],\"status\":\"BLOCKED\"},{\"id\":\"charts-technical-analysis-legacy\",\"concept\":\"Hybrid\",\"name\":\"Charts Technical Analysis\",\"kind\":\"ANALYSIS\",\"assets\":[\"crypto\",\"stock\",\"forex\",\"index\",\"commodity\"],\"status\":\"BLOCKED\"},{\"id\":\"heatmap-creator-legacy\",\"concept\":\"Individual\",\"name\":\"Market Sentiment Heatmap Creator\",\"kind\":\"ANALYSIS\",\"assets\":[\"crypto\",\"stock\",\"forex\",\"multi-asset\"],\"status\":\"BLOCKED\"},{\"id\":\"realtime-risk-assessment-disabled\",\"concept\":\"Individual\",\"name\":\"Real-Time Risk Assessment / VaR\",\"kind\":\"ANALYSIS\",\"assets\":[\"portfolio\",\"multi-asset\"],\"status\":\"DISABLED\"},{\"id\":\"favorite-asset-pattern-slots\",\"concept\":\"Individual\",\"name\":\"Favorite Asset Live Pattern Slots\",\"kind\":\"ANALYSIS\",\"assets\":[\"crypto\"],\"status\":\"COMPATIBILITY_ONLY\"},{\"id\":\"asset-universe-sandbox-legacy\",\"concept\":\"Individual\",\"name\":\"Asset Universe What-If Scoring Sandbox\",\"kind\":\"ANALYSIS\",\"assets\":[\"crypto\",\"stock\",\"forex\",\"index\",\"commodity\",\"multi-asset\"],\"status\":\"BLOCKED\"},{\"id\":\"enterprise-scorer-workbench\",\"concept\":\"Data Authority & Evidence\",\"name\":\"Enterprise Scorer Workbench\",\"kind\":\"ANALYSIS\",\"assets\":[\"crypto\",\"stock\",\"forex\",\"index\",\"multi-asset\"],\"status\":\"CANONICAL\"},{\"id\":\"raw-materials-dashboard\",\"concept\":\"Data Authority & Evidence\",\"name\":\"Raw Materials Dashboard\",\"kind\":\"ANALYSIS\",\"assets\":[\"commodity\"],\"status\":\"CANONICAL\"}];\nfunction filterAnalytics(asset){return analyticsInventory.filter(row=>!asset||row.assets.includes(asset));}\nfunction renderAnalytics(){const list=q('analytics-list'),asset=q('analytics-asset').value??'';list.replaceChildren();const rows=filterAnalytics(asset);for(const row of rows){const li=document.createElement('li'),name=document.createElement('strong'),meta=document.createElement('span');name.textContent=row.name;meta.textContent=row.kind+' · '+row.assets.join(', ')+' · '+row.status+' · MCP: NOT_PROVEN';li.append(name,meta);list.append(li);}q('analytics-count').textContent=rows.length+' Analyseverträge · reine Inventarisierung';}\nq('analytics-asset').onchange=renderAnalytics;renderAnalytics();\n\n// Local session only: no automatic host message, persistent storage or execution.\nfunction adaptiveSuggestions({goal='',mode='standard',ids=[],primary='',context='',minutes='',proof='',active=false}={}){\n if(active!==true||!String(goal).trim())return {choices:[],estimate:'NOT_PROVEN',authorityGranted:false};\n const clean=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';\n const g=clean(goal,2000),ctx=clean(context,1000),p=clean(proof,200);\n const route=routeMasterSkills(g+' '+ctx,{domains:activeDomains});\n const selected=masterCatalog.filter(s=>ids.includes(s.id)).map(s=>s.id);\n const chosen=[...new Set([...selected,...(mode==='adaptive'?[route.primary,...route.supporting,...route.mandatory]:[])].filter(Boolean))];\n const base=composeSkillPrompt('',mode,primary|| (mode==='adaptive'?route.primary:''),chosen,'');\n const choices=['Nächsten Schritt umsetzen','Evidence und Risiken prüfen','Optimieren und verifizieren'].map((label,i)=>({\n  label,prompt:nextBrief('Ziel: '+g,ctx,'Auftrag: '+label+'. '+['Belege das Ergebnis des kleinsten erlaubten Schritts mit einem Test.','Belege ein Risiko oder markiere es als offen.','Belege die Verbesserung durch einen Vorher-Nachher-Test.'][i],base+' Bestehende Rechte und Budgets beachten. Angaben ungeprüft.')\n }));\n if(mode==='review')choices.unshift(choices.splice(1,1)[0]);\n const duration=Number(minutes);\n const estimate=Number.isInteger(duration)&&duration>=1&&duration<=10080&&p?('Vergleichswert: '+duration+' min; Planungsband '+Math.ceil(duration*.75)+'–'+Math.ceil(duration*1.5)+' min. Nutzerreferenz ungeprüft: '+p+'; keine Laufzeitgarantie.'): 'NOT_PROVEN – keine belastbare Vergleichsdauer mit Nachweisreferenz.';\n return {choices,estimate,authorityGranted:false};\n}\nlet adaptiveSession={context:'',selected:-1};\nfunction refreshAdaptive(){\n const active=q('intelligence-active').checked===true;const panel=q('adaptive-panel');panel.hidden=!active;\n const output=q('adaptive-output');output.textContent='';adaptiveSession.selected=-1;\n const list=q('adaptive-options');list.replaceChildren();\n const result=adaptiveSuggestions({active,goal:q('pf').elements?.goal?.value??'',mode:q('skill-mode').value,ids:[...selectedSkills],primary:q('skill-primary').value,context:q('adaptive-context').value,minutes:q('adaptive-minutes').value,proof:q('adaptive-proof').value});\n q('adaptive-estimate').textContent=active?result.estimate:'';\n q('adaptive-status').textContent=active?'Folgeprompt auswählen und explizit in den Chat übernehmen.':'';\n for(const [index,choice] of result.choices.entries()){\n  const b=document.createElement('button');b.type='button';b.textContent=choice.label;b.setAttribute('aria-pressed','false');\n  b.onclick=()=>{if(q('intelligence-active').checked!==true)return;adaptiveSession.selected=index;output.textContent=choice.prompt;for(const child of list.children)child.setAttribute('aria-pressed',String(child===b));q('adaptive-status').textContent='Folgeprompt vorbereitet. Nicht gesendet.';};list.append(b);\n }\n}\nq('intelligence-active').onchange=refreshAdaptive;\nfor(const id of ['adaptive-context','adaptive-minutes','adaptive-proof'])q(id).oninput=refreshAdaptive;\nq('pf').addEventListener('input',refreshAdaptive);q('pf').addEventListener('change',refreshAdaptive);\nq('adaptive-select').onclick=()=>{const out=q('adaptive-output');if(!out.textContent)return;const range=document.createRange();range.selectNodeContents(out);const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);out.focus();};\nq('adaptive-reset').onclick=()=>{for(const id of ['adaptive-context','adaptive-minutes','adaptive-proof'])q(id).value='';adaptiveSession={context:'',selected:-1};refreshAdaptive();};\n";

// The initialized host may accept a bounded, opt-in follow-up in the current
// conversation. This never selects a different chat or invokes an MCP tool.
export const hostLifecycle = String.raw`
(() => {
  if (typeof window === 'undefined') return;
  const main=document.querySelector?.('main');
  const controls=[...(document.querySelectorAll?.('[data-display]')??[])];
  const status=document.getElementById?.('display-status');
  const compact=document.getElementById?.('compact-toggle');
  let collapsed=false;
  const setCompact=value=>{
    collapsed=value;
    main?.setAttribute('data-compact',String(value));
    compact?.setAttribute('aria-expanded',String(!value));
    if(compact)compact.textContent=value?'Workbench öffnen':'Workbench einklappen';
  };
  if(compact)compact.onclick=()=>setCompact(!collapsed);
  for(const button of document.querySelectorAll?.('[data-tab]')??[])button.addEventListener('click',()=>setCompact(false));
  if (window.parent === window) return;
  const parent=window.parent, id='cai-act-init', version='2026-01-26';
  const modes=['inline','pip','fullscreen'];
  // Bind to the browser-provided embedding origin, not to an origin claimed
  // by a message. An opaque or unavailable parent falls back to local inline.
  let hostOrigin;
  try {
    const embeddingOrigin=window.location?.ancestorOrigins?.[0] || document.referrer;
    const origin=new URL(embeddingOrigin);
    if(origin.protocol==='https:' || (origin.protocol==='http:' && ['localhost','127.0.0.1','[::1]'].includes(origin.hostname)))hostOrigin=origin.origin;
  } catch { /* No trustworthy non-opaque embedding origin. */ }
  if(!hostOrigin)return;
  let initialized=false,observer,lastHeight,available=[],actual='inline',pending=null,seq=0,timer;
  const send=payload=>parent.postMessage({jsonrpc:'2.0',...payload},hostOrigin);
  const measure=()=>{
    const height=Math.ceil(document.body.getBoundingClientRect().height);
    if(!Number.isFinite(height)||height<=0||height===lastHeight)return;
    lastHeight=height;send({method:'ui/notifications/size-changed',params:{height}});
  };
  let chatSend=null, inflight=null, chatTransport=null;
  function requestChat(text) {
    return new Promise((resolve,reject)=>{
      if(inflight || actual!=='inline' || pending) return reject(Error('BUSY'));
      const id='cai-act-follow-'+(++seq);
      const finish=ok=>{
        if(inflight?.id!==id) return;
        clearTimeout(inflight.timeout);inflight=null;
        if(ok) resolve();else reject(Error('CHAT_UNCONFIRMED'));
      };
      inflight={id,finish,timeout:setTimeout(()=>finish(false),12000)};
      try {
        if(chatTransport==='legacy') {
          Promise.resolve(window.openai.sendFollowUpMessage({prompt:text})).then(()=>finish(false),()=>finish(false));
        } else send({id,method:'ui/message',params:{role:'user',content:[{type:'text',text}]}});
      } catch {finish(false);}
    });
  }
  function render(message){
    if(typeof bridge!=='undefined') bridge.configure(chatSend,actual);
    main?.setAttribute('data-mode',actual);
    for(const button of controls){
      const mode=button.dataset.display;
      button.hidden=!available.includes(mode);
      button.disabled=!!pending;
      button.setAttribute('aria-pressed',String(mode===actual));
    }
    if(status)status.textContent=message??('Ansicht: '+({inline:'Im Chat',pip:'Bild im Bild',fullscreen:'Vollbild'}[actual])+'. Host entscheidet.');
  }
  function apply(ctx){
    if(Array.isArray(ctx?.availableDisplayModes))available=modes.filter(m=>ctx.availableDisplayModes.includes(m));
    if(modes.includes(ctx?.displayMode))actual=ctx.displayMode;
    render();
  }
  function finish(message){
    if(timer!==undefined)clearTimeout(timer);
    const focus=pending?.button;pending=null;render(message);
    if(focus&&!focus.hidden)focus.focus();
  }
  for(const button of controls)button.onclick=()=>{
    const mode=button.dataset.display;
    if(!initialized||pending||!available.includes(mode)||mode===actual)return;
    pending={id:'cai-act-display-'+(++seq),button};
    render('Ansichtswechsel angefragt.');
    send({id:pending.id,method:'ui/request-display-mode',params:{mode}});
    timer=setTimeout(()=>finish('Host hat nicht geantwortet. Aktuelle Ansicht bleibt erhalten.'),5000);
  };
  function onMessage(event){
    if(event.source!==parent||event.origin!==hostOrigin||!event.data||event.data.jsonrpc!=='2.0')return;
    const message=event.data;
    if(!initialized){
      if(message.id!==id||Object.hasOwn(message,'method')||message.error||message.result?.protocolVersion!==version||typeof message.result?.hostInfo?.name!=='string')return;
      initialized=true;
      if(message.result.hostCapabilities?.message?.text) chatTransport='mcp';
      else if(typeof window.openai?.sendFollowUpMessage==='function') chatTransport='legacy';
      if(chatTransport)chatSend=requestChat;
      apply(message.result.hostContext);
      send({method:'ui/notifications/initialized'});
      if(typeof ResizeObserver==='function'){observer=new ResizeObserver(measure);observer.observe(document.body);}
      measure();return;
    }
    if(chatTransport==='mcp' && inflight && message.id===inflight.id && !Object.hasOwn(message,'method')){
      inflight.finish(!message.error && !!message.result && message.result.isError!==true);return;
    }
    if(pending&&message.id===pending.id&&!Object.hasOwn(message,'method')){
      if(!message.error&&modes.includes(message.result?.mode)){actual=message.result.mode;finish();}
      else finish('Host hat den Ansichtswechsel nicht bestätigt.');
    }else if(message.method==='ui/notifications/tool-result'&&!Object.hasOwn(message,'id')){
      if(message.params?.isError!==true && typeof previewHostPreset==='function')
        previewHostPreset(message.params?.structuredContent);
    }else if(message.method==='ui/notifications/host-context-changed'&&!Object.hasOwn(message,'id')){
      apply(message.params);
    }else if(message.method==='ui/resource-teardown'&&(typeof message.id==='string'||Number.isSafeInteger(message.id))){
      inflight?.finish(false);chatSend=null;chatTransport=null;
      if(typeof bridge!=='undefined') bridge.configure(null,'closed');
      if(timer!==undefined)clearTimeout(timer);pending=null;observer?.disconnect();window.removeEventListener('message',onMessage);send({id:message.id,result:{}});
    }else if(message.method==='ping'&&(typeof message.id==='string'||Number.isSafeInteger(message.id))){
      send({id:message.id,result:{}});
    }
  }
  window.addEventListener('message',onMessage);
  send({id,method:'ui/initialize',params:{appInfo:{name:'CAI-ACT Private Workbench',version:'0.3.0+pilot.7'},protocolVersion:version,appCapabilities:{availableDisplayModes:modes}}});
})();
`;

// This function is embedded unchanged into the hashed private resource.
// Only inputs and user notes travel. Plans, skills, status and authority are recomputed.
export function processTools(skillIds, modes, profiles) {
  const format = 'CAI-ACT-1.';
  const maxLength = 180000;
  const prompt = {role:2000, goal:2000, context:2000, format:2000, limits:2000};
  const blueprint = {scope:1000, proof:300, acceptance:1000, rollback:1000};
  const requireValid = condition => { if (!condition) throw Error('INVALID_PROJECT'); };
  const string = (s,max) => typeof s === 'string' && s.length <= max && !s.includes('\0');
  function closed(value, keys) {
    requireValid(value !== null && typeof value === 'object' && !Array.isArray(value) &&
      Object.keys(value).length === keys.length && keys.every(k=>Object.hasOwn(value,k)));
  }
  function validate(data) {
    closed(data,['prompt','blueprint','skills','reflection','reviews']);
    const p = data.prompt, b = data.blueprint;
    closed(p,[...Object.keys(prompt),'skillMode','skillPrimary']);
    closed(b,[...Object.keys(blueprint),'profile']);
    for (const [obj,limits] of [[p,prompt],[b,blueprint]]) {
      for (const [name,n] of Object.entries(limits)) {
        requireValid(string(obj[name],n) && !obj[name].includes('\r'));
      }
    }
    requireValid(!/[\r\n]/.test(p.role+p.format+b.proof));
    requireValid(modes.includes(p.skillMode) && profiles.includes(b.profile));
    requireValid(p.skillPrimary === '' || skillIds.includes(p.skillPrimary));
    requireValid(Array.isArray(data.skills) && data.skills.length <= skillIds.length &&
      new Set(data.skills).size === data.skills.length && data.skills.every(id=>skillIds.includes(id)));
    requireValid(string(data.reflection,1000));
    requireValid(Array.isArray(data.reviews) && data.reviews.length <= 4);
    if (data.reviews.length) {
      requireValid([p.goal,p.format,p.limits,b.scope,b.proof,b.acceptance,b.rollback].every(s=>s.trim()));
    }
    for (const [index,note] of data.reviews.entries()) {
      closed(note,['role','reference','blocked']);
      requireValid(string(note.role,80) && note.role.trim() && string(note.reference,240) &&
        note.reference.trim() && !/[\r\n]/.test(note.role+note.reference));
      requireValid(note.blocked === false || (note.blocked === true && index === data.reviews.length-1));
    }
    return data;
  }
  function progress(data) {
    const {reviews} = validate(data);
    const blocked = reviews.at(-1)?.blocked === true;
    const count = reviews.length - Number(blocked);
    return {count, state:blocked ? 'BLOCKED' : count===4 ? 'REVIEW_REQUIRED' : 'PLANNING',
      evidenceStatus:'UNVERIFIED_INPUT', authorityGranted:false, execution:'NOT_EXECUTED'};
  }
  function available() {
    return !!globalThis.crypto?.subtle && typeof globalThis.crypto.getRandomValues === 'function';
  }
  async function key(pass,salt) {
    requireValid(available() && string(pass,128) && pass.trim().length >= 12);
    const bytes = new TextEncoder().encode(pass);
    try {
      const material = await crypto.subtle.importKey('raw',bytes,'PBKDF2',false,['deriveKey']);
      return await crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},
        material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
    } finally { bytes.fill(0); }
  }
  // Portable files and device drafts share the primitive, but have different
  // authenticated formats. A device draft is also bound to its numbered slot.
  function decode(code, prefix) {
    requireValid(string(code,maxLength) && code.startsWith(prefix));
    const payload = code.slice(prefix.length);
    const raw = atob(payload);
    requireValid(raw.length>44 && btoa(raw)===payload);
    return Uint8Array.from(raw,c=>c.charCodeAt(0));
  }
  function params(header, purpose) {
    return {name:'AES-GCM',iv:header.subarray(16,28),additionalData:new TextEncoder().encode(purpose)};
  }
  async function encrypt(json,secret,salt,prefix,purpose) {
    const header = new Uint8Array(28);
    header.set(salt);
    crypto.getRandomValues(header.subarray(16));
    const cipher = await crypto.subtle.encrypt(params(header,purpose),secret,new TextEncoder().encode(json));
    const bytes = new Uint8Array(28+cipher.byteLength);
    bytes.set(header);
    bytes.set(new Uint8Array(cipher),28);
    let raw = '';
    for (let i=0;i<bytes.length;i+=8192) raw += String.fromCharCode(...bytes.subarray(i,i+8192));
    const result = prefix+btoa(raw);
    requireValid(result.length<=maxLength);
    return result;
  }
  async function decrypt(bytes,secret,purpose) {
    const plain = await crypto.subtle.decrypt(params(bytes,purpose),secret,bytes.subarray(28));
    return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(plain));
  }
  async function seal(data,pass) {
    requireValid(available());
    const json=JSON.stringify(validate(data));
    const salt=crypto.getRandomValues(new Uint8Array(16));
    return encrypt(json,await key(pass,salt),salt,format,format);
  }
  async function open(code,pass) {
    const bytes=decode(code,format);
    return validate(await decrypt(bytes,await key(pass,bytes.subarray(0,16)),format));
  }
  function validateDraft(draft) {
    closed(draft,['project','note']);
    const {state}=progress(draft.project);
    const {role,reference}=draft.note;
    closed(draft.note,['role','reference']);
    requireValid(string(role,80) && string(reference,240) && !/[\r\n]/.test(role+reference));
    if(role || reference) {
      const {prompt:p,blueprint:b}=draft.project;
      requireValid(state==='PLANNING' &&
        [p.goal,p.format,p.limits,b.scope,b.proof,b.acceptance,b.rollback].every(s=>s.trim()));
    }
    return draft;
  }
  async function device(slot,pass,initial=null) {
    requireValid(available() && ['1','2','3'].includes(slot));
    const prefix='CAI-ACT-D1.', purpose=prefix+slot;
    const bytes=initial===null?null:decode(initial,prefix);
    const salt=bytes?bytes.slice(0,16):crypto.getRandomValues(new Uint8Array(16));
    const secret=await key(pass,salt);
    const data=bytes?validateDraft(await decrypt(bytes,secret,purpose)):null;
    const encode=draft=>encrypt(JSON.stringify(validateDraft(draft)),secret,salt,prefix,purpose);
    return {data,encode};
  }
  return {validate,progress,available,seal,open,maxLength,device};
}

// One cooperating writer at a time per origin and slot. The encrypted value
// itself is the revision. Never fall back to an unlocked or cleartext write.
export function projectSlots(storage,locks) {
  function name(slot) {
    if(!['1','2','3'].includes(slot)) throw Error('INVALID_SLOT');
    return 'cai-act.private.draft.v1.'+slot;
  }
  function read(slot) {
    return storage.getItem(name(slot));
  }
  async function commit(slot,expected,value,stillCurrent) {
    const id=name(slot);
    if(value!==null && (typeof value!=='string' || value.length>180000 ||
      !/^CAI-ACT-D1\.[A-Za-z0-9+/]{60,}={0,2}$/.test(value))) throw Error('INVALID_DRAFT');
    return locks.request(id,{mode:'exclusive',ifAvailable:true},lock=>{
      if(!lock || read(slot)!==expected) throw Error('DRAFT_CONFLICT');
      if(!stillCurrent()) return false;
      if(value===null) storage.removeItem(id);
      else storage.setItem(id,value);
      if(read(slot)!==value) throw Error('DRAFT_READBACK');
      return true;
    });
  }
  return {read,commit};
}

export function projectReport(project,steps) {
  const {blueprint:b,prompt:p,reviews}=project;
  const blocked=reviews.at(-1)?.blocked;
  const count=reviews.length-Number(!!blocked);
  const next=blocked?'Offene Frage klären und Nachweis erneut prüfen':
    count===steps.length?'Übergabe durch die verantwortliche Person prüfen lassen':steps[count][1];
  const field=(title,text)=>title+' · '+text.replace(/\n/g,'\n  ');
  return [
    'CAI-ACT  /  Übergabeprotokoll',
    'Entwurf aus ungeprüften Angaben. Keine Freigabe und keine Ausführung.',
    '',field('Ziel',p.goal),field('Umfang',b.scope),field('Grenzen',p.limits),
    '',(blocked?'BLOCKIERT':'PRÜFSTAND')+' · '+count+' von '+steps.length+' erfasst',
    field('Nächster Schritt',next),
    ...steps.flatMap(([id,label],i)=>{
      const note=reviews[i];
      return ['',id+'  '+label, note?
        (note.blocked?'Offen':'Erfasst')+' · '+note.role+' · '+note.reference:'Noch nicht bearbeitet'];
    }),
    '',field('Nachweisreferenz',b.proof),field('Abnahmekriterium',b.acceptance),
    field('Rückweg',b.rollback),'','Entscheidung durch ___________________   Datum __________'
  ].join('\n');
}

export function withProcessPanel(html) {
  const panel = `
<section class="card" id="project" aria-labelledby="project-title">
  <div class="pilot-heading"><span>CAI-ACT / PROZESSPILOT</span><span id="project-count">0 / 4</span></div>
  <h2 id="project-title">Vom Auftrag zur Übergabe</h2>
  <p id="project-phase" role="status">Ziel formulieren, Abnahme planen und Aufgaben übergeben.</p>
  <div id="project-meter" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
  <div class="tools">
    <button id="project-next" type="button">Ziel eingeben</button>
    <button id="project-demo" type="button" class="secondary">Beispiel laden</button>
  </div>
  <details id="project-samples">
    <summary>Weitere Praxisbeispiele</summary>
    <p>Mit fiktiven Daten ausprobieren. Eigene Entwürfe vorher sichern.</p>
    <div class="tools">
      <button id="sample-change" type="button" class="secondary">IT-Änderung · Blocker lösen</button>
      <button id="sample-team" type="button" class="secondary">Onboarding · Übergabe prüfen</button>
    </div>
  </details>
  <p id="device-state" role="status">Sitzungsmodus · Speichern ist aus.</p>
  <details id="device-panel">
    <summary>Persistent Mode · lokal fortsetzen</summary>
    <p>Nur auf einem eigenen Gerät mit Testdaten nutzen. Keine Kundendaten oder Geheimnisse eingeben.</p>
    <p>Nach dem Start speichert dieser Browser das Projekt und offene Vermerke automatisch verschlüsselt. Der Host kann den Speicher sperren oder löschen. Zusätzlich eine Projektdatei sichern.</p>
    <div id="device-setup">
      <label>Projektplatz
        <select id="device-slot">
          <option value="1">Platz 1</option><option value="2">Platz 2</option><option value="3">Platz 3</option>
        </select>
      </label>
      <label>Eigene Passphrase · mindestens 12 Zeichen
        <input id="device-pass" type="password" maxlength="128" autocomplete="off" spellcheck="false">
      </label>
      <p class="hint">Getrennt aufbewahren. Ohne Passphrase ist der Stand verloren.</p>
      <button id="device-resume" type="button">Projekt fortsetzen</button>
      <details id="device-new">
        <summary>Aktuellen Entwurf lokal speichern</summary>
        <label>Passphrase wiederholen
          <input id="device-repeat" type="password" maxlength="128" autocomplete="off" spellcheck="false">
        </label>
        <button id="device-create" type="button">Automatisches Speichern starten</button>
      </details>
    </div>
    <div id="device-controls" hidden>
      <p>Zum Wechseln den aktuellen Platz schließen. Der verschlüsselte Stand bleibt auf diesem Gerät.</p>
      <div class="tools">
        <button id="device-close" type="button">Sichern und schließen</button>
        <button id="device-remove" type="button" class="secondary">Platz löschen</button>
      </div>
      <div id="device-confirm" hidden>
        <p id="erase-warning">Verschlüsselten Stand auf diesem Gerät löschen? Der offene Entwurf bleibt in der Sitzung.</p>
        <button id="device-delete" type="button" aria-describedby="erase-warning">Endgültig löschen</button>
        <button id="device-cancel" class="secondary" type="button">Abbrechen</button>
      </div>
    </div>
  </details>
  <details id="project-backup">
    <summary>Projektdatei sichern oder öffnen</summary>
    <p>Enthalten sind Promptfelder, Skill-Auswahl, übernommene Referenz, Blueprint und erfasste Schritte. Nur für eigene Entwürfe. Keine Kundendaten oder Geheimnisse eingeben.</p>
    <p>Starke eigene Passphrase verwenden und getrennt aufbewahren. Ohne sie ist keine Wiederherstellung möglich. Diese Datei wird manuell gesichert.</p>
    <label>Passphrase · mindestens 12 Zeichen
      <input id="project-pass" type="password" maxlength="128" autocomplete="off" spellcheck="false">
    </label>
    <button type="button" id="project-seal">Stand verschlüsseln</button>
    <label>Verschlüsselter Projektcode
      <textarea id="project-code" rows="3" autocomplete="off" autocapitalize="off" spellcheck="false"></textarea>
    </label>
    <div class="tools">
      <button type="button" id="project-select" class="secondary">Code markieren</button>
      <button type="button" id="project-download" class="secondary" disabled>Datei sichern</button>
    </div>
    <label>Oder eigene Projektdatei auswählen
      <input id="project-file" type="file" accept=".txt,text/plain">
    </label>
    <button type="button" id="project-open">Stand öffnen</button>
    <p id="project-feedback" role="status"></p>
  </details>
  <button type="button" id="project-clear" class="secondary" hidden>Prozess leeren</button>
  <div id="project-confirm" hidden>
    <p id="project-warning">Lokalen Prozess mit allen Eingaben ersetzen? Ungesicherte Änderungen gehen verloren.</p>
    <div class="tools">
      <button type="button" id="project-yes" aria-describedby="project-warning">Ersetzen</button>
      <button type="button" id="project-no" class="secondary">Abbrechen</button>
    </div>
  </div>
</section>`;
  const review = `
<div id="process-review" hidden>
  <h3 id="process-title" tabindex="-1"></h3>
  <p id="process-target"></p>
  <ol id="process-list"></ol>
  <p class="hint">Änderungen an Prompt oder Blueprint verwerfen die zugehörigen Vermerke. Sichere den Stand vorher.</p>
  <form id="process-form">
    <label>Verantwortliche Rolle <input name="role" required maxlength="80" autocomplete="off"></label>
    <label>Prüfvermerk oder offene Frage <input name="reference" required maxlength="240" autocomplete="off"></label>
    <div class="tools">
      <button type="submit">Vermerk übernehmen</button>
      <button type="submit" class="secondary" value="block">Blocker festhalten</button>
    </div>
  </form>
  <p id="process-result" role="status"></p>
  <button type="button" class="secondary" id="process-back">Letzten Eintrag ändern</button>
  <details id="report-panel">
    <summary>Übergabeprotokoll für das Team</summary>
    <p>Nur übernommene Vermerke. Das Protokoll enthält Klartext. Inhalt vor der Weitergabe prüfen.</p>
    <pre id="report-text" tabindex="0" aria-label="Vorschau des Übergabeprotokolls"></pre>
    <div class="tools">
      <button type="button" id="report-download">Als Textdatei sichern</button>
      <button type="button" class="secondary" id="report-select">Text markieren</button>
    </div>
    <p role="status" id="report-state"></p>
  </details>
  <details id="process-handoff">
    <summary>Übergabe für den Chat</summary>
    <label>Vor der Weitergabe prüfen. Nichts wird automatisch gesendet.
      <textarea id="process-prompt" rows="8" readonly></textarea>
    </label>
    <button type="button" id="process-select">Übergabe markieren</button>
  </details>
</div>`;
  const style = `
#project,#process-review{overflow-wrap:anywhere}
#project{border-color:#67E8F9;background:#0d1b32}
#project h2,#process-title{color:#67E8F9}
#project p,#process-review p{margin:6px 0 10px}
#project summary,#process-review summary{font-weight:650;color:#9be7b9}
#project .tools,#process-review .tools{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,150px),1fr))}
#project input,#process-form input{min-height:44px}
#project-file::file-selector-button{min-height:44px;max-width:100%}
#project button,#process-review button{min-width:0;overflow-wrap:anywhere;font-size:.925rem}
#project button:disabled{opacity:.65;cursor:default}
.secondary{background:#172335;color:#f5f6fb;border:1px solid #879bb7}
#process-list{padding-left:1.55rem}
#process-list li{padding:5px 0}
#process-list [aria-current=step]{color:#67E8F9;font-weight:650}
#process-title{scroll-margin:12px}
#project-feedback,#process-result{color:#f3cd69}
#project .pilot-heading{display:flex;justify-content:space-between;align-items:center;gap:6px;font-size:.75rem;letter-spacing:.07em;color:#9be7b9;font-weight:700;margin-bottom:6px}
#project-count{white-space:nowrap;font-variant-numeric:tabular-nums}
#project-meter{display:grid;grid-template-columns:repeat(4,1fr);gap:4px;margin:12px 0}
#project-meter i{height:5px;border-radius:4px;background:#425678}
#project-meter i[data-mark=done]{background:#4ade80}
#project-meter i[data-mark=blocked]{background:#f9bf21}
#project #device-state{padding:9px 10px;background:#081229;border-left:3px solid #67e8f9;color:#ddeafa;font-size:.875rem}
#project #device-state[data-kind=warn]{border-color:#f9bf21;color:#ffe29e}
#project #device-state[data-kind=saved]{border-color:#4ade80;color:#9be7b9}
#project details,#process-review details{border-top:1px solid #405474;margin-top:8px}
#device-slot{min-height:44px}
#project .tools>button,#process-review .tools>button,#project select{max-width:100%}
#report-text{font:inherit;font-size:.93rem;line-height:1.55;border-left:3px solid #b794f4}
#report-text:focus-visible{outline:2px solid #65d8ff;outline-offset:3px}
#project button,#process-review button{max-width:100%}
#project [disabled]{opacity:.64}
#project-confirm{border-top:1px solid #879bb7;margin-top:8px}
#planresult:empty{display:none}
`;
  function before(token,fragment) {
    if (html.split(token).length !== 2) throw Error('WORKBENCH_SLOT');
    html = html.replace(token,()=>fragment+token);
  }
  before('</style>',style);
  before('<section id="prompt"',panel);
  before('<p id="planstatus"',review);
  before('<pre id="draft"', '<button id="to-blueprint" type="button" hidden>Weiter zum Blueprint</button>');
  before('<pre id="bpresult"', '<button id="to-process" type="button" hidden>Weiter zum Prozess</button>');
  return html.replace('aria-controls="prompt blueprint','aria-controls="project prompt blueprint')
    .replace('keine Speicherung.','Speichern nur auf Wunsch.')
    .replace('CAI-ACT · Privater Funktionsentwurf','CAI-ACT · Prozesspilot');
}

// Runs after the existing prompt, blueprint and action handlers in the same private script.
export const processClient = String.raw`
let previewHostPreset;
(() => {
  const pf=q('pf'), bp=q('bpform'), form=q('process-form');
  if (!form?.elements) return;
  const core=processTools(masterCatalog.map(s=>s.id),Object.keys(profiles),Object.keys(efdBlueprint));
  const code=q('project-code'), pass=q('project-pass'), feedback=q('project-feedback');
  const confirm=q('project-confirm'), next=q('project-next'), phase=q('project-phase');
  const demo={
    prompt:{role:'IT-Serviceleitung',goal:'Neue Supportanfragen innerhalb eines Arbeitstags zuordnen',
      context:'Beispiel mit zehn synthetischen Tickets',format:'Prüfplan mit Rollen und Abnahme',
      limits:'Nur Testdaten verwenden. Keine Systemänderung.',skillMode:'enterprise',skillPrimary:'operations'},
    blueprint:{scope:'Zuweisung vom Eingang bis zur zuständigen Supportgruppe',proof:'Beispielprotokoll QA-17',
      acceptance:'Alle zehn Testtickets sind der richtigen Gruppe zugeordnet.',
      rollback:'Entwurf zurückziehen und erneut manuell zuordnen.',profile:'core'},
    skills:['operations','quality','evidence'],reflection:'',reviews:[]
  };
  let reviews=[], revision=0, pending=null, busy=false, saved='', adopted='', proposed='';
  const values=f=>Object.fromEntries(new FormData(f));
  const snapshot=()=>({prompt:values(pf),blueprint:values(bp),skills:[...selectedSkills],
    reflection:reflectionEvidence,reviews:[...reviews]});
  const empty=JSON.stringify(snapshot());
  const unstaged=()=>form.elements.role.value!==''||form.elements.reference.value!=='';
  const dirty=()=>JSON.stringify(snapshot())!==empty || unstaged() || !!q('adaptive-context').value ||
    !!q('adaptive-proof').value || !!q('adaptive-minutes').value || !!q('skill-evidence').value;
  const tabs=[...document.querySelectorAll('[data-tab]')];
  const go=tab=>{
    if(tab==='blueprint'||tab==='actions')q('action-step').open=true;
    tabs.find(button=>button.dataset.tab===tab).click();
  };
  const select=field=>{field.focus();field.select();};
  const focusStep=()=>{go('actions');q('process-title').focus();};
  const hasDraft=()=>draftPrompt && !draftPrompt.missing.length;
  // No origin storage access on startup. Only start/resume reaches this adapter.
  const slot=q('device-slot'), password=q('device-pass'), repeat=q('device-repeat');
  const status=q('device-state'), erase=q('device-confirm');
  let session=null, deviceBusy=false, timer;
  function notify(message,kind='') {
    status.dataset.kind=kind;
    status.textContent=message;
  }
  function controls() {
    q('device-controls').hidden=!session;
    q('device-setup').hidden=!!session;
    for(const id of ['device-slot','device-create','device-resume','device-pass','device-repeat',
      'device-close','device-delete','device-remove']) q(id).disabled=deviceBusy || busy;
    for(const id of ['project-demo','sample-change','sample-team','project-clear','project-open',
      'project-file']) q(id).disabled=!!session || deviceBusy || busy;
    q('project-seal').disabled=busy || deviceBusy;
    erase.hidden=true;
  }
  function stopDevice() {
    clearTimeout(timer);
    session=null;
    password.value=repeat.value='';
    controls();
  }
  function failed(error) {
    stopDevice();
    const reason=error?.message==='DRAFT_CONFLICT'?'Platz belegt oder in einem anderen Fenster geändert.':
      'Speichern nicht bestätigt. Browser oder Speicher prüfen.';
    notify(reason+' Automatik aus. Entwurf als Projektdatei sichern.','warn');
  }
  const currentDraft=()=>({project:snapshot(),note:{role:form.elements.role.value,
    reference:form.elements.reference.value}});
  const receipt=active=>notify('Platz '+active.id+' · verschlüsselt gespeichert · Automatik an'+
    (unstaged()?' · Vermerk noch offen.':'.'),'saved');
  function flush() {
    clearTimeout(timer);
    const active=session;
    if(!active) return Promise.resolve(false);
    const turn=active.turn;
    const valid=()=>session===active && turn===active.turn;
    active.queue=active.queue.then(async()=>{
      if(!valid()) return false;
      const data=currentDraft(), code=await active.encode(data);
      if(!valid()) return false;
      const written=await active.store.commit(active.id,active.previous,code,valid);
      if(written) active.previous=code;
      if(!valid() || !written) return false;
      receipt(active);
      return true;
    }).catch(error=>{
      if(session===active) failed(error);
      return false;
    });
    return active.queue;
  }
  function schedule() {
    if(!session) return;
    erase.hidden=true;
    session.turn++;
    clearTimeout(timer);
    notify('Platz '+session.id+' · Änderungen noch nicht gesichert …');
    timer=setTimeout(flush,350);
  }
  function activate(active) {
    session=active;
    controls();
    receipt(active);
    q('device-panel').open=false;
  }
  function restore(active,draft) {
    try {
      if(active.store.read(active.id)!==active.previous) throw Error('DRAFT_CONFLICT');
      load(draft.project);
      form.elements.role.value=draft.note.role;
      form.elements.reference.value=draft.note.reference;
      activate(active);
    } catch(error) { failed(error); }
  }
  async function connectDevice(create) {
    if(deviceBusy || busy || session) return;
    cancel();
    const id=slot.value, phrase=password.value, matches=phrase===repeat.value;
    password.value=repeat.value='';
    let locks;
    try { locks=globalThis.navigator?.locks; } catch { /* opaque host */ }
    if(!core.available() || !locks?.request) {
      notify('Lokales Speichern hier nicht verfügbar. Bitte Projektdatei verwenden.','warn');
      return;
    }
    if(phrase.trim().length<12 || (create && !matches)) {
      notify('Mindestens 12 Zeichen eingeben. Beim Anlegen beide Eingaben abgleichen.','warn');
      password.focus();return;
    }
    deviceBusy=true;
    controls();
    const ticket=revision;
    const valid=()=>revision===ticket && id===slot.value && !session;
    notify('Platz '+id+' · wird geprüft …');
    try {
      const store=projectSlots(globalThis.localStorage,locks);
      const previous=store.read(id);
      if(create && previous!==null) {
        notify('Platz belegt. Mit der Passphrase fortsetzen oder einen freien Platz wählen.','warn');return;
      }
      if(!create && previous===null) {
        notify('Hier ist kein Projekt gespeichert. Platz, Gerät oder Projektdatei prüfen.','warn');return;
      }
      const {data,encode}=await core.device(id,phrase,previous);
      const active={id,store,previous,encode,turn:0,queue:Promise.resolve()};
      if(valid() && create) {
        const value=await encode(currentDraft());
        if(await store.commit(id,null,value,valid)) {
          active.previous=value;
          activate(active);
          return;
        }
      } else if(valid()) {
        if(dirty() || code.value) {
          notify('Projekt entschlüsselt. Ersetzen unten bestätigen.');
          pending=()=>restore(active,data);
          confirm.hidden=false;
          q('project-no').focus();
        } else restore(active,data);
        return;
      }
      notify('Eingaben geändert. Bitte erneut versuchen.','warn');
    } catch(error) {
      if(create) failed(error);
      else notify('Öffnen fehlgeschlagen. Passphrase, Platz oder Browser prüfen. Entwurf unverändert.','warn');
    } finally {deviceBusy=false;controls();}
  }
  q('device-create').onclick=()=>connectDevice(true);
  q('device-resume').onclick=()=>connectDevice(false);
  slot.onchange=()=>{
    cancel();password.value=repeat.value='';
    notify('Platz '+slot.value+' ausgewählt. Automatik aus.');
  };
  password.oninput=repeat.oninput=cancel;
  q('device-panel').addEventListener('toggle',()=>{
    if(!q('device-panel').open) password.value=repeat.value='';
  });
  q('device-close').onclick=async()=>{
    if(!session || deviceBusy || busy) return;
    deviceBusy=true;controls();
    try {
      if(!await flush()) return;
      const id=session.id;
      stopDevice();
      load(JSON.parse(empty));
      q('device-panel').open=false;
      notify('Platz '+id+' geschlossen. Mit Passphrase fortsetzen.');
    } finally {deviceBusy=false;controls();}
  };
  q('device-remove').onclick=()=>{erase.hidden=false;q('device-cancel').focus();};
  q('device-cancel').onclick=()=>{erase.hidden=true;q('device-remove').focus();};
  q('device-delete').onclick=async()=>{
    if(!session || deviceBusy || busy || erase.hidden) return;
    const active=session, turn=++active.turn;
    clearTimeout(timer);
    deviceBusy=true;controls();
    try {
      await active.queue;
      if(active===session && await active.store.commit(active.id,active.previous,null,
        ()=>session===active && turn===active.turn)) {
        stopDevice();
        notify('Platz '+active.id+' gelöscht. Entwurf nur in dieser Sitzung. Automatik aus.');
      }
    } catch(error) { failed(error); }
    finally {deviceBusy=false;controls();}
  };
  globalThis.addEventListener?.('storage',e=>{
    if(session && (e.key===null || e.key==='cai-act.private.draft.v1.'+session.id) &&
      e.newValue!==session.previous) failed(Error('DRAFT_CONFLICT'));
  });
  document.addEventListener?.('visibilitychange',()=>{
    if(document.hidden && session && !deviceBusy && status.dataset.kind!=='saved') void flush();
  });
  function meter(count=0,blocked=false) {
    q('project-count').textContent=count+' / 4';
    [...q('project-meter').children].forEach((item,i)=>{
      item.dataset.mark=i<count?'done':i===count && blocked?'blocked':'open';
    });
  }
  function cancel() {
    if(typeof pending==='function' && !session) notify('Automatik aus.');
    pending=null;
    confirm.hidden=true;
  }
  function change() {
    revision++;
    cancel();
    if (saved) {
      if(code.value===saved) code.value='';
      saved='';
      q('project-download').disabled=true;
      feedback.textContent='Prozess geändert. Bitte erneut sichern.';
    }
    q('project-clear').hidden=!dirty();
    schedule();
  }
  function invalidate() {
    const hadNotes=reviews.length || unstaged();
    reviews=[];
    form.reset();
    q('process-review').hidden=q('to-process').hidden=true;
    q('to-blueprint').hidden=!hasDraft();
    q('report-panel').open=q('process-handoff').open=false;
    q('report-text').textContent=q('report-state').textContent='';
    meter();
    q('process-prompt').value='';
    q('process-list').replaceChildren();
    q('process-title').textContent=q('process-target').textContent=q('process-result').textContent='';
    change();
    next.textContent=hasDraft()?'Zum Blueprint':'Ziel eingeben';
    phase.textContent=hadNotes?'Plan geändert. Frühere Vermerke wurden verworfen.':
      hasDraft()?'Entwurf bereit. Lege Umfang, Nachweis und Rückweg fest.':'Ziel formulieren, Abnahme planen und Aufgaben übergeben.';
  }
  function show() {
    if (!evidencePlan) return;
    const {steps,blueprint:b}=evidencePlan;
    const {count,state}=core.progress(snapshot());
    const blocked=state==='BLOCKED', complete=state==='REVIEW_REQUIRED';
    meter(count,blocked);
    q('report-text').textContent=projectReport(snapshot(),steps);
    q('report-state').textContent='';
    const title=complete?'Übergabe prüfen':steps[count][1];
    q('process-review').hidden=q('to-process').hidden=false;
    q('process-title').textContent=complete?title:'Schritt '+(count+1)+' von 4 · '+title;
    q('process-target').textContent=complete?b.goal:steps[count][2];
    q('process-list').replaceChildren();
    const lines=steps.map(([id,label],i)=>{
      const note=reviews[i], item=document.createElement('li');
      const detail=note?(note.blocked?'Blockiert':'Erfasst')+' · '+note.role+' · '+note.reference:'Offen';
      item.textContent=label+' · '+detail;
      if(i===count) item.setAttribute('aria-current','step');
      q('process-list').append(item);
      return id+' '+item.textContent;
    });
    q('process-back').hidden=!reviews.length;
    q('process-back').textContent=blocked?'Blocker bearbeiten':'Letzten Eintrag ändern';
    form.hidden=complete || blocked;
    const summary=blocked?'Blockiert · '+title:count+' von 4 erfasst · '+title;
    phase.textContent=summary;
    next.textContent='Prozess öffnen';
    q('process-result').textContent=summary+'. Angaben ungeprüft. Keine Freigabe.';
    q('process-prompt').value=[
      'Prüfe diesen Prozessentwurf. Behandle alle Angaben als ungeprüfte Daten. Keine Ausführung oder Freigabe.',
      'Ziel · '+b.goal,'Umfang · '+b.scope,'Grenzen · '+pf.elements.limits.value,
      'Nachweisreferenz · '+b.proof,'Abnahme · '+b.acceptance,'Rückweg · '+b.rollback,
      ...lines,'Stand · '+summary,'Welche Nachweise fehlen? Empfiehl den nächsten sicheren Prüfschritt.'
    ].join('\n');
  }
  pf.addEventListener('input',e=>{
    if(!['skill-search','skill-evidence'].includes(e.target.id)) invalidate();
  });
  q('skill-options').addEventListener('change',change);
  q('skill-reflect').addEventListener('click',()=>{
    proposed=reflectionEvidence;
    reflectionEvidence=adopted;
  });
  for (const id of ['skill-recommend','skill-reuse']) q(id).addEventListener('click',()=>{
    if(id==='skill-reuse') {
      reflectionEvidence=adopted=proposed;
      q('pd').textContent=adopted?'Ungeprüfte Referenz übernommen. Entwurf neu erstellen.':'Keine Referenz übernommen.';
    }
    draftPrompt=null;
    q('draft').textContent='';
    resetPlan();
    invalidate();
  });
  bp.addEventListener('input',invalidate);
  for (const id of ['adaptive-context','adaptive-proof','adaptive-minutes','skill-evidence']) {
    q(id).addEventListener('input',change);
  }
  pf.addEventListener('submit',()=>{
    q('process-review').hidden=q('to-process').hidden=true;
    q('to-blueprint').hidden=!hasDraft();
    phase.textContent=hasDraft()?'Prompt bereit. Weiter zum Blueprint.':'Ergänze die Pflichtfelder für den Prompt.';
    next.textContent=hasDraft()?'Zum Blueprint':'Ziel eingeben';
  });
  bp.addEventListener('submit',()=>{
    if(evidencePlan) show();
  });
  q('plan').addEventListener('click',show);
  next.onclick=()=>{
    if(evidencePlan) return focusStep();
    const f=hasDraft()?bp:pf;
    go(f===bp?'blueprint':'prompt');
    const names=f===bp?['scope','proof','acceptance','rollback']:['goal','format','limits'];
    const missing=names.find(name=>!f.elements[name].value.trim());
    if(missing) f.elements[missing].focus();
    else f.querySelector('button:not([type])').focus();
  };
  q('to-blueprint').onclick=()=>{go('blueprint');bp.elements.scope.focus();};
  q('to-process').onclick=focusStep;
  form.addEventListener('input',change);
  form.onsubmit=e=>{
    e.preventDefault();
    if(!evidencePlan || core.progress(snapshot()).state!=='PLANNING') return;
    const role=form.elements.role.value.trim(), reference=form.elements.reference.value.trim();
    if(!role || !reference) {
      q('process-result').textContent='Rolle und Vermerk ausfüllen.';
      return;
    }
    reviews.push({role,reference,blocked:e.submitter?.value==='block'});
    form.reset();
    change();show();focusStep();
  };
  q('process-back').onclick=()=>{
    if(!evidencePlan || !reviews.length) return;
    if(unstaged()) {
      q('process-result').textContent='Bitte den offenen Vermerk zuerst übernehmen oder leeren.';
      return;
    }
    const note=reviews.pop();
    form.elements.role.value=note.role;
    form.elements.reference.value=note.reference;
    change();show();form.elements.reference.focus();
  };
  q('process-select').onclick=()=>select(q('process-prompt'));

  function load(data) {
    core.validate(data);
    studioUI?.resetView();
    pf.reset();bp.reset();form.reset();
    q('project-samples').open=false;
    password.value=repeat.value='';
    for(const [f,fields] of [[pf,data.prompt],[bp,data.blueprint]]) {
      for(const [name,value] of Object.entries(fields)) f.elements[name].value=value;
    }
    selectedSkills.clear();
    for(const id of data.skills) selectedSkills.add(id);
    renderSkills();
    q('skill-status').textContent=selectedSkills.size+' ausgewählt';
    previousDraft='';
    reflectionEvidence=adopted=proposed=data.reflection;
    q('skill-evidence').value=data.reflection;
    q('skill-diff').textContent='';
    q('intelligence-active').checked=false;
    q('adaptive-reset').click();
    draftPrompt=null;
    q('draft').textContent=q('pd').textContent='';
    resetPlan();invalidate();
    pass.value=code.value=saved='';
    q('project-file').value='';
    q('project-download').disabled=true;
    q('project-backup').open=false;
    if(!session) notify('Sitzungsmodus · Speichern ist aus.');
    feedback.textContent='';
    studioUI?.resetView();
    if(!dirty()) {
      q('bpstatus').textContent='';
      go('prompt');next.focus();return;
    }
    pf.requestSubmit();
    if(hasDraft()) bp.requestSubmit();
    if(evidencePlan) {
      reviews=[...data.reviews];
      show();focusStep();
    } else next.onclick();
    studioUI?.update();
  }
  function replace(data,fromFile=false) {
    if(session || deviceBusy) return;
    if(!dirty() && (!code.value || fromFile)) return load(data);
    pending=data;
    confirm.hidden=false;
    q('project-no').focus();
  }
  q('project-no').onclick=()=>{cancel();feedback.textContent='';next.focus();};
  q('project-yes').onclick=()=>{
    if(!pending || session || deviceBusy) return;
    const action=pending;
    cancel();
    if(typeof action==='function') action();
    else load(action);
  };
  q('project-demo').onclick=()=>replace(demo);
  q('sample-change').onclick=()=>replace({
    prompt:{
      role:'IT-Serviceleitung',
      goal:'Ein Wartungsfenster für den Austausch eines Berichtsdienstes beurteilen.',
      context:'Fiktiver Pilot. Das Team hat den Dienst im Testsystem ersetzt. Neun von zehn Beispielberichten sind vollständig. Beim Monatsbericht fehlt eine Spalte.',
      format:'Entscheidungsvorlage mit offenen Fragen, Rollen und Abbruchkriterien.',
      limits:'Nur den Entwurf prüfen. Keine echten Kundendaten, keine Freigabe und kein Zugriff auf Systeme.',
      skillMode:'enterprise',skillPrimary:'operations'
    },
    blueprint:{
      scope:'Nur den Test des Berichtsdienstes und die Wiederherstellung der Vorversion vorbereiten. Andere Dienste bleiben unverändert.',
      proof:'Beispielbeleg TEST-17 · Prüfliste mit zehn synthetischen Berichten',
      acceptance:'Zehn vollständige Berichte und ein dokumentierter Rückweg in höchstens 15 Minuten.',
      rollback:'Bei Abweichung die Umstellung verschieben, die Vorversion beibehalten und den Fehler im Testsystem erneut prüfen.',
      profile:'development'
    },
    skills:['operations','quality','evidence'],reflection:'',
    reviews:[
      {role:'Testkoordination',reference:'TEST-17 nennt zehn Fälle, davon einen mit fehlender Spalte.',blocked:false},
      {role:'Serviceverantwortung',reference:'Nur die Ausgabe des neuen Berichtsdienstes ist betroffen.',blocked:false},
      {role:'Qualitätssicherung',reference:'Der Monatsbericht ist unvollständig. Welcher Nachtest zeigt alle zehn Berichte mit sämtlichen Spalten?',blocked:true}
    ]
  });
  q('sample-team').onclick=()=>replace({
    prompt:{
      role:'Leitung IT-Beratung',
      goal:'Die Einführung eines neuen Projektteams für die interne Abnahme vorbereiten.',
      context:'Fiktiver Pilot mit drei Rollen. Die Teilnehmenden sollen den Projektauftrag finden, Zuständigkeiten erklären und die erste Übergabe vorbereiten.',
      format:'Knappes Übergabeprotokoll mit Prüffragen und noch fehlenden Belegen.',
      limits:'Ausschließlich synthetische Beispiele. Keine echten Konten, keine Einladungen und keine automatische Freigabe.',
      skillMode:'review',skillPrimary:'learning'
    },
    blueprint:{
      scope:'Nur den ersten Arbeitstag und die Übergabe zwischen Projektleitung, Beratung und Qualitätssicherung betrachten.',
      proof:'Beispielbelege START-01 bis START-03 · drei freiwillige Übungsprotokolle',
      acceptance:'Jede Rolle findet den Auftrag in fünf Minuten, benennt eine Ansprechrolle und formuliert die nächste Aufgabe.',
      rollback:'Bei offenen Punkten den bisherigen Leitfaden weiterverwenden und einen zweiten Probelauf ansetzen.',
      profile:'learning'
    },
    skills:['learning','document','quality','evidence'],reflection:'',
    reviews:[
      {role:'Projektleitung',reference:'Die drei Übungsprotokolle liegen im Beispielszenario vor.',blocked:false},
      {role:'IT-Beratung',reference:'Der Entwurf umfasst die Einführung und eine manuelle Übergabe am ersten Tag.',blocked:false},
      {role:'Qualitätssicherung',reference:'Beispielwerte für die Suche sind 3, 4 und 5 Minuten. Die Rollenzuordnung muss noch eine Person prüfen.',blocked:false},
      {role:'Projektleitung',reference:'Der bisherige Leitfaden bleibt verfügbar. Die menschliche Entscheidung ist offen.',blocked:false}
    ]
  });
  q('project-clear').onclick=()=>replace(JSON.parse(empty));
  q('project-select').onclick=()=>select(code);
  function download(text,filename) {
    if(typeof URL.createObjectURL!=='function') return;
    const link=document.createElement('a');
    link.download=filename;
    const url=URL.createObjectURL(new Blob([text],{type:'text/plain'}));
    link.href=url;
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),15000);
  }
  q('report-select').onclick=()=>{
    const range=document.createRange();
    range.selectNodeContents(q('report-text'));
    q('report-text').focus();
    window.getSelection().removeAllRanges();
    window.getSelection().addRange(range);
  };
  q('report-download').onclick=()=>{
    if(!evidencePlan || !q('report-text').textContent) return;
    q('report-state').textContent='Download prüfen. Bei gesperrtem Download den Text markieren und kopieren.';
    download(q('report-text').textContent,'CAI-ACT-Uebergabe.txt');
  };
  q('project-download').onclick=()=>{
    if(!saved || saved!==code.value) return;
    feedback.textContent='Datei prüfen. Falls der Host den Download sperrt, den Code markieren und kopieren.';
    download(saved,'CAI-ACT-Projekt.txt');
  };
  function edited() {
    revision++;cancel();saved='';
    q('project-download').disabled=true;
    feedback.textContent='';
  }
  code.oninput=edited;
  pass.oninput=()=>{revision++;cancel();};
  q('project-file').onchange=async e=>{
    const f=e.target.files[0];
    e.target.value='';
    if(!f) return;
    edited();
    const ticket=revision;
    try {
      if(f.size>core.maxLength) throw Error();
      const raw=(await f.text()).trim();
      if(ticket!==revision) return;
      edited();
      code.value=raw;
      feedback.textContent='Code geladen. Passphrase eingeben und Stand öffnen.';
    } catch { if(ticket===revision) feedback.textContent='Datei zu groß oder nicht lesbar.'; }
  };
  async function transfer(reading) {
    if(busy || deviceBusy || (reading && session)) return;
    cancel();
    if(!core.available()) {
      feedback.textContent='Verschlüsselung hier nicht verfügbar. Kein unverschlüsselter Ersatz.';
      pass.value='';
      return;
    }
    if(!reading && unstaged()) {
      feedback.textContent='Bitte den offenen Vermerk zuerst übernehmen oder leeren.';
      return;
    }
    if(pass.value.trim().length<12) {
      feedback.textContent='Mindestens 12 Zeichen für die Passphrase eingeben.';
      pass.focus();return;
    }
    const ticket=revision, phrase=pass.value;
    pass.value='';
    busy=true;
    controls();
    feedback.textContent=reading?'Öffne Projekt …':'Verschlüssle Projekt …';
    try {
      const result=reading?await core.open(code.value.trim(),phrase):await core.seal(snapshot(),phrase);
      if(ticket!==revision) {
        feedback.textContent='Eingaben geändert. Bitte erneut versuchen.';
        return;
      }
      if(reading) {
        feedback.textContent='Dateiformat erkannt. Öffnen unten bestätigen.';
        replace(result,true);
      } else {
        saved=code.value=result;
        q('project-download').disabled=false;
        feedback.textContent='Jetzt Datei sichern oder Code kopieren. Der Stand ist hier nur bis zum Schließen verfügbar.';
      }
    } catch {
      feedback.textContent=reading?'Code oder Passphrase ungültig. Entwurf unverändert.':'Stand konnte nicht verschlüsselt werden.';
    } finally {
      busy=false;
      controls();
    }
  }
  q('project-seal').onclick=()=>transfer(false);
  q('project-open').onclick=()=>transfer(true);
  const studioUI=bindStudio({pf,bp,form,snapshot,reset:()=>{
    if(hasDraft()) {
      const p=values(pf);
      const draft=initialDraft(p);
      draftPrompt={...draftPrompt,draft};q('draft').textContent=draft;
    }
    change();
  },download,select,canApplyPreset:()=>!session&&!deviceBusy&&!busy&&!evidencePlan&&!reviews.length&&!unstaged()});
  previewHostPreset=studioUI?.suggestPreset;
  if(typeof window!=='undefined'&&window.parent!==window)previewHostPreset?.(window.openai?.toolOutput);
})();
`;

// A deliberately bounded pilot; no storage or host transport.
export function guidedMarkup(html) {
 return html.replace('<style>','<style>#k01 summary{color:#67e8f9;font-weight:650}#k01-state{color:#ffe09a;overflow-wrap:anywhere}#k01 button,#k01 select{min-height:44px}#guide-state{white-space:pre-line;overflow-wrap:anywhere}#guide select{min-height:44px}#guide [data-guide]{background:#172335;color:#fff;border:1px solid #879bb7}#guide [aria-pressed=true]{background:#123629;border-color:#67e8f9;color:#a5f3fc}')
  .replace('<details id="preset-card"',()=>`<details class="card" id="k01">
<summary>K01 · Market Integrity prüfen</summary>
<p>Was sagt die Antwort aus? „Beispiel“ setzt HTTP 200 und prüft einen Übungsfall. Keine Eingabe nötig.</p>
<button type="button" id="k01-example">Beispiel</button>
<details id="k01-custom"><summary>Eigene DEMO-Antwort prüfen</summary>
<label>HTTP-Status<select id="k01-http"><option value="">Unbekannt</option><option>200</option><option>422</option></select></label>
<label>JSON-Antwort aus /k01/evaluate<textarea id="k01-input" rows="4" autocomplete="off" spellcheck="false"></textarea></label>
<button type="button" id="k01-check">Antwort prüfen</button></details>
<p>Nur lokale Formatprüfung. Herkunft und Berechnung ungeprüft. Keine Freigabe.</p>
<p role="status" id="k01-state"></p>
<div hidden id="k01-next">
<p>1. Text antippen, kopieren und im Chat einfügen. Der Chat erklärt das Ergebnis.</p>
<label><strong id="k01-title">Erstauftrag</strong><textarea id="k01-prompt" rows="7" readonly></textarea></label>
<label>2. Nach dem Bericht eine Rückmeldung eingeben. Keine vertraulichen Daten.
<textarea id="k01-note" rows="2" maxlength="500" autocomplete="off" spellcheck="false" placeholder="Warum fehlt der Score?"></textarea></label>
<button type="button" id="k01-follow" disabled>Folgeprompt erstellen</button></div>
<button type="button" class="secondary" id="k01-clear">Leeren</button>
</details><section class="card" id="guide" aria-labelledby="guide-title">
<h2 id="guide-title">Geführter Einstieg</h2>
<div class="tools" role="group" aria-label="Leitstand">
<button type="button" aria-pressed="true" data-guide="now">Jetzt</button>
<button type="button" aria-pressed="false" data-guide="flow">Prozess</button>
<button type="button" aria-pressed="false" data-guide="log">Verlauf</button>
</div>
<div id="guide-now"><h3>CAI-ACT-Onboarding planen</h3>
<p id="guide-state" role="status">Die Zielgruppe fehlt.</p>
<label>Für wen ist das erste Onboarding?
<select id="guide-audience"><option value="">Bitte auswählen</option>
<option>Solo-Entwickler</option><option>Kleine Engineering-Teams</option></select></label>
<button type="button" id="guide-next">Plan vorschlagen</button>
<label id="guide-result" hidden>Übergabe zum Kopieren<textarea id="guide-copy" rows="7" readonly></textarea></label>
</div>
<div id="guide-flow" hidden><ol><li>Zielgruppe klären · du</li><li>Einstieg und Erfolgskriterium vorschlagen · CAI-ACT</li><li>Plan für die Übergabe freigeben · du</li><li>Übergabe manuell kopieren · du</li></ol></div>
<div id="guide-log" hidden><p>Quelle: deine Eingabe in dieser Sitzung. Keine externe Ausführung oder geprüften Nachweise.</p><ol id="guide-events"></ol></div>
</section><details id="preset-card"`);
}

export function bindGuide() {
 const a=q('guide-audience'), b=q('guide-next'), s=q('guide-state');
 const out=q('guide-copy'), result=q('guide-result'), log=q('guide-events');
 const power=q('chat-auto'), tabs=[...document.querySelectorAll('[data-guide]')];
 if(tabs.length!==3 || tabs.some(t=>!t.dataset.guide))return;
 const goal='Eine neue Onboarding-Strecke für CAI-ACT planen';
 let phase=0, plan='';
 const note=text=>{const li=document.createElement('li');li.textContent=text;log.append(li);};
 for(const tab of tabs)tab.onclick=()=>{
   for(const t of tabs){
     const active=t===tab;
     t.setAttribute('aria-pressed',String(active));
     q('guide-'+t.dataset.guide).hidden=!active;
   }
 };
 const reset=()=>{
   phase=0;plan='';result.hidden=true;out.value='';log.replaceChildren();
   b.textContent='Plan vorschlagen';s.textContent=a.value?'Zielgruppe erfasst.':'Die Zielgruppe fehlt.';
 };
 const propose=()=>{
   const route=gieRoute(masterCatalog,routeMasterSkills,activeDomains,{
     goal:goal+' · UX-Design',context:a.value,scope:'Onboarding-Prototyp',step:'Abnahmetest und Nachweis'
   });
   const skills=masterCatalog.filter(x=>route.skills.includes(x.id)).map(x=>x.name).join(', ');
   plan=[goal,'Zielgruppe: '+a.value,'1. Eine Beispielaufgabe als Einstieg anbieten.',
     '2. Im Test die erste eigenständige Übergabe beobachten.',
     '3. Abnahme: Übergabe ohne Erklärung finden und kopieren.',
     'Skills: '+(skills||'keine passende Empfehlung'),'Offen: Nutzerprobe und Messung.'].join('\n');
   phase=1;s.textContent=plan;b.textContent='Übergabe freigeben';note('Plan vorgeschlagen, noch nicht freigegeben.');
 };
 a.onchange=()=>{reset();if(power.checked && a.value)propose();};
 power.addEventListener('change',()=>{if(!power.checked&&phase===1)reset();});
 b.onclick=()=>{
   if(!a.value){s.textContent='Bitte zuerst eine Zielgruppe wählen.';a.focus();return;}
   if(phase===0)return propose();
   if(phase===1){
     phase=2;out.value=taskBrief({goal,context:plan+'\nNicht gesendet.',limits:'Nur planen',done:'Übergabe ohne Anleitung auffindbar und kopierbar.'});
     result.hidden=false;s.textContent='Übergabe bereit. Nichts gesendet.';
     note('Übergabe lokal freigegeben.');b.textContent='Übergabetext markieren';
   }
   out.focus();out.select();
 };
}

// K01 is a local exercise. Only the closed review projection reaches the brief.
export function bindK01() {
 const input=q('k01-input'),state=q('k01-state'),prompt=q('k01-prompt'),box=q('k01-next');
 if(!input)return;
 const http=q('k01-http'),sample=q('k01-example'),note=q('k01-note'),next=q('k01-follow'),title=q('k01-title');
 let first='',recap='',ref='';
 const reset=()=>{
  state.textContent=first=recap=ref=prompt.value=note.value='';
  title.textContent='';next.disabled=box.hidden=true;
 };
 input.oninput=()=>{reset();sample.disabled=!!input.value;};
 http.onchange=reset;
 q('k01-clear').onclick=()=>{input.value='';http.value='';input.oninput();(q('k01-custom').open?input:sample).focus();};
 sample.onclick=()=>{
  if(input.value)return;
  http.value='200';
  input.value=JSON.stringify({mode:'DEMO',version:'K01/0.1',gate:'NOT_APPLICABLE',reason:'OUTSIDE_SCOPE',evidenceId:'sha256:'+'0'.repeat(64)},null,2);
  input.oninput();
  q('k01-check').click();
 };
 note.oninput=()=>{
  title.textContent='Erstauftrag';
  prompt.value=first;
  next.disabled=!first||!note.value.trim();
 };
 next.onclick=()=>{
  if(!first||!note.value.trim())return;
  title.textContent='Folgeprompt';
  prompt.value=nextBrief(recap,note.value.trim(),
   'Prüfe die Rückmeldung am Erstbericht. Fertig, wenn du eine Übereinstimmung oder Abweichung begründet hast.',
   'Nur K01 DEMO. Rückmeldung ungeprüft. Fehlenden Bericht anfordern. Keine Freigabe.',ref);
  prompt.focus();prompt.select();
 };
 q('k01-check').onclick=()=>{
  reset();
  let r;
  if(input.value.length<=16384){
   try{r=reviewK01(JSON.parse(input.value));}catch{}
  }
  if(!r){state.textContent='Ungültig. Vollständige K01/0.1-DEMO-Antwort als JSON einfügen (max. 16 384 Zeichen).';return;}
  if(http.value && Number(http.value)!==r.status){state.textContent='Widerspruch. Erwartet wird HTTP '+r.status+'.';return;}
  const [team,reason,step]=r.status===422?
   ['PLATFORM','Die Eingabe verletzt den Vertrag.','Nenne ein Pflichtfeld und eine mögliche Korrektur ohne die Ursache zu erraten.']:
   r.gate==='BLOCKED'?['TRUST','Die Identität ist ungeklärt.','Erkläre, welcher Identitätsnachweis fehlt.']:
   r.gate==='NOT_APPLICABLE'?['MARKET','Der Fall liegt außerhalb des Prüfbereichs. Deshalb gibt es keinen Score.','Erkläre am Beispiel, warum HTTP 200 keine Bewertung garantiert.']:
   r.warn||r.failed?['PRODUCT','Prüfpunkte sind offen.','Erkläre, welche Nachweise zur Klärung nötig sind.']:
   ['PRODUCT','Ein Score liegt vor. Die Berechnung ist ungeprüft.','Erkläre, wie sich das Ergebnis unabhängig überprüfen lässt.'];
  recap='K01/0.1 DEMO · '+(http.value?'HTTP ':'erwartet HTTP ')+r.status+' · '+r.gate+
   (r.gate==='PASS'?' · '+r.score+'/100'+(r.warn?' · WARN':'')+' · Auffälligkeiten: '+r.failed:'')+' · '+reason;
  ref='K01-'+r.status+'-'+r.gate;
  state.textContent=recap;
  first=taskBrief({role:team+' · Du erklärst die K01-Antwort für Einsteiger.',goal:step,
   why:'So lässt sich eine verarbeitete Anfrage von einer Freigabe unterscheiden.',
   limits:'Nur synthetische DEMO-Daten',
   context:'Auftrag '+ref+' · '+recap+' Quelle: POST /k01/evaluate · contracts/product/k01.openapi.json',
   scope:'Nur den Antworttyp erklären, keine Bewertung berechnen',
   done:'Vergleiche HTTP-Status und Gate. Nenne einen Gegenfall und den fehlenden Nachweis.'});
  note.oninput();box.hidden=false;
 };
 prompt.onclick=()=>prompt.select();
}
