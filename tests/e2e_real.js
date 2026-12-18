const {chromium}=require('playwright'); const path=require('path');
const src=require('fs').readFileSync('tests/e2e.js','utf8'); eval(src.slice(src.indexOf('const off'),src.indexOf('(async()')));
(async()=>{const b=await chromium.launch();
for(const [w,h] of [[390,844],[1280,900]]){
 const ctx=await b.newContext({viewport:{width:w,height:h},geolocation:{latitude:-7.9666,longitude:112.6326},permissions:['geolocation']});
 await ctx.route(/open-meteo\.com/,r=>{const u=r.request().url();r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:require('fs').readFileSync(u.includes('past_days=92')?'tests/fixtures/sea108.json':u.includes('marine')?'tests/fixtures/mar.json':'tests/fixtures/wx.json','utf8')});});
 await ctx.route(/fonts\./,r=>r.abort());
 const p=await ctx.newPage(); const errs=[]; p.on('console',m=>{if(m.type()==='error'&&!/ERR_FAILED/.test(m.text()))errs.push(m.text());}); p.on('pageerror',e=>errs.push(e.message));
 await p.goto('file://'+path.resolve('samudra.html')); await p.waitForSelector('#ps-chart'); await p.click('#tab-ikan'); await p.waitForSelector('#data tr.day-row');
 const dr=await p.$$eval('#data tr.day-row',rs=>rs.map(r=>[...r.children].slice(0,5).map(c=>c.innerText.replace(/\s+/g,' ')).join(' | ')));
 console.log(w,'HARIAN rows',dr.length); dr.slice(0,3).forEach(x=>console.log('  ',x));
 console.log(' ada Semua faktor?',(await p.textContent('body')).includes('Semua faktor'));console.log(' chart titles',await p.$$eval('.ch h3',hs=>hs.map(h=>h.firstChild.textContent).join(' / ')));
 if(w===390) await p.screenshot({path:'d_390.png',fullPage:true});
 await p.click('#data tr.day-row:nth-child(3)'); await p.waitForSelector('button.back');
 console.log(' klik baris ->',await p.textContent('#data h2'),'| rows',await p.$$eval('tbody tr',r=>r.length));
 await p.click('button.back'); await p.waitForSelector('#data tr.day-row');
 const box=await p.$eval('#ch-skor',c=>{const r=c.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height};});
 await p.mouse.click(box.x+box.w*0.62,box.y+box.h*0.6); await p.waitForTimeout(600);
 console.log(' klik grafik ->',await p.textContent('#data h2'));
 await p.click('.chips button:nth-child(1)'); await p.waitForTimeout(300); console.log(' chip ->',await p.textContent('#data h2'));
 if(w===390) await p.screenshot({path:'d_390_jam.png'});
 console.log(' ERRORS',errs.length?errs:'none'); await ctx.close();}
await b.close();})();
