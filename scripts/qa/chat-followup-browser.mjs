/** Isolated, real-Chromium UI/Clipboard acceptance for the shared follow-up component. */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { buildCaiActArtifact, createCaiActHandler, gitBlobSha } from '../../packages/eif-product/cai-act-app.mjs';

const chromeBin = process.env.CAPITAL_AI_CHROME_BIN;
assert.ok(chromeBin, 'Chromium binary required; no success from synthetic browser results');
const stylesheet = (await readdir('dist/assets')).find(name => /^index-.*\.css$/.test(name));
assert.ok(stylesheet, 'Actual production CSS required');
const css = await readFile(join('dist/assets', stylesheet));

// Inspect the actual Vite output, not merely the isolated chat fixture.
const internalMarkers = [
  'CAPITAL_AI_ENTERPRISE_BLUEPRINT@1-CANDIDATE',
  'CAPITAL_AI_WORKSTREAM_HANDOFF@2-CANDIDATE',
  'PINNED_GIT_TREE_SOURCE_PRESENCE',
];
function assertPublicProjection(text, surface) {
  for (const marker of internalMarkers) {
    assert.ok(!text.includes(marker), 'Internal blueprint contract exposed: ' + surface);
  }
}
let inspectedAssets = 0;
let publicPreviewFound = false;
async function inspectClientBuild(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) await inspectClientBuild(path);
    else if (entry.isFile() && /\.(?:[cm]?js|html|json|map)$/i.test(entry.name)) {
      const text = await readFile(path, 'utf8');
      assertPublicProjection(text, path);
      if (text.includes('SYNTHETIC_PREVIEW_ONLY')) publicPreviewFound = true;
      inspectedAssets++;
    }
  }
}
await inspectClientBuild('dist');
assert.ok(inspectedAssets > 0 && publicPreviewFound, 'Actual client build and public preview required');

// Existing isolated BFF only; no external provider or credentials.
const bffOrigin = process.argv[2];
let httpBoundary = 'NOT_RUN';
if (bffOrigin !== undefined) {
  assert.equal(bffOrigin, 'http://127.0.0.1:17871');
  const publicPage = await fetch(bffOrigin + '/blueprints', { redirect: 'manual' });
  assert.equal(publicPage.status, 200);
  assertPublicProjection(await publicPage.text(), 'public /blueprints HTML');
  const protectedFile = await fetch(bffOrigin + '/downloads/blueprints/HYBRID.md', { redirect: 'manual' });
  assert.equal(protectedFile.status, 404);
  assertPublicProjection(await protectedFile.text(), 'blocked static blueprint');
  const protectedDownload = await fetch(bffOrigin + '/api/billing/blueprints/download/CAP-BP-001', { redirect: 'manual' });
  assert.ok([401, 403, 503].includes(protectedDownload.status), 'Anonymous download must fail closed');
  assert.equal(protectedDownload.headers.get('content-disposition'), null);
  assertPublicProjection(await protectedDownload.text(), 'anonymous download denial');
  httpBoundary = 'PASS';
}
const entry = "import React from 'react'; import {createRoot} from 'react-dom/client'; import {ChatNextStepActions} from './src/components/ChatNextStepActions'; import {BlueprintGeneratorPreview} from './src/features/pricing/BlueprintGeneratorPreview'; const root=createRoot(document.getElementById('root')); window.updateChatTask=(task)=>root.render(<ChatNextStepActions task={task} />); if(location.pathname==='/preview') root.render(<BlueprintGeneratorPreview />); else window.updateChatTask('GA4 Instagram Social Content Engine Kampagne entwerfen');";
const js = (await build({
  stdin: { contents: entry, resolveDir: process.cwd(), loader: 'tsx' },
  bundle: true,
  define: { 'process.env.NODE_ENV': '"production"' },
  write: false,
})).outputFiles[0].contents;

