// Read-only production smoke. Mobile viewport is emulated Chromium, not physical iOS/Android.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync, rmSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {tmpdir} from 'node:os';
const origin = new URL(process.env.CAPITAL_I18N_ORIGIN || 'https://capital-ai-uvsl.onrender.com').origin;
// A pull request can run against the production version before the CTA deploys.
const languages = {
  de: ['Finanzmärkte verstehen.', 'Daten nachvollziehbar einordnen.'],
  en: ['Understand financial markets.', 'Make sense of data.'],
  it: ['Comprendi i mercati finanziari.', 'Interpreta i dati con chiarezza.'],
  fr: ['Comprendre les marchés financiers.', 'Interpréter les données avec clarté.'],
  pt: ['Compreenda os mercados financeiros.', 'Interprete os dados com clareza.'],
  es: ['Comprende los mercados financieros.', 'Interpreta los datos con claridad.'],
};
async function get(path, extra={}) {
  const response = await fetch(origin + path, {redirect:'manual',signal:AbortSignal.timeout(20000),
    headers:{'User-Agent':'CAPITAL-AI-I18N-readback/1.0',...extra}});
  assert.equal(response.status,200,`${path}: expected 200, got ${response.status}`);
  return {headers:response.headers,html:await response.text()};
}
async function httpTests(){
  const health=await get('/healthz');
  assert.ok(JSON.parse(health.html).buildIdentity,'missing build identity in health response');
  console.log('HEALTH_RESPONSE_OK');
  const productionOrigin = 'https://capital-ai.online';
  const alternates = [
    ...Object.keys(languages).map(code => [code, `${productionOrigin}/${code}/`]),
    ['x-default', productionOrigin + '/'],
  ];
  let deploymentMode;
  for(const code of Object.keys(languages)){
    // A conflicting persisted locale may never override an explicit shareable URL.
    const {headers,html}=await get('/'+code+'/',{Cookie:'capital_ai_locale=es'});
    assert.equal(headers.get('content-language'),code);
    assert.ok(html.includes(`<html lang="${code}" data-locale-source="path"`));
    const mode = headers.get('x-robots-tag') === 'noindex, nofollow' ? 'preview' : 'indexable';
    deploymentMode ??= mode;
    assert.equal(mode, deploymentMode, 'mixed language deployment modes');
    if (mode === 'indexable') {
      assert.equal(headers.get('x-robots-tag'), null);
      assert.match(html, /<meta name="robots" content="index, follow,/);
      assert.ok(html.includes(`<link rel="canonical" href="${productionOrigin}/${code}/"`));
      assert.ok(html.includes('<main class="localized-landing">'));
      assert.deepEqual([...html.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)"/g)]
        .map(([, language, url]) => [language, url]), alternates);
    } else {
      assert.notEqual(process.env.CAPITAL_I18N_REQUIRE_INDEXABLE, '1', 'preview deployment is still live');
      assert.match(html, /<meta name="robots" content="noindex, nofollow"/);
      assert.doesNotMatch(html, /<link rel="canonical"|rel="alternate"[^>]+hreflang=/);
    }
    console.log('LANGUAGE_HTTP_PASS',code,mode);
  }
  const {headers,html}=await get('/',{Cookie:'capital_ai_locale=fr','Accept-Language':'de-DE'});
  assert.equal(headers.get('content-language'),'fr');
  assert.ok(html.includes('data-locale-source="manual"'));
  for (const value of ['CF-IPCountry','Accept-Language','Cookie']) assert.ok((headers.get('vary')||'').includes(value));
  console.log('MANUAL_COOKIE_PRECEDENCE_PASS');
  console.log('TRUSTED_EDGE_GEO_IP_NOT_PROVEN');
}
function chrome(url,viewport){
  assert.ok(process.env.CHROME_BIN,'Chrome/Chromium executable was not provided');
  const dir=mkdtempSync(join(tmpdir(),'capital-ai-i18n-'));
  try{
    const flags=['--headless=new','--disable-gpu','--disable-dev-shm-usage','--no-first-run',
      '--disable-extensions','--disable-background-networking',`--user-data-dir=${dir}`,
      `--window-size=${viewport.width},${viewport.height}`,'--virtual-time-budget=9000','--dump-dom'];
    if(viewport.mobile)flags.push('--user-agent=Mozilla/5.0 (Linux; Android 14; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Mobile Safari/537.36');
    const result=spawnSync(process.env.CHROME_BIN,[...flags,url],{encoding:'utf8',timeout:65000,maxBuffer:8*1024*1024});
    if(result.error)throw result.error;
    assert.equal(result.status,0,(result.stderr||'').slice(-600));
    return result.stdout;
  }finally{rmSync(dir,{recursive:true,force:true});}
}

export function assertLocalizedHero(html, lang) {
  assert.ok(Object.hasOwn(languages, lang), 'unknown locale');
  const [headline, subheading] = languages[lang];
  assert.match(html,new RegExp(`<html[^>]+lang="${lang}"`));
  assert.ok(html.includes('id="header-language-switcher"'),lang+' language selector absent');
  const hero = html.match(/<section[^>]*class="[^"]*capital-ai-hero[\s\S]*?<\/section>/)?.[0] || '';
  assert.ok(hero.includes('id="public-hero-title"') && hero.includes(headline) && hero.includes(subheading),
    lang+' translated hero absent, hydration may have failed');
  // Both stable CTA IDs must still point to the intended public routes.
  assert.match(hero, /<a\b[^>]*\bid="hero-open-learning-link"[^>]*\bhref="\/learning"/);
  assert.match(hero, /<a\b[^>]*\bid="hero-start-analysis-btn"[^>]*\bhref="\/marketscreener"/);
  // The source HTML intentionally contains a hidden fallback even after successful React hydration.
  // A visible fallback, not the mere presence of its text, signals bootstrap failure.
  const fallback = html.match(/<main\b[^>]*\bid="capital-ai-bootstrap-fallback"[^>]*>/i)?.[0];
  if (fallback) assert.match(fallback, /\bhidden(?:\s|=|>)/i, lang+' bootstrap fallback became visible');
}
function browserTests(){
  for(const lang of Object.keys(languages)){
    for(const viewport of [{width:1440,height:900,mobile:false},{width:390,height:844,mobile:true}]){
      console.log('CHROME_READBACK_START',lang,viewport.mobile?'mobile-emulated':'desktop');
      const html=chrome(origin+'/'+lang+'/',viewport);
      assertLocalizedHero(html,lang);
      console.log('BROWSER_DOM_PASS',lang,viewport.mobile?'mobile-emulated':'desktop');
    }
  }
  for(const route of ['/login','/login?mode=forgot','/login?mode=reset']){
    const html=chrome(origin+route,{width:390,height:844,mobile:true});
    if(html.includes('id="header-language-switcher"')){
      console.log('AUTH_LANGUAGE_SWITCHER_PASS',route);
    }else if(process.env.CAPITAL_I18N_REQUIRE_AUTH_SWITCHER==='1'){
      assert.fail(route+' login language selector absent in post-merge production');
    }else{
      // PR CI sees the previous deployed main. New UI cannot pass until the Owner merges.
      console.log('AUTH_SWITCHER_PENDING_MERGE',route);
    }
  }
  console.log('NATIVE_SAFARI_IOS_AND_INTERACTIVE_BROWSER_ACTIONS_NOT_PROVEN');
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{if(process.argv.includes('--browser'))browserTests();else await httpTests();}
  catch(error){console.error('I18N_READBACK_FAILED',error instanceof Error?error.message:String(error));process.exitCode=1;}
}
