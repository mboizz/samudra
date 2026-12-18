const {chromium}=require('playwright'); const path=require('path'); const fs=require('fs');
const src=fs.readFileSync('tests/e2e_cuaca.js','utf8'); eval(src.slice(src.indexOf('function cuaca'),src.indexOf('(async()')).replace('const aq=','globalThis.aq='));
(async()=>{const b=await chromium.launch();
for(const [w,h] of [[390,844],[1280,900]]){
 const ctx=await b.newContext({viewport:{width:w,height:h},geolocation:{latitude:-7.949,longitude:112.63},permissions:['geolocation'],hasTouch:w===390}); await ctx.route(/wmts\.marine\.copernicus\.eu|\/api\/(cmems|bmkg|zona)|coastwatch\.noaa\.gov\/erddap\/griddap\/noaacw|jplMURSST/,r=>r.abort());
 await ctx.route(/open-meteo\.com/,r=>{const u=r.request().url();
   const body=u.includes('air-quality')?JSON.stringify(aq):u.startsWith('https://api.open-meteo.com')&&u.includes('forecast_days=16')?JSON.stringify(cuaca()):u.includes('past_days=92')?fs.readFileSync('tests/fixtures/sea108.json','utf8'):fs.readFileSync(u.includes('marine')?'tests/fixtures/mar.json':'tests/fixtures/wx.json','utf8');
   r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body});});
 await ctx.route(/fonts\./,r=>r.abort());
 const p=await ctx.newPage(); const errs=[]; p.on('console',m=>{if(m.type()==='error'&&!/ERR_FAILED/.test(m.text()))errs.push(m.text());}); p.on('pageerror',e=>errs.push(e.message));
 await p.goto('file://'+path.resolve('samudra.html')); await p.waitForSelector('#ps-chart'); console.log(' tab awal:',await p.evaluate(()=>document.querySelector('[aria-selected=true]').id),'| urutan:',await p.$$eval('[role=tab]',t=>t.map(x=>x.textContent).join(' > '))); await p.click('#tab-ikan'); await p.waitForSelector('#data tr.day-row');
 await p.click('#tab-pasut'); await p.waitForSelector('#ps-chart'); await p.waitForTimeout(500);
 const win=()=>p.evaluate(()=>{const c=Chart.getChart(document.getElementById('ps-chart'));return [c.options.scales.x.min.toFixed(1),c.options.scales.x.max.toFixed(1)].join('–');});
 console.log(w,'awal',await win(),'| tanggal',await p.textContent('.tide-date'),'| info aktif:',await p.textContent('.tide-act').catch(()=>'-'));
 if(w===390) await p.screenshot({path:'pan_0.png'});
 const bx=await p.$eval('#ps-chart',c=>{const r=c.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height};});
 // geser ke kiri (maju waktu) 
 await p.mouse.move(bx.x+bx.w*0.8,bx.y+bx.h/2); await p.mouse.down(); for(let i=1;i<=12;i++) await p.mouse.move(bx.x+bx.w*0.8-i*bx.w*0.06,bx.y+bx.h/2); await p.mouse.up();
 console.log(' setelah geser kiri',await win(),'| tanggal',await p.textContent('.tide-date'),'| strip',await p.$eval('.dstrip [aria-pressed=true]',e=>e.textContent));
 if(w===390) await p.screenshot({path:'pan_1.png'});
 // geser ke kanan jauh (mundur) -> mentok di 0
 await p.mouse.move(bx.x+bx.w*0.1,bx.y+bx.h/2); await p.mouse.down(); for(let i=1;i<=20;i++) await p.mouse.move(bx.x+bx.w*0.1+i*bx.w*0.08,bx.y+bx.h/2); await p.mouse.up();
 console.log(' geser kanan jauh',await win(),'|',await p.textContent('.tide-date'));
 await p.click('[data-psstep="1"]'); console.log(' tombol › ',await win(),'|',await p.textContent('.tide-date'));
 await p.click('.dstrip button:nth-child(30)'); console.log(' strip hari 30',await win(),'|',await p.textContent('.tide-date'));
 await p.click('table.ps-tbl tbody tr:nth-child(3)'); console.log(' tabel baris 3',await win(),'|',await p.textContent('.tide-date'),'| kolom aktif:',(await p.textContent('table.ps-tbl tbody tr:nth-child(3) td:last-child')));
 // scroll vertikal halaman tetap jalan saat jari di grafik? (cek touch-action)
 console.log(' touch-action',await p.$eval('#ps-chart',c=>getComputedStyle(c).touchAction),'| lebar halaman',await p.evaluate(()=>document.documentElement.scrollWidth));
 console.log(' ERRORS',errs.length?errs:'none'); await ctx.close();}
await b.close();})();
