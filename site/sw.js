/* Samudra: halaman dan peta kontur Jawa Timur tersedia tanpa sinyal. Ubin peta yang disimpan lewat "Siapkan untuk melaut" dipakai lebih dulu. Data prakiraan selalu diambil dari jaringan. */
const CACHE='samudra2-e87638a9cc', SHELL=['./','data/batimetri-jatim.bin','manifest.webmanifest','icon-192.png','icon-512.png','icon-maskable-512.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting()));});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE&&k!=='samudra-ubin').map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
const UBIN=['wms.gebco.net','wmts.marine.copernicus.eu'];
self.addEventListener('fetch',e=>{
  const r=e.request,u=new URL(r.url);
  if(r.method==='GET'&&UBIN.includes(u.hostname)){ e.respondWith(caches.open('samudra-ubin').then(c=>c.match(r.url)).then(hit=>hit||fetch(r))); return; }
  if(r.method!=='GET'||u.origin!==self.location.origin) return;
  if(r.mode==='navigate'){ e.respondWith(fetch(r).then(res=>{ if(res.ok){const cp=res.clone(); caches.open(CACHE).then(c=>c.put('./',cp));} return res; }).catch(()=>caches.match('./'))); return; }
  e.respondWith(caches.match(r).then(hit=>hit||fetch(r)));
});
