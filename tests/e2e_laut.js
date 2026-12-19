// Uji fitur laut: BMKG, klorofil di skor, kedalaman umpan, cek silang gelombang, penggeser waktu, zona potensi ikan, catatan tangkapan, siap melaut.
const {chromium}=require('playwright'); const fs=require('fs');
const src=fs.readFileSync('tests/e2e_cuaca.js','utf8'); eval(src.slice(src.indexOf('function cuaca'),src.indexOf('(async()')).replace('const aq=','globalThis.aq='));
const png=fs.readFileSync('assets/icon-192.png'); const url=process.argv[2];
const pad=n=>String(n).padStart(2,'0'), lt=d=>d.getUTCFullYear()+'-'+pad(d.getUTCMonth()+1)+'-'+pad(d.getUTCDate())+'T'+pad(d.getUTCHours())+':00';
const T={'-0.49402499198913574':30.6,'-9.572997093200684':30.1,'-29.444730758666992':28.2,'-47.37369155883789':26.5,'-92.3260726928711':22.4};
/* BMKG: geser waktu prakiraan ke hari ini agar uji tidak basi */
const P30=JSON.parse(fs.readFileSync('tests/fixtures/bmkg-P.O.30.json','utf8')), W=JSON.parse(fs.readFileSync('tests/fixtures/bmkg-warn.json','utf8'));
const d0=Date.parse(P30.forecast_day1[0].time.replace(' UTC','').replace(' ','T')+':00Z'), today=process.env.PRA?Math.ceil(Date.now()/36e5)*36e5+36e5-1:Math.floor(Date.now()/864e5)*864e5, sh=today-d0;
const shift=s=>{ const t=new Date(Date.parse(s.replace(' UTC','').replace(' ','T')+':00Z')+sh); return t.toISOString().slice(0,16).replace('T',' ')+' UTC'; };
['forecast_day1','forecast_day2-4'].forEach(k=>P30[k].forEach(e=>e.time=shift(e.time)));
const jt=W.regions['Jawa Timur']; const wl=t=>new Date(Date.parse(t+':00Z')+sh).toISOString().slice(0,16); jt.valid_from=wl(jt.valid_from); jt.valid_until=wl(jt.valid_until);
if(process.env.PRA){ jt.valid_from=new Date(Date.parse(P30.forecast_day1[0].time.replace(' UTC','').replace(' ','T')+':00Z')+7*36e5).toISOString().slice(0,16); }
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
 await ctx.route(/coastwatch\.pfeg\.noaa\.gov\/erddap\/griddap\/ETOPO|\/api\/kontur|\/api\/kedalaman|opentopodata|wms\.gebco|openstreetmap|fonts\./,r=>r.abort());
 const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('console',m=>{if(m.type()==='error'&&!/ERR_FAILED|net::|Failed to load resource/.test(m.text()))errs.push(m.text());});
 p.on('dialog',d=>d.accept());
 await p.goto(url+'#uji'); await p.waitForSelector('#ps-chart');
 const site=url.startsWith('http');
 /* 1. Aktivitas */
 await p.click('#tab-ikan'); await p.waitForSelector('#data table');
 await p.waitForFunction(()=>/Saran kedalaman umpan/.test(document.querySelector('#data').innerText),null,{timeout:20000});
 const A=await p.evaluate(()=>{ const d=document.querySelector('#data'); return {bm:(d.querySelector('.bm')||{}).innerText, kol:[...d.querySelectorAll('thead th')].map(t=>t.textContent).includes('Klorofil'), chip:d.querySelectorAll('.fx[title^="Klorofil"]').length, umpan:(d.querySelector('.umpan')||{}).innerText, cm:(d.querySelector('.card h2')||{}).textContent, bmSafe:[...d.querySelectorAll('td .tag')].some(t=>t.textContent==='Bahaya')}; });
 console.log('AKTIVITAS kartu BMKG ada?',!!A.bm,'(harus false)'); console.log('  kolom klorofil',A.kol,'| chip',A.chip,'| bahaya dari BMKG',A.bmSafe); console.log('  umpan:',(A.umpan||'').replace(/\s+/g,' '));
 await p.screenshot({path:'/tmp/laut_akt.png',fullPage:false});
 await p.click('[data-open]'); await p.waitForSelector('#data .kd-row');
 const H=await p.evaluate(()=>({why:[...document.querySelectorAll('#data tbody tr.has-kd td:last-child')].map(t=>t.innerText).find(t=>/BMKG/.test(t))||'', kd:(document.querySelector('#data .kd')||{}).innerText}));
 console.log('  per jam keamanan:',H.why.replace(/\s+/g,' '),'| kondisi:',(H.kd||'').replace(/\s+/g,' '));
 /* 2. Catatan tangkapan */
 for(let i=0;i<5;i++){ await p.click('[data-act=tk-baru]'); await p.fill('#tk-form [name=ikan]',i%2?'Tongkol':'Tenggiri'); await p.fill('#tk-form [name=jml]',String(i+1)); await p.fill('#tk-form [name=dalam]','25');
   const v=await p.$eval('#tk-form [name=t]',e=>e.value); await p.$eval('#tk-form [name=t]',(e,k)=>{ const d=new Date(Date.parse(e.value+':00Z')+k*3600e3); e.value=d.toISOString().slice(0,16); },i); await p.click('#tk-form button[type=submit]'); }
 const TK=await p.evaluate(()=>({n:document.querySelectorAll('.tk-list li').length,pola:(document.querySelector('.tk-pola')||{}).innerText,store:JSON.parse(localStorage.getItem('samudra2:tangkapan')||'[]').filter(x=>x.snap).length,dia:document.body.innerText.includes('♦')}));
 console.log('TANGKAPAN daftar',TK.n,'| berdata',TK.store,'| tanda ♦',TK.dia,'| pola:',(TK.pola||'').replace(/\s+/g,' ').slice(0,300));
 await p.$eval('#tk',e=>e.scrollIntoView()); await p.screenshot({path:'/tmp/laut_tk.png'});
 await p.click('.tk-del'); console.log('  setelah hapus',await p.$$eval('.tk-list li',e=>e.length));
 /* 3. Cuaca */
 await p.click('#tab-cuaca'); await p.waitForSelector('#cuaca-bm .bm'); if(site) await p.waitForFunction(()=>/Peringatan gelombang/.test(document.querySelector('#cuaca-bm').innerText),null,{timeout:20000});
 console.log('CUACA kartu BMKG:',(await p.innerText('#cuaca-bm')).replace(/\s+/g,' ').slice(0,700)); await p.$eval('#cuaca-bm',e=>e.scrollIntoView()); await p.screenshot({path:'/tmp/laut_cuaca'+(process.env.PRA?'_pra':'')+'.png'});
 /* 4. Peta: waktu, gelombang, zona */
 await p.click('#tab-peta'); await p.waitForFunction(()=>/Kontur/.test(document.querySelector('#peta-kt').textContent),null,{timeout:20000});
 console.log('PETA kartu BMKG ada?',!!(await p.$('#peta .bm')),'(harus false) | Aktivitas', !!(await p.$('#data .bm')));
 await p.selectOption('#cm-sel','cur'); await p.waitForTimeout(500); console.log('PETA penggeser tampil (arus):',await p.$eval('#cm-time',e=>!e.hidden));
 seen.tile=[]; await p.$eval('#cm-day',e=>{ e.value='3'; e.dispatchEvent(new Event('input',{bubbles:true})); }); await p.waitForTimeout(800);
 console.log('  label',await p.textContent('#cm-day-o'),'| ubin bertanggal',seen.tile.length&&decodeURIComponent(seen.tile[0]).match(/time=([^&]+)/)?.[1]);
 await p.selectOption('#cm-sel','chl'); await p.waitForTimeout(300); console.log('  penggeser tersembunyi (klorofil):',await p.$eval('#cm-time',e=>e.hidden));
 await p.selectOption('#cm-sel','wav'); await p.waitForTimeout(500); console.log('  gelombang: ubin',seen.tile.some(u=>u.includes('VHM0')),'legenda',(await p.textContent('#cm-leg')).slice(0,50));
 await p.selectOption('#cm-sel','zpi');
 await p.waitForFunction(()=>document.querySelector('.zona-fill')||/tidak bisa|Tidak ada zona/.test((document.querySelector('#zona-st')||{}).textContent||''),null,{timeout:25000});
 const Z=await p.evaluate(()=>({img:!!document.querySelector('.zona-fill'),marks:document.querySelectorAll('.zpi-pt').length,st:(document.querySelector('#zona-st')||{}).textContent}));
 console.log('ZONA overlay',Z.img,'| tanda',Z.marks,'| status:',Z.st);
 await p.$eval('#peta-map',e=>e.scrollIntoView({block:'center'})); await p.waitForTimeout(400); await p.screenshot({path:'/tmp/laut_zona.png'});
 if(Z.marks){ await p.$eval('.zpi-pt',e=>e.click()); await p.waitForSelector('.zpi-pop'); console.log('  popup:',(await p.textContent('.zpi-pop')).replace(/\s+/g,' ').slice(0,260)); await p.screenshot({path:'/tmp/laut_zpop.png'}); }
 /* 5. Ketuk laut: cek silang + umpan */
 await p.selectOption('#cm-sel','cur'); await p.$eval('#cm-day',e=>{ e.value='0'; e.dispatchEvent(new Event('input',{bubbles:true})); }); await p.selectOption('#cm-sel','');
 const pt=await p.evaluate(()=>{const m=window.__pm.map; m.closePopup(); m.setView([-8.55,112.68],11,{animate:false}); const c=m.latLngToContainerPoint([-8.58,112.67]); const r=m.getContainer().getBoundingClientRect(); return {x:r.x+c.x,y:r.y+c.y};});
 await p.waitForTimeout(600); await p.mouse.click(pt.x,pt.y); await p.waitForFunction(()=>/Cek silang/.test((document.querySelector('#peta-cond')||{}).innerText||''),null,{timeout:15000});
 const C=await p.$eval('#cm-box',e=>e.innerText.replace(/\s+/g,' ')); console.log('TAP:',C.slice(0,600));
 await p.$eval('#cm-box',e=>e.scrollIntoView({block:'center'})); await p.screenshot({path:'/tmp/laut_tap.png'});
 const U=await p.$eval('#cm-box .umpan',e=>({txt:e.innerText.replace(/\s+/g,' '),rows:e.querySelectorAll('.up-r').length,ikan:e.querySelectorAll('.up-list')[0].querySelectorAll('li').length,now:!!e.querySelector('.up-now'),alat:!!e.querySelector('.up-alat')}));
 console.log('UMPAN baris profil',U.rows,'| jenis ikan',U.ikan,'| waktu sekarang ditandai',U.now,'| patokan alat',U.alat,'\n ',U.txt.slice(0,1500));
 await p.$eval('#cm-box .umpan',e=>e.scrollIntoView({block:'start'})); await p.screenshot({path:'/tmp/umpan1.png'}); await p.evaluate(()=>window.scrollBy(0,700)); await p.screenshot({path:'/tmp/umpan2.png'});
 /* 6. Siap melaut */
 await p.click('#tab-seting'); await p.click('#seting [data-act=siap]');
 await p.waitForFunction(()=>/4\/4|Gagal/.test(document.querySelector('#seting .siap-st').innerText),null,{timeout:30000});
 console.log('SIAP:',(await p.textContent('#seting .siap-st')).replace(/\s+/g,' ').slice(0,400));
 console.log('permintaan BMKG',seen.bm,'| zona',seen.zona,'| ERRORS',errs.length?errs:'none'); await b.close();})();
