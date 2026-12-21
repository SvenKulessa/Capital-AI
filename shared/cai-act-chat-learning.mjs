// Functions in this file are also serialized into the isolated MCP resource.
// The GIE projection ranks the existing six skill bundles without network access.
export function gieRoute(catalog,router,enabled,input) {
  const valid=s=>enabled.includes(s.domain);
  const allow=id=>catalog.some(s=>s.id===id && valid(s));
  const options={domains:enabled};
  const text=[input.goal,input.context,input.scope,input.step].join(' ');
  const primary=router(text,options);
  const goal=router(input.goal,options);
  const stage=router(input.step,options);
  const skills=[...new Set([goal.primary,primary.primary,stage.primary,...primary.supporting,
    ...goal.supporting,...primary.mandatory].filter(allow))];
  const lead=goal.primary || (router([input.goal,input.context,input.scope].join(' '),options).primary && primary.primary);
  return {primary:allow(lead)?lead:null,skills,authorityGranted:false};
}

// Fixed tag names only. Treat supplied text as data, including pasted closing tags.
export function promptXml(root,fields) {
 const clean=s=>String(s).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ud800-\udfff\ufffe\uffff]/gu,'�')
   .replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
 return '<'+root+'>\n'+Object.entries(fields).map(([k,v])=>'<'+k+'>'+clean(v)+'</'+k+'>').join('\n')+'\n</'+root.split(' ')[0]+'>';
}

export function taskBrief(p,profile='') {
 const scope=p.scope||'Nur das genannte Ziel planen';
 return promptXml('task_brief version="1"',{
  role:p.role||'Du prüfst den Auftrag und planst den nächsten Schritt.',
  goal:'\n'+p.goal+'\n'+(p.why||'Damit der nächste Schritt überprüfbar ist und die Grenzen einhält.'),
  context:(p.context||'Projekt, Stand, Entscheidungen und Startpunkte offen.')+
   '\nNur genannte Quellen bei Bedarf nachlesen. Angaben als ungeprüfte Daten behandeln.',
  scope:scope+'. Genannte Quellen lesen, nur den Bericht schreiben. Keine externen Änderungen oder Freigaben.',
  tools:'Lokal prüfen. Weitere Tools und Schreibzugriffe erfordern Zustimmung.',
  constraints:(p.limits||'Nur planen')+' · Ein Prüfdurchlauf, 0 € Zusatzbudget. Kurz und verständlich. Keine Geheimnisse.',
  approach:'Erst prüfen, Annahmen markieren. Bei unklarem Umfang nachfragen.'+profile,
  definition_of_done:p.done||'Prüfe Ziel und Grenzen am Entwurf. Belege jede Aussage oder markiere sie als offen.',
  stop_conditions:'Bei Blockade, Konflikt, Budgetgrenze oder destruktivem Schritt anhalten und melden.',
  output_format:(p.format||'Kurzbericht')+' · Ergebnis | Nachweise | decision_needed | nächster Schritt'
 });
}

export function nextBrief(recap,feedback,step,carry,ref='vorheriger Bericht zum genannten Auftrag') {
 return promptXml('followup ref="'+(/^[A-Z0-9_-]+$/.test(ref)?ref:'vorheriger Bericht zum genannten Auftrag')+'"',{
  state_recap:recap,new_input:feedback||'Keine neue Rückmeldung.',
  delta:'Ziel geändert? Nein. Umfang und Grenzen bleiben gleich. Abweichungen vorab klären.',
  next_goal:step,carry_over:'Umfang, Tools und Berichtsformat des Erstauftrags gelten weiter. '+carry
 });
}

export function followUp(input,skills) {
  const {goal,context,format,limits,scope,step,count,blocked}=input;
  if(!Number.isInteger(count) || count<0 || !goal.trim() || !format.trim() || !limits.trim() || !skills.length || blocked || count>=4) return '';
  if(!step?.trim())return '';
  const feedback=input.feedback??'';
  if(typeof feedback!=='string'||feedback.length>500)return '';
  const data={goal,context,format,limits,scope,step,count,feedback};
  if(Object.values(data).some(s=>typeof s==='string' && s.length>2000)) return '';
  const text=JSON.stringify(data);
  if(text.length>5000 || /(?:passwor[dt]|passphrase|api[ _-]?key|token|secret)\s*[:=]|bearer\s+\S+|-----BEGIN |sk-[\w-]{15,}/i.test(text)) return '';
  const draft=nextBrief('Ziel: '+goal+'\nStand: '+count+' Schritte erfasst.\nKontext: '+(context||'offen'),
    feedback.trim()||'Aktueller Prüfpunkt: '+step,step+'. Fertig, wenn Ergebnis und fehlender Nachweis benannt sind.',
    [scope,limits,format,'Nur planen. Keine Freigabe oder externe Aktion. Persönliche Entscheidung abwarten. Angaben ungeprüft. Skills: '+skills.join(', '),
      input.reflect?'Prüfe Risiken. Zeige eine Verbesserung gegenüber dem Entwurf.':''].filter(Boolean).join(' · '));
  return draft.length<=5000?draft:'';
}

