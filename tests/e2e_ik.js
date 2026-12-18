const {chromium}=require('playwright'); const fs=require('fs');
const src=fs.readFileSync('tests/e2e_cuaca.js','utf8'); eval(src.slice(src.indexOf('function cuaca'),src.indexOf('(async()')).replace('const aq=','globalThis.aq='));
(async()=>{const b=await chromium.launch();
for(const [w,h] of [[390,844],[1280,900]]){
 const ctx=await b.newContext({viewport:{width:w,height:h},geolocation:{latitude:-7.949,longitude:112.63},permissions:['geolocation']}); await ctx.route(/wmts\.marine\.copernicus\.eu|\/api\/(cmems|bmkg|zona)|coastwatch\.noaa\.gov\/erddap\/griddap\/noaacw|jplMURSST/,r=>r.abort());
 await ctx.route(/open-meteo\.com/,r=>{const u=r.request().url(); const body=u.includes('air-quality')?JSON.stringify(aq):u.startsWith('https://api.open-meteo.com')&&u.includes('forecast_days=16')?JSON.stringify(cuaca()):u.includes('past_days=92')?fs.readFileSync('tests/fixtures/sea108.json','utf8'):fs.readFileSync(u.includes('marine')?'tests/fixtures/mar.json':'tests/fixtures/wx.json','utf8'); r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body});});
 await ctx.route(/fonts\.|coastwatch|wms\.gebco|\/api\//,r=>r.abort());
 const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('console',m=>{if(m.type()==='error'&&!/ERR_FAILED|net::/.test(m.text()))errs.push(m.text());});
 await p.goto(process.argv[2]); await p.waitForSelector('#ps-chart'); await p.click('#tab-ikan'); await p.waitForSelector('#ch-laju'); await p.waitForTimeout(600);
 console.log(w,'catatan kotak:',await p.$$eval('.ch-k',e=>e.length),'| legenda:',await p.textContent('.ch-leg'));
 const sh=async(id,f)=>{ const el=await p.$('#ch-'+id); const box=await el.evaluate(e=>e.closest('.ch').getBoundingClientRect().toJSON()); await el.evaluate(e=>e.closest('.ch').scrollIntoView({block:'center'})); await p.waitForTimeout(200); await (await el.evaluateHandle(e=>e.closest('.ch'))).asElement().screenshot({path:f}); };
 if(w===390){ await sh('laju','ik_laju_hari.png'); await sh('hujan','ik_hujan_hari.png'); }
 // tooltip footer
 const cv=await p.$('#ch-laju'); const bb=await cv.boundingBox(); await p.mouse.move(bb.x+bb.width*0.3,bb.y+bb.height*0.6); await p.waitForTimeout(200);
 await p.click('#data tr.day-row:nth-child(3)'); await p.waitForSelector('#ch-laju'); await p.waitForTimeout(600);
 if(w===390){ await sh('laju','ik_laju_jam.png'); await sh('waktu','ik_waktu_jam.png'); await sh('sst','ik_sst_jam.png'); }
 console.log('  lebar',await p.evaluate(()=>document.documentElement.scrollWidth),'| ERRORS',errs.length?errs:'none'); await ctx.close();}
await b.close();})();
