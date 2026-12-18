// Uji info kondisi air saat titik laut diketuk (data laut & cuaca ditiru).
const {chromium}=require('playwright'); const fs=require('fs');
const src=fs.readFileSync('tests/e2e_cuaca.js','utf8'); eval(src.slice(src.indexOf('function cuaca'),src.indexOf('(async()')).replace('const aq=','globalThis.aq='));
const url=process.argv[2], mode=process.argv[3]||'online';
const pad=n=>String(n).padStart(2,'0'), lt=d=>d.getUTCFullYear()+'-'+pad(d.getUTCMonth()+1)+'-'+pad(d.getUTCDate())+'T'+pad(d.getUTCHours())+':00';
(async()=>{const b=await chromium.launch();
 const ctx=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,geolocation:{latitude:-7.949,longitude:112.63},permissions:['geolocation']}); await ctx.route(/wmts\.marine\.copernicus\.eu|\/api\/(cmems|bmkg|zona)|coastwatch\.noaa\.gov\/erddap\/griddap\/noaacw|jplMURSST/,r=>r.abort());
 const seen=[];
 await ctx.route(/open-meteo\.com/,r=>{const u=r.request().url();
   if(u.includes('current=wave_height')){ seen.push('laut'); if(mode==='offline') return r.abort();
     const now=new Date(Date.now()+7*3600e3), t=[], s=[]; for(let k=-2;k<4;k++){ const d=new Date(now.getTime()+k*3600e3); t.push(lt(d)); s.push(0.30+0.12*k); }
     return r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify({utc_offset_seconds:25200,current:{time:lt(now),wave_height:1.4,wave_direction:200,wave_period:9.2,swell_wave_height:1.1,swell_wave_direction:215,swell_wave_period:11.5,ocean_current_velocity:1.3,ocean_current_direction:250,sea_surface_temperature:28.6,sea_level_height_msl:0.35},hourly:{time:t,sea_level_height_msl:s}})}); }
   if(u.includes('current=temperature_2m')){ seen.push('cuaca'); if(mode==='offline') return r.abort();
     return r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify({current:{time:'x',temperature_2m:27.4,wind_speed_10m:11,wind_direction_10m:135,wind_gusts_10m:18,weather_code:2}})}); }
   const body=u.includes('air-quality')?JSON.stringify(aq):u.startsWith('https://api.open-meteo.com')&&u.includes('forecast_days=16')?JSON.stringify(cuaca()):u.includes('past_days=92')?fs.readFileSync('tests/fixtures/sea108.json','utf8'):fs.readFileSync(u.includes('marine')?'tests/fixtures/mar.json':'tests/fixtures/wx.json','utf8');
   r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body});});
 await ctx.route(/coastwatch|\/api\/|opentopodata|wms\.gebco|openstreetmap|fonts\./,r=>r.abort());
 const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('console',m=>{if(m.type()==='error'&&!/ERR_FAILED|net::|Failed to load resource/.test(m.text()))errs.push(m.text());});
 await p.goto(url+'#uji'); await p.waitForSelector('#ps-chart'); await p.click('#tab-peta');
 await p.waitForFunction(()=>/Kontur/.test(document.querySelector('#peta-kt').textContent),null,{timeout:20000});
 const tap=async(la,lo)=>{ await p.$eval('#peta-map',e=>e.scrollIntoView({block:'center'})); const pt=await p.evaluate(([la,lo])=>{const m=window.__pm.map; m.setView([la+0.02,lo],12,{animate:false}); const c=m.latLngToContainerPoint([la,lo]); const r=m.getContainer().getBoundingClientRect(); return {x:r.x+c.x,y:r.y+c.y};},[la,lo]); await p.waitForTimeout(700); await p.mouse.click(pt.x,pt.y); await p.waitForTimeout(800); return (await p.textContent('.leaflet-popup-content')).replace(/\s+/g,' ').trim()+'  || PANEL: '+((await p.$eval('#peta-cond',e=>e.hidden?'(tersembunyi)':e.innerText)).replace(/\s+/g,' ')); };
 console.log(mode,'| laut:',await tap(-8.52,112.68));
 await p.screenshot({path:'/tmp/kondisi_'+mode+'.png'}); await p.$eval('#peta-cond',e=>e.scrollIntoView({block:'center'})); await p.screenshot({path:'/tmp/kondisi_panel_'+mode+'.png'});
 await p.evaluate(()=>{window.__pm.map.closePopup();});
 console.log(mode,'| darat:',await tap(-8.25,112.68));
 console.log('  permintaan:',seen.join(','),'| ERRORS',errs.length?errs:'none'); await b.close();})();
