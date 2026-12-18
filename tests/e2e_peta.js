const {chromium}=require('playwright'); const path=require('path'); const fs=require('fs');
const src=fs.readFileSync('tests/e2e_cuaca.js','utf8'); eval(src.slice(src.indexOf('function cuaca'),src.indexOf('(async()')).replace('const aq=','globalThis.aq='));
const png=fs.readFileSync('assets/icon-192.png');
(async()=>{const b=await chromium.launch();
for(const [w,h] of [[390,844],[1280,900]]){
 const ctx=await b.newContext({viewport:{width:w,height:h},geolocation:{latitude:-7.949,longitude:112.63},permissions:['geolocation']}); await ctx.route(/wmts\.marine\.copernicus\.eu|\/api\/(cmems|bmkg|zona)|coastwatch\.noaa\.gov\/erddap\/griddap\/noaacw|jplMURSST/,r=>r.abort());
 let wmsReq=[], depReq=[];
 await ctx.route(/open-meteo\.com/,r=>{const u=r.request().url(); const body=u.includes('air-quality')?JSON.stringify(aq):u.startsWith('https://api.open-meteo.com')&&u.includes('forecast_days=16')?JSON.stringify(cuaca()):u.includes('past_days=92')?fs.readFileSync('tests/fixtures/sea108.json','utf8'):fs.readFileSync(u.includes('marine')?'tests/fixtures/mar.json':'tests/fixtures/wx.json','utf8'); r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body});});
 await ctx.route(/wms\.gebco\.net|www\.gebco\.net/,r=>{wmsReq.push(new URL(r.request().url()).searchParams.get('layers')||'legend'); r.fulfill({status:200,contentType:'image/png',body:png});});
 await ctx.route(/opentopodata|\/api\/kedalaman/,r=>{depReq.push(r.request().url().split('?')[0]); r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify({results:[{elevation:-168}],status:'OK'})});});
 await ctx.route(/fonts\.|openstreetmap|coastwatch|\/api\/kontur/,r=>r.abort());
 const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('console',m=>{if(m.type()==='error'&&!/ERR_FAILED/.test(m.text()))errs.push(m.text());});
 await p.goto(process.argv[2]); await p.waitForSelector('#ps-chart');
 console.log(w,'tab:',await p.$$eval('[role=tab]',t=>t.map(x=>x.textContent+'('+Math.round(x.getBoundingClientRect().width)+(x.scrollWidth>x.clientWidth?' TERPOTONG':'')+')').join(' ')));
 await p.click('#tab-peta'); await p.waitForSelector('.leaflet-tile-loaded',{timeout:15000}); await p.waitForTimeout(600);
 console.log('  ubin dimuat',await p.$$eval('.leaflet-tile-loaded',t=>t.length),'| layer WMS diminta',[...new Set(wmsReq)].join(','),'| label titik',await p.textContent('.spot-tip'),'| judul',await p.textContent('#peta-loc'));
 console.log('  ukuran peta',await p.$eval('#peta-map',e=>Math.round(e.getBoundingClientRect().width)+'x'+Math.round(e.getBoundingClientRect().height)),'| atribusi',(await p.textContent('.leaflet-control-attribution')).trim());
 if(w===390) await p.screenshot({path:'peta_390.png'});
 const box=await p.$eval('#peta-map',e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height};});
 await p.mouse.click(box.x+box.w*0.5,box.y+box.h*0.8); await p.waitForSelector('.leaflet-popup-content'); await p.waitForTimeout(400);
 console.log('  ketuk laut:',(await p.textContent('.leaflet-popup-content')).replace(/\s+/g,' '),'| sumber kedalaman',depReq.join(','));
 // pilih titik lain dari peta
 await p.evaluate(()=>{}); 
 await p.click('[data-act="peta-pusat"]');
 const ok=await p.evaluate(()=>{ return !!document.querySelector('.leaflet-interactive'); });
 // buka popup Prigi via zoom out lalu klik marker terdekat: cari path marker Prigi lewat koordinat layar
 await p.evaluate(()=>{ window.scrollTo(0,0); });
 const prigi=await p.evaluate(()=>{ const m=[...document.querySelectorAll('path.leaflet-interactive')]; return m.length; });
 console.log('  jumlah penanda titik',prigi);
 await p.click('#tab-seting'); await p.selectOption('#spot-sel',{label:'Pantai Prigi (PPN Prigi)'}); await p.click('#tab-peta'); await p.waitForTimeout(500);
 console.log('  setelah pilih Prigi di Pengaturan: label',await p.textContent('.spot-tip'),'| judul',await p.textContent('#peta-loc'));
 // pilih dari popup peta: buka popup titik Sendang Biru dan tekan tombol
 const xy=await p.evaluate(()=>{ return null; });
 await p.click('.leaflet-control-zoom-out'); await p.waitForTimeout(400); await p.click('.leaflet-control-zoom-out'); await p.waitForTimeout(400);
 let picked=await p.evaluate(async()=>{ const ps=[...document.querySelectorAll('path.leaflet-interactive')];
   for(const el of ps){ el.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,view:window})); await new Promise(r=>setTimeout(r,30));
     const c=document.querySelector('.leaflet-popup-content'); if(c&&c.textContent.includes('Sendang Biru')){ const b=c.querySelector('.pop-btn'); if(b){ b.click(); return true; } } }
   return false; });
 await p.waitForTimeout(600);
 console.log('  pilih dari peta (Sendang Biru):',picked,'| label',await p.textContent('.spot-tip'));
 await p.click('#tab-seting'); console.log('  Pengaturan sekarang:',await p.textContent('.spot-name'));
 await p.click('#tab-pasut'); await p.waitForSelector('#ps-chart'); console.log('  Pasang surut sekarang:',(await p.textContent('.tide-loc')).replace('📍','').trim());
 console.log('  lebar halaman',await p.evaluate(()=>document.documentElement.scrollWidth),'| ERRORS',errs.length?errs:'none'); await ctx.close();}
await b.close();})();
