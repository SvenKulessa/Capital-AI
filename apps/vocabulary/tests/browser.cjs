const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const {once}=require('node:events');
(async()=>{
  const {createApp}=await import('../../../server/index.mjs');
  const app=createApp(undefined,{env:{VOCABULARY_COMPANION:'true'}});
  app.listen(0,'127.0.0.1');
  await once(app,'listening');
  const url='http://127.0.0.1:'+app.address().port+'/vocabulary/bubble';
  const build=path.resolve(__dirname,'../build');
  const ext=build+'/chrome';
  const browser=await chromium.launchPersistentContext('',{
    executablePath:process.env.CHROMIUM || undefined, headless:true,
    args:['--disable-extensions-except='+ext,'--load-extension='+ext]
  });
  try {
    const page=await browser.newPage();
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(4500);
    for(const width of [320,390,1440]){
      await page.setViewportSize({width,height:820});
      const response=await page.goto(url);
      assert.equal(response.headers()['x-frame-options'],'DENY');
      await page.getByText('Antwort zeigen').click();
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      await page.screenshot({path:build+'/trainer-'+width+'.png'});
      await page.getByText('Gewusst',{exact:true}).click();
      await page.getByText('2 fällig',{exact:false}).waitFor();
      await page.reload();
      await page.getByText('2 fällig',{exact:false}).waitFor();
      await page.getByText('Eigene Karte anlegen').click();
      await page.getByPlaceholder('Begriff',{exact:true}).fill('<img src=x>');
      await page.getByPlaceholder('Erklärung',{exact:true}).fill('Test');
      await page.getByText('In Fach 1 speichern',{exact:true}).click();
      await page.getByText('Gespeichert · <img src=x>').waitFor();
      await page.evaluate(()=>localStorage.clear());
    }
    await page.setViewportSize({width:390,height:820});
    const cover=await browser.newPage();
    await cover.setViewportSize({width:1280,height:720});
    await cover.goto(require('node:url').pathToFileURL(path.resolve(__dirname,'../launch/cover.html')).href);
    assert.ok(await cover.evaluate(()=>Array.from(document.images).every(image=>image.naturalWidth>0)));
    await cover.screenshot({path:build+'/cover.png'});
    await cover.close();
    const embed=await page.goto(url+'/embed');
    assert.match(embed.headers()['content-security-policy'],/frame-ancestors https:\/\/notion\.so/);
    await page.getByText('Antwort zeigen').click();
    assert.equal(await page.locator('input').count(),0);
    assert.deepEqual(errors,[]);
    if(process.env.WEB_FIXTURE==='1'){
      await page.route('http://localhost:9001/*',route=>{
        const file=new URL(route.request().url()).pathname.slice(1);
        return route.fulfill({path:path.join(ext,file),contentType:file.endsWith('html')?'text/html':'text/javascript'});
      });
      await page.addInitScript(()=>{
        const data={};
        const storage={get:async k=>({[k]:data[k]}), set:async o=>Object.assign(data,o)};
        window.browser={storage:{local:storage,session:storage}};
      });
      await page.goto('http://localhost:9001/popup.html');
      await page.addScriptTag({path:ext+'/bubble.js'});
      assert.equal(await page.locator('#capital-vocabulary-companion').count(),1);
      await page.mouse.click(350,690);
      await page.waitForTimeout(100);
      assert.ok(await page.locator('#capital-vocabulary-companion').evaluate(x=>x.offsetHeight>100));
      await page.addScriptTag({path:ext+'/bubble.js'});
      assert.equal(await page.locator('#capital-vocabulary-companion').count(),0);
    }else{
    const extensions=await browser.newPage();
    await extensions.goto('chrome://extensions/');
    await extensions.waitForTimeout(600);
    const id=await extensions.evaluate(()=>[...document.querySelector('extensions-manager').shadowRoot.querySelector('extensions-item-list').shadowRoot.querySelectorAll('extensions-item')].find(x=>x.data.name.includes('Vocabulary'))?.id);
    assert.ok(id);
    await page.goto('chrome-extension://'+id+'/popup.html');
    }
    await page.getByText('Antwort zeigen').click();
    await page.getByText('Nochmal',{exact:true}).click();
    await page.getByText('2 fällig',{exact:false}).waitFor();
    await page.screenshot({path:build+'/popup.png'});
    assert.deepEqual(errors,[]);
    console.log('PASS · createApp, 320/390/1440, persistence, HTML as text, embed, popup',process.env.WEB_FIXTURE==='1'?'(storage fixture)':'(unpacked extension)');
  }finally{await browser.close();app.close();}
})().catch(err=>{console.error(err);process.exit(1);});