const routes = {
  '/': ['text/html; charset=utf-8', '<!doctype html><html lang="de"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/app.css"><main id="root"></main><script src="/app.js"></script></html>'],
  '/app.css': ['text/css', css],
  '/app.js': ['application/javascript', js],
};
routes['/preview'] = routes['/'];
// Exercise the real packaged MCP resource, not a second React fixture.
const mcpSourceBlob = gitBlobSha(await readFile('src/features/pricing/BlueprintPreviewSurface.tsx'));
const mcpArtifact = await buildCaiActArtifact(mcpSourceBlob);
const mcp = createCaiActHandler(mcpArtifact);
const rpc = (id, method, params) => ({jsonrpc:'2.0', id, method, params});
assert.ok(mcp(rpc(1,'initialize',{protocolVersion:'2025-11-25',clientInfo:{name:'loopback-qa',version:'1'},capabilities:{}})).result);
mcp({jsonrpc:'2.0',method:'notifications/initialized'});
const resource=mcp(rpc(2,'resources/read',{uri:mcpArtifact.uri})).result.contents[0];
assert.equal(resource.text,mcpArtifact.html);
assertPublicProjection(resource.text,'MCP widget resource');
assert.deepEqual(resource._meta.ui.csp.connectDomains,[]);
assert.deepEqual(resource._meta.ui.csp.resourceDomains,[]);
// Top-level sandbox response tests DOM interactions under an opaque origin;
// separate iframe fixture tests the real postMessage lifecycle, not a provider host.
routes['/mcp-widget']=['text/html; charset=utf-8',resource.text,{'Content-Security-Policy':'sandbox allow-scripts'}];
routes['/mcp-host']=['text/html; charset=utf-8',`<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><script>
window.mcpMessages=[];
addEventListener('message',e=>{
  const frame=document.querySelector('iframe');
  if(!frame||e.source!==frame.contentWindow||e.origin!=='null'||e.data?.jsonrpc!=='2.0')return;
  if(window.mcpMessages.length<50)window.mcpMessages.push(e.data.method);
  if(e.data.method==='ui/initialize')frame.contentWindow.postMessage({jsonrpc:'2.0',id:e.data.id,result:{protocolVersion:'2026-01-26',hostCapabilities:{},hostInfo:{name:'loopback-qa',version:'1'}}},'*');
});
</script><iframe title="Local MCP QA" sandbox="allow-scripts" src="/mcp-widget" style="border:0;width:100%;height:900px"></iframe>`];
const server = createServer((req, res) => {
  const asset = Object.hasOwn(routes, req.url) ? routes[req.url] : null;
  if (!asset) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'Content-Type': asset[0], ...(asset[2]||{}) }).end(asset[1]);
});
const profile = await mkdtemp(join(tmpdir(), 'capital-chat-followup-'));
const output = 'artifacts/chat-followup-browser';
await mkdir(output, { recursive: true });
let chrome, socket, seq = 0;
const pending = new Map();
const results = [];
let captureMcp = false;
const mcpDiagnostics = [];
function recordMcpDiagnostic(event) {
  if (!captureMcp || mcpDiagnostics.length >= 16) return;
  const {method,params} = event;
  if (method === 'Runtime.exceptionThrown') {
    const description = String(params?.exceptionDetails?.exception?.description ?? '');
    mcpDiagnostics.push(/process is not defined/.test(description) ? 'PROCESS_UNDEFINED' : /ReferenceError/.test(description) ? 'REFERENCE_ERROR' : /SyntaxError/.test(description) ? 'SYNTAX_ERROR' : 'JS_EXCEPTION');
  } else if (method === 'Log.entryAdded' && params?.entry?.level === 'error') {
    mcpDiagnostics.push(params.entry.source === 'security' ? 'SECURITY_ERROR' : params.entry.source === 'network' ? 'NETWORK_ERROR' : 'BROWSER_ERROR');
  }
}

