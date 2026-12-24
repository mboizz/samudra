/* Open-Meteo menolak (429): Cuaca dan Aktivitas harus tetap tampil dari MET Norway. node -r ./tests/geser.js tests/e2e_met.js http://localhost:8777/ */
const {chromium}=require('playwright'), fs=require('fs'), U=process.argv[2], F=n=>fs.readFileSync('tests/fixtures/'+n,'utf8');
let gagal=0; const cek=(n,ok,x)=>{ if(!ok) gagal++; console.log((ok?'LOLOS ':'GAGAL ')+n+(ok&&!process.env.V?'':' | '+x)); };
const met=()=>{ const S=[]; let t=Math.floor(Date.now()/36e5)*36e5; const tambah=(n,l,kunci)=>{ for(let i=0;i<n;i++,t+=l*36e5) S.push({time:new Date(t).toISOString().slice(0,19)+'Z',data:{instant:{details:{air_temperature:27+Math.sin(t/864e5*6.28)*3,air_pressure_at_sea_level:1009,wind_speed:4,wind_from_direction:200,cloud_area_fraction:70,relative_humidity:82,apparent_air_temperature:31,fog_area_fraction:37,ultraviolet_index_clear_sky:3}},[kunci]:{summary:{symbol_code:'lightrainshowers_day'},details:{precipitation_amount:0.6}}}}); };
 tambah(55,1,'next_1_hours'); tambah(32,6,'next_6_hours'); return JSON.stringify({properties:{timeseries:S}}); };
(async()=>{ const b=await chromium.launch();
 for(const [nama,laut,cad,macet] of [['429, laut ada',1,1,0],['429, laut tidak ada',0,1,0],['Open-Meteo macet',1,1,1],['semua gagal',0,0,0]]){
  const c=await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block',geolocation:{latitude:-8.43,longitude:112.68},permissions:['geolocation']}); let nMet=0;
  const J=(r,x,s)=>r.fulfill({status:s||200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:x});
  await c.route(u=>!u.href.startsWith(U),r=>r.abort());
  await c.route(/\/api\//,r=>{ const u=r.request().url(); if(u.includes('/api/cuaca')){ nMet++; return cad?J(r,met()):J(r,'{}',502); } if(u.includes('/api/bmkg')) return J(r,F(u.includes('f=warn')?'bmkg-warn.json':'bmkg-P.O.30.json')); return r.abort(); });
  await c.route(/open-meteo\.com/,r=>{ const u=r.request().url(); if(u.includes('marine')&&laut) return J(r,F('mar.json')); if(macet&&u.includes('//api.')) return; return J(r,'{"error":true}',429); });
  const p=await c.newPage(), errs=[]; p.on('pageerror',e=>errs.push(e.message)); await p.goto(U); await p.waitForTimeout(macet?11500:3500);
  const T=s=>p.evaluate(s=>document.querySelector(s).innerText.replace(/\s+/g,' '),s);
  await p.click('#tab-ikan'); await p.waitForTimeout(700); if(await p.$('#br')) await p.click('#br summary'); await p.waitForTimeout(200); const a=await T('#data'); await p.screenshot({path:'/tmp/met_a'+laut+cad+'.png'}); const q=await p.evaluate(()=>({n:document.querySelectorAll('#data #br').length,g:/\d,\d m/.test((document.querySelector('#br-hasil')||{innerText:''}).innerText)}));
  await p.click('#tab-cuaca'); await p.waitForTimeout(macet?11000:1500); const w=await T('#cuaca'); await p.screenshot({path:'/tmp/met_c'+laut+cad+'.png'});
  if(cad){ cek(nama+': Aktivitas tampil',/Jam berangkat/.test(a)&&/MET Norway/.test(a)&&q.n===1&&!/Gagal mengambil/.test(a),JSON.stringify(q)+a.slice(0,400)); cek(nama+': gelombang terisi',q.g||!laut&&/tidak diketahui|Tidak ada/.test(a),q.g); cek(nama+': pesan pasut',laut?!/tidak tersedia, jadi urutan/.test(a):/tidak tersedia, jadi urutan/.test(a),a.slice(0,500));
   cek(nama+': Cuaca tampil',/sekarang/.test(w)&&/\d+°C/.test(w)&&/24 jam/.test(w)&&/Kabut 37%/.test(w)&&/Terasa 31/.test(w)&&/MET Norway/.test(w)&&!/–%|NaN|undefined|Gagal mengambil/.test(w),w.slice(-900)); cek(nama+': satu permintaan MET',nMet===1,nMet);
   if(!laut){ await p.click('#tab-ikan'); await p.waitForTimeout(300); await p.click('#data [data-open], #data tbody tr button').catch(()=>{}); await p.waitForTimeout(500); const j=await T('#data'); cek(nama+': tabel tanpa NaN',!/NaN|undefined/.test(a+j),j.slice(0,300)); } }
  else cek(nama+': pesan gagal jelas',/Gagal mengambil/.test(a)&&/429/.test(a)&&/Gagal mengambil/.test(w),a.slice(0,200)+w.slice(0,300));
  cek(nama+': tanpa galat skrip',!errs.length,errs); await c.close(); }
 await b.close(); process.exit(gagal?1:0); })();
