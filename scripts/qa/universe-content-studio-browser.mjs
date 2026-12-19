#!/usr/bin/env node
/** Isolated Chromium 320/390/1440 layout and screenshot evidence. No publishing. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const origin = 'http://127.0.0.1:17871';
const route = '/studio?tab=content';
const output = 'artifacts/universe-content-studio';
const families = ['cyan', 'violet', 'gold', 'pink', 'rose', 'blue', 'green'];
const tokens = JSON.parse(await readFile('public/branding/asset-pack/meta/social-render-tokens.json', 'utf8'));
const rgb = hex => 'rgb(' + [1,3,5].map(i => parseInt(hex.slice(i,i+2),16)).join(', ') + ')';
const expected = families.map(name => rgb(tokens.color.universe[name].$value));
assert.equal(new Set(expected).size, 7);
assert.ok(process.env.CAPITAL_AI_CHROME_BIN, 'Local Chromium binary required');

const profile = await mkdtemp(join(tmpdir(), 'capital-universe-studio-'));
await mkdir(output, { recursive: true });
const chrome = spawn(process.env.CAPITAL_AI_CHROME_BIN, [
  '--headless=new', '--no-sandbox', '--disable-dev-shm-usage', '--no-first-run',
  '--disable-extensions', '--remote-debugging-port=0', '--user-data-dir=' + profile,
  'about:blank',
], { stdio: 'ignore' });
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
let socket, id = 0;
const tasks = new Map();
const report = {
  schemaVersion: 'CAPITAL_AI_UNIVERSE_BROWSER_QA@1', testedPath: route,
  sourceSha: process.env.GITHUB_SHA ?? null,
  status: 'NOT_PROVEN', viewports: [], actualScreenReader: 'NOT_PROVEN',
  humanImageReview: 'NOT_PROVEN', publicationApproval: false,
  brandOs: { account: 'NOT_PROVEN_AUTHENTICATED_BROWSER', serverRenderedMarkers: {}, captures: [] },
};
async function until(predicate, label) {
  for (let n = 0; n < 250; n++) {
    try { if (await predicate()) return; } catch { /* browser still loading */ }
    if (chrome.exitCode !== null || chrome.signalCode !== null) throw Error('CHROMIUM_EXITED');
    await pause(120);
  }
  throw Error('TIMEOUT_' + label);
}
function command(method, params = {}) {
  const request = ++id;
  return new Promise((resolve,reject) => {
    const timer = setTimeout(() => { tasks.delete(request); reject(Error('CDP_TIMEOUT_' + method)); }, 15000);
    tasks.set(request, { resolve, reject, timer });
    socket.send(JSON.stringify({ id: request, method, params }));
  });
}
async function evaluate(expression) {
  const r = await command('Runtime.evaluate', { expression, returnByValue:true, awaitPromise:true });
  if (r.exceptionDetails) throw Error('EVALUATION_FAILED');
  return r.result.value;
}
// Capture the entire measured target region rather than a scrolled viewport fragment.
async function captureRegion(name, selector, viewport, includeHeading=false) {
  const expr = '(' + ((sel, heading) => {
    const target = document.querySelector(sel);
    if (!target) return null;
    const rect = target.getBoundingClientRect();
    const h = heading ? document.querySelector('#blueprint-offer-heading')?.getBoundingClientRect() : null;
    const top = Math.min(rect.top, h?.top ?? rect.top);
    const left = Math.min(rect.left, h?.left ?? rect.left);
    const right = Math.max(rect.right, h?.right ?? rect.right);
    const x=Math.floor(left+scrollX),y=Math.floor(top+scrollY);
    const buddy=document.querySelector('[data-hero-buddy="agent"] > button')?.getBoundingClientRect();
    const overlaps=!!buddy&&[...target.querySelectorAll('h2,h3,p,svg')].some(el=>{
      const b=el.getBoundingClientRect();
      return b.left<buddy.right&&b.right>buddy.left&&b.top<buddy.bottom&&b.bottom>buddy.top;
    });
    return {clip:{x,y,width:Math.ceil(right+scrollX)-x,height:Math.ceil(rect.bottom+scrollY)-y,scale:1},
      overlayIntersectsContent:overlaps,viewportWidth:document.documentElement.clientWidth};
  }).toString() + ')(' + JSON.stringify(selector) + ',' + includeHeading + ')';
  const measured=await evaluate(expr);
  const clip=measured?.clip;
  const layout=await command('Page.getLayoutMetrics');
  const content=layout.cssContentSize;
  assert.ok(clip && content && clip.x >= 0 && clip.y >= 0 && clip.width > 0 && clip.height > 0 &&
    clip.x+clip.width<=content.width+1 && clip.y+clip.height<=content.height+1 &&
    clip.width <= measured.viewportWidth+1 && clip.height <= 4096, 'Unbounded or missing capture region '+name);
  const shot = await command('Page.captureScreenshot', {format:'png',fromSurface:true,captureBeyondViewport:true,clip});
  const bytes = Buffer.from(shot.data,'base64');
  assert.ok(bytes.length > 1000 && bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])));
  assert.equal(bytes.readUInt32BE(16),clip.width);
  assert.equal(bytes.readUInt32BE(20),clip.height);
  const file = name+'-'+viewport.width+'.png';
  await writeFile(join(output,file),bytes);
  report.brandOs.captures.push({name,viewport,file,clip,overlayIntersectsContent:measured.overlayIntersectsContent,
    sha256:createHash('sha256').update(bytes).digest('hex')});
  // Independent ordinary viewport shots retain the real fixed controls and
  // provide review evidence even if the CDP beyond-viewport compositor clips.
  for(const block of (name==='brand-os-full'?['start','end']:['start'])){
    await evaluate('document.querySelector('+JSON.stringify(selector)+').scrollIntoView({block:'+JSON.stringify(block)+'})');
    await pause(150);
    const normal=await command('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
    const raw=Buffer.from(normal.data,'base64');
    assert.ok(raw.length>1000&&raw.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])));
    assert.equal(raw.readUInt32BE(16),viewport.width);
    assert.equal(raw.readUInt32BE(20),viewport.height);
    const viewFile=name+'-viewport-'+block+'-'+viewport.width+'.png';
    await writeFile(join(output,viewFile),raw);
    report.brandOs.captures.push({name:name+'-viewport-'+block,viewport,file:viewFile,
      sha256:createHash('sha256').update(raw).digest('hex')});
  }
}
async function rawMarker(path,marker){
  let url=new URL(path,origin);
  const redirects=[];
  try{
    for(let i=0;i<4;i++){
      const response=await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(7000),headers:{accept:'text/html'}});
      if(response.status>=300&&response.status<400){
        const location=response.headers.get('location');
        await response.body?.cancel();
        if(!location)return {http:response.status,redirects,status:'NOT_PROVEN_REDIRECT_WITHOUT_LOCATION'};
        const next=new URL(location,url);
        redirects.push({http:response.status,sameOrigin:next.origin===origin});
        if(next.origin!==origin||next.username||next.password)return {http:response.status,redirects,status:'NOT_PROVEN_EXTERNAL_REDIRECT'};
        url=next;
        continue;
      }
      if(!response.ok||!response.headers.get('content-type')?.includes('text/html')){
        await response.body?.cancel();
        return {http:response.status,redirects,status:'NOT_PROVEN_NON_HTML_OR_HTTP'};
      }
      const reader=response.body.getReader();
      let size=0;const chunks=[];
      try{
        while(true){
          const {done,value}=await reader.read();
          if(done)break;
          size+=value.byteLength;
          if(size>4*1024*1024){await reader.cancel();return {http:response.status,redirects,status:'NOT_PROVEN_BODY_LIMIT'};}
          chunks.push(Buffer.from(value));
        }
      }finally{reader.releaseLock();}
      const markerPresent=Buffer.concat(chunks).toString('utf8').includes(marker);
      return {http:response.status,redirects,markerPresent,status:markerPresent?'RAW_HTML_MARKER_PRESENT':'NOT_PROVEN_MARKER_ABSENT'};
    }
    return {redirects,status:'NOT_PROVEN_REDIRECT_LIMIT'};
  }catch(error){
    return {redirects,status:'NOT_PROVEN_TRANSPORT',errorCode:String(error?.cause?.code??error?.name??'UNKNOWN').slice(0,80)};
  }
}
const inspect = [
  '(() => {',
  'const root=document.querySelector("[aria-labelledby=capital-universe-profile]");',
  'const box=root.getBoundingClientRect();',
  'const strip=root.querySelector("[aria-label=\\"Sieben CAPITAL-AI-Markenfarben\\"]");',
  'const swatches=Array.from(strip.querySelectorAll("span[style]"));',
  'const names=Array.from(strip.children).map(el=>el.textContent.trim());',
  'const overflow=Math.max(0,document.documentElement.scrollWidth-document.documentElement.clientWidth);',
  'const clipped=swatches.some(el=>{const r=el.getBoundingClientRect();return r.left<box.left-1||r.right>box.right+1||r.width<=0||r.height<=0;});',
  'const buddy=document.querySelector("[data-hero-buddy=agent] > button");',
  'const br=buddy?.getBoundingClientRect();',
  'const spectrum=document.querySelector("section[aria-label=Chart-Lernatlas] svg [data-universe-spectrum]");',
  'const chartDots=Array.from(spectrum?.querySelectorAll("circle")??[]);',
  'const atlasHeader=document.querySelector("section[aria-label=Chart-Lernatlas] > div:first-child");',
  'const textRects=atlasHeader?[...atlasHeader.querySelectorAll("h2,p")].flatMap(el=>{const range=document.createRange();range.selectNodeContents(el);return [...range.getClientRects()];}):[];',
  'const buddyTextOverlap=!!br && textRects.some(r=>r.right>br.left+2 && r.left<br.right-2 && r.bottom>br.top+2 && r.top<br.bottom-2);',
  'return {heading:document.getElementById("capital-universe-profile")?.textContent.trim()??null,',
  'names,colours:swatches.map(el=>getComputedStyle(el).backgroundColor),overflow,clipped,',
  'panelWidth:box.width,panelLeft:box.left,panelRight:box.right,',
  'chartUniverseColours:chartDots.map(el=>el.getAttribute("fill")),chartUniverseDecorative:spectrum?.getAttribute("aria-hidden")==="true",',
  'buddy:br?{x:br.x,y:br.y,width:br.width,height:br.height,ariaLabel:buddy.getAttribute("aria-label")}:null,buddyTextOverlap,',
  'cookiePanelVisible:!!document.querySelector("[aria-labelledby=cookie-consent-v3-title]"),',
  'documentWidth:document.documentElement.clientWidth,',
  'reducedMotion:matchMedia("(prefers-reduced-motion: reduce)").matches};',
  '})()',
].join('');
try {
  let port;
  await until(async () => {
    try {
      port = Number((await readFile(join(profile, 'DevToolsActivePort'),'utf8')).split('\n')[0]);
      return Number.isInteger(port) && port > 0;
    } catch { return false; }
  }, 'CHROMIUM_START');
  const tabs = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
  const tab = tabs.find(t => t.type === 'page');
  assert.ok(tab?.webSocketDebuggerUrl);
  socket = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((resolve,reject) => { socket.onopen=resolve; socket.onerror=()=>reject(Error('CDP_CONNECTION')); });
  socket.onmessage = event => {
    const message = JSON.parse(event.data), task = tasks.get(message.id);
    if (!task) return;
    clearTimeout(task.timer); tasks.delete(message.id);
    if (message.error) task.reject(Error(message.error.message));
    else task.resolve(message.result);
  };
  await command('Page.enable');
  await command('Runtime.enable');
  await command('Emulation.setEmulatedMedia', { features:[{ name:'prefers-reduced-motion', value:'reduce' }] });
  for (const viewport of [
    { width:320, height:800, mobile:true },
    { width:390, height:844, mobile:true },
    { width:1440, height:900, mobile:false },
  ]) {
    await command('Emulation.setDeviceMetricsOverride', { ...viewport, deviceScaleFactor:1 });
    await command('Page.navigate', { url:origin + route });
    await until(() => evaluate('document.readyState==="complete" && !!document.querySelector("[aria-labelledby=capital-universe-profile]")'), 'PANEL_' + viewport.width);
    // A fresh isolated browser always starts with no cookie receipt. Wait for
    // React's consent UI before rejecting optional tracking; the previous
    // best-effort click could run before hydration and hide the actual preview.
    if (viewport.width === 320) {
      await until(() => evaluate('!!document.querySelector("[aria-labelledby=cookie-consent-v3-title] button")'), 'COOKIE_BANNER');
      const rejected = await evaluate('(() => { const panel=document.querySelector("[aria-labelledby=cookie-consent-v3-title]"); const button=panel?.querySelector("button"); button?.click(); return !!button; })()');
      assert.equal(rejected, true, 'Consent rejection button unavailable');
    }
    await until(() => evaluate('!document.querySelector("[aria-labelledby=cookie-consent-v3-title]")'), 'COOKIE_DISMISSED_' + viewport.width);
    await evaluate('document.querySelector("[aria-labelledby=capital-universe-profile]").scrollIntoView({block:"center"})');
    await until(() => evaluate('!!document.querySelector("[data-hero-buddy=agent] > button")'), 'JAJA_READY_' + viewport.width);
    await pause(220);
    const dom = await evaluate(inspect);
    // Persist the evidence even when a geometry assertion fails.
    const shot = await command('Page.captureScreenshot', {format:'png',captureBeyondViewport:false});
    const bytes = Buffer.from(shot.data, 'base64');
    await writeFile(join(output,'content-studio-' + viewport.width + '.png'), bytes);
    const evidence = {...viewport,status:'MEASURED',...dom,screenshotSha256:createHash('sha256').update(bytes).digest('hex')};
    report.viewports.push(evidence);
    assert.ok(bytes.length > 8_000);
    assert.ok(dom.heading?.includes('Universum'));
    assert.deepEqual(dom.names.map(name=>name.toLowerCase()), families);
    assert.deepEqual(dom.colours, expected);
    assert.deepEqual(dom.chartUniverseColours, families.map(name => tokens.color.universe[name].$value),
      'Chart SVG does not contain all seven canonical Universe hues at ' + viewport.width);
    assert.equal(dom.chartUniverseDecorative, true, 'Decorative Universe chart SVG dots leaked accessibility semantics');
    assert.equal(dom.clipped, false, 'Swatches clipped at ' + viewport.width);
    assert.ok(dom.overflow <= 2, 'Horizontal overflow at ' + viewport.width + ': ' + dom.overflow);
    assert.ok(dom.panelLeft >= -1 && dom.panelRight <= viewport.width + 1);
    assert.equal(dom.reducedMotion, true);
    assert.equal(dom.cookiePanelVisible, false, 'Consent UI obstructs visual regression screenshot');
    assert.ok(dom.buddy?.ariaLabel?.startsWith('JaJa Chat'), 'JaJa assistant lost its accessible control');
    if (viewport.mobile) {
      assert.ok(dom.buddy.width >= 44 && dom.buddy.width <= 56, 'Closed JaJa mobile width should preserve a compact touch target');
      assert.ok(dom.buddy.height >= 44 && dom.buddy.height <= 56, 'Closed JaJa mobile height should preserve a compact touch target');
    }
    assert.equal(dom.buddyTextOverlap, false, 'JaJa assistant visually covers Chart-Lernatlas text at ' + viewport.width);
    // Capture the actual chart, not only the Universe header above the fold.
    await evaluate('document.querySelector("section[aria-label=Chart-Lernatlas] figure").scrollIntoView({block:"center"})');
    await pause(220);
    const chartFrame = await evaluate('(() => { const el=document.querySelector("section[aria-label=Chart-Lernatlas] figure svg"); const b=el?.getBoundingClientRect(); return b?{left:b.left,right:b.right,width:b.width,height:b.height,visible:b.bottom>0&&b.top<innerHeight}:null; })()');
    assert.ok(chartFrame?.visible && chartFrame.width > 100, 'Chart SVG is not visible in the viewport');
    assert.ok(chartFrame.left >= -1 && chartFrame.right <= viewport.width + 1, 'Chart SVG exceeds viewport bounds');
    const atlasTextOverlap = await evaluate('(() => { const b=document.querySelector("[data-hero-buddy=agent] > button")?.getBoundingClientRect(); const atlas=document.querySelector("section[aria-label=Chart-Lernatlas]"); if(!b||!atlas)return null; return [...atlas.querySelectorAll("dl dd")].some(el=>{const r=document.createRange();r.selectNodeContents(el);return [...r.getClientRects()].some(t=>t.right>b.left+2&&t.left<b.right-2&&t.bottom>b.top+2&&t.top<b.bottom-2);}); })()');
    assert.equal(atlasTextOverlap, false, 'JaJa assistant obscures Chart-Lernatlas explanation text at ' + viewport.width);
    const chartShot = await command('Page.captureScreenshot', {format:'png',captureBeyondViewport:false});
    const chartBytes = Buffer.from(chartShot.data, 'base64');
    assert.ok(chartBytes.length > 8_000, 'Chart screenshot missing');
    await writeFile(join(output, 'chart-universe-' + viewport.width + '.png'), chartBytes);
    evidence.chartFrame = chartFrame;
    evidence.chartTextOverlap = atlasTextOverlap;
    evidence.chartScreenshotSha256 = createHash('sha256').update(chartBytes).digest('hex');
    evidence.status = 'DOM_LAYOUT_PASS';
    // New Brand OS section, not the pre-existing Universe profile below it.
    const brandSelector = 'section[aria-labelledby="brand-os-preview"]';
    await until(() => evaluate('!!document.querySelector('+JSON.stringify(brandSelector)+')'), 'BRAND_OS_'+viewport.width);
    await evaluate('document.querySelector('+JSON.stringify(brandSelector)+').scrollIntoView({block:"start"})');
    await pause(120);
    const brand = await evaluate(String.raw`(() => {
      const root=document.querySelector('section[aria-labelledby="brand-os-preview"]');
      const cards=[...root.querySelectorAll('article[data-brand-kit]')];
      const rect=root.getBoundingClientRect();
      return {kits:cards.map(c=>c.dataset.brandKit),
        headings:cards.map(c=>c.querySelector('h3')?.textContent),
        descriptions:cards.map(c=>c.querySelector('p')?.textContent),
        rings:cards.map(c=>[...c.querySelectorAll('svg circle[fill]:not([fill="none"])')].map(n=>n.getAttribute('fill'))),
        strips:cards.map(c=>[...c.querySelectorAll('span[style]')].map(n=>getComputedStyle(n).backgroundColor)),
        decorative:cards.every(c=>c.querySelector('svg')?.getAttribute('aria-hidden')==='true'),
        fits:cards.every(c=>{const b=c.getBoundingClientRect();return b.left>=rect.left-1&&b.right<=rect.right+1&&b.width>0;}),
        overflow:Math.max(0,document.documentElement.scrollWidth-document.documentElement.clientWidth)};
    })()`);
    assert.deepEqual(brand.kits,['WEB_BRAND_KIT','AGENTRUNNER_GAME_KIT','THIRD_PARTY_APP_KIT','EXTERNAL_PRODUCT_GENERATION_KIT','IDENTITY_PROFILE_KIT']);
    assert.deepEqual(brand.headings,brand.kits);
    assert.ok(brand.descriptions.every(s=>s?.includes('DRAFT_ONLY')));
    assert.equal(brand.decorative,true);
    assert.equal(brand.fits,true);
    assert.ok(brand.overflow<=2);
    for(const ring of brand.rings)assert.deepEqual(ring,families.map(n=>tokens.color.universe[n].$value));
    for(const strip of brand.strips)assert.deepEqual(strip,expected);
    evidence.brandOs=brand;
    await captureRegion('brand-os-full',brandSelector,viewport);
    // Inspect the public blueprint route without creating a checkout.
    await command('Page.navigate',{url:origin+'/blueprints'});
    const spectrumSelector='[data-brand-kit="EXTERNAL_PRODUCT_GENERATION_KIT"]';
    await until(() => evaluate('document.readyState==="complete" && !!document.querySelector("#blueprint-offer-heading") && !!document.querySelector('+JSON.stringify(spectrumSelector)+')'), 'BLUEPRINT_BRAND_'+viewport.width);
    await until(() => evaluate('!document.querySelector("[aria-labelledby=cookie-consent-v3-title]")'), 'BLUEPRINT_CONSENT_'+viewport.width);
    await evaluate('document.querySelector("#blueprint-offer-heading").scrollIntoView({block:"start"})');
    await pause(120);
    const blueprint=await evaluate(String.raw`(() => {
      const strip=document.querySelector('[data-brand-kit="EXTERNAL_PRODUCT_GENERATION_KIT"]');
      const r=strip.getBoundingClientRect();
      return {colors:[...strip.querySelectorAll('span[style]')].map(n=>getComputedStyle(n).backgroundColor),
        decorative:strip.getAttribute('aria-hidden')==='true',left:r.left,right:r.right,
        overflow:Math.max(0,document.documentElement.scrollWidth-document.documentElement.clientWidth)};
    })()`);
    assert.deepEqual(blueprint.colors,expected);
    const publicOffers=await evaluate(String.raw`(() => {
      const root=document.querySelector('[aria-labelledby="blueprint-offer-heading"]');
      const text=root?.innerText || '';
      return {legacy:/CAP-BP-00[12]|Market Integrity Gate|Data Quality Scorer|Blueprint vormerken|50,00 €/.test(text),
        commerce:!!root?.querySelector('[href*="/api/billing/blueprints/"]'),
        prices:!!root?.querySelector('#blueprint-current-products') && !!root?.querySelector('a[href="/pricing"]')};
    })()`);
    assert.deepEqual(publicOffers,{legacy:false,commerce:false,prices:true});
    assert.equal(blueprint.decorative,true);
    assert.ok(blueprint.left>=-1&&blueprint.right<=viewport.width+1&&blueprint.overflow<=2);
    evidence.blueprintBrand=blueprint;
    await captureRegion('blueprint-spectrum',spectrumSelector,viewport,true);
  }
  // A raw HTML marker is separate evidence, not proof of hydration or full SSR.
  for(const [path,marker] of [[route,'id="brand-os-preview"'],['/blueprints','id="blueprint-offer-heading"']]){
    report.brandOs.serverRenderedMarkers[path]=await rawMarker(path,marker);
  }
  // Raw SSR and personal image review are separate acceptance gates. A
  // transport failure must remain visible, not erase successful DOM evidence.
  report.brandOs.ssrStatus=Object.values(report.brandOs.serverRenderedMarkers).every(r=>r.status==='RAW_HTML_MARKER_PRESENT')?'RAW_MARKERS_PRESENT':'NOT_PROVEN';
  report.status=report.brandOs.ssrStatus==='RAW_MARKERS_PRESENT'?'TARGETED_PASS':'TARGETED_DOM_PASS_SSR_NOT_PROVEN';
} catch (error) {
  report.status = 'FAILED'; report.error = String(error?.message || error); process.exitCode = 1;
} finally {
  await writeFile(join(output,'result.json'),JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify(report));
  try { socket?.close(); } catch {}
  chrome.kill('SIGTERM');
  for (const task of tasks.values()) clearTimeout(task.timer);
  await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:150});
}
