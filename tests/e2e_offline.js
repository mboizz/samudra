// Uji peta kontur offline Jawa Timur: semua sumber kontur/peta jaringan diputus.
const {chromium}=require('playwright'); const fs=require('fs');
const src=fs.readFileSync('tests/e2e_cuaca.js','utf8'); eval(src.slice(src.indexOf('function cuaca'),src.indexOf('(async()')).replace('const aq=','globalThis.aq='));
const url=process.argv[2];
(async()=>{const b=await chromium.launch();
for(const [w,h] of [[390,844],[1280,900]]){
 const ctx=await b.newContext({viewport:{width:w,height:h},geolocation:{latitude:-7.949,longitude:112.63},permissions:['geolocation']}); await ctx.route(/wmts\.marine\.copernicus\.eu|\/api\/(cmems|bmkg|zona)|coastwatch\.noaa\.gov\/erddap\/griddap\/noaacw|jplMURSST/,r=>r.abort());
 const net=[];
 await ctx.route(/open-meteo\.com/,r=>{const u=r.request().url(); const body=u.includes('air-quality')?JSON.stringify(aq):u.startsWith('https://api.open-meteo.com')&&u.includes('forecast_days=16')?JSON.stringify(cuaca()):u.includes('past_days=92')?fs.readFileSync('tests/fixtures/sea108.json','utf8'):fs.readFileSync(u.includes('marine')?'tests/fixtures/mar.json':'tests/fixtures/wx.json','utf8'); r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body});});
 await ctx.route(/coastwatch|\/api\/|opentopodata|wms\.gebco|openstreetmap|fonts\./,r=>{net.push(new URL(r.request().url()).host+new URL(r.request().url()).pathname.slice(0,20)); r.abort();});
 const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('console',m=>{if(m.type()==='error'&&!/ERR_FAILED|net::|Failed to load resource/.test(m.text()))errs.push(m.text());});
 await p.goto(url+'#uji'); await p.waitForSelector('#ps-chart'); await p.click('#tab-peta');
 await p.waitForFunction(()=>/Kontur offline Jawa Timur/.test(document.querySelector('#peta-kt').textContent),null,{timeout:20000});
 await p.waitForTimeout(400);
 const info=await p.evaluate(()=>({paths:document.querySelectorAll('.leaflet-overlay-pane path').length,labels:document.querySelectorAll('.kt-lab').length,status:document.querySelector('#peta-kt').textContent}));
 console.log(w,'| garis',info.paths,'| label',info.labels,'|',info.status);
 if(w===390) await p.screenshot({path:'/tmp/offline_390.png'});
 const pt=await p.evaluate(()=>{const m=window.__pm.map; m.setView([-8.47,112.68],12,{animate:false}); const c=m.latLngToContainerPoint([-8.497916666666667,112.66041666666666]); const r=m.getContainer().getBoundingClientRect(); return {x:r.x+c.x,y:r.y+c.y};});
 await p.waitForTimeout(700); await p.mouse.click(pt.x,pt.y); await p.waitForSelector('.leaflet-popup-content');
 console.log('  ketuk (-8.4979,112.6604):',(await p.textContent('.leaflet-popup-content')).replace(/\s+/g,' ').trim());
 await p.evaluate(()=>{window.__pm.map.closePopup();});
 // wilayah lain di Jawa Timur: Selat Bali dan utara Madura
 for(const [nm,la,lo] of [['Selat Bali',-8.3,114.5],['Laut Jawa (Bawean)',-5.9,112.6],['Selatan Pacitan',-8.6,111.1]]){
   await p.evaluate(([la,lo])=>{window.__pm.map.setView([la,lo],10,{animate:false});},[la,lo]); await p.waitForTimeout(900);
   console.log('  ',nm.padEnd(20),(await p.textContent('#peta-kt')).slice(0,95));
 }
 // di luar cakupan (Teluk Jakarta) -> butuh jaringan, harus memberi pesan
 await p.evaluate(()=>{window.__pm.map.setView([-5.9,106.8],10,{animate:false});}); await p.waitForTimeout(2500);
 console.log('   Teluk Jakarta       ',await p.textContent('#peta-kt'));
 console.log('  permintaan jaringan diputus:',[...new Set(net)].join(' ')||'-');
 console.log('  lebar',await p.evaluate(()=>document.documentElement.scrollWidth),'| ERRORS',errs.length?errs:'none'); await ctx.close();}
await b.close();})();
