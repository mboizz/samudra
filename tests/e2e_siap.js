// Uji fitur laut: BMKG, klorofil di skor, kedalaman umpan, cek silang gelombang, penggeser waktu, zona potensi ikan, catatan tangkapan, siap melaut.
const {chromium}=require('playwright'); const fs=require('fs');
const src=fs.readFileSync('tests/e2e_cuaca.js','utf8'); eval(src.slice(src.indexOf('function cuaca'),src.indexOf('(async()')).replace('const aq=','globalThis.aq='));
const png=fs.readFileSync('assets/icon-192.png'); const url=process.argv[2];
const pad=n=>String(n).padStart(2,'0'), lt=d=>d.getUTCFullYear()+'-'+pad(d.getUTCMonth()+1)+'-'+pad(d.getUTCDate())+'T'+pad(d.getUTCHours())+':00';
const T={'-0.49402499198913574':30.6,'-9.572997093200684':30.1,'-29.444730758666992':28.2,'-47.37369155883789':26.5,'-92.3260726928711':22.4};
/* BMKG: geser waktu prakiraan ke hari ini agar uji tidak basi */
const P30=JSON.parse(fs.readFileSync('tests/fixtures/bmkg-P.O.30.json','utf8')), W=JSON.parse(fs.readFileSync('tests/fixtures/bmkg-warn.json','utf8'));
const d0=Date.parse(P30.forecast_day1[0].time.replace(' UTC','').replace(' ','T')+':00Z'), today=Math.floor(Date.now()/864e5)*864e5, sh=today-d0;
const shift=s=>{ const t=new Date(Date.parse(s.replace(' UTC','').replace(' ','T')+':00Z')+sh); return t.toISOString().slice(0,16).replace('T',' ')+' UTC'; };
['forecast_day1','forecast_day2-4'].forEach(k=>P30[k].forEach(e=>e.time=shift(e.time)));
const jt=W.regions['Jawa Timur']; const wl=t=>new Date(Date.parse(t+':00Z')+sh).toISOString().slice(0,16); jt.valid_from=wl(jt.valid_from); jt.valid_until=wl(jt.valid_until);
/* ERDDAP sintetis: front suhu miring (dingin di selatan-barat), klorofil naik ke utara */
function erd(u,v){ const q=decodeURIComponent(u.split('?')[1]); const nums=[...q.matchAll(/\(([-\d.]+)\):(\d+):\(([-\d.]+)\)/g)].map(m=>[+m[1],+m[2],+m[3]]);
  const [la,lo]=nums.slice(-2), res=v==='sst'?0.01:0.0375, rows=[];
  for(let a=la[0];a<=la[2]+1e-9;a+=res*la[1]) for(let o=lo[0];o<=lo[2]+1e-9;o+=res*lo[1]){
    if(v==='sst'){ const land=a>-8.42; rows.push(['2026-12-17T09:00:00Z',+a.toFixed(4),+o.toFixed(4),land?null:+(29+1.6/(1+Math.exp(-((a+8.62)+(o-112.7)*0.5)*40))).toFixed(3)]); }
    else for(const t of ['2026-12-14T12:00:00Z','2026-12-16T12:00:00Z']) rows.push([t,0,+a.toFixed(4),+o.toFixed(4),a>-8.42?null:+(0.1*Math.pow(10,(a+8.9)*2.2)).toFixed(4)]); }
  const cols=v==='sst'?['time','latitude','longitude','analysed_sst']:['time','altitude','latitude','longitude','chlor_a'];
  return JSON.stringify({table:{columnNames:cols,rows}}); }
