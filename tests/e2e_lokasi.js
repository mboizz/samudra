const {chromium}=require('playwright'); const path=require('path'); const fs=require('fs');
const src=fs.readFileSync('tests/e2e_cuaca.js','utf8'); eval(src.slice(src.indexOf('function cuaca'),src.indexOf('(async()')).replace('const aq=','globalThis.aq='));
(async()=>{const b=await chromium.launch();
 const ctx=await b.newContext({viewport:{width:390,height:844},geolocation:{latitude:-7.949,longitude:112.63},permissions:['geolocation']}); await ctx.route(/wmts\.marine\.copernicus\.eu|\/api\/(cmems|bmkg|zona)|coastwatch\.noaa\.gov\/erddap\/griddap\/noaacw|jplMURSST/,r=>r.abort());
 let calls=[];
 await ctx.route(/open-meteo\.com/,async r=>{const u=r.request().url(), q=new URL(u).searchParams, kind=u.includes('air-quality')?'udara':u.startsWith('https://api.open-meteo.com')&&u.includes('forecast_days=16')?'cuaca':u.includes('past_days=92')?'pasut':u.includes('marine')?'laut-aktivitas':'cuaca-aktivitas';
   calls.push(kind+' '+(+q.get('latitude').split(',')[0]).toFixed(3)+','+(+q.get('longitude').split(',')[0]).toFixed(3));
   if(kind==='pasut') await new Promise(res=>setTimeout(res,400));
   const body=kind==='udara'?JSON.stringify(aq):kind==='cuaca'?JSON.stringify(cuaca()):kind==='pasut'?fs.readFileSync('tests/fixtures/sea108.json','utf8'):fs.readFileSync(kind==='laut-aktivitas'?'tests/fixtures/mar.json':'tests/fixtures/wx.json','utf8');
   r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body});});
 await ctx.route(/fonts\./,r=>r.abort());
 const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('console',m=>{if(m.type()==='error'&&!/ERR_FAILED/.test(m.text()))errs.push(m.text());});
 await p.goto(process.argv[2]); await p.waitForSelector('.wl .num');
 async function names(){ const o={};
   await p.click('#tab-pasut'); await p.waitForSelector('#ps-chart'); o.pasut=await p.evaluate(()=>[...document.querySelectorAll('#spot-sel option')].find(x=>x.textContent.replace(/ · \d+ km$/,'').replace(/ \(.*\)$/,'').replace(/^Pantai /,'')===document.querySelector('#kepala-titik').textContent).textContent.replace(/ · \d+ km$/,''));
   await p.click('#tab-ikan'); await p.waitForSelector('#data #br'); 
   await p.click('#tab-cuaca'); await p.waitForSelector('.now-t'); o.cuaca=(await p.textContent('.now p')).split('·')[0].trim();
   await p.click('#tab-seting'); o.pengaturan=(await p.textContent('.spot-name')).trim(); return o; }
 const show=(lbl,o)=>{const same=new Set(Object.values(o)).size===1; console.log(lbl,same?'SAMA':'BEDA',JSON.stringify(o));};
 show('1) GPS Kota Malang:',await names()); console.log('   permintaan data:',[...new Set(calls)].join(' ; ')); calls=[];
 await p.click('#tab-seting'); await p.selectOption('#spot-sel',{label:'Pantai Prigi (PPN Prigi)'}); await p.waitForTimeout(300);
 show('2) pilih Prigi:',await names()); console.log('   permintaan data:',[...new Set(calls)].join(' ; ')); calls=[];
 // ganti cepat saat data pasut masih dimuat
 await p.click('#tab-pasut'); await p.click('#tab-seting'); await p.selectOption('#spot-sel',{label:'PPS Cilacap'}); await p.click('#tab-pasut'); await p.click('#tab-seting'); await p.selectOption('#spot-sel',{label:'Benoa'}); await p.waitForTimeout(1200);
 show('3) ganti cepat Cilacap lalu Benoa:',await names());
 await p.reload(); await p.waitForSelector('.wl .num'); show('4) setelah muat ulang:',await names());
 await p.click('#tab-seting'); await p.click('#btn-gps'); await p.waitForTimeout(800); show('5) tombol Pakai GPS saya:',await names());
 console.log('ERRORS',errs.length?errs:'none'); await b.close();})();