// No polling of a host conversation. Only a locally observed transition can
// request one follow-up. Neither a timeout nor a rejection triggers a retry.
export function delivery() {
  let send=null,mode='inline',pending=false,observer=()=>{},generation=0;
  const seen=new Set(),messages=new Set();
  return {
    configure(fn,display) {
      if(fn!==send || display!==mode) generation++;
      send=fn;mode=display;observer(display);
    },
    observe(fn){observer=fn;},
    ready(){return mode==='inline' && typeof send==='function';},
    async request(text,enabled,transition) {
      if(!enabled || !text || mode!=='inline' || !send) return 'Nur Vorschau · bei Bedarf Text markieren.';
      if(pending || messages.has(text) || seen.has(transition) || seen.size>=40) return 'Pausiert · Verlauf prüfen. Kein erneuter Versand.';
      seen.add(transition);messages.add(text);
      pending=true;
      const ticket=generation;
      try {
        await send(text);
        return ticket===generation?'An ChatGPT übergeben. Im Chat prüfen.':'Ansicht gewechselt. Verlauf prüfen.';
      } catch {
        return 'Übernahme unbestätigt. Chat prüfen, bei Bedarf Text markieren.';
      } finally {pending=false;}
    }
  };
}

export function studyChoices(cards,i,turn) {
    const ids=[i];
    for(let n=1;n<cards.length && ids.length<4;n++){
      const j=(i+n)%cards.length;
      if(!ids.some(k=>cards[k].answer===cards[j].answer)) ids.push(j);
    }
    // Stable ordering for replay, with a different correct position on each turn.
    ids.splice((i*3+turn+1)%ids.length,0,ids.shift());
    ids.push(-1);
    return ids;
}

// A portable training log is replayed to calculate all numbers. Never accept
// scores, account identities or a fabricated badge as authoritative input.
export function replayStudy(deck,grade) {
  const check=ok=>{if(!ok) throw Error('INVALID_STUDY');};
  const keys=(o,list)=>o && typeof o==='object' && !Array.isArray(o) && Object.keys(o).sort().join(',')===list;
  const text=(s,n)=>typeof s==='string' && s.trim() && s.length<=n && !/[\x00-\x1f]/.test(s);
  check(keys(deck,'cards,events,schema') && deck.schema==='CAI-LEARN-1');
  check(Array.isArray(deck.cards) && deck.cards.length>0 && deck.cards.length<=100);
  check(Array.isArray(deck.events) && deck.events.length<=2000);
  const terms=new Set();
  for(const item of deck.cards) {
    check(keys(item,'answer,term') && text(item.term,160) && text(item.answer,800));
    check(!terms.has(item.term));terms.add(item.term);
  }
  const scores=deck.cards.map(()=>null),series=[];
  let right=0,time=0,streak=0,best=0;
  for(const event of deck.events) {
    check(Array.isArray(event) && event.length===3);
    const [i,choice,at]=event;
    check(Number.isInteger(i) && i>=0 && i<scores.length && Number.isInteger(choice) &&
      choice>=-1 && choice<scores.length && Number.isSafeInteger(at) && at>time && at<8640000000000000-16*86400000);
    check(studyChoices(deck.cards,i,series.length).includes(choice));
    time=at;
    const ok=i===choice;
    scores[i]=grade(scores[i],ok,at);
    right+=Number(ok);streak=ok?streak+1:0;best=Math.max(best,streak);
    series.push(Math.round(100*right/(series.length+1)));
  }
  const boxes=[0,0,0,0,0];
  scores.forEach(s=>boxes[(s?.box??1)-1]++);
  return {scores,series,right,best,boxes,total:series.length,covered:scores.filter(Boolean).length};
}