(async()=>{const b=await chromium.launch();
 const ctx=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,geolocation:{latitude:-7.949,longitude:112.63},permissions:['geolocation']});
 const seen={tile:[],bm:0,zona:0};
 await ctx.route(/wmts\.marine\.copernicus\.eu|\/api\/cmems/,r=>{const u=new URL(r.request().url()), q=u.searchParams, req=(q.get('request')||q.get('REQUEST')||'').toLowerCase();
   if(req==='gettile'){ seen.tile.push(u.href); return r.fulfill({status:200,contentType:'image/png',body:png}); }
   if(req==='getlegend') return r.fulfill({status:200,contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="300" height="40"><rect width="300" height="20" fill="teal"/></svg>'});
   const L=q.get('layer'); let p={value:null};
   if(L.includes('CHL')) p={value:0.42}; else if(L.includes('analysed_sst')) p={value:303.4}; else if(L.includes('sea_water_velocity')) p={value:0.12,component1Value:0.08,component2Value:0.09};
   else if(L.includes('VHM0')) p={value:1.2}; else if(L.includes('mlotst')) p={value:18}; else if(L.includes('thetao')) p={value:T[q.get('elevation')||'-0.49402499198913574']};
   r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify({type:'FeatureCollection',features:[{properties:p}]})}); });
 await ctx.route(/\/api\/bmkg/,r=>{ seen.bm++; const q=new URL(r.request().url()).searchParams; const f=q.get('f'), c=q.get('c');
   if(f==='warn') return r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(W)});
   const o=JSON.parse(JSON.stringify(P30)); o.code=c; if(c==='M.12'){ o.name={id:'Samudra Hindia selatan Jawa Timur'}; o.forecast_day1.forEach(e=>e.wave_height=+(e.wave_height+1).toFixed(1)); }
   r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(o)}); });
 await ctx.route(/\/api\/zona|jplMURSST41|noaacwN20VIIRSchlaDaily/,r=>{ seen.zona++; const u=r.request().url(); const v=/v=chl|chlor_a/.test(u)?'chl':'sst';
   if(u.includes('/api/zona')){ const q=new URL(u).searchParams, k=+q.get('k'); const fake='x?'+encodeURIComponent('[(0)][('+q.get('s')+'):'+k+':('+q.get('n')+')][('+q.get('w')+'):'+k+':('+q.get('e')+')]'); return r.fulfill({status:200,contentType:'application/json',body:erd(fake,v)}); }
   r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:erd(u,v)}); });
 await ctx.route(/open-meteo\.com/,r=>{const u=r.request().url();
   if(u.includes('current=ocean_current_velocity')&&u.includes(',')){ const n=new URL(u).searchParams.get('latitude').split(',').length; return r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(Array.from({length:n},(_,i)=>({current:{ocean_current_velocity:0.4+(i%6)*0.3}})))}); }
   if(u.includes('current=wave_height')){ const now=new Date(Date.now()+7*3600e3), t=[], s=[]; for(let k=-2;k<4;k++){ t.push(lt(new Date(now.getTime()+k*3600e3))); s.push(0.3+0.1*k); }
     return r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify({utc_offset_seconds:25200,current:{time:lt(now),wave_height:1.1,wave_direction:200,wave_period:10,swell_wave_height:0.9,swell_wave_direction:210,swell_wave_period:12,ocean_current_velocity:0.6,ocean_current_direction:60,sea_surface_temperature:30.2},hourly:{time:t,sea_level_height_msl:s}})}); }
   if(u.includes('current=temperature_2m')&&!u.includes('forecast_days=16')) return r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify({current:{temperature_2m:28,wind_speed_10m:6,wind_direction_10m:120,wind_gusts_10m:9,weather_code:1}})});
   const body=u.includes('air-quality')?JSON.stringify(aq):u.startsWith('https://api.open-meteo.com')&&u.includes('forecast_days=16')?JSON.stringify(cuaca()):u.includes('past_days=92')?fs.readFileSync('tests/fixtures/sea108.json','utf8'):fs.readFileSync(u.includes('marine')?'tests/fixtures/mar.json':'tests/fixtures/wx.json','utf8');
   r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body});});
 await ctx.route(/wms\.gebco\.net/,r=>r.fulfill({status:200,contentType:'image/png',body:png}));
 await ctx.route(/coastwatch\.pfeg\.noaa\.gov\/erddap\/griddap\/ETOPO|\/api\/kontur|\/api\/kedalaman|opentopodata|openstreetmap|fonts\./,r=>r.abort());

 const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
 await p.goto(url+'#uji'); await p.waitForSelector('#ps-chart');
 await p.evaluate(()=>navigator.serviceWorker.register('sw.js')); await p.evaluate(()=>navigator.serviceWorker.ready);
 await p.reload(); await p.waitForSelector('#ps-chart'); await p.waitForFunction(()=>!!navigator.serviceWorker.controller,null,{timeout:15000});
 await p.click('#tab-peta'); await p.waitForTimeout(1500);
 await p.click('#tab-seting'); await p.click('#seting [data-act=siap]');
 await p.waitForFunction(()=>/4\/4|Gagal/.test(document.querySelector('#seting .siap-st').innerText),null,{timeout:120000});
 console.log('SIAP:',(await p.textContent('#seting .siap-st')).replace(/\s+/g,' ').slice(-260));
 const K=await p.evaluate(async()=>{ const c=await caches.open('samudra-ubin'); const k=await c.keys(); return {n:k.length,cm:k.filter(r=>r.url.includes('wmts.marine')).length,gebco:k.filter(r=>r.url.includes('gebco')).length,one:(k.find(r=>r.url.includes('CHL'))||{}).url}; });
 console.log('CACHE ubin',K.n,'| copernicus',K.cm,'| gebco',K.gebco);
 await ctx.setOffline(true);
 const off=await p.evaluate(async u=>{ try{ const r=await fetch(u,{mode:'no-cors'}); return (r.type==='basic'?'dari cache':'dari jaringan')+' ('+r.type+')'; }catch(e){ return 'gagal '+e.message; } },K.one);
 const miss=await p.evaluate(async u=>{ try{ const r=await fetch(u.replace(/tilecol=\d+/,'tilecol=1'),{mode:'no-cors'}); return (r.type==='basic'?'dari cache':'bukan dari cache')+' ('+r.type+')'; }catch(e){ return 'gagal'; } },K.one);
 console.log('OFFLINE ubin tersimpan:',off,'| ubin lain:',miss);
 await p.reload(); await p.waitForSelector('#ps-chart',{timeout:15000}); await p.click('#tab-ikan'); await p.waitForSelector('#data table',{timeout:15000});
 await p.waitForSelector('#data .umpan',{timeout:15000}); await p.click('#tab-cuaca'); await p.waitForSelector('#cuaca-bm .bm',{timeout:15000});
 console.log('OFFLINE Aktivitas umpan',await p.$$eval('#data .umpan',e=>e.length),'| kartu BMKG di Cuaca:',(await p.innerText('#cuaca-bm')).replace(/\s+/g,' ').slice(0,90));
 console.log('ERRORS',errs.length?errs:'none'); await b.close();})();
