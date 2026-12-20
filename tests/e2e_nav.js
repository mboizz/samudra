// Uji navigasi: tuju titik, arah/jarak/ETA, penyimpangan, alarm tiba, cek daratan + titik belok, titik tersimpan, pulang, titik singgah, kompas, rekam jejak + GPX, layar penuh, pengaturan.
const {chromium}=require('playwright'); const fs=require('fs'); const url=process.argv[2];
(async()=>{ const b=await chromium.launch();
 const ctx=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,geolocation:{latitude:-7.949,longitude:112.63},permissions:['geolocation'],acceptDownloads:true});
 await ctx.route(/open-meteo|wmts\.marine|\/api\/|coastwatch|wms\.gebco|openstreetmap|opentopodata|fonts\./,r=>{ const u=r.request().url();
   if(/open-meteo/.test(u)&&!/current=/.test(u)) return r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:fs.readFileSync(u.includes('past_days=92')?'tests/fixtures/sea108.json':u.includes('marine')?'tests/fixtures/mar.json':'tests/fixtures/wx.json','utf8')});
   return r.abort(); });
 await ctx.addInitScript(()=>{ window.__vib=[]; navigator.vibrate=p=>{ window.__vib.push(p); return true; }; });
 const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('dialog',d=>d.accept());
 const at=(la,lo)=>ctx.setGeolocation({latitude:la,longitude:lo,accuracy:8});
 const hud=()=>p.evaluate(()=>{ const e=document.querySelector('#nv-hud'); return e&&!e.hidden?e.innerText.replace(/\s+/g,' '):'(tersembunyi)'; });
 const tapAt=async(la,lo,z)=>{ await p.$eval('#peta-map',e=>e.scrollIntoView({block:'center'})); const pt=await p.evaluate(([la,lo,z])=>{ const m=window.__pm.map; m.closePopup(); m.setView([la,lo],z||11,{animate:false}); const c=m.latLngToContainerPoint([la,lo]); const r=m.getContainer().getBoundingClientRect(); return {x:r.x+c.x,y:r.y+c.y}; },[la,lo,z]); await p.waitForTimeout(400); await p.mouse.click(pt.x,pt.y); await p.waitForSelector('.leaflet-popup [data-act=nv-go]',{timeout:15000}); };
 await p.goto(url+'#uji'); await p.waitForSelector('#ps-chart'); await p.click('#tab-peta');
 await p.waitForFunction(()=>/Kontur/.test(document.querySelector('#peta-kt').textContent),null,{timeout:20000});
 await p.$eval('#peta-map',e=>e.scrollIntoView({block:'center'}));
 /* 1. tuju titik */
 await at(-8.50,112.60);
 await tapAt(-8.50,112.80); console.log('POPUP tombol:',(await p.$$eval('.leaflet-popup .pop-act button',e=>e.map(x=>x.textContent))).join(' | '));
 await p.click('.leaflet-popup [data-act=nv-go]'); await p.waitForFunction(()=>/°/.test((document.querySelector('#nv-hud')||{}).innerText||''),null,{timeout:15000});
 console.log('HUD awal:',await hud());
 await p.screenshot({path:'/tmp/nav1.png'});
 console.log('CEK RUTE:',(await p.$eval('#nav-card',e=>e.innerText.replace(/\s+/g,' '))).slice(0,260));
 /* 2. bergerak ke timur, lalu melenceng ke utara (kiri) */
 /* gerak realistis: ±22 m per detik (±80 km/j) */
 for(let k=1;k<=4;k++){ await at(-8.50,112.60+k*0.0002); await p.waitForTimeout(1000); }
 console.log('HUD bergerak:',await hud());
 for(let k=5;k<=8;k++){ await at(-8.50+(k-4)*0.00015,112.60+k*0.0002); await p.waitForTimeout(1000); }
 console.log('HUD melenceng ke utara:',await hud());
 /* 3. pengaturan kecepatan mengubah ETA saat diam */
 /* 4. tiba */
 const tg=await p.evaluate(()=>{ const t=window.__nv.route[window.__nv.i]; return [t.lat,t.lon]; }); await at(tg[0]-0.0003,tg[1]); await p.waitForTimeout(1200); console.log('HUD tiba:',await hud(),'| getar',JSON.stringify(await p.evaluate(()=>window.__vib)));
 await p.click('#nv-hud [data-act=nv-stop]'); console.log('HUD setelah berhenti:',await hud());
 /* 5. daratan: dari selat Sempu menembus Pulau Sempu ke selatan */
 await at(-8.428,112.700); await p.waitForTimeout(600);
 await tapAt(-8.49,112.695,12); await p.click('.leaflet-popup [data-act=nv-go]'); await p.waitForTimeout(1500);
 const c1=await p.$eval('#nav-card',e=>e.innerText.replace(/\s+/g,' ')); console.log('DARAT:',c1.slice(c1.indexOf('Rute'),c1.indexOf('Rute')+260));
 await p.screenshot({path:'/tmp/nav_darat.png'});
 if(await p.$('#nav-card [data-act=nv-belok]')){ await p.click('#nav-card [data-act=nv-belok]'); await p.waitForTimeout(1500);
   const c2=await p.$eval('#nav-card',e=>e.innerText.replace(/\s+/g,' ')); console.log('SETELAH BELOK:',c2.slice(c2.indexOf('Rute'),c2.indexOf('Rute')+300)); await p.screenshot({path:'/tmp/nav_belok.png'}); }
 /* 6. titik singgah: tambah ke rute, naikkan, hapus */
 await tapAt(-8.56,112.75,11); await p.click('.leaflet-popup [data-act=nv-via]'); await p.waitForTimeout(400);
 console.log('RUTE:',await p.$$eval('#nav-card .nv-rl li',e=>e.map(x=>x.innerText.replace(/\s+/g,' ')).join(' > ')));
 await p.click('#nav-card [data-act=nv-up]'); console.log('  setelah ▲:',await p.$$eval('#nav-card .nv-rl li span:first-child',e=>e.map(x=>x.textContent).join(' > ')));
 await p.click('#nav-card [data-act=nv-rm]'); console.log('  setelah ✕:',await p.$$eval('#nav-card .nv-rl li span:first-child',e=>e.map(x=>x.textContent).join(' > ')));
 /* 7. kompas: diam (sensor) lalu bergerak (GPS) */
 await p.click('#nv-hud [data-act=nv-kompas]'); await p.waitForSelector('#nv-kompas:not([hidden])');
 console.log('KOMPAS diam tanpa sensor:',(await p.innerText('#nv-kompas')).replace(/\s+/g,' '));
 await p.evaluate(()=>{ const e=new Event('deviceorientationabsolute'); Object.assign(e,{absolute:true,alpha:90}); window.dispatchEvent(e); });
 console.log('KOMPAS sensor (HP menghadap 270°):',(await p.innerText('#nv-kompas')).replace(/\s+/g,' '));
 await p.screenshot({path:'/tmp/nav_kompas.png'});
 await p.click('#nv-kompas [data-act=nv-kompas]'); await p.click('#nv-hud [data-act=nv-stop]');
 /* 8. titik tersimpan, ganti nama, jadikan dermaga, pulang */
 await tapAt(-8.55,112.65,11); await p.click('.leaflet-popup [data-act=nv-save]'); await p.waitForTimeout(300);
 await p.fill('#nav-card .nv-name','Rumpon A'); await p.press('#nav-card .nv-name','Tab');
 console.log('TERSIMPAN:',await p.$$eval('#nav-card .nv-list li',e=>e.map(x=>(x.querySelector('input')||{}).value+' '+x.innerText.replace(/\s+/g,' ')).join(' / ')),'| tanda bintang di peta',await p.$$eval('.nv-sv',e=>e.length));
 await p.click('#nav-card [data-act=nv-pulang]'); await p.waitForTimeout(800); console.log('PULANG HUD:',(await hud()).slice(0,120));
 await p.click('#nv-hud [data-act=nv-stop]');
 /* 9. rekam jejak, ulangi, GPX */
 await p.click('#nav-card [data-act=nv-rec]');
 const path=Array.from({length:8},(_,k)=>[-8.55-k*0.00012,112.66+k*0.00018]).concat([[-8.20,112.30]]);   /* 7 langkah ±24 m/detik, lalu satu lompatan GPS 50 km (harus diabaikan) */
 for(const [la,lo] of path){ await at(la,lo); await p.waitForTimeout(900); }
 console.log('HUD rekam:',await hud());
 await p.click('#nav-card [data-act=nv-rec]');
 console.log('JEJAK:',(await p.$$eval('#nav-card .nv-list li',e=>e.map(x=>x.innerText.replace(/\s+/g,' ')))).filter(t=>/Jejak/.test(t)).join(' / '));
 const [dl]=await Promise.all([p.waitForEvent('download'),p.click('#nav-card [data-act=nv-jgpx]')]); const gp=await dl.path(); const gx=fs.readFileSync(gp,'utf8');
 console.log('GPX',dl.suggestedFilename(),'titik',(gx.match(/<trkpt/g)||[]).length,'valid',gx.startsWith('<?xml')&&gx.includes('</gpx>'));
 await p.click('#nav-card [data-act=nv-jbalik]'); await p.waitForTimeout(600);
 console.log('ULANG BALIK rute:',await p.$$eval('#nav-card .nv-rl li span:first-child',e=>e.map(x=>x.textContent).join(' > ')));
 /* 10. layar penuh: HUD tetap terlihat, kartu navigasi di panel */
 await p.click('#peta-fs'); await p.waitForTimeout(500);
 const fsv=await p.evaluate(()=>({hud:!!document.querySelector('#nv-hud')&&!document.querySelector('#nv-hud').hidden&&document.querySelector('#nv-hud').getBoundingClientRect().width>0,card:!!document.querySelector('#nav-card').closest('#sheet-body')}));
 console.log('LAYAR PENUH: HUD terlihat',fsv.hud,'| kartu navigasi di panel',fsv.card); await p.screenshot({path:'/tmp/nav_fs.png'}); await p.click('#peta-fs');
 /* 11. pengaturan */
 await p.click('#nav-card [data-act=nv-stop]'); await p.click('#tab-seting'); await p.fill('#nav-speed','30'); await p.press('#nav-speed','Tab');
 console.log('PENGATURAN tersimpan:',await p.evaluate(()=>localStorage.getItem('samudra2:navSet')));
 /* 12. tangkapan → tuju */
 await p.click('#tab-ikan'); await p.waitForSelector('#data table'); await p.click('[data-act=tk-baru]'); await p.fill('#tk-form [name=ikan]','Kakap'); await p.click('#tk-form button[type=submit]');
 await p.click('.tk-go'); await p.waitForTimeout(800); console.log('TANGKAPAN→TUJU: tab peta',await p.evaluate(()=>!document.querySelector('#peta').hidden),'|',(await hud()).slice(0,60));
 console.log('ERRORS',errs.length?errs:'none'); await b.close(); })();
