// Cache only the fixed application files. Never store user inputs or API calls here.
const root=self.registration.scope;
const prefix='cai-act-'+root+'-';
const cacheName=prefix+'__RELEASE__';
const files=['index.html','app.js','app.webmanifest','192.png','512.png'].map(f=>new URL(f,root).href);
self.addEventListener('install',event=>event.waitUntil(
  caches.open(cacheName).then(cache=>cache.addAll(files))
));
self.addEventListener('activate',event=>event.waitUntil(
  caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(prefix) && k!==cacheName).map(k=>caches.delete(k))))
));
self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET') return;
  const url=event.request.url===root?files[0]:event.request.url;
  if(!files.includes(url)) return;
  event.respondWith(caches.open(cacheName).then(async cache=>(await cache.match(url))??fetch(event.request)));
});
