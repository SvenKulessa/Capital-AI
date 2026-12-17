/** Anonymous local QA only: no credentials, provider activation or payment. */
import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
const origin = 'http://127.0.0.1:17871';
const output = 'artifacts/scorer-browser';
const profile = await mkdtemp(join(tmpdir(), 'scorer-qa-'));
await mkdir(output, { recursive: true });
const report = { sourceSha: process.env.GITHUB_SHA ?? null, origin, status: 'NOT_PROVEN', checks: [], nativeAndroid: 'NOT_PROVEN', actualScreenReader: 'NOT_PROVEN', realPurchase: 'NOT_PROVEN', recording: 'NOT_PROVEN' };
const chrome = spawn(process.env.CAPITAL_AI_CHROME_BIN || 'chromium', ['--headless=new','--no-sandbox','--disable-dev-shm-usage','--remote-debugging-port=0',`--user-data-dir=${profile}`,'about:blank'], { stdio: 'ignore' });
chrome.on('error', () => {});
let socket, seq = 0;
const pending = new Map(), errors = [];
const pause = ms => new Promise(r => setTimeout(r, ms));
function send(method, params = {}) {
  const id = ++seq;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { pending.delete(id); reject(Error('CDP_TIMEOUT_' + method)); }, 15000);
    pending.set(id, { resolve, reject, timer }); socket.send(JSON.stringify({ id, method, params }));
  });
}
async function evaluate(expression) {
  const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  assert.ok(!result.exceptionDetails, 'DOM evaluation failed'); return result.result?.value;
}
async function callWithValues(functionDeclaration, ...values) {
  const target = await send('Runtime.evaluate', { expression: 'globalThis' });
  const result = await send('Runtime.callFunctionOn', { objectId: target.result.objectId, functionDeclaration, arguments: values.map(value => ({ value })), returnByValue: true, awaitPromise: true });
  assert.ok(!result.exceptionDetails, 'DOM call failed'); return result.result?.value;
}
async function until(fn, label) {
  for (let i = 0; i < 150; i++) { if (await fn()) return; await pause(100); }
  throw Error('TIMEOUT_' + label);
}
async function navigate(path, selector) {
  await send('Page.navigate', { url: origin + path });
  await until(() => callWithValues('function(selector) { return document.readyState === \'complete\' && !!document.querySelector(selector); }', selector), path);
  assert.equal(await evaluate('location.origin'), origin);
}

try {
  let port;
  await until(async () => { try {port = (await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0];return /^\d+$/.test(port);}catch{return false;} }, 'CHROMIUM');
  const tabs = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  socket = new WebSocket(tabs.find(t => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((resolve,reject) => {socket.onopen=resolve;socket.onerror=reject;});
  socket.onmessage = event => {
    const message = JSON.parse(event.data), task = pending.get(message.id);
    if (task) {clearTimeout(task.timer);pending.delete(message.id);message.error ? task.reject(Error(message.error.message)) : task.resolve(message.result);}
    if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.text);
  };
  await send('Page.enable');await send('Runtime.enable');await send('Accessibility.enable');
  for (const viewport of [{width:320,height:800,mobile:true},{width:390,height:844,mobile:true},{width:768,height:1024,mobile:true},{width:1440,height:900,mobile:false}]) {
    await send('Emulation.setDeviceMetricsOverride', {...viewport,deviceScaleFactor:1});
    await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
    // The owner retired the website scorer. Exercise its legacy URL and the remaining Analytics view.
    await navigate('/marketscreener/scorer','.historical-demo');
    await evaluate("document.querySelector('[aria-labelledby=\"cookie-consent-v3-title\"] button')?.click()");
    await until(()=>evaluate("!document.querySelector('#cookie-consent-v3-title')"),'NECESSARY_COOKIES');
    await until(()=>evaluate("location.pathname==='/marketscreener/uebersicht'"),'RETIRED_SCORER_REDIRECT');
    assert.ok(await evaluate("!document.querySelector('.scorer-methodology')"),'Retired scorer is still mounted');
    const overflow=await evaluate('document.documentElement.scrollWidth-document.documentElement.clientWidth');
    assert.ok(overflow<=2,'Horizontal overflow: '+overflow);
    const ax=await send('Accessibility.getFullAXTree');
    assert.ok(ax.nodes.some(n=>n.role?.value==='heading'&&!n.ignored),'Expected accessible headings on Analytics overview');
    assert.ok(!ax.nodes.some(n=>n.role?.value==='combobox'&&n.name?.value==='Rechenbeispiel'&&!n.ignored),'Retired scorer control is still accessible');
    const png=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
    await writeFile(join(output,'analytics-overview-'+viewport.width+'.png'),Buffer.from(png.data,'base64'));
    await evaluate("document.querySelectorAll('.historical-demo h2,.historical-demo h3,.historical-demo p,.historical-demo a,.historical-demo td,.historical-demo th').forEach(e=>e.style.fontSize=(parseFloat(getComputedStyle(e).fontSize)*2)+'px')");
    assert.ok(await evaluate('document.documentElement.scrollWidth-document.documentElement.clientWidth <= 2'),'200% text overflow');
    report.checks.push({viewport,overflow,retiredScorerRedirect:'PASS',retiredControlsAbsent:'PASS',textZoom:'PASS'});
  }
  await navigate('/learning?tab=glossar#learning-offer','#learning-offer');
  assert.equal(await evaluate('location.pathname'),'/learning','Legacy offer link lands on overview');
  assert.ok(await evaluate("!!document.querySelector('[data-learning-content=overview] #learning-offer')"));
  assert.ok(await evaluate("document.querySelector('#learning-offer').textContent.includes('Learning Portal')"));
  assert.ok(await evaluate("!document.querySelector('#learning-offer input[type=checkbox]').checked"));
  report.checks.push({learningOffer:'PASS',purchaseConsent:'NOT_PRESELECTED'});
  assert.deepEqual(errors,[],'Uncaught browser exceptions');
  report.recording='NOT_APPLICABLE_RETIRED_SCORER';report.status='TARGETED_PASS';
} catch(error) {report.error=String(error.message);report.status='FAILED';process.exitCode=1;}
finally {
  await writeFile(join(output,'result.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
  socket?.close();chrome.kill('SIGTERM');await pause(400);await rm(profile,{recursive:true,force:true,maxRetries:10,retryDelay:100});
}
