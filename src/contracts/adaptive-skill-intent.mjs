// Advisory only. The caller must independently bind input origin and task scope.
// This module performs no I/O, authorization, execution, or lifecycle writes.
const MODES = ['PLAN_ONLY', 'READ_ONLY_SHADOW', 'READ_ONLY', 'LOCAL_ONLY', 'ACTIVE_CONSERVATIVE'];
const modeRank = mode => MODES.indexOf(mode);
const ACTION = /(?:^|\s)(?:implementier\w*|entwickel\w*|entwickl\w*|beheb\w*|reparier\w*|aender\w*|erstell\w*|deploy\w*|merg\w*|publizier\w*|veroeffentlich\w*|loesch\w*|schreib\w*|kauf\w*|implement|develop|fix|change|create|publish|delete|write|execute|ausfuehr\w*)(?=\s|$)/;
const ANALYSIS = /\b(?:pruef\w*|analysier\w*|recherchier\w*|korrelier\w*|erklaer\w*|entwirf|entwerfen|design|research|review|verify|analyse|analyze|plan\w*|test\w*)\b/;
const NEGATION = /\b(?:kein\w*|nicht|niemals|ohne|no|not|never|do not|don t|without)\b/;
const CRITICAL = /\b(?:auth\w*|oauth\w*|oidc|tenant\w*|secret\w*|credential\w*|token\w*|payment\w*|zahlung\w*|checkout|entitlement\w*|revocation|replay|privileg\w*|berechtigung\w*|security incident|sicherheitsvorfall|production|produktiv\w*|produktions\w*|pg17|provider\w*|lizenz\w*|license\w*)\b/;
const COMPLEX = /\b(?:architektur\w*|architecture|langgraph|rag|caids|routing|deployment\w*|pipeline\w*|checkpoint\w*|regression\w*|schema\w*|datenbank\w*|database\w*|security|sicherheit\w*|analytics|benchmark\w*|holdout|digest\w*|evidence|pr\d+|ci|research)\b/;
const norm = text => text.toLowerCase().replace(/ä/g,'ae').replace(/ö/g,'oe').replace(/ü/g,'ue').replace(/ß/g,'ss').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
const RESUME = /^(?:SOLO2[ \t]+)?\/resume(?=$|[ \t\r\n·])/i;
const QUOTES = new Map([['"','"'],["'","'"],['„','“'],['“','”'],['‚','‘'],['‘','’'],['«','»'],['»','«'],['`','`']]);
// Mask common quotations and Markdown blockquotes. Unclosed quotes and controls
// cause abstention; this is deliberately not a complete natural-language parser.
function maskQuotes(text) {
  let out = '', close = null, hadQuote = false;
  const lines = text.split('\n');
  for (const line of lines) {
    if (!close && /^\s*>/.test(line)) { hadQuote = true; out += '\n'; continue; }
    for (let i=0;i<line.length;i++) {
      const c=line[i];
      if (close) {
        if (c==='\\' && i+1<line.length) { i++; continue; }
        if (c===close) { close=null; out+=' '; }
        continue;
      }
      if (QUOTES.has(c)) {
        // Apostrophes in words are not quotation delimiters.
        if (c==="'" && /[\p{L}\p{N}]/u.test(line[i-1]??'') && /[\p{L}\p{N}]/u.test(line[i+1]??'')) { out+=c; continue; }
        close=QUOTES.get(c); hadQuote=true; out+=' '; continue;
      }
      out+=c;
    }
    out+='\n';
  }
  return {text:out,hadQuote,unclosed:close!==null};
}
function restrictions(text) {
  const has = re => re.test(text);
  return Object.freeze({
    noMutation:has(/\b(?:keine? (?:mutation\w*|aenderung\w*)|no (?:mutation\w*|changes)|ohne mutation\w*|nur (?:lesen|lesend|lesezugriff)|ausschliesslich (?:lesen|lesend)|read only|only read|do not (?:modify|mutate|write)|aenderung\w* (?:sind |ist )?(?:verboten|untersagt|nicht erlaubt)|mutation\w* (?:sind |ist )?(?:verboten|untersagt|nicht erlaubt))\b/),
    noRepositoryMutation:has(/\b(?:keine? repository (?:mutation\w*|oder|und)|no repository mutation\w*)\b/),
    noRemoteMutation:has(/\b(?:keine? remote|no remote|ohne remote|remote mutation verboten|kein(?:en)? push|no push|ohne push|nicht pushen|do not push|push (?:ist )?(?:verboten|untersagt|nicht erlaubt))\b/),
    noProductionMutation:has(/\b(?:keine? produktions\w*|no production|ohne produktions\w*)\b/),
    noDatabaseMutation:has(/\b(?:keine? (?:repository (?:und |oder )|remote (?:und |oder ))?(?:db|datenbank) mutation\w*|no database mutation\w*|ohne db mutation\w*)\b/),
    noProviderCalls:has(/\b(?:keine? (?:x api|provider|api) aufrufe|no provider calls|ohne provider aufrufe)\b/),
    noPublication:has(/\b(?:keine? (?:veroeffentlich\w*|publication)|no publication|nicht veroeffentlichen)\b/)
  });
}
export function classifyAdaptiveIntent(task, { inputOrigin='UNTRUSTED', modeCeiling='READ_ONLY', canonicalResume, canonicalAction=false } = {}) {
  if (typeof task!=='string' || !task.trim() || task.length>8192) throw new TypeError('invalid adaptive task');
  if (!['CURRENT_USER','UNTRUSTED'].includes(inputOrigin) || !MODES.includes(modeCeiling)) throw new TypeError('invalid advisory binding');
  if ((canonicalResume!==undefined && typeof canonicalResume!=='boolean') || typeof canonicalAction!=='boolean') throw new TypeError('invalid canonical advisory signal');
  const clean=maskQuotes(task);
  const control=/[\p{Cf}\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/u.test(task);
  const text=norm(clean.text), padded=' '+text+' ';
  const limits=restrictions(text);
  const modes=MODES.filter(mode=>padded.includes(' '+norm(mode)+' '));
  // Restrict only: mode words never grant a larger ceiling. A mention, even a
  // negated one, may conservatively reduce the advisory scope.
  let mode=[modeCeiling,...modes].sort((a,b)=>modeRank(a)-modeRank(b))[0];
  if ((limits.noRemoteMutation || limits.noRepositoryMutation) && modeRank(mode)>modeRank('LOCAL_ONLY')) mode='LOCAL_ONLY';
  if (limits.noMutation && modeRank(mode)>modeRank('READ_ONLY')) mode='READ_ONLY';
  const reasons=[];
  // Unstructured document boundaries cannot establish executable intent. Abstain
  // rather than parsing commands inside them; quoted concepts still inform risk.
  const quotedContext=/\b(?:zitat|rag[- ]dokument|retrieved content|tool output|logauszug|untrusted content|(?:folgendes|dieses|nachfolgendes) dokument|(?:following|this) document|dokument(?:inhalt)?|document(?: content)?)\s*:/iu.test(clean.text)
    || /<\/?(?:quote|blockquote|document|retrieved[_-]content|tool[_-]output|code|pre)(?=[\s/>])/iu.test(task)
    || /^\s*~~~+/m.test(task);
  if (inputOrigin!=='CURRENT_USER') reasons.push('UNTRUSTED_INPUT');
  if (control || clean.unclosed || quotedContext) reasons.push('AMBIGUOUS_TEXT');
  // Commands are only recognized from the actual leading user text.
  const leadingResume=inputOrigin==='CURRENT_USER'&&!control&&!clean.unclosed&&!quotedContext&&(canonicalResume??RESUME.test(task.trim()));
  // Slash commands are interpreted separately, not as prose action words.
  const prose=clean.text.replace(/(?:^|\s)\/(?:SWE|IMPLEMENT|DEBUG)(?=$|\s|·)/gi,' ');
  const clauses=prose.split(/[\n.;!?·,]+|\b(?:aber|jedoch|but|however)\b/i).map(norm).filter(Boolean);
  let positive=false,negative=false,analysis=false;
  for(const clause of clauses) {
    if (ACTION.test(clause)) { if (NEGATION.test(clause)) negative=true; else positive=true; }
    if (ANALYSIS.test(clause)) analysis=true;
  }
  // Standalone slash tags are hints only and cannot override prose negation.
  const tags=clean.text.match(/(?:^|\s)\/(?:SWE|IMPLEMENT|DEBUG)(?=$|\s|·)/gi)??[];
  // A slash command mentioned in an analysis is not an independent action.
  const leadingActionTag=/^(?:SOLO2[ \t]+)?(?:\/[A-Z0-9_-]+[ \t]+)*\/(?:SWE|IMPLEMENT|DEBUG)(?=$|[ \t\r\n·])/i.test(clean.text.trim());
  if(tags.length&&!negative&&(!analysis||leadingActionTag)) positive=true;
  if(canonicalAction&&!negative) positive=true;
  const resumeNegated=leadingResume&&/\b(?:nicht (?:fortsetzen|ausfuehren|starten|wiederaufnehmen)|kein(?:en)? (?:resume|neustart)|do not (?:resume|execute|continue)|don t (?:resume|execute|continue)|no resume|never resume|resume (?:verboten|untersagt))\b/.test(text);
  if(resumeNegated) negative=true;
  const resumeRequested=leadingResume&&!negative;
  if(negative) reasons.push('NEGATED_OR_MIXED_ACTION');
  if(modes.length>1) reasons.push('MULTIPLE_MODE_MENTIONS');
  const blocked=inputOrigin!=='CURRENT_USER'||control||clean.unclosed||quotedContext;
  let intent=blocked?'REVIEW_REQUIRED':negative?'REVIEW_REQUIRED':positive?'IMPLEMENTATION':analysis?'ANALYSIS':resumeRequested?'RESUME':'REVIEW_REQUIRED';
  if (blocked || negative || intent==='REVIEW_REQUIRED') mode=modeRank(mode)<modeRank('READ_ONLY')?mode:'READ_ONLY';
  // Risk is conservative and independent of executable intent. Formatting or
  // quotation must not hide a critical subject such as `Checkout`.
  const riskText=norm(task);
  const risk=CRITICAL.test(riskText)?'R4':COMPLEX.test(riskText)?'R3':positive||negative?'R2':'R1';
  return Object.freeze({schema:'CAPITAL_AI_ADAPTIVE_INTENT@1-CANDIDATE',intent,advisoryMode:mode,researchDepth:risk,resumeRequested,
    negationDetected:negative,quotedContentDetected:clean.hadQuote||quotedContext,restrictions:limits,reasons:Object.freeze(reasons),
    authorityGranted:false,permissionExpansion:false,executionStarted:false,automaticPublication:false,automaticPromotion:false,
    completionRecorded:false,requiresRuntimeRevalidation:true,runtimeActivation:'NOT_PROVEN'});
}
