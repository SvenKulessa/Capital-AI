/** Isolated Chromium QA for Analytics Hub News; never approves or publishes news. */
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,mkdir,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const origin=process.argv[2]||'http://127.0.0.1:17871';
const url=new URL(origin);
assert.equal(url.hostname,'127.0.0.1');
assert.equal(url.protocol,'http:');
const fixtureMode=process.env.CAPITAL_AI_NEWS_FIXTURE_QA_MODE==='populated';
if(fixtureMode){
  assert.equal(process.env.GITHUB_ACTIONS,'true','Synthetic data must not be exposed outside CI');
  assert.equal(process.env.GITHUB_EVENT_NAME,'pull_request','Synthetic build must not run in production');
}
const output=fixtureMode?'artifacts/news-archive-fixture-browser':'artifacts/news-archive-browser';
await mkdir(output,{recursive:true});
const profile=await mkdtemp(join(tmpdir(),'news-archive-chrome-'));
const chrome=spawn(process.env.CAPITAL_AI_CHROME_BIN||'chromium',[
  '--headless=new','--no-sandbox','--disable-dev-shm-usage','--no-first-run',
  '--disable-extensions','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
chrome.on('error',()=>{});
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
let socket,sequence=0;
const pending=new Map(),errors=[];
const report={version:'CAPITAL_AI_NEWS_ARCHIVE_BROWSER@1',testedCheckoutSha:process.env.GITHUB_SHA??null,prHeadSha:process.env.CAPITAL_AI_PR_HEAD??null,
  scope:fixtureMode?'SYNTHETIC_FIXTURE_ONLY_NOT_LICENSE_EVIDENCE':'Isolated loopback Chromium, not live deployment',checks:[],status:'NOT_PROVEN'};
function send(method,params={}){
  return new Promise((resolve,reject)=>{
    const id=++sequence,timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP_TIMEOUT_'+method));},15000);
    pending.set(id,{resolve,reject,timer});socket.send(JSON.stringify({id,method,params}));
  });
}
async function evaluate(expression){
  const result=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
  if(result.exceptionDetails)throw Error('EVALUATION_FAILED: '+result.exceptionDetails.text);
  return result.result?.value;
}
async function until(expression,label){
  for(let i=0;i<160;i++){try{if(await evaluate(expression))return;}catch{}await wait(100);}
  throw Error('TIMEOUT_'+label);
}
async function navigate(path,id){
  await send('Page.navigate',{url:origin+path});
  await until("document.readyState==='complete'&&!!document.getElementById("+JSON.stringify(id)+")",path);
  assert.equal(await evaluate('location.origin'),origin);
}
async function closeCookiePanel(){
  const action=await evaluate("(() => {"+
    "const panel=document.querySelector('[aria-labelledby=\"cookie-consent-v3-title\"]');"+
    "if(!panel)return 'ABSENT';"+
    "const button=[...panel.querySelectorAll('button')].find(e=>/^(Necessary only|Nur notwendige)$/i.test(e.textContent.trim()));"+
    "if(!button)return 'MISSING';button.click();return 'CLOSED';})()");
  assert.notEqual(action,'MISSING','Essential-only cookie choice is inaccessible');
  if(action==='CLOSED')await until("!document.querySelector('[aria-labelledby=\"cookie-consent-v3-title\"]')",'COOKIE_DIALOG_CLOSE');
  assert.equal(await evaluate("!!document.querySelector('#capital-ai-ga4')"),false,
    'Consent-free browser QA must not initialize GA4');
}
async function inspect(id,width,label){
  const metrics=await evaluate("(() => { const root=document.getElementById("+JSON.stringify(id)+").closest('section');"+
    "const visible=e=>e.getClientRects().length>0&&getComputedStyle(e).visibility!=='hidden';"+
    "return {heading:document.getElementById("+JSON.stringify(id)+").textContent.trim(),actualWidth:innerWidth,"+
    "overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth,"+
    "cards:root.querySelectorAll('article').length,"+
    "unlabeled:[...root.querySelectorAll('input')].filter(visible).filter(e=>!e.labels?.length&&!e.getAttribute('aria-label')).length,"+
    "short:[...root.querySelectorAll('a,input,summary')].filter(visible).filter(e=>e.getBoundingClientRect().height<40).length,"+
    "text:root.textContent.slice(0,2000)};})()");
  assert.equal(metrics.actualWidth,width,'Viewport mismatch: '+label);
  assert.ok(metrics.overflow<=2,label+' horizontal overflow: '+metrics.overflow);
  assert.equal(metrics.unlabeled,0,label+' unlabeled fields');
  assert.equal(metrics.short,0,label+' undersized targets');
  await evaluate("document.getElementById("+JSON.stringify(id)+").scrollIntoView({block:'start',behavior:'instant'})");
  await wait(150);
  const shot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  await writeFile(join(output,label+'-'+width+'.png'),Buffer.from(shot.data,'base64'));
  return metrics;
}
try{
  let port;
  for(let i=0;i<300;i++){
    try{port=Number((await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0]);if(port)break;}catch{}
    if(chrome.exitCode!==null||chrome.signalCode!==null)throw Error('CHROMIUM_EXITED');
    await wait(100);
  }
  if(!port)throw Error('CHROMIUM_NOT_READY');
  const targets=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();
  socket=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject;});
  socket.onmessage=event=>{
    const message=JSON.parse(event.data),task=pending.get(message.id);
    if(task){pending.delete(message.id);clearTimeout(task.timer);
      message.error?task.reject(Error(message.error.message)):task.resolve(message.result);}
    if(message.method==='Runtime.exceptionThrown')errors.push(message.params.exceptionDetails.text);
  };
  await send('Page.enable');await send('Runtime.enable');await send('Accessibility.enable');
  for(const width of [320,390,768,1440]){
    await send('Emulation.setDeviceMetricsOverride',{width,height:width===320?800:width===390?844:900,
      deviceScaleFactor:1,mobile:width<768});
    await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
    if(!fixtureMode){
      await navigate('/social/news','news-hub-title');
      await closeCookiePanel();
      await until(`(() => { const i=document.querySelector('.hub-universe--news img[src="/branding/universe/capital-ai-mark-v4.webp"]');return !!i&&i.complete&&i.naturalWidth>0;})()`,'NEWS_LOGO');
      const news=await evaluate(`(() => {
        const root=document.querySelector('.hub-universe--news');
        const image=root.querySelector('img[src="/branding/universe/capital-ai-mark-v4.webp"]');
        const nav=root.querySelector('.hub-navigation a[data-page=news]');
        const release=document.getElementById('news-hub-release-title').closest('section');
        return {width:innerWidth,overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth,
          heading:document.getElementById('news-hub-title').textContent.trim(),
          logo:!!image&&image.complete&&image.naturalWidth>0,
          accent:getComputedStyle(root).getPropertyValue('--hub-rgb').trim(),
          active:nav?.getAttribute('aria-current'),nestedMain:!!root.closest('main main'),
          releaseLinks:release.querySelectorAll('a,button').length,
          archive:!!root.querySelector('#analytics-news-overview'),
          canonical:document.querySelector('link[rel=canonical]')?.href??null,
          ogUrl:!!document.querySelector('meta[property="og:url"]'),
          jsonLd:!!document.querySelector('script[type="application/ld+json"]'),
          robots:document.querySelector('meta[name=robots]')?.content};
      })()`);
      assert.equal(news.width,width);
      assert.ok(news.overflow<=2,'News Hub horizontal overflow');
      assert.equal(news.heading,'News Hub');
      assert.ok(news.logo,'Original web mark not loaded');
      assert.equal(news.accent,'249 168 212');
      assert.equal(news.active,undefined,'Redundant Social news register must be absent');
      assert.equal(news.nestedMain,false);
      assert.equal(news.releaseLinks,0,'Unreviewed release exposed');
      assert.ok(news.archive,'Existing market-news projection missing');
      // SEO-00 deliberately strips search promotion metadata from every NOINDEX route.
      assert.equal(news.canonical,null,'NOINDEX route must not advertise a canonical');
      assert.equal(news.ogUrl,false,'NOINDEX route must not advertise an OG URL');
      assert.equal(news.jsonLd,false,'NOINDEX route must not expose structured search claims');
      assert.equal(news.robots,'noindex, nofollow');
      const response=await fetch(origin+'/social/news',{redirect:'manual'});
      assert.equal(response.status,200,'Canonical application path unavailable');
      assert.equal(response.headers.get('x-robots-tag'),'noindex, nofollow');
      await response.text();
      await evaluate("window.scrollTo(0,0)");
      await writeFile(join(output,'news-hub-'+width+'.png'),Buffer.from((await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false})).data,'base64'));
      await navigate('/social/uebersicht','social-pipeline-title');
      assert.ok(await evaluate("!document.querySelector('.hub-navigation a[data-page=news]')"));
      await navigate('/social/news','news-hub-title');
      await evaluate("document.querySelector('[data-news-hub=learning]').click()");
      await until("!!document.querySelector('[data-news-section=learning]')&&!document.querySelector('[data-news-section=analytics]')",'LEARNING_FILTER');
      await evaluate("document.querySelector('[data-news-hub=analytics]').click()");
      await until("!!document.querySelector('[data-news-section=analytics]')&&!document.querySelector('[data-news-section=learning]')",'ANALYTICS_FILTER');
      await evaluate("document.querySelector('[data-news-hub=all]').click()");
      await until("!!document.querySelector('[data-news-section=analytics]')&&!!document.querySelector('[data-news-section=learning]')",'ALL_FILTER');
      report.checks.push({width,newsHub:news,newsNavigation:'PASS',hubFilters:'PASS'});
    }
    await navigate('/marketscreener/uebersicht','analytics-article-title');
    assert.ok(await evaluate("!document.querySelector('.hub-navigation a[data-page=newsArchive], .hub-navigation a[data-page=whales], #analytics-news-overview')"));
    await navigate('/social/news','analytics-news-overview');
    await closeCookiePanel();
    const overview=await inspect('analytics-news-overview',width,'overview');
    assert.equal(overview.heading,'Frühere Marktnews');
    assert.ok(overview.cards<=3,'Overview news capacity exceeded');
    if(fixtureMode){
      assert.equal(overview.cards,3,'Expected three synthetic Overview cards');
      assert.ok(overview.text.includes('Synthetic Ledger Overview'));
      assert.ok(!overview.text.includes('Synthetic Unapproved Hidden'));
    }else assert.equal(overview.cards,0,'Default public index should stay empty');
    assert.equal(await evaluate("document.querySelector('#analytics-news-overview').closest('section').querySelector('a[href*=news-archiv]')?.getAttribute('href')"),'/social/news#analytics-news-archive');
    await navigate('/social/news#analytics-news-archive','analytics-news-archive');
    await closeCookiePanel();
    const archive=await inspect('analytics-news-archive',width,'archive');
    assert.equal(archive.heading,'News-Archiv');
    if(fixtureMode){
      assert.equal(archive.cards,3,'Only three independently admitted synthetic archive stories may show');
      for(const name of ['Synthetic Ledger Archive','Synthetic Stablecoin Archive','Synthetic Regulation Archive'])
        assert.ok(archive.text.includes(name),name+' missing');
      assert.ok(!archive.text.includes('Synthetic Unapproved Hidden'),'Unreviewed fixture displayed');
      assert.ok(!archive.text.includes('95/100'),'Forged market-impact evidence displayed');
      const grouped=await evaluate("(() => {const root=document.querySelector('#analytics-news-archive').closest('section');"+
        "return {categories:[...root.querySelectorAll(':scope > div.mt-5 > details > summary')].map(x=>x.textContent.trim()),"+
        "years:[...root.querySelectorAll('details details > summary')].map(x=>x.textContent.trim()),"+
        "days:[...root.querySelectorAll('details > summary')].map(x=>x.textContent.trim()).filter(s=>s.length===10&&s.split('.').length===3)};})()");
      assert.deepEqual(grouped.categories.sort(),['blockchain','regulierung','stablecoins']);
      assert.ok(grouped.years.includes('2026'),'Year folder missing');
      assert.equal(grouped.days.length,3,'Date folders missing');
      const csv=await evaluate("(() => {const a=document.querySelector('#analytics-news-archive').closest('section').querySelector('a[download]');"+
        "const href=a?.getAttribute('href')||'';return href.startsWith('data:text/csv;charset=utf-8,')?decodeURIComponent(href.split(',').slice(1).join(',')):null;})()");
      assert.ok(csv?.includes('news_id')&&csv.includes('measured_impact_score'),'CSV header missing');
      assert.equal(csv.trimEnd().split('\r\n').length,4,'CSV must contain three rows');
      assert.equal((csv.match(/"NOT_PROVEN"/g)||[]).length,3,'Forged impact status reached BI');
      assert.ok(!csv.includes('synthetic-archive-unreviewed')&&!csv.includes('"95"'),'Unapproved or forged CSV values');
      const setFilter=async(type,value)=>{
        const expression="(() => {const e=[...document.getElementById('analytics-news-archive').closest('section').querySelectorAll('input')].find(x=>x.type==="+JSON.stringify(type)+");"+
          "if(!e)return false;Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,"+
          JSON.stringify(value)+");e.dispatchEvent(new Event('input',{bubbles:true}));"+
          "e.dispatchEvent(new Event('change',{bubbles:true}));return true;})()";
        assert.equal(await evaluate(expression),true,'Filter input missing: '+type);
      };
      const count="document.querySelector('#analytics-news-archive').closest('section').querySelectorAll('article').length";
      await setFilter('text','Synthetic Stablecoin Archive');
      await until(count+'===1','SEARCH_FILTER');
      await setFilter('text','');
      await until(count+'===3','SEARCH_RESET');
      await setFilter('date','2026-11-11');
      await until(count+'===1','DATE_FILTER');
      await setFilter('date','');
      await until(count+'===3','DATE_RESET');
      const before=await evaluate("(() => {const s=document.getElementById('analytics-news-archive').closest('section').querySelector('details > summary');s.focus();return {open:s.parentElement.open,focused:document.activeElement===s};})()");
      assert.ok(before.focused,'Synthetic category folder summary cannot receive keyboard focus');
      const summaryOpen="document.getElementById('analytics-news-archive').closest('section').querySelector('details > summary').parentElement.open";
      for(const type of ['keyDown','keyUp'])await send('Input.dispatchKeyEvent',{
        type,key:'Enter',code:'Enter',windowsVirtualKeyCode:13,nativeVirtualKeyCode:13,
        ...(type==='keyDown'?{text:String.fromCharCode(13),unmodifiedText:String.fromCharCode(13)}:{})
      });
      if(await evaluate(summaryOpen)===before.open){
        for(const type of ['keyDown','keyUp'])await send('Input.dispatchKeyEvent',{
          type,key:' ',code:'Space',windowsVirtualKeyCode:32,nativeVirtualKeyCode:32,
          ...(type==='keyDown'?{text:' ',unmodifiedText:' '}:{}),
        });
      }
      await until(summaryOpen+'==='+(!before.open),'SUMMARY_KEYBOARD');
    }else assert.ok(archive.text.includes('Keine freigegebenen Nachrichten'),'Unreviewed news publicly visible');
    const fields=await evaluate("(() => {const r=document.getElementById('analytics-news-archive').closest('section');"+
      "const all=[...r.querySelectorAll('input')];const search=all.find(e=>e.type==='text');search?.focus();"+
      "return {count:all.length,focus:document.activeElement===search,date:all.some(e=>e.type==='date'),"+
      "csv:!!r.querySelector('a[download]')};})()");
    assert.equal(fields.count,2,'Archive filters missing');
    assert.ok(fields.focus&&fields.date&&fields.csv,'Archive filters or BI export inaccessible');
    const ax=await send('Accessibility.getFullAXTree');
    assert.ok(ax.nodes.some(n=>n.role?.value==='heading'&&n.name?.value==='News-Archiv'),'Accessible heading missing');
    report.checks.push({width,overviewCards:overview.cards,overviewOverflow:overview.overflow,
      archiveOverflow:archive.overflow,keyboard:'PASS',date:'PASS',csv:'PASS',rights:'PASS'});
  }
  assert.deepEqual(errors,[],'Uncaught browser exceptions');
  report.status=fixtureMode?'TARGETED_PASS_SYNTHETIC_ONLY':'TARGETED_PASS';
}catch(error){report.status='FAILED';report.error=String(error?.stack||error);process.exitCode=1;}
finally{
  await writeFile(join(output,'result.json'),JSON.stringify(report,null,2));
  console.log(JSON.stringify(report,null,2));
  try{socket?.close();}catch{}
  if(chrome.exitCode===null&&chrome.signalCode===null)chrome.kill('SIGTERM');
  await rm(profile,{recursive:true,force:true,maxRetries:10,retryDelay:150});
}
