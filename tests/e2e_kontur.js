const {chromium}=require('playwright'); const fs=require('fs');
const src=fs.readFileSync('tests/e2e_cuaca.js','utf8'); eval(src.slice(src.indexOf('function cuaca'),src.indexOf('(async()')).replace('const aq=','globalThis.aq='));
const png=fs.readFileSync('assets/icon-192.png');
const ASC=fs.readFileSync('tests/fixtures/etopo_sb.asc','utf8'), JSN=fs.readFileSync('tests/fixtures/etopo_sb.json','utf8');
const url=process.argv[2], mode=process.argv[3]||'normal';
(async()=>{const b=await chromium.launch();
for(const [w,h] of [[390,844],[1280,900]]){
 const ctx=await b.newContext({viewport:{width:w,height:h},geolocation:{latitude:-7.949,longitude:112.63},permissions:['geolocation']}); await ctx.route(/wmts\.marine\.copernicus\.eu|\/api\/(cmems|bmkg|zona)|coastwatch\.noaa\.gov\/erddap\/griddap\/noaacw|jplMURSST/,r=>r.abort());
 const req=[], depReq=[];
 await ctx.route(/open-meteo\.com/,r=>{const u=r.request().url(); const body=u.includes('air-quality')?JSON.stringify(aq):u.startsWith('https://api.open-meteo.com')&&u.includes('forecast_days=16')?JSON.stringify(cuaca()):u.includes('past_days=92')?fs.readFileSync('tests/fixtures/sea108.json','utf8'):fs.readFileSync(u.includes('marine')?'tests/fixtures/mar.json':'tests/fixtures/wx.json','utf8'); r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body});});
 await ctx.route(/wms\.gebco\.net/,r=>r.fulfill({status:200,contentType:'image/png',body:png}));
 await ctx.route(/opentopodata|\/api\/kedalaman/,r=>{depReq.push(1); r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify({results:[{elevation:-999}]})});});
 await ctx.route(/\/api\/kontur/,r=>{req.push('proxy'); r.fulfill({status:200,contentType:'text/plain',body:ASC});});
 await ctx.route(/coastwatch\.pfeg\.noaa\.gov/,r=>{const u=r.request().url();
   if(u.includes('.asc?')){ req.push('asc'); return mode==='nocors'?r.abort():r.fulfill({status:200,contentType:'text/plain',headers:{'access-control-allow-origin':'*'},body:ASC}); }
   const cb=new URL(u).searchParams.get('.jsonp'); req.push('jsonp'); r.fulfill({status:200,contentType:'application/javascript',body:cb+'('+JSN+');'}); });
 await ctx.route(/fonts\.|openstreetmap/,r=>r.abort());
 const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('console',m=>{if(m.type()==='error'&&!/ERR_FAILED|net::/.test(m.text()))errs.push(m.text());});
 await p.goto(url+'#uji'); await p.waitForSelector('#ps-chart');
 await p.click('#tab-peta'); await p.waitForFunction(()=>/Kontur ETOPO/.test(document.querySelector('#peta-kt').textContent),null,{timeout:15000});
 await p.waitForTimeout(400);
 const info=await p.evaluate(()=>({paths:document.querySelectorAll('.leaflet-overlay-pane path').length, labels:[...document.querySelectorAll('.kt-lab span')].map(s=>s.textContent), img:!!document.querySelector('img.kt-fill'), status:document.querySelector('#peta-kt').textContent}));
 console.log(w,mode,'| sumber grid',req.join(','),'| garis',info.paths,'| label',info.labels.length,'['+[...new Set(info.labels)].join(' ')+']','| lapisan warna',info.img);
 console.log('  status:',info.status);
 if(w===390&&mode==='normal') await p.screenshot({path:'kontur_390.png'});
 // ketuk titik grid yang diketahui: (-8.497917,112.660417) = -158 m
 const pt=await p.evaluate(()=>{const m=window.__pm.map; m.setView([-8.47,112.68],12,{animate:false}); const c=m.latLngToContainerPoint([-8.497916666666667,112.66041666666666]); const r=m.getContainer().getBoundingClientRect(); return {x:r.x+c.x,y:r.y+c.y};});
 await p.waitForTimeout(700); await p.mouse.click(pt.x,pt.y); await p.waitForSelector('.leaflet-popup-content');
 console.log('  ketuk (-8.4979,112.6604):',(await p.textContent('.leaflet-popup-content')).replace(/\s+/g,' ').trim(),'| permintaan titik ke luar',depReq.length);
 await p.evaluate(()=>{window.__pm.map.closePopup();});
 // profil A->B
 await p.click('#btn-prof');
 await p.$eval('#peta-map',e=>e.scrollIntoView({block:'center'})); const ab=await p.evaluate(()=>{const m=window.__pm.map; m.setView([-8.55,112.66],11,{animate:false}); const r=m.getContainer().getBoundingClientRect(); return [[-8.475,112.66],[-8.62,112.66]].map(q=>{const c=m.latLngToContainerPoint(q); return {x:r.x+c.x,y:r.y+c.y};});});
 await p.waitForTimeout(500);
 await p.mouse.click(ab[0].x,ab[0].y); await p.waitForTimeout(150); await p.mouse.click(ab[1].x,ab[1].y);
 await p.waitForSelector('#prof-cv'); await p.waitForTimeout(300);
 console.log('  profil:',(await p.textContent('.prof-head')).replace(/\s+/g,' '),'|',(await p.textContent('.prof-stats')).replace(/\s+/g,' '),'| tombol',await p.textContent('#btn-prof'),'| popup terbuka?',!!(await p.$('.leaflet-popup')));
 if(w===390&&mode==='normal'){ await p.$eval('#peta-prof',e=>e.scrollIntoView()); await p.screenshot({path:'kontur_prof_390.png'}); }
 await p.click('#btn-prof'); console.log('  hapus profil: panel tersembunyi',await p.$eval('#peta-prof',e=>e.hidden),'| tombol',await p.textContent('#btn-prof'));
 await p.evaluate(()=>{window.__pm.map.setZoom(7,{animate:false});}); await p.waitForTimeout(700);
 console.log('  zoom 7:',await p.textContent('#peta-kt'));
 await p.click('details.legend-d summary'); console.log('  legenda baris',await p.$$eval('.kt-lines li',l=>l.length));
 console.log('  lebar halaman',await p.evaluate(()=>document.documentElement.scrollWidth),'| ERRORS',errs.length?errs:'none'); await ctx.close();}
await b.close();})();