async function until(check, name) {
  const limit = Date.now() + 15000;
  while (Date.now() < limit) {
    if (await check()) return;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw Error('TIMEOUT: ' + name);
}
async function command(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++seq;
    const timer = setTimeout(() => { pending.delete(id); reject(Error('CDP timeout: ' + method)); }, 15000);
    pending.set(id, { resolve, reject, timer });
    socket.send(JSON.stringify({ id, method, params }));
  });
}
async function evaluate(expression) {
  const r = await command('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  assert.ok(!r.exceptionDetails, r.exceptionDetails?.text);
  return r.result.value;
}
async function pressButton(index) {
  assert.equal(await evaluate("(() => { const button = document.querySelectorAll('section[aria-label=\"Kopierbare nächste Schritte\"] > ol button')[" + index + "]; button.focus(); return document.activeElement === button; })()"), true);
  await command('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', text: '\r', unmodifiedText: '\r', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 });
  await command('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 });
}

try {
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  const origin = 'http://127.0.0.1:' + server.address().port;
  chrome = spawn(chromeBin, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank'], { stdio: 'ignore' });
  const port = await (async () => {
    let result;
    await until(async () => {
      try { result = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]; return !!result; }
      catch { return false; }
    }, 'DevToolsActivePort');
    return result;
  })();
  const targets = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
  socket = new WebSocket(targets.find(target => target.type === 'page').webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true });
    socket.addEventListener('error', reject, { once: true });
  });
  socket.addEventListener('message', event => {
    const message = JSON.parse(event.data);
    recordMcpDiagnostic(message);
    const { id, result, error } = message;
    const current = pending.get(id);
    if (!current) return;
    pending.delete(id);
    clearTimeout(current.timer);
    if (error) current.reject(Error(error.message));
    else current.resolve(result);
  });
  await command('Browser.grantPermissions', { origin, permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'] });
  const browser = (await command('Browser.getVersion')).product;
  await command('Page.enable');
  await command('Runtime.enable');
  await command('Log.enable');

  for (const width of [320, 390, 1440]) {
    await command('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: width !== 1440 });
    await command('Page.navigate', { url: origin });
    await until(() => evaluate("document.querySelectorAll('section[aria-label=\"Kopierbare nächste Schritte\"] > ol button').length === 3"), 'three copy buttons');
    const layout = await evaluate("(() => { const section = document.querySelector('section[aria-label=\"Kopierbare nächste Schritte\"]'); const buttons = [...section.querySelectorAll(':scope > ol button')]; return { overflow: document.documentElement.scrollWidth > innerWidth, buttonsInside: buttons.every(b => b.getBoundingClientRect().right <= innerWidth && b.getBoundingClientRect().left >= 0), touch: buttons.every(b => b.getBoundingClientRect().height >= 44), labels: buttons.every(b => b.getAttribute('aria-label').includes('Prompt kopieren')), hasLiveRegion: !!section.querySelector('[role=status][aria-live=polite]') }; })()");
    assert.equal(layout.overflow, false);
    assert.equal(layout.buttonsInside, true);
    assert.equal(layout.touch, true);
    assert.equal(layout.labels, true);
    assert.equal(layout.hasLiveRegion, true);
    assert.equal(await evaluate("document.querySelectorAll('[data-chat-copy-status]').length"), 1);
    assert.equal(await evaluate("document.body.textContent.includes('Workstream-Handoff und Enterprise Blueprint')"), false);
    await pressButton(0);
    await until(() => evaluate("document.querySelector('section [data-chat-copy-status]').textContent.includes('erfolgreich kopiert')"), 'clipboard confirmation');
    const clipboard = await evaluate("navigator.clipboard.readText().then(text => text.includes('growth-engineering/SKILL.md') && text.includes('SocialMediaEngine') && text.includes('LangGraph'))");
    assert.equal(clipboard, true);
    // Exercise the new JSON controls independently of the three original text actions.
    await evaluate("document.querySelector('section [data-chat-json-actions]').open = true");
    const jsonLayout = await evaluate("(() => { const buttons = [...document.querySelectorAll('section [data-chat-json-actions] button')]; return { count: buttons.length, touch: buttons.every(b => b.getBoundingClientRect().height >= 44), inside: buttons.every(b => b.getBoundingClientRect().right <= innerWidth && b.getBoundingClientRect().left >= 0), labels: buttons.every(b => b.getAttribute('aria-label').includes('JSON kopieren')) }; })()");
    assert.deepEqual(jsonLayout, { count: 3, touch: true, inside: true, labels: true });
    assert.equal(await evaluate("(() => { const b = document.querySelector('section [data-chat-json-actions] button'); b.focus(); return document.activeElement === b; })()"), true);
    await command('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', text: '\r', unmodifiedText: '\r', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 });
    await command('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 });
    await until(() => evaluate("document.querySelector('section [data-chat-json-actions] button').textContent === 'Kopiert'"), 'JSON clipboard confirmation');
    const envelope = JSON.parse(await evaluate("navigator.clipboard.readText()"));
    assert.equal(envelope.schema, 'CAPITAL_AI_CHAT_FOLLOWUP@1');
    assert.equal(envelope.domain, 'GROWTH');
    assert.equal(envelope.brand.profileId, 'u7-growth');
    assert.equal(envelope.permissionExpansion, false);
    assert.equal(envelope.executionStatus, 'NOT_PROVEN');
    assert.equal(await evaluate("document.documentElement.scrollWidth > innerWidth"), false);
    await evaluate("document.querySelector('section [data-chat-json-actions]').open = false");
    const png = (await command('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })).data;
    await writeFile(join(output, 'chat-' + width + '.png'), Buffer.from(png, 'base64'));
    results.push({ width, buttons: 3, noOverflow: true, touch44: true, screenreaderLabels: true, copied: true, jsonCopied: true });
  }

  await command('Browser.setPermission', { origin, permission: { name: 'clipboard-write', allowWithoutSanitization: false }, setting: 'denied' });
  await pressButton(1);
  await until(() => evaluate("!!document.querySelector('textarea[aria-label=\"Vollständigen Prompt manuell kopieren\"]')"), 'manual-copy fallback');
  assert.equal(await evaluate("document.querySelector('textarea[aria-label=\"Vollständigen Prompt manuell kopieren\"]').readOnly"), true);
  // A delayed clipboard completion must not confirm a NEW task after re-render.
  await evaluate("(() => { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: () => new Promise(resolve => { window.finishStaleCopy = resolve; }) } }); window.updateChatTask('Erstelle eine Instagram Kampagne'); return true; })()");
  await until(() => evaluate("!document.querySelector('textarea[aria-label=\\\"Vollständigen Prompt manuell kopieren\\\"]')"), 'reset copy failure after task change');
  await pressButton(0);
  await until(() => evaluate("typeof window.finishStaleCopy === 'function'"), 'stale clipboard promise pending');
  await evaluate("window.updateChatTask('Prüfe OAuth tenant isolation')");
  await until(() => evaluate("!document.querySelector('section [data-chat-copy-status]').textContent.includes('erfolgreich kopiert')"), 'task reset before old copy completion');
  await evaluate("window.finishStaleCopy()");
  await new Promise(resolve => setTimeout(resolve, 200));
  assert.equal(await evaluate("document.querySelector('section [data-chat-copy-status]').textContent.includes('erfolgreich kopiert')"), false);
  const previewResults = [];
  const downloadDir = await mkdtemp(join(profile, 'synthetic-pdf-'));
  await command('Browser.setDownloadBehavior', {behavior:'allow', downloadPath:downloadDir});
  const pdfName = 'capital-ai-blueprint-beispiel.pdf';
  for (const width of [320, 390, 1440]) {
    await command('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: width !== 1440 });
    await command('Page.navigate', { url: origin + '/preview' });
    await until(() => evaluate("document.querySelectorAll('fieldset input[type=checkbox]').length === 5"), 'public preview controls');
    assert.equal(await evaluate("document.querySelectorAll('select').length"), 2);
    assert.equal(await evaluate("document.querySelector('article').textContent.includes('PDF-Layoutvorschau')"), true);
    assert.equal(await evaluate("(() => { const el=document.querySelector('select'); el.focus(); return document.activeElement===el; })()"), true);
    await evaluate("(() => { const el=document.querySelector('select'); el.value='MANIFEST'; el.dispatchEvent(new Event('change',{bubbles:true})); return true; })()");
    await until(() => evaluate("!!document.querySelector('article pre')"), 'public manifest preview');
    await evaluate("(() => { document.querySelector('fieldset input[type=checkbox]').click(); return true; })()");
    await until(() => evaluate("JSON.parse(document.querySelector('article pre').textContent).sections.length===4"), 'public section selection');
    const projection = await evaluate("document.querySelector('article pre').textContent");
    assertPublicProjection(projection, 'public preview');
    assert.deepEqual(Object.keys(JSON.parse(projection)), ['title','example','outputFormat','status','sections']);
    assert.equal(JSON.parse(projection).status, 'SYNTHETIC_PREVIEW_ONLY');
    assert.equal(await evaluate("document.documentElement.scrollWidth > innerWidth"), false);
    assert.equal(await evaluate("Array.from(document.querySelectorAll('select,fieldset label')).every(el=>el.getBoundingClientRect().height>=44)"), true);
    // Real download, not a mocked save or a layout-only assertion.
    await evaluate("(() => { const el=document.querySelector('select'); el.value='PDF'; el.dispatchEvent(new Event('change',{bubbles:true})); return true; })()");
    await until(() => evaluate("Array.from(document.querySelectorAll('button')).some(b=>b.textContent==='Synthetisches Beispiel-PDF erstellen'&&!b.disabled)"), 'PDF export control');
    assert.equal(await evaluate("(() => { const b=Array.from(document.querySelectorAll('button')).find(b=>b.textContent==='Synthetisches Beispiel-PDF erstellen'); b.focus(); return document.activeElement===b && b.getBoundingClientRect().height>=44; })()"), true);
    await command('Input.dispatchKeyEvent', {type:'keyDown',key:'Enter',code:'Enter',text:'\r',unmodifiedText:'\r',windowsVirtualKeyCode:13,nativeVirtualKeyCode:13});
    await command('Input.dispatchKeyEvent', {type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13,nativeVirtualKeyCode:13});
    await until(async()=>{const files=await readdir(downloadDir);return files.length===1&&files[0]===pdfName;}, 'completed PDF download');
    const pdfBytes=await readFile(join(downloadDir,pdfName));
    const pdfText=pdfBytes.toString('latin1');
    assert.ok(pdfBytes.length>1000&&pdfBytes.length<100000);
    assert.ok(pdfText.startsWith('%PDF-'));
    assert.ok(pdfText.trimEnd().endsWith('%%EOF'));
    assert.ok(pdfText.includes('SYNTHETISCHES BEISPIEL'));
    assert.ok(pdfText.includes('Risiko & Compliance'));
    assert.ok(pdfText.includes('Nächste Schritte'));
    assert.ok(!pdfText.includes('Executive Summary'));
    assert.match(pdfText,/\/MediaBox\s*\[0\s+0\s+595\.\d+\s+841\.\d+\]/);
    assertPublicProjection(pdfText,'downloaded PDF');
    await rm(join(downloadDir,pdfName));
    previewResults.push({ width, formatSelection: true, sectionSelection: true, noOverflow: true, touch44: true, pdfDownload:true, pdfBytes:pdfBytes.length });
    console.log(JSON.stringify({checkpoint:'WEBSITE_PDF_VIEWPORT',width,pdfBytes:pdfBytes.length,sourceSha:process.env.GITHUB_SHA??null,prHead:process.env.CAPITAL_AI_PR_HEAD??null}));
  }
  const mcpResults = [];
  for (const width of [320,390,1440]) {
    await command('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width!==1440});
    captureMcp = true;
    mcpDiagnostics.length = 0;
    await command('Page.navigate',{url:origin+'/mcp-widget'});
    try {
      await until(()=>evaluate("document.querySelectorAll('fieldset input[type=checkbox]').length===5"),'MCP public preview');
    } catch (error) {
      // Read back DOM payload identity; do not dump script bytes, URLs or browser messages.
      const state = await evaluate("({origin:self.origin,rootChildren:document.getElementById('root')?.childElementCount??-1,scriptCount:document.scripts.length,scriptText:document.querySelector('script[type=module]')?.textContent??'',styleText:document.querySelector('style')?.textContent??''})");
      const digest = value=>createHash('sha256').update(value).digest('base64');
      const csp = mcpArtifact.html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/)?.[1]??'';
      console.log(JSON.stringify({checkpoint:'MCP_MOUNT_FAILURE',width,opaqueOrigin:state.origin==='null',rootChildren:state.rootChildren,scriptCount:state.scriptCount,scriptHashMatches:csp.includes("script-src 'sha256-"+digest(state.scriptText)+"'"),styleHashMatches:csp.includes("style-src 'sha256-"+digest(state.styleText)+"'"),diagnostics:mcpDiagnostics,sourceBlob:mcpSourceBlob,prHead:process.env.CAPITAL_AI_PR_HEAD??null}));
      throw error;
    }
    assert.equal(await evaluate("self.origin"),'null');
    assert.equal(await evaluate("document.querySelector('article').textContent.includes('PDF-Layoutvorschau')"),true);
    assert.equal(await evaluate("document.querySelector('[role=status]').textContent.includes('Download in dieser MCP-Ansicht nicht freigegeben')"),true);
    assert.equal(await evaluate("document.querySelectorAll('button').length"),0);
    await evaluate("(()=>{const el=document.querySelector('select');el.value='MANIFEST';el.dispatchEvent(new Event('change',{bubbles:true}));return true;})()");
    await until(()=>evaluate("!!document.querySelector('article pre')"),'MCP manifest');
    await evaluate("(()=>{document.querySelector('fieldset input[type=checkbox]').click();return true;})()");
    await until(()=>evaluate("JSON.parse(document.querySelector('article pre').textContent).sections.length===4"),'MCP section selection');
    assertPublicProjection(await evaluate("document.querySelector('article pre').textContent"),'MCP manifest');
    assert.equal(await evaluate("document.documentElement.scrollWidth>innerWidth"),false);
    assert.equal(await evaluate("Array.from(document.querySelectorAll('select,fieldset label')).every(el=>el.getBoundingClientRect().height>=44)"),true);
    await command('Page.navigate',{url:origin+'/mcp-host'});
    await until(()=>evaluate("window.mcpMessages?.includes('ui/notifications/initialized')&&window.mcpMessages.includes('ui/notifications/size-changed')"),'MCP iframe lifecycle');
    assert.equal(await evaluate("document.querySelector('iframe').getAttribute('sandbox')"),'allow-scripts');
    assert.equal(await evaluate("window.mcpMessages.every(m=>['ui/initialize','ui/notifications/initialized','ui/notifications/size-changed'].includes(m))"),true);
    assert.deepEqual(await readdir(downloadDir),[]);
    mcpResults.push({width,opaqueOrigin:true,previewOnly:true,manifestSelection:true,iframeLifecycle:true,noDownload:true,registeredHost:'NOT_PROVEN'});
    captureMcp=false;
    console.log(JSON.stringify({checkpoint:'MCP_SANDBOX_VIEWPORT',...mcpResults.at(-1),sourceBlob:mcpSourceBlob,prHead:process.env.CAPITAL_AI_PR_HEAD??null}));
  }
  const result = { mcpResults, mcpSourceBlob, mcpArtifactSha256:mcpArtifact.artifactSha256, status: 'PASS', scope: 'ISOLATED_CHAT_COMPONENT_NO_PROVIDER_IO', sourceSha: process.env.GITHUB_SHA ?? null, prHead: process.env.CAPITAL_AI_PR_HEAD ?? null, browser, results, deniedClipboardFallback: true, staleCopyCompletionRejected: true, previewResults, clientBuildAssetsInspected: inspectedAssets, publicPreviewFound, httpBoundary };
  await writeFile(join(output, 'result.json'), JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result));
} finally {
  socket?.close();
  if (chrome && chrome.exitCode === null) {
    const exited = new Promise(resolve => chrome.once('exit', resolve));
    chrome.kill();
    await Promise.race([exited, new Promise(resolve => setTimeout(resolve, 1000))]);
  }
  server.closeAllConnections();
  server.close();
  await rm(profile, { recursive: true, force: true, maxRetries: 4, retryDelay: 100 });
}