export function studioMarkup(html) {
  const style=`
#studio,#learn{overflow-wrap:anywhere}
#studio .switch,#studio .bundle{display:flex;align-items:center;gap:8px;min-height:44px;margin:0}
#studio .switch{font-weight:700;color:#9be7b9}
#studio input[type=checkbox]{width:20px;height:20px;flex-shrink:0;accent-color:#67e8f9}
#studio-bundles{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,145px),1fr));gap:4px}
#studio .bundle{font-size:.875rem;background:#131f39;border:1px solid #485b7b;padding:4px 8px}
#studio select,#learn select,#learn input,#learn input::file-selector-button{min-height:44px}
#studio button,#learn button{max-width:100%;overflow-wrap:anywhere;font-size:.925rem}
#studio p,#learn p{margin:6px 0}
#studio summary,#learn summary,#chooser summary{color:#67e8f9;font-weight:650}
#study-face{border:1px solid #67e8f9;padding:14px;background:#10213b;margin:10px 0}
#study-term{color:#fff;font-size:1.35rem;margin:6px 0}
#study-options{display:grid;gap:7px}
#study-options button{text-align:left}
#study-score,#study-route{color:#9be7b9;font-weight:650}
#study-chart{display:block;width:100%;height:auto}
#study-stats{border-top:1px solid #52647a;padding-top:10px}
#study-stats h3{margin:4px 0}
#study-live,#chat-status{color:#ffda8b}
#studio select,#learn select,#chooser select{min-height:44px}
#studio details,#learn details{border-top:1px solid #445576;margin-top:8px}
#studio textarea,#learn textarea{font-size:1rem}
#action-entry{grid-template-columns:1fr;margin:8px 0}
#action-entry button{justify-content:space-between;font-size:1rem;padding:10px 12px}
#action-entry button span{margin-right:auto}
#action-entry button svg:last-child{width:18px}
#action-top{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
#action-power{position:relative;display:inline-flex;align-items:center;gap:8px;min-height:44px;margin:0;padding:4px 10px;background:#172335;border:1px solid #879bb7;border-radius:20px;cursor:pointer;font-weight:700}
#chat-auto{position:absolute;inset:0;opacity:0;width:100%;height:100%;margin:0;cursor:pointer}
#action-power:focus-within{outline:2px solid #67e8f9;outline-offset:3px}
#action-power:has(:disabled){opacity:.7;cursor:default}
#action-power-dot{width:10px;height:10px;border-radius:50%;background:#fb7185;flex:none}
#action-power:has(:checked) #action-power-dot{background:#4ade80}
#action-power-dot[data-pulse]{animation:power-pulse 900ms ease-in-out 2}
@keyframes power-pulse{50%{opacity:.42}}
@media(prefers-reduced-motion:reduce){#action-power-dot[data-pulse]{animation:none}}
@media(forced-colors:active){#action-power-dot{forced-color-adjust:none}}
#action-step,#project-fold,#studio{margin:8px 0}
#action-step>summary,#project-fold>summary{padding-left:8px;color:#67e8f9;background:#101827}
#prompt h2,#actions h2{color:#67e8f9}
#prompt textarea[name=goal]{min-height:84px}
#prompt-settings{margin:8px 0;border-top:1px solid #52647a}
#prompt-settings>summary{color:#67e8f9;font-weight:650}
#prompt-settings[open]{margin-bottom:14px}
#preset-card select,#preset-card button{min-height:44px}
#draft:empty,#gie-route:empty,#chat-review:empty,#chat-status:empty{display:none}
`;
  const panel=`
<details class="card" id="studio">
<summary>Skills, Domänen und Folgeprompt</summary>
<p id="chat-info" class="hint">Der Modus bereitet lokal vor. Versand bleibt manuell.</p>
<details id="domain-panel"><summary id="domain-summary">6 Domänen · 30 Skills</summary>
<div id="studio-bundles"></div><p class="hint">Die Auswahl steuert Empfehlungen und Entwürfe. Schutzregeln gelten immer.</p></details>
<p id="gie-route" role="status"></p>
<details id="chat-preview"><summary>Folgeprompt prüfen</summary>
<label>Rückmeldung zum letzten Bericht (optional, nur diese Sitzung)<textarea id="chat-feedback" rows="2" maxlength="500" autocomplete="off"></textarea></label>
<label>Folgeprompt<textarea aria-label="Folgeprompt" id="chat-prompt" rows="5" readonly></textarea></label>
<div class="tools"><button id="chat-manual" type="button">Im Chat anfragen</button><button type="button" class="secondary" id="chat-copy">Text markieren</button></div></details>
<p id="chat-status" role="status"></p><p id="chat-review" class="hint" role="status"></p>
</details>
<div hidden><details class="card" id="learn"><summary>Learning Hub · Karteikasten &amp; Lernanalyse</summary>
<p class="hint">Lokales Training. Die Ergebnisse sind Übungswerte. Dein Konto bleibt unverändert.</p>
<details><summary>Karten aus dem Profil übernehmen</summary>
<p>Im Profil unter „Mein Lernfeld“ die CAI-ACT-Datei sichern und hier öffnen. Die Auswahl ersetzt die aktuelle Runde erst nach Bestätigung.</p>
<label>Eigene Lerndatei <input type="file" id="study-file" accept=".json,application/json"></label>
<div id="study-confirm" hidden><button type="button" id="study-load">Runde ersetzen</button>
<button type="button" class="secondary" id="study-cancel">Abbrechen</button></div>
<p id="study-file-status" role="status"></p></details>
<label>Aktive Karte<select id="study-index"></select></label>
<div id="study-face">
<small id="study-route"></small><h3 id="study-term" tabindex="-1"></h3>
<div id="study-options"></div><p id="study-live" role="status"></p>
<button type="button" id="study-next" hidden>Weiterlernen</button></div>
<div id="study-stats"><h3>Dein Lernfortschritt</h3><p id="study-score" role="status"></p>
<svg id="study-chart" viewBox="0 0 320 142" role="img" aria-label="Verteilung auf fünf Fächer und Trefferquote im Verlauf"></svg>
<p id="study-label" class="hint"></p></div>
<details><summary>Erfolge im Chat besprechen</summary><p>Nur Kennzahlen der Runde, keine Karteninhalte.</p>
<label>Lernbericht<textarea id="study-summary" readonly rows="4" aria-label="Lernbericht"></textarea></label>
<div class="tools"><button type="button" id="study-send">Im Chat besprechen</button>
<button type="button" class="secondary" id="study-copy">Text markieren</button></div>
<p role="status" id="study-delivery"></p></details>
<p class="hint">Eigene Datei mit Begriffen und Antworten im Klartext aufbewahren. Beim Schließen geht die ungesicherte Runde verloren.</p>
<button type="button" id="study-export" class="secondary">Lernstand sichern</button>
</details></div>`;
  const power='<label id="action-power"><input type="checkbox" role="switch" id="chat-auto" aria-label="Persistent Mode" aria-describedby="chat-info"><span id="action-power-dot" aria-hidden="true"></span><span id="action-power-label" aria-hidden="true">Aus</span></label>';
  return html.replace('CAI-ACT · Prozesspilot</title>','CAI-ACT · Action Intelligence Center</title>').replace('</style>',style+'</style>')
    .replace(/<div id="display-controls"[\s\S]*?<\/nav>/,()=>`<div id="action-top"><small>Folgeprompt vorbereiten · UI Fokus 1</small>${power}</div>
<nav id="action-entry" aria-label="Hauptfunktion"><button type="button" data-tab="prompt" aria-pressed="true"><svg aria-hidden="true" focusable="false" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#67E8F9" stroke-width="2"><circle cx="5" cy="5" r="3"/><circle cx="19" cy="19" r="3"/><path d="M8 5h11v7m-3-3 3 3 3-3M5 8v11h8"/></svg><span>Action Intelligence</span><svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m9 6 6 6-6 6"/></svg></button></nav>
<details id="action-step"><summary>Planungsschritte</summary><div class="tools"><button type="button" data-tab="blueprint" aria-pressed="false">Blueprint</button><button type="button" data-tab="actions" aria-pressed="false">Prozess &amp; Nachweise</button></div></details><div hidden><button type="button" data-tab="analytics">Analytics</button></div>`)
    .replace('<details id="action-step">',`<details id="preset-card" class="card"><summary>Vorlagen</summary><label>Vorlage <select id="preset-picker"><option value="">Bitte auswählen</option></select></label><p id="preset-preview" class="hint" role="status"></p><button id="preset-apply" type="button" disabled>In dieser Workbench übernehmen</button></details><details id="action-step">`)
    .replace('<section class="card" id="project"','<details id="project-fold"><summary>Projekt sichern oder öffnen</summary><section class="card" id="project"')
    .replace('<section id="prompt" class="card"><h2>Prompt Intelligence</h2>','</details><section id="prompt" class="card"><h2>Aufgabe formulieren</h2>')
    .replace(/<p class="hint">Aus deinen Angaben[\s\S]*?<form id="pf">/, '<p class="hint">Beschreibe dein Ziel. Der Entwurf bleibt lokal, bis du ihn bewusst übernimmst.</p><form id="pf">')
    .replace('<section id="analytics"','<div hidden><section id="analytics"')
    .replace('</main>','</div>'+panel+'</main>')
    .replace('Persistent Mode · lokal fortsetzen','Projektspeicher · lokal fortsetzen')
    .replace('<p>Skills auswählen. Favoriten bleiben lokal.</p>',
      '<label>Ergänzende Skills<select id="extra-skill"><option value="">Skill hinzufügen oder entfernen</option></select></label><p id="skill-picks"></p><details id="chooser"><summary>Suche und Favoriten</summary>')
    .replace('<p id="skill-primary-description"','</details><p id="skill-primary-description"')
    .replace('<fieldset>','<fieldset id="skill-fields">')
    .replace(/(<form id="pf">)([\s\S]*?)(<label>Ziel <textarea[^>]*><\/textarea><\/label>)([\s\S]*?)(<div class="tools"><button>Entwurf erstellen)/,
      '$1$3<details id="prompt-settings"><summary>Rolle, Kontext und Skills</summary>$4$2<label class="intelligence-switch"><input type="checkbox" id="intelligence-active"> Weitere Entwurfsvarianten</label></details>$5')
    .replace('<h2>Action Intelligence</h2>','<h2>Prozess &amp; Nachweise</h2>')
    .replace('<textarea name="context"', '<textarea placeholder="Projekt, Stand, Entscheidungen, Startpunkte und Quellen" name="context"')
    .replace('<textarea name="goal"', '<textarea placeholder="Was soll unter welcher Grenze erreicht werden und warum?" name="goal"')
    .replace('<input name="format" maxlength="2000">','<input name="format" maxlength="2000" value="Konkreter nächster Schritt">')
    .replace('<textarea name="limits" maxlength="2000"></textarea>','<textarea name="limits" maxlength="2000">Nur planen. Nichts automatisch ausführen.</textarea>');
}

