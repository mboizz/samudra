// Uji tombol layar penuh peta: Fullscreen API dan cadangan CSS (seperti Safari iPhone).
const {chromium}=require('playwright'); const fs=require('fs'); const url=process.argv[2];
async function run(b,fallback){
  const ctx=await b.newContext({viewport:{width:390,height:844},geolocation:{latitude:-7.949,longitude:112.63},permissions:['geolocation']});
  await ctx.route(/open-meteo|wmts\.marine|\/api\/|coastwatch|wms\.gebco|openstreetmap|opentopodata|fonts\./,r=>{ const u=r.request().url();
    if(/open-meteo/.test(u)&&!/current=/.test(u)) return r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:fs.readFileSync(u.includes('past_days=92')?'tests/fixtures/sea108.json':u.includes('marine')?'tests/fixtures/mar.json':'tests/fixtures/wx.json','utf8')});
    return r.abort(); });
  if(fallback) await ctx.addInitScript(()=>{ Element.prototype.requestFullscreen=undefined; Element.prototype.webkitRequestFullscreen=undefined; });
  const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.goto(url+'#uji'); await p.waitForSelector('#ps-chart'); await p.click('#tab-peta'); await p.waitForSelector('#peta-fs');
  const sz=()=>p.evaluate(()=>{ const m=window.__pm.map, r=document.querySelector('#peta-map').getBoundingClientRect(); return {x:Math.round(r.left),y:Math.round(r.top),inCard:!!document.querySelector('#peta-map').closest('.map-card'),w:Math.round(r.width),h:Math.round(r.height),leaf:m.getSize().x+'x'+m.getSize().y,native:!!document.fullscreenElement,css:document.querySelector('#peta-map').classList.contains('peta-fs'),btn:document.querySelector('#peta-fs').getAttribute('aria-label'),scroll:getComputedStyle(document.body).overflow}; });
  const a=await sz(); await p.click('#peta-fs'); await p.waitForTimeout(600); const b2=await sz();
  await p.screenshot({path:'/tmp/fs_'+(fallback?'css':'api')+'.png'});
  /* peta tetap bisa dipakai: perbesar dan ketuk */
  await p.click('.leaflet-control-zoom-in'); await p.waitForTimeout(400); const z=await p.evaluate(()=>window.__pm.map.getZoom());
  if(fallback) await p.keyboard.press('Escape'); else await p.click('#peta-fs');
  await p.waitForTimeout(600); const c=await sz();
  console.log((fallback?'CADANGAN CSS':'FULLSCREEN API')+' | awal',a.w+'x'+a.h,'| penuh',b2.w+'x'+b2.h+' @'+b2.x+','+b2.y,'leaflet',b2.leaf,'native',b2.native,'css',b2.css,'tombol:',b2.btn,'| zoom',z,'| keluar',c.w+'x'+c.h+' kembali ke kartu '+c.inCard,'leaflet',c.leaf,'tombol:',c.btn,'| scroll body',b2.scroll,'->',c.scroll,'| ERRORS',errs.length?errs:'none');
  await ctx.close();
}
(async()=>{ const b=await chromium.launch(); await run(b,false); await run(b,true); await b.close(); })();
