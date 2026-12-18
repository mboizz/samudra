// Uji lapisan dan nilai titik Copernicus Marine (WMTS ditiru), termasuk panel kondisi air.
const {chromium}=require('playwright'); const fs=require('fs');
const src=fs.readFileSync('tests/e2e_cuaca.js','utf8'); eval(src.slice(src.indexOf('function cuaca'),src.indexOf('(async()')).replace('const aq=','globalThis.aq='));
const png=fs.readFileSync('assets/icon-192.png'); const url=process.argv[2];
const pad=n=>String(n).padStart(2,'0'), lt=d=>d.getUTCFullYear()+'-'+pad(d.getUTCMonth()+1)+'-'+pad(d.getUTCDate())+'T'+pad(d.getUTCHours())+':00';
const T={'-0.49402499198913574':30.6,'-9.572997093200684':30.1,'-29.444730758666992':28.2,'-47.37369155883789':26.5,'-92.3260726928711':22.4};
(async()=>{const b=await chromium.launch();
 const ctx=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,geolocation:{latitude:-7.949,longitude:112.63},permissions:['geolocation']});
 const seen={tile:0,info:0,legend:0};
 await ctx.route(/wmts\.marine\.copernicus\.eu/,r=>{const u=new URL(r.request().url()), q=u.searchParams, req=(q.get('request')||q.get('REQUEST')||'').toLowerCase();
   if(req==='gettile'){ seen.tile++; return r.fulfill({status:200,contentType:'image/png',body:png}); }
   if(req==='getlegend'){ seen.legend++; return r.fulfill({status:200,contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="300" height="40"><rect width="300" height="20" fill="teal"/></svg>'}); }
   seen.info++; const L=q.get('layer'); let p={value:null};
   if(L.includes('CHL')) p={value:0.42}; else if(L.includes('analysed_sst')) p={value:303.4}; else if(L.includes('sea_water_velocity')) p={value:0.12,component1Value:0.08,component2Value:0.09}; else if(L.includes('thetao')) p={value:T[q.get('elevation')||'-0.49402499198913574']};
   r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify({type:'FeatureCollection',features:[{properties:p}]})}); });
 await ctx.route(/open-meteo\.com/,r=>{const u=r.request().url();
   if(u.includes('current=wave_height')){ const now=new Date(Date.now()+7*3600e3), t=[], s=[]; for(let k=-2;k<4;k++){ t.push(lt(new Date(now.getTime()+k*3600e3))); s.push(0.3+0.1*k); }
     return r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify({utc_offset_seconds:25200,current:{time:lt(now),wave_height:1.1,wave_direction:200,wave_period:10,swell_wave_height:0.9,swell_wave_direction:210,swell_wave_period:12,ocean_current_velocity:0.6,ocean_current_direction:60,sea_surface_temperature:30.2},hourly:{time:t,sea_level_height_msl:s}})}); }
   if(u.includes('current=temperature_2m')) return r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify({current:{temperature_2m:28,wind_speed_10m:6,wind_direction_10m:120,wind_gusts_10m:9,weather_code:1}})});
   const body=u.includes('air-quality')?JSON.stringify(aq):u.startsWith('https://api.open-meteo.com')&&u.includes('forecast_days=16')?JSON.stringify(cuaca()):u.includes('past_days=92')?fs.readFileSync('tests/fixtures/sea108.json','utf8'):fs.readFileSync(u.includes('marine')?'tests/fixtures/mar.json':'tests/fixtures/wx.json','utf8');
   r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body});});
 await ctx.route(/coastwatch|\/api\/kontur|\/api\/kedalaman|opentopodata|wms\.gebco|openstreetmap|fonts\./,r=>r.abort());
 const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('console',m=>{if(m.type()==='error'&&!/ERR_FAILED|net::|Failed to load resource/.test(m.text()))errs.push(m.text());});
 const csp=[]; p.on('console',m=>{ if(/Content Security Policy/.test(m.text())) csp.push(m.text().slice(0,120)); });
 await p.goto(url+'#uji'); await p.waitForSelector('#ps-chart'); await p.click('#tab-peta');
 await p.waitForFunction(()=>/Kontur/.test(document.querySelector('#peta-kt').textContent),null,{timeout:20000});
 // pilih lapisan
 for(const v of ['chl','cur','t50']){ await p.selectOption('#cm-sel',v); await p.waitForTimeout(700);
   console.log('lapisan',v,'| ubin diminta',seen.tile,'| legenda:',(await p.textContent('#cm-leg')).trim().slice(0,70),'| ubin di peta',await p.$$eval('.leaflet-pane.leaflet-cmems-pane img',e=>e.length)); }
 await p.selectOption('#cm-sel','chl'); await p.waitForTimeout(500);
 await p.$eval('#peta-map',e=>e.scrollIntoView({block:'center'}));
 const pt=await p.evaluate(()=>{const m=window.__pm.map; m.setView([-8.55,112.68],11,{animate:false}); const c=m.latLngToContainerPoint([-8.58,112.67]); const r=m.getContainer().getBoundingClientRect(); return {x:r.x+c.x,y:r.y+c.y};});
 await p.waitForTimeout(600); await p.mouse.click(pt.x,pt.y); await p.waitForFunction(()=>/Copernicus Marine/.test((document.querySelector('#peta-cond')||{}).innerText||''),null,{timeout:15000});
 console.log('PANEL:',(await p.$eval('#peta-cond',e=>e.innerText)).replace(/\s+/g,' '));
 await p.waitForTimeout(800); await p.$eval('#peta-map',e=>e.scrollIntoView({block:'center'})); await p.screenshot({path:'/tmp/cm_map.png'}); await p.$eval('#cm-box',e=>e.scrollIntoView({block:'center'})); await p.screenshot({path:'/tmp/cm_panel.png'});
 await p.reload(); await p.waitForSelector('#ps-chart'); await p.click('#tab-peta'); await p.waitForTimeout(800);
 console.log('pilihan tersimpan:',await p.$eval('#cm-sel',e=>e.value),'| permintaan nilai',seen.info,'| CSP',csp.length?csp:'aman','| ERRORS',errs.length?errs:'none'); await b.close();})();