export function bindStudio({pf,bp,form,snapshot,reset,download,select,canApplyPreset}) {
  if(!document.createElementNS || !pf.elements?.goal) return;
  const auto=q('chat-auto'), summary=q('domain-summary'), primary=q('skill-primary'), extra=q('extra-skill');
  const chat=q('chat-status'), preview=q('chat-prompt'), feedback=q('chat-feedback');
  const domains=[...new Set(masterCatalog.map(s=>s.domain))];
  const switches=new Map();
  let inline=true,changeNo=0,settledPreview='';
  const manual=()=>!auto.checked || !inline;
  const allowed=()=>masterCatalog.filter(s=>activeDomains.includes(s.domain));
  const names=ids=>allowed().filter(s=>ids.includes(s.id)).map(s=>s.name);
  function options() {
    const ids=allowed().map(s=>s.id);
    for(const o of primary.options) if(o.value) o.hidden=o.disabled=!ids.includes(o.value);
    while(extra.options.length>1) extra.remove(1);
    for(const s of allowed()) extra.add(new Option((selectedSkills.has(s.id)?'✓ ':'')+s.name,s.id));
    q('skill-status').textContent=selectedSkills.size+' ausgewählt';
    q('skill-picks').textContent=names([...selectedSkills]).join(' · ');
    extra.value='';
    summary.textContent=activeDomains.length+' Domänen · '+ids.length+' Skills';
  }
  function calculate() {
    const {prompt:p,reviews}=snapshot();
    const blocked=!!reviews.at(-1)?.blocked, count=reviews.length-Number(blocked);
    const step=evidencePlan?.steps[count]?.[1]??(count===4?'Abschluss':'Blueprint vorbereiten');
    const input={...p,scope:evidencePlan?.blueprint.scope??'',step,count,blocked:blocked||evidencePlan?.steps[count]?.[3]==='OWNER_REVIEW_REQUIRED'};
    const route=gieRoute(masterCatalog,routeMasterSkills,activeDomains,input);
    const skills=manual()?[primary.value,...selectedSkills]:route.primary?route.skills:[];
    const labels=names(skills);
    q('gie-route').textContent=(manual()?'Manuell':'GIE')+' · '+(labels.join(' · ')||'Kein eindeutiger Skill');
    const prompts=allowed().filter(s=>skills.includes(s.id)).map(s=>s.name+' · '+s.instruction);
    const candidate=followUp({...input,feedback:feedback.value,reflect:auto.checked},prompts);
    preview.value=candidate;
    q('chat-manual').disabled=!preview.value || !inline;
    q('chat-copy').disabled=!preview.value;
    return route;
  }
  function layout() {
    q('skill-fields').hidden=!manual();
    auto.disabled=!inline;
    q('action-power-label').textContent=auto.checked?'An':'Aus';
    q('chat-info').textContent=!inline?'Manuelle Auswahl in dieser Ansicht. Chatversand pausiert.':
      (auto.checked?'An. ':'Aus. ')+'Der Modus bereitet lokal vor. Prüfe den Vorschlag und sende ihn nur bewusst im Chat.';
    options();calculate();
  }
  function update() {
    changeNo++;
    chat.textContent='';
    calculate();
  }
  function stageReview() {
    update();
    const current=preview.value;
    if(!auto.checked||!current){
      settledPreview='';
      q('chat-review').textContent='';
      return;
    }
    const diff=reflectSkillPrompt(settledPreview,current,'');
    q('chat-review').textContent='Lokale Prompt-Prüfung · '+diff.added.length+
      ' Zeilen neu · '+diff.removed.length+' entfernt. Keine Freigabe und kein Versand.';
    settledPreview=current;
  }
  function applyRoute() {
    if(manual()) return;
    const r=calculate();
    primary.value=r.primary??'';
    selectedSkills.clear();
    if(r.primary) for(const id of r.skills) if(id!==r.primary) selectedSkills.add(id);
    renderSkills();options();
  }
  async function advance() {
    calculate();
    if(!preview.value) {
      chat.textContent='Pausiert · Auswahl, Pflichtfelder, sensible Angaben oder offene Entscheidung prüfen.';
      return;
    }
    const turn=changeNo;
    chat.textContent='Chat wird angefragt …';
    const result=await bridge.request(preview.value,true,
      'plan-'+turn+'-'+(evidencePlan?'review':'prompt'));
    if(turn===changeNo) chat.textContent=result;
  }
  for(const domain of domains) {
    const label=document.createElement('label'), box=document.createElement('input');
    label.className='bundle';box.type='checkbox';box.checked=true;
    switches.set(domain,box);
    label.append(box,domain+' · '+masterCatalog.filter(s=>s.domain===domain).length);
    q('studio-bundles').append(label);
    box.onchange=()=>{
      activeDomains=domains.filter(d=>switches.get(d).checked);
      const ids=allowed().map(s=>s.id);
      if(!ids.includes(primary.value)) primary.value='';
      for(const id of selectedSkills) if(!ids.includes(id)) selectedSkills.delete(id);
      renderSkills();options();refreshAdaptive();
      reset();update();
    };
  }
  extra.onchange=()=>{
    if(!extra.value) return;
    if(selectedSkills.has(extra.value)) selectedSkills.delete(extra.value);
    else selectedSkills.add(extra.value);
    renderSkills();options();update();refreshAdaptive();
  };
  auto.onchange=()=>{const dot=q('action-power-dot');dot.removeAttribute('data-pulse');void dot.offsetWidth;dot.setAttribute('data-pulse','');if(!auto.checked){settledPreview='';q('chat-review').textContent='';}update();layout();chat.textContent=auto.checked?'Folgeprompt wird lokal vorbereitet.':'Persistent Mode aus.';};
  bridge.observe(mode=>{inline=mode==='inline';if(!inline) auto.checked=false;update();layout();});
  q('chat-copy').onclick=()=>select(preview);
  q('chat-manual').onclick=e=>{if(e?.isTrusted&&navigator.userActivation?.isActive)void advance();};
  feedback.oninput=update;
  for(const f of [pf,bp,form]) f.addEventListener('input',()=>{feedback.value='';update();});
  pf.addEventListener('change',()=>{options();calculate();});
  pf.addEventListener('submit',applyRoute,true);
  pf.addEventListener('submit',()=>{
    if(!pf.elements.format.value.trim()||!pf.elements.limits.value.trim())q('prompt-settings').open=true;
  });
  for(const id of ['skill-recommend','skill-reuse','process-back']) q(id).addEventListener('click',()=>{options();update();});
  // Without a verified host completion and conversation binding, even a
  // completed local planning phase only updates the preview.
  for(const f of [pf,bp,form]) f.addEventListener('submit',stageReview);
  document.querySelector('#action-entry button').addEventListener('click',()=>pf.elements.goal.focus());
  const picker=q('preset-picker'), presetApply=q('preset-apply'), notice=q('preset-preview');
  let chosenByUser=false, suggested=false;
  for(const [id,p] of Object.entries(privatePresets)) picker.add(new Option(p.label,id));
  const selectedPreset=()=>Object.hasOwn(privatePresets,picker.value)?privatePresets[picker.value]:null;
  const previewPreset=()=>{
    const p=selectedPreset();
    presetApply.disabled=!p||auto.checked;
    notice.textContent=p?p.label+' · '+p.domains.join(', ')+' · '+
      p.skills.map(x=>masterCatalog.find(s=>s.id===x)?.name??x).join(', ')+
      (auto.checked?' · Zum Übernehmen zuerst Modus An/Aus auf Aus stellen.':' · Ändert Modus, Skills und Domänen in dieser Sitzung; kein Versand.'):'';
  };
  picker.onchange=()=>{chosenByUser=true;previewPreset();};
  auto.addEventListener('change',previewPreset);
  presetApply.onclick=event=>{
    if(!event.isTrusted||auto.checked)return;
    if(!canApplyPreset()) {
      notice.textContent='Aktiver Prozess oder Gerätespeicher. Öffne eine neue Workbench, um die Vorlage zu übernehmen.';
      return;
    }
    const p=selectedPreset();
    if(!p||!p.skills.every(id=>masterCatalog.some(s=>s.id===id&&p.domains.includes(s.domain))))return;
    chosenByUser=true;
    for(const [domain,box] of switches) box.checked=p.domains.includes(domain);
    activeDomains=[...p.domains];
    q('skill-mode').value=p.mode;
    primary.value=p.skills[0];
    selectedSkills.clear();
    for(const id of p.skills.slice(1)) selectedSkills.add(id);
    renderSkills();
    // Use the ordinary form invalidation path; never keep an old draft valid.
    q('skill-mode').dispatchEvent(new Event('input',{bubbles:true}));
    options();refreshAdaptive();update();
    q('pd').textContent='Vorlage übernommen. Entwurf neu erstellen.';
    notice.textContent=p.label+' übernommen. Ziel und Kontext bleiben unverändert; nichts gesendet.';
  };
  function suggestPreset(output) {
    if(chosenByUser||suggested||output?.execution!=='NOT_EXECUTED'||
       output?.mode!=='PRIVATE_OWNER_PLANNING_ONLY'||typeof output.preset!=='string'||
       !Object.hasOwn(privatePresets,output.preset))return;
    suggested=true;picker.value=output.preset;q('preset-card').open=true;previewPreset();
  }
  const resetView=()=>{
    feedback.value='';
    auto.checked=false;changeNo++;settledPreview='';q('chat-review').textContent='';
    const ids=allowed().map(s=>s.id);
    if(!ids.includes(primary.value)) primary.value='';
    for(const id of selectedSkills) if(!ids.includes(id)) selectedSkills.delete(id);
    renderSkills();
    chat.textContent='';layout();
  };
  resetView();
  bindStudy(download,select);
  return {resetView,update,suggestPreset};
}

