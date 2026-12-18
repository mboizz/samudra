const {chromium}=require('playwright'); const path=require('path'); const fs=require('fs');
const src=fs.readFileSync('tests/e2e_cuaca.js','utf8'); eval(src.slice(src.indexOf('function cuaca'),src.indexOf('(async()')).replace('const aq=','globalThis.aq='));
(async()=>{const b=await chromium.launch();
for(const [w,h] of [[390,844],[1280,900]]){
 const ctx=await b.newContext({viewport:{width:w,height:h},geolocation:{latitude:-7.949,longitude:112.63},permissions:['geolocation']}); await ctx.route(/wmts\.marine\.copernicus\.eu|\/api\/(cmems|bmkg|zona)|coastwatch\.noaa\.gov\/erddap\/griddap\/noaacw|jplMURSST/,r=>r.abort());
 await ctx.route(/open-meteo\.com/,r=>{const u=r.request().url(); const body=u.includes('air-quality')?JSON.stringify(aq):u.startsWith('https://api.open-meteo.com')&&u.includes('forecast_days=16')?JSON.stringify(cuaca()):u.includes('past_days=92')?fs.readFileSync('tests/fixtures/sea108.json','utf8'):fs.readFileSync(u.includes('marine')?'tests/fixtures/mar.json':'tests/fixtures/wx.json','utf8'); r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body});});
 await ctx.route(/fonts\./,r=>r.abort());
 const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('console',m=>{if(m.type()==='error'&&!/ERR_FAILED/.test(m.text()))errs.push(m.text());});
 await p.goto(process.argv[2]); await p.waitForSelector('#ps-chart'); await p.click('#tab-ikan'); await p.waitForSelector('#data tr.day-row');
 // harian: chip per faktor
 const daily=await p.$$eval('#data tr.day-row',rs=>rs.map(r=>({day:r.dataset.open,chips:[...r.querySelectorAll('.fx')].map(c=>c.textContent+'|'+c.className.replace('fx fx-','')+'|'+c.getAttribute('aria-label'))})));
 console.log(w,'HARIAN baris',daily.length,'chip/baris',daily[0].chips.length); console.log('  ',daily[0].day,daily[0].chips.map(c=>c.split('|')[2]).join(' ; '));
 if(w===390){ await p.waitForTimeout(1200); await p.screenshot({path:'fx_d.png',fullPage:true}); }
 // per jam: jumlah poin chip = skor
 await p.click('#data tr.day-row:nth-child(3)'); await p.waitForSelector('button.back');
 const hr=await p.$$eval('#data tbody tr',rs=>rs.filter(r=>r.querySelector('.c-sk')).map(r=>{ const td=[...r.querySelectorAll('td')]; const chip=i=>[...td[i].querySelectorAll('.fx')].map(c=>parseFloat(c.textContent.replace('−','-').replace(',','.'))); 
   const v=[...chip(2).slice(0,1),...chip(4),...chip(5),...chip(6),...chip(7),...chip(8).slice(0,1),...chip(10)]; const sum=Math.max(0,v.reduce((a,b)=>a+b,0)); const sk=parseFloat(r.querySelector('.c-sk .num').textContent.replace(',','.')); 
   const tide=chip(2)[0], tide2=chip(3)[0], s1=chip(8)[0], s2=chip(9)[0];
   return {jam:r.querySelector('.h').textContent,sum,sk,ok:Math.abs(sum-sk)<1e-6&&tide===tide2&&s1===s2,tidePos:tide>0}; }));
 console.log('  PER JAM baris',hr.length,'| jumlah chip = skor di semua baris?',hr.every(x=>x.ok),hr.filter(x=>!x.ok).slice(0,3));
 const dayTide=daily[1].chips[0].split('|')[0]; console.log('  cek silang: chip harian pasut',dayTide,'| jam dengan pasut mendukung di tabel per jam',hr.filter(x=>x.tidePos).length);
 const strips=await p.evaluate(()=>['pasut','laju','waktu','bulan','tekanan','sst','angin','gel','hujan'].map(id=>{const c=Chart.getChart(document.getElementById('ch-'+id));return id+':'+(c&&c.config.plugins.some(x=>x.id==='fxstrip'));}).join(' '));
 console.log('  strip penanda di grafik:',strips);
 if(w===390) await p.screenshot({path:'fx_h.png',fullPage:true});
 console.log('  lebar halaman',await p.evaluate(()=>document.documentElement.scrollWidth),'| ERRORS',errs.length?errs:'none'); await ctx.close();}
await b.close();})();
