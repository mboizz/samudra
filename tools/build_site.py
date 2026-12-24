# Jalankan setelah tools/build.py: python3 tools/build_site.py  ->  folder site/ siap deploy Netlify
"""Paket situs Netlify dari samudra.html: + manifest, ikon, service worker, header keamanan (CSP dengan hash skrip)."""
import re, hashlib, base64, json, shutil, os
src=open('samudra.html',encoding='utf-8').read()
reg="if('serviceWorker' in navigator&&location.protocol==='https:'){window.addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));}"
head_add='<link rel="manifest" href="manifest.webmanifest">\n<link rel="icon" href="icon-192.png">\n<link rel="apple-touch-icon" href="icon-192.png">\n<meta name="robots" content="noindex">\n'
html=src.replace('<title>',head_add+'<title>',1).replace('</body>','<script>'+reg+'</script>\n</body>',1)
d='site'; shutil.rmtree(d,ignore_errors=True); os.makedirs(d)
open(d+'/index.html','w',encoding='utf-8').write(html)
for f in ['icon-192.png','icon-512.png','icon-maskable-512.png']: shutil.copy('assets/'+f,d+'/'+f)
os.makedirs(d+'/data'); shutil.copy('data/batimetri-jatim.bin',d+'/data/batimetri-jatim.bin')
json.dump({"name":"Samudra","short_name":"Samudra","description":"Kalender mancing, pasang surut, dan peta dasar laut.","lang":"id","start_url":"./","scope":"./","display":"standalone","background_color":"#EDE2C8","theme_color":"#18412D",
 "icons":[{"src":"icon-192.png","sizes":"192x192","type":"image/png","purpose":"any"},{"src":"icon-512.png","sizes":"512x512","type":"image/png","purpose":"any"},{"src":"icon-maskable-512.png","sizes":"512x512","type":"image/png","purpose":"maskable"}]},open(d+'/manifest.webmanifest','w'),indent=1)
ver=hashlib.sha256(html.encode()+open('data/batimetri-jatim.bin','rb').read()).hexdigest()[:10]
open(d+'/sw.js','w').write("""/* Samudra: halaman dan peta kontur Jawa Timur tersedia tanpa sinyal. Ubin peta yang disimpan lewat "Siapkan untuk melaut" dipakai lebih dulu. Data prakiraan selalu diambil dari jaringan. */
const CACHE='samudra2-%s', SHELL=['./','data/batimetri-jatim.bin','manifest.webmanifest','icon-192.png','icon-512.png','icon-maskable-512.png'];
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
"""%ver)
scripts=re.findall(r'<script>(.*?)</script>',html,re.S)
sha=lambda s:"'sha256-"+base64.b64encode(hashlib.sha256(s.encode('utf-8')).digest()).decode()+"'"
csp=("default-src 'self'; script-src 'self' "+' '.join(sha(s) for s in scripts)+"; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob: https://wms.gebco.net https://tile.openstreetmap.org https://wmts.marine.copernicus.eu; "
     "connect-src 'self' https://api.open-meteo.com https://marine-api.open-meteo.com https://air-quality-api.open-meteo.com https://api.opentopodata.org https://coastwatch.pfeg.noaa.gov https://coastwatch.noaa.gov https://wmts.marine.copernicus.eu https://wms.gebco.net; worker-src 'self'; manifest-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'none'; object-src 'none'")
open(d+'/_headers','w').write("/*\n  Content-Security-Policy: "+csp+"\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n  Permissions-Policy: geolocation=(self), camera=(), microphone=()\n  X-Robots-Tag: noindex\n/sw.js\n  Cache-Control: no-cache\n/manifest.webmanifest\n  Content-Type: application/manifest+json\n/data/*\n  Content-Type: application/octet-stream\n  Cache-Control: public, max-age=2592000\n")
open(d+'/netlify.toml','w').write('[build]\n  publish = "."\n  edge_functions = "netlify/edge-functions"\n')
os.makedirs(d+'/netlify/edge-functions',exist_ok=True)
open(d+'/netlify/edge-functions/kedalaman.js','w').write(open('src/kedalaman.edge.js').read())
open(d+'/netlify/edge-functions/kontur.js','w').write(open('src/kontur.edge.js').read())
for fn in ['cmems','bmkg','zona','cuaca']: open(d+'/netlify/edge-functions/'+fn+'.js','w').write(open('src/'+fn+'.edge.js').read())
print('site',ver,len(html),'skrip inline',len(scripts))
