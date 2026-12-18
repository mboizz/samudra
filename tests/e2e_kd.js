const {chromium}=require('playwright'); const fs=require('fs');
const src=fs.readFileSync('tests/e2e_cuaca.js','utf8'); eval(src.slice(src.indexOf('function cuaca'),src.indexOf('(async()')).replace('const aq=','globalThis.aq='));
const url=process.argv[2];
(async()=>{const b=await chromium.launch();
for(const [w,h] of [[390,844],[1280,900]]){
 const ctx=await b.newContext({viewport:{width:w,height:h},geolocation:{latitude:-7.949,longitude:112.63},permissions:['geolocation']}); await ctx.route(/wmts\.marine\.copernicus\.eu|\/api\/(cmems|bmkg|zona)|coastwatch\.noaa\.gov\/erddap\/griddap\/noaacw|jplMURSST/,r=>r.abort());
 await ctx.route(/open-meteo\.com/,r=>{const u=r.request().url(); const body=u.includes('air-quality')?JSON.stringify(aq):u.startsWith('https://api.open-meteo.com')&&u.includes('forecast_days=16')?JSON.stringify(cuaca()):u.includes('past_days=92')?fs.readFileSync('tests/fixtures/sea108.json','utf8'):fs.readFileSync(u.includes('marine')?'tests/fixtures/mar.json':'tests/fixtures/wx.json','utf8'); r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body});});
 await ctx.route(/fonts\.|coastwatch|wms\.gebco|\/api\//,r=>r.abort());
 const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('console',m=>{if(m.type()==='error'&&!/ERR_FAILED|net::/.test(m.text()))errs.push(m.text());});
 await p.goto(url); await p.waitForSelector('#ps-chart'); await p.click('#tab-ikan'); await p.waitForSelector('#data tr.day-row.has-kd');
 const D=await p.$$eval('#data tr.day-row.has-kd',t=>t.map(r=>[r.querySelector('.c-ak').innerText.replace(/\s+/g,' '),r.nextElementSibling.querySelector('.kd').innerText.replace(/\n/g,' | ')]));
 console.log(w,'HARIAN'); D.forEach(x=>console.log('  ',x[0].padEnd(16),x[1]));
 if(w===390){ await p.click('.kd-leg summary'); await p.screenshot({path:'kd_hari_390.png'}); }
 await p.click('#data tr.day-row.has-kd:nth-of-type(3)'); await p.waitForSelector('#data tbody tr.kd-row .kd');
 const H=await p.$$eval('#data tbody tr.has-kd',t=>t.map(r=>[r.querySelector('.c-dt').innerText.replace(/\s+/g,' '),r.querySelector('.c-ak').innerText,r.nextElementSibling.querySelector('.kd').innerText.replace(/\n/g,' | ')]));
 console.log(w,'PER JAM (8 baris)'); H.slice(0,24).filter((x,i)=>i%3===0).forEach(x=>console.log('  ',x[0].padEnd(12),x[1].padEnd(8),x[2]));
 // konsistensi: baris aktif harus punya ✓; jumlah kolom header = sel
 const cols=await p.evaluate(()=>[document.querySelectorAll('#data thead th').length,document.querySelector('#data tbody tr').children.length]);
 console.log('  kolom header/sel',cols.join('/'),'| aktif tanpa ✓:',H.filter(x=>/Aktif/.test(x[1])&&!/✓/.test(x[2])).length);
 if(w===390){ await p.evaluate(()=>document.querySelector('#data .tbl-wrap').scrollIntoView()); await p.screenshot({path:'kd_jam_390.png'}); }
 console.log('  lebar',await p.evaluate(()=>document.documentElement.scrollWidth),'| ERRORS',errs.length?errs:'none'); await ctx.close();}
await b.close();})();
