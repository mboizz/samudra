const {chromium}=require('playwright'); const path=require('path'); const fs=require('fs');
const src=fs.readFileSync('tests/e2e_cuaca.js','utf8'); eval(src.slice(src.indexOf('function cuaca'),src.indexOf('(async()')).replace('const aq=','globalThis.aq='));
(async()=>{const b=await chromium.launch();
const pick=async(p,n)=>{const t=await p.$eval('#kal [aria-current=date]',e=>e.dataset.kal).catch(()=>null)||await p.evaluate(()=>new Date(Date.now()+7*36e5).toISOString().slice(0,10)); const k=new Date(Date.parse(t+'T00:00:00Z')+n*864e5).toISOString().slice(0,10); if(!(await p.$('#kal [data-kal="'+k+'"]'))&&await p.$('[data-act=kal-today]')) await p.click('[data-act=kal-today]'); for(let i=0;i<3&&!(await p.$('#kal [data-kal="'+k+'"]'));i++) await p.click('[data-act=kal-next]'); await p.click('#kal [data-kal="'+k+'"]'); };

for(const [w,h] of [[390,844],[1280,900]]){
 const ctx=await b.newContext({viewport:{width:w,height:h},geolocation:{latitude:-7.949,longitude:112.63},permissions:['geolocation']}); await ctx.route(/wmts\.marine\.copernicus\.eu|\/api\/(cmems|bmkg|zona)|coastwatch\.noaa\.gov\/erddap\/griddap\/noaacw|jplMURSST/,r=>r.abort());
 await ctx.route(/open-meteo\.com/,r=>{const u=r.request().url();
   const body=u.includes('air-quality')?JSON.stringify(aq):u.startsWith('https://api.open-meteo.com')&&u.includes('forecast_days=16')?JSON.stringify(cuaca()):u.includes('past_days=92')?fs.readFileSync('tests/fixtures/sea108.json','utf8'):fs.readFileSync(u.includes('marine')?'tests/fixtures/mar.json':'tests/fixtures/wx.json','utf8');
   r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body});});
 await ctx.route(/fonts\./,r=>r.abort());
 const p=await ctx.newPage(); const errs=[]; p.on('console',m=>{if(m.type()==='error'&&!/ERR_FAILED/.test(m.text()))errs.push(m.text());}); p.on('pageerror',e=>errs.push(e.message));
 await p.goto('file://'+path.resolve('samudra.html')); await p.waitForSelector('#ps-chart'); console.log(' tab awal:',await p.evaluate(()=>document.querySelector('[aria-selected=true]').id),'| urutan:',await p.$$eval('[role=tab]',t=>t.map(x=>x.textContent).join(' > '))); await p.click('#tab-ikan'); await p.waitForSelector('#data tr.day-row');
 const sw=async lbl=>{const v=await p.evaluate(()=>document.documentElement.scrollWidth); if(v>w) console.log(' !! overflow',lbl,v);};
 console.log(w,'tabs',await p.$$eval('[role=tab]',t=>t.map(x=>x.textContent+':'+Math.round(x.getBoundingClientRect().width)).join(' ')), '| lokasi di tab ikan?',await p.isVisible('#loc-body'));
 await sw('ikan');
 await p.click('#tab-pasut'); await p.waitForSelector('#ps-chart');
 console.log(' kalender hari',await p.$$eval('#kal [data-kal]',b=>b.length),'| strip dihapus?',(await p.$$('.dstrip')).length===0,'| stats',(await p.textContent('.tide-stats')).replace(/\s+/g,' '),'| list',(await p.textContent('.tide-list')).replace(/\s+/g,' '));
 console.log(' tabel 30 hari dihapus?',(await p.$$('table.ps-tbl')).length===0);
 await sw('pasut'); if(w===390) await p.screenshot({path:'p_390.png'});
 await pick(p,11); await p.waitForTimeout(300); console.log(' hari ke-12:',(await p.textContent('.tide-date')),'|',(await p.textContent('.tide-stats')).replace(/\s+/g,' '));
 await pick(p,29); await p.waitForTimeout(300); console.log(' klik kalender hari ke-30:',await p.textContent('.tide-date'));
 await p.click('#tab-seting'); await p.waitForSelector('#loc-body',{state:'visible'}); console.log(' seting:',(await p.textContent('#seting')).replace(/\s+/g,' ').slice(0,140)); await sw('seting');
 if(w===390) await p.screenshot({path:'s_390.png'});
 await p.click('#tab-cuaca'); await p.waitForSelector('.now-t'); await sw('cuaca');
 await p.focus('#tab-cuaca'); await p.keyboard.press('ArrowRight'); console.log(' panah kanan ->',await p.evaluate(()=>document.activeElement.id));
 await p.reload(); await p.waitForTimeout(1500); console.log(' tab setelah muat ulang (harus tab-pasut):',await p.evaluate(()=>document.querySelector('[aria-selected=true]').id));
 console.log(' ERRORS',errs.length?errs:'none'); await ctx.close();}
await b.close();})();
