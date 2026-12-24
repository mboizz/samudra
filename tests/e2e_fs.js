// Uji tombol layar penuh peta: Fullscreen API dan cadangan CSS (Safari iPhone), panel bawah berisi kontrol peta.
const {chromium}=require('playwright'); const fs=require('fs'); const url=process.argv[2];
const ORDER=['cm-leg','peta-tengah','peta-cond','nav-card','cm-sel-g','cm-time','peta-gaya-g','btn-prof','peta-prof','peta-kt'];
async function run(b,fallback){
  const ctx=await b.newContext({viewport:{width:390,height:844},geolocation:{latitude:-7.949,longitude:112.63},permissions:['geolocation']});
  await ctx.route(/open-meteo|wmts\.marine|\/api\/|coastwatch|wms\.gebco|openstreetmap|opentopodata|fonts\./,r=>{ const u=r.request().url();
    if(/open-meteo/.test(u)&&!/current=/.test(u)) return r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:fs.readFileSync(u.includes('past_days=92')?'tests/fixtures/sea108.json':u.includes('marine')?'tests/fixtures/mar.json':'tests/fixtures/wx.json','utf8')});
    if(/current=wave_height/.test(u)) return r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify({utc_offset_seconds:25200,current:{time:'2026-12-19T07:00',wave_height:1.1,wave_direction:200,ocean_current_velocity:0.6,ocean_current_direction:60,sea_surface_temperature:30.2},hourly:{time:[],sea_level_height_msl:[]}})});
    return r.abort(); });
  if(fallback) await ctx.addInitScript(()=>{ Element.prototype.requestFullscreen=undefined; Element.prototype.webkitRequestFullscreen=undefined; });
  const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.goto(url+'#uji'); await p.waitForSelector('.wl .num'); await p.click('#tab-peta'); await p.waitForSelector('#peta-fs');
  const sz=()=>p.evaluate(O=>{ const m=window.__pm.map, box=document.querySelector('#peta-box'), r=document.querySelector('#peta-map').getBoundingClientRect(), br=box.getBoundingClientRect(), sh=document.querySelector('#peta-sheet');
    const card=document.querySelector('#peta'), all=[...card.querySelectorAll('[id]')].map(e=>e.id).filter(i=>O.includes(i));
    return {box:Math.round(br.left)+','+Math.round(br.top)+' '+Math.round(br.width)+'x'+Math.round(br.height),map:Math.round(r.width)+'x'+Math.round(r.height),leaf:m.getSize().x+'x'+m.getSize().y,native:!!document.fullscreenElement,css:box.classList.contains('peta-fs'),
      sheet:!sh.hidden,inSheet:document.querySelectorAll('#sheet-body > [id]').length,order:all.join(',')===O.join(','),btn:document.querySelector('#peta-fs').getAttribute('aria-label'),scroll:getComputedStyle(document.body).overflow}; },ORDER);
  const a=await sz(); await p.click('#peta-fs'); await p.waitForTimeout(600); const f=await sz();
  await p.screenshot({path:'/tmp/fs_'+(fallback?'css':'api')+'.png'});
  await p.click('.sheet-h'); await p.waitForTimeout(400); const open=await p.evaluate(()=>({exp:document.querySelector('.sheet-h').getAttribute('aria-expanded'),map:Math.round(document.querySelector('#peta-map').getBoundingClientRect().height),leaf:window.__pm.map.getSize().y}));
  await p.selectOption('#cm-sel','zpi'); await p.waitForTimeout(300); const zl=await p.isVisible('#cm-leg');
  await p.selectOption('#cm-sel',''); await p.click('.sheet-h'); await p.waitForTimeout(300);
  await p.screenshot({path:'/tmp/fs_'+(fallback?'css':'api')+'_tutup.png'});
  /* ketuk laut: panel terbuka sendiri dan menampilkan kondisi air */
  const pt=await p.evaluate(()=>{ const m=window.__pm.map; m.setView([-8.55,112.68],11,{animate:false}); const c=m.latLngToContainerPoint([-8.6,112.67]); const r=m.getContainer().getBoundingClientRect(); return {x:r.x+c.x,y:r.y+c.y}; });
  await p.waitForTimeout(500); await p.mouse.click(pt.x,pt.y); await p.waitForTimeout(1200);
  const tap=await p.evaluate(()=>({exp:document.querySelector('.sheet-h').getAttribute('aria-expanded'),cond:!document.querySelector('#peta-cond').hidden&&!!document.querySelector('#peta-cond').closest('#sheet-body')}));
  await p.screenshot({path:'/tmp/fs_'+(fallback?'css':'api')+'_ketuk.png'});
  await p.click('.leaflet-control-zoom-in'); await p.waitForTimeout(300); const z=await p.evaluate(()=>window.__pm.map.getZoom());
  if(fallback) await p.keyboard.press('Escape'); else await p.click('#peta-fs');
  await p.waitForTimeout(600); const c=await sz();
  console.log((fallback?'CADANGAN CSS':'FULLSCREEN API')+'\n  awal: kotak',a.box,'peta',a.map,'panel',a.sheet,'urutan ok',a.order,
    '\n  penuh: kotak',f.box,'peta',f.map,'leaflet',f.leaf,'native',f.native,'css',f.css,'panel',f.sheet,'kontrol di panel',f.inSheet,'tombol:',f.btn,'scroll',f.scroll,
    '\n  panel dibuka:',open.exp,'peta',open.map,'leaflet',open.leaf,'| legenda zona terlihat',zl,
    '\n  ketuk laut: panel',tap.exp,'kondisi air di panel',tap.cond,'| zoom',z,
    '\n  keluar: kotak',c.box,'peta',c.map,'leaflet',c.leaf,'panel',c.sheet,'kontrol kembali urut',c.order,'tombol:',c.btn,'scroll',c.scroll,'| ERRORS',errs.length?errs:'none');
  await ctx.close();
}
(async()=>{ const b=await chromium.launch(); await run(b,false); await run(b,true); await b.close(); })();