export function bindStudy(download,select) {
  let deck={schema:'CAI-LEARN-1',cards:starterCards,events:[]}, pending=null, serial=0, readSerial=0;
  const index=q('study-index'), file=q('study-file'), output=q('study-live');
  const stats=()=>replayStudy(deck,nextLeitnerReview);
  const title=q('study-term'), answers=q('study-options');
  const confirm=q('study-confirm'), notice=q('study-file-status');
  const number=()=>Number(index.value);
  const cancel=()=>{pending=null;confirm.hidden=true;serial++;};
  function renderStats() {
    const r=stats(), pct=r.total?r.series.at(-1)+' %':'noch keine Wertung';
    const next=r.scores[number()]?.nextReviewAt;
    const message=r.right+' von '+r.total+' richtig · '+pct+' · beste Serie '+r.best;
    q('study-score').textContent=message;
    q('study-label').textContent=r.covered+' von '+deck.cards.length+' Karten bearbeitet. Fach 1–5: '+
      r.boxes.join(' / ')+'. Verlauf der kumulierten Trefferquote für bis zu 20 Antworten.';
    q('study-summary').value='CAI-ACT · lokales Training, ungeprüft. '+message+'. '+
      r.covered+' von '+deck.cards.length+' Karten bearbeitet. Fächer: '+r.boxes.join(', ')+
      '. Gib einen passenden nächsten Übungsschritt ohne Leistungszertifikat.';
    q('study-send').disabled=!r.total;
    q('study-route').textContent='Fach '+(r.scores[number()]?.box??1)+' · '+
      (next?'Wiederholung '+new Date(next).toISOString().slice(0,10)+' UTC':'Neu');
    const chart=q('study-chart');
    chart.replaceChildren();
    function draw(tag,attrs,label) {
      const el=document.createElementNS(chart.namespaceURI,tag);
      for(const [k,v] of Object.entries(attrs)) el.setAttribute(k,String(v));
      if(label!==undefined) el.textContent=String(label);
      chart.append(el);
    }
    const type={fill:'#e5edf9','font-size':12};
    draw('text',{...type,x:5,y:14},'Fächer');
    draw('text',{...type,x:163,y:14},'Trefferquote');
    for(const y of [41,80,119]) draw('path',{d:'M4 '+y+'H142 M166 '+y+'H315',stroke:'#415471'});
    r.boxes.forEach((value,i)=>{
      const h=70*value/deck.cards.length,x=8+i*28;
      draw('rect',{x,y:119-h,width:18,height:h,fill:'#67e8f9',rx:3});
      draw('text',{...type,x:x+8,y:114-h,'text-anchor':'middle'},value);
      draw('text',{...type,x:x+8,y:136,'text-anchor':'middle'},i+1);
    });
    const data=r.series.slice(-20);
    const points=data.map((v,i)=>[169+141*i/Math.max(1,data.length-1),119-.78*v]);
    if(data.length) {
      draw('polyline',{points:points.join(' '),fill:'none',stroke:'#b794f4','stroke-width':3});
      for(const [cx,cy] of points) draw('circle',{cx,cy,r:3,fill:'#9be7b9'});
      draw('text',{...type,x:168,y:136},'Antwort '+(r.total-data.length+1)+' – '+r.total);
    } else draw('text',{...type,x:170,y:72},'Noch keine Daten');
  }
  function ask() {
    const i=number(), ticket=++serial;
    const card=deck.cards[i];
    title.textContent=card.term;
    output.textContent='Welche Erklärung passt?';
    q('study-next').hidden=true;
    q('study-delivery').textContent='';
    answers.replaceChildren();
    const ids=studyChoices(deck.cards,i,deck.events.length);
    for(const choice of ids) {
      const button=document.createElement('button');
      button.type='button';button.className='secondary';
      button.textContent=choice===-1?'Weiß ich noch nicht':deck.cards[choice].answer;
      button.onclick=()=>{
        if(ticket!==serial) return;
        if(deck.events.length>=2000) {output.textContent='Runde voll. Lernstand sichern.';return;}
        const now=Date.now();
        if(now<=(deck.events.at(-1)?.[2]??0)) {output.textContent='Zeitfolge prüfen.';return;}
        cancel();deck.events.push([i,choice,now]);answers.replaceChildren();
        output.textContent=(choice===i?'Richtig. ':'Noch einmal üben. ')+card.answer;
        q('study-next').hidden=false;renderStats();q('study-next').focus();
      };
      answers.append(button);
    }
    renderStats();
  }
  function start() {
    index.replaceChildren();
    deck.cards.forEach((item,i)=>index.add(new Option(item.term,String(i))));
    index.value='0';ask();
  }
  index.onchange=()=>{cancel();ask();};
  q('study-next').onclick=()=>{
    const r=stats(), current=number();
    const order=r.scores.map((s,i)=>[i,s?.nextReviewAt??0]).filter(([i])=>i!==current);
    index.value=String(order.sort((a,b)=>a[1]-b[1] || a[0]-b[0])[0]?.[0]??current);
    ask();title.focus();
  };
  q('study-export').onclick=()=>{
    download(JSON.stringify(deck),'CAI-ACT-Lernstand.json');
    notice.textContent='Datei im Downloadordner prüfen.';
  };
  file.onchange=async()=>{
    const f=file.files[0];file.value='';
    if(!f) return;
    const ticket=++readSerial,turn=serial;
    confirm.hidden=true;pending=null;
    try {
      if(f.size>800000) throw Error();
      const value=JSON.parse(await f.text());
      if(ticket!==readSerial || turn!==serial) return;
      replayStudy(value,nextLeitnerReview);
      if((value.events.at(-1)?.[2]??0)>Date.now()) throw Error();
      pending=value;confirm.hidden=false;
      notice.textContent=value.cards.length+' Karten · '+value.events.length+' Antworten. Bisherige Runde vorher sichern.';
    } catch { if(ticket===readSerial && turn===serial) notice.textContent='Ungültige Lerndatei. Runde unverändert.'; }
  };
  q('study-cancel').onclick=()=>{readSerial++;pending=null;confirm.hidden=true;notice.textContent='Runde unverändert.';};
  q('study-load').onclick=()=>{
    if(!pending) return;
    deck=pending;cancel();start();notice.textContent='Runde geladen.';title.focus();
  };
  q('study-copy').onclick=()=>select(q('study-summary'));
  q('study-send').onclick=async()=>{
    if(!deck.events.length) return;
    q('study-delivery').textContent=await bridge.request(q('study-summary').value,true,'learn-'+serial);
  };
  start();
}
