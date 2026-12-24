/* ---------- Tab Peta: batimetri GEBCO berbayang relief ---------- */
const pm={map:null,spotLayer:null,meLayer:null,allLayer:null,pop:null,depthReq:0,grid:null,gridKey:'',gridBox:null,ktReq:0,ktTimer:0,cache:new Map(),lines:null,fill:null,lineL:null,labL:null,prof:{on:false,a:null,layer:null,chart:null},local:null,localTried:false,style:(store.get('petaGaya')||'pita'),cm:(store.get('petaCm')||''),cmLayer:null,cmDay:0,lastTap:null};
const KT_STEP=1/240, KT_ERDDAP='https://coastwatch.pfeg.noaa.gov/erddap/griddap/ETOPO_2022_v1_15s';
const GEBCO_WMS='https://wms.gebco.net/mapserv?';
const GEBCO_ATTR='Batimetri: GEBCO Compilation Group (2026) GEBCO_2026 Grid';
/* ---------- Layar penuh: Fullscreen API bila ada; selain itu (mis. Safari iPhone) peta dibuat menutupi layar dengan CSS ---------- */
const FS_IN='<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>';
const FS_OUT='<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg>';
const FsCtl=L.Control.extend({options:{position:'topleft'},onAdd(){
  const d=L.DomUtil.create('div','leaflet-bar peta-fs-ctl'), a=L.DomUtil.create('a','',d);
  a.href='#'; a.id='peta-fs'; a.setAttribute('role','button'); a.title='Layar penuh'; a.setAttribute('aria-label','Tampilkan peta layar penuh'); a.setAttribute('aria-pressed','false'); a.innerHTML=FS_IN;
  L.DomEvent.on(a,'click',e=>{ L.DomEvent.preventDefault(e); L.DomEvent.stopPropagation(e); fsToggle(); });
  L.DomEvent.disableClickPropagation(d); return d; }});
const fsNative=()=>document.fullscreenElement||document.webkitFullscreenElement||null;
function fsOn(){ const el=$('#peta-box'); return !!el&&(fsNative()===el||el.classList.contains('peta-fs')); }
async function fsToggle(){
  const el=$('#peta-box'); if(!el) return;
  if(fsOn()){ if(fsNative()){ try{ await (document.exitFullscreen||document.webkitExitFullscreen).call(document); }catch(_){} } fsCss(false); return; }
  const rq=el.requestFullscreen||el.webkitRequestFullscreen; let ok=false;
  if(rq){ try{ await rq.call(el,{navigationUI:'hide'}); ok=fsNative()===el; }catch(_){} }
  if(!ok) fsCss(true); else fsSync();
}
/* Kartu induk bisa menjadi acuan position:fixed (transform/filter), jadi peta dipindah sementara ke <body> dan dikembalikan saat keluar */
function fsCss(on){
  const el=$('#peta-box'); if(!el) return;
  if(on&&!el.classList.contains('peta-fs')){ pm.fsHome=document.createComment('peta'); el.parentNode.insertBefore(pm.fsHome,el); document.body.appendChild(el); }
  if(!on&&el.classList.contains('peta-fs')&&pm.fsHome&&pm.fsHome.parentNode){ pm.fsHome.parentNode.insertBefore(el,pm.fsHome); pm.fsHome.remove(); pm.fsHome=null; }
  el.classList.toggle('peta-fs',on); document.documentElement.classList.toggle('peta-fs-on',on); fsSync();
}
/* Saat layar penuh, kontrol di bawah peta dipindah ke panel bawah yang bisa dibuka-tutup, lalu dikembalikan ke tempatnya */
const SHEET_IDS=['peta-tengah','nav-card','peta-cond','cm-sel-g','cm-time','cm-leg','peta-gaya-g','btn-prof','peta-prof','peta-kt'];
function sheetMove(on){
  const body=$('#sheet-body'), sh=$('#peta-sheet'); if(!body||!sh) return;
  if(on&&!pm.sheetHome){ pm.sheetHome=[]; SHEET_IDS.forEach(id=>{ const n=document.getElementById(id); if(!n) return; const c=document.createComment(id); n.parentNode.insertBefore(c,n); pm.sheetHome.push([n,c]); body.appendChild(n); }); }
  if(!on&&pm.sheetHome){ pm.sheetHome.forEach(([n,c])=>{ if(c.parentNode){ c.parentNode.insertBefore(n,c); c.remove(); } }); pm.sheetHome=null; sheetOpen(false); }
  sh.hidden=!on;
}
function sheetOpen(open){
  const b=$('#sheet-body'), h=document.querySelector('.sheet-h'); if(!b||!h) return;
  if(open==null) open=b.hidden; b.hidden=!open; h.setAttribute('aria-expanded',String(open)); const ar=h.querySelector('.sheet-ar'); if(ar) ar.textContent=open?'▾':'▴';
  if(pm.map) setTimeout(()=>pm.map.invalidateSize(),40);
}
function fsSync(){
  const on=fsOn(), a=$('#peta-fs'); sheetMove(on);
  if(a){ a.innerHTML=on?FS_OUT:FS_IN; a.title=on?'Keluar layar penuh':'Layar penuh'; a.setAttribute('aria-label',on?'Keluar dari layar penuh':'Tampilkan peta layar penuh'); a.setAttribute('aria-pressed',String(on)); }
  if(pm.map){ setTimeout(()=>pm.map.invalidateSize(),60); setTimeout(()=>pm.map.invalidateSize(),350); }
}
document.addEventListener('fullscreenchange',fsSync); document.addEventListener('webkitfullscreenchange',fsSync);
document.addEventListener('keydown',e=>{ if(e.key==='Escape'){ const el=$('#peta-box'); if(el&&el.classList.contains('peta-fs')) fsCss(false); } });

function initPeta(){
  if(pm.map||typeof L==='undefined') return;
  const el=$('#peta-map'); if(!el) return;
  const c=st.spot?[st.spot.la,st.spot.lo]:[-8.43,112.69];
  const map=L.map(el,{center:c,zoom:11,minZoom:4,maxZoom:15,zoomControl:true,attributionControl:true,worldCopyJump:true});
  const wms=(layer)=>L.tileLayer.wms(GEBCO_WMS,{layers:layer,format:'image/png',transparent:false,version:'1.3.0',attribution:GEBCO_ATTR,maxZoom:15,tileSize:256,crossOrigin:false});
  const relief=wms('GEBCO_LATEST'), warna=wms('GEBCO_LATEST_2');
  const osm=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© kontributor OpenStreetMap'});
  relief.addTo(map);
  map.createPane('cmems').style.zIndex=405; map.createPane('zona').style.zIndex=407; map.getPane('zona').style.pointerEvents='none'; map.createPane('ktlines').style.zIndex=410; map.getPane('cmems').style.pointerEvents='none'; map.getPane('ktlines').style.pointerEvents='none';
  pm.canvasR=L.canvas({padding:0.3,pane:'ktlines'}); pm.fill=L.layerGroup().addTo(map); pm.lineL=L.layerGroup().addTo(map); pm.labL=L.layerGroup().addTo(map);
  L.control.layers({'GEBCO relief':relief,'GEBCO warna':warna,'Peta jalan (OSM)':osm},{'Dasar laut ETOPO (warna + relief)':pm.fill,'Garis kontur':pm.lineL,'Angka kedalaman':pm.labL},{collapsed:true,position:'topright'}).addTo(map);
  new FsCtl().addTo(map);
  L.control.scale({imperial:false,position:'topleft'}).addTo(map);
  pm.allLayer=L.layerGroup().addTo(map); pm.spotLayer=L.layerGroup().addTo(map); pm.meLayer=L.layerGroup().addTo(map);
  SPOTS.forEach(s=>{
    const m=L.circleMarker([s.la,s.lo],{bubblingMouseEvents:false,radius:5,color:'#18412D',weight:1.5,fillColor:'#F7F1E2',fillOpacity:1});
    m.bindPopup(()=>spotPopup(s)); m.addTo(pm.allLayer);
  });
  map.on('click',e=>{ if(pm.prof.on) profTap(e.latlng); else tapDepth(e.latlng); });
  map.on('moveend',()=>{ clearTimeout(pm.ktTimer); pm.ktTimer=setTimeout(()=>{ loadKontur(); if(pm.cm==='zpi') zonaLoad(); },350); });
  map.on('zoomend',()=>drawLabels());
  { let tk=0; map.on('move',()=>{ if(!tk) tk=requestAnimationFrame(()=>{ tk=0; petaTengah(); }); }); }
  map.on('popupopen',e=>{ const b=e.popup.getElement()&&e.popup.getElement().querySelector('[data-pick]'); if(b) b.addEventListener('click',()=>{ const s=SPOTS.find(x=>x.id===b.dataset.pick); if(s){ map.closePopup(); chooseSpot(s); } }); });
  map.attributionControl.setPrefix('');
  pm.map=map; if(location.hash==='#uji') window.__pm=pm;
  refreshPeta(true);
  loadKontur(); loadLocal(); nvInit();
}
/* Grid offline Jawa Timur: tertanam di berkas HTML (versi offline) atau berkas data situs (di-cache service worker) */
async function loadLocal(){
  if(pm.localTried) return; pm.localTried=true;
  try{
    let bytes=null; const el=document.getElementById('kt-local');
    if(el&&el.textContent.trim()){ const b=atob(el.textContent.trim()); bytes=new Uint8Array(b.length); for(let i=0;i<b.length;i++) bytes[i]=b.charCodeAt(i); }
    else if(location.protocol!=='file:'){ const r=await fetch('data/batimetri-jatim.bin'); if(r.ok) bytes=new Uint8Array(await r.arrayBuffer()); }
    if(!bytes) return;
    pm.local=await ktLocalDecode(bytes); pm.gridBox=null; loadKontur(); petaTengah();
  }catch(_){ pm.local=null; }
}
function spotPopup(s){
  const cur=st.spot&&st.spot.id===s.id;
  return '<div class="pop"><b>'+esc(s.n)+'</b><br><span class="muted">'+esc(s.p)+'</span><br><span class="num">'+s.la.toFixed(4)+', '+s.lo.toFixed(4)+'</span>'
    +(cur?'<br><span class="tag on" style="margin-top:6px">Titik terpilih</span>':'<br><button class="pop-btn" data-pick="'+s.id+'">Pilih titik ini</button>')+'</div>';
}
function refreshPeta(recenter){
  if(!pm.map) return;
  pm.spotLayer.clearLayers(); pm.meLayer.clearLayers();
  if(st.spot){
    const s=st.spot;
    L.circleMarker([s.la,s.lo],{bubblingMouseEvents:false,radius:10,color:'#fff',weight:3,fillColor:'#EE4129',fillOpacity:1}).bindPopup(()=>spotPopup(s)).bindTooltip(s.n,{permanent:true,direction:'top',offset:[0,-10],className:'spot-tip'}).addTo(pm.spotLayer);
  }
  if(st.gps) L.circleMarker([st.gps.lat,st.gps.lon],{bubblingMouseEvents:false,radius:7,color:'#fff',weight:2,fillColor:'#3B6EA8',fillOpacity:1}).bindTooltip('Posisi Anda',{direction:'top',offset:[0,-6]}).addTo(pm.meLayer);
  if(recenter&&st.spot) pm.map.setView([st.spot.la,st.spot.lo],Math.max(pm.map.getZoom(),11));
  petaTengah();
}
/* Kedalaman, jarak, dan arah titik di tengah peta dari dermaga; dihitung dari grid yang sudah ada, tanpa permintaan jaringan */
function petaTengah(){
  const el=$('#tp-isi'); if(!el||!pm.map) return; const c=pm.map.getCenter(), lon=((c.lng+540)%360)-180, z=nvDepthAt(c.lat,lon), d=nvDermaga(), km=d?haversineKm(d.lat,d.lon,c.lat,lon):null, br=d?nvBear(d.lat,d.lon,c.lat,lon):null, darat=z!=null&&z>=0;
  const k=(a,b)=>'<div><b class="num">'+a+'</b><span>'+b+'</span></div>';
  el.innerHTML=k(z==null?'–':darat?'Darat':Math.round(-z).toLocaleString('id-ID')+' m',z==null?'kedalaman belum ada':darat?'geser peta ke laut':'kedalaman')+k(km==null?'–':kmTxt(km),'dari dermaga')+k(km==null||km<0.05?'–':Math.round(br)+'°',km==null||km<0.05?'arah':'ke '+arahTxt(br));
  ['tp-go','tp-save'].forEach(id=>{ const b=document.getElementById(id); b.dataset.lat=c.lat.toFixed(6); b.dataset.lon=lon.toFixed(6); b.disabled=darat; });
}
/* Kedalaman/elevasi di titik yang diketuk: GEBCO 2020 lewat Open Topo Data (sel ±450 m) */
async function tapDepth(ll){
  const id=++pm.depthReq, lat=ll.lat, lon=((ll.lng+540)%360)-180; pm.lastTap=ll;
  const head='<div class="pop"><span class="num">'+lat.toFixed(4)+', '+lon.toFixed(4)+'</span><br>';
  let dep='<span class="muted">Mengambil kedalaman…</span>', cond='', v=null;
  const show=()=>{ if(id===pm.depthReq) pop.setContent(head+dep+cond+nvTapActs(lat,lon)+'</div>'); };
  const pop=L.popup({maxWidth:260,autoPanPadding:[12,12]}).setLatLng(ll).setContent(head+dep+'</div>').openOn(pm.map);
  const gv=pm.grid?ktSample(pm.grid,lat,lon):null;
  if(gv!=null){ v=gv; const bat=pm.grid.local&&pm.grid.bLon&&lon<=pm.grid.bLon; dep=depthHtml(gv)+'<br><span class="muted">'+(bat?'BATNAS (BIG), sel ±180 m':pm.grid.src?pm.grid.src+', sel ±450 m':'ETOPO 2022, sel ±450 m')+'</span>'; }
  else{
    const key='dep:'+lat.toFixed(3)+','+lon.toFixed(3), c=store.get(key);
    v=c!=null?c:null;
    if(v==null){
      const urls=[location.protocol==='https:'?'/api/kedalaman?lat='+lat.toFixed(5)+'&lon='+lon.toFixed(5):null,'https://api.opentopodata.org/v1/gebco2020?locations='+lat.toFixed(5)+','+lon.toFixed(5)].filter(Boolean);
      for(const u of urls){ try{ const j=await getJson(u); const e=j&&j.results&&j.results[0]&&j.results[0].elevation; if(e!=null&&isFinite(e)){ v=e; break; } }catch(_){} }
      if(v!=null) store.set(key,v);
    }
    dep=v==null?'<span class="warn-t">Kedalaman tidak bisa diambil.</span>':depthHtml(v)+'<br><span class="muted">GEBCO 2020, sel ±450 m</span>';
  }
  const panel=$('#peta-cond');
  if(v!=null&&v>=0){ if(panel){ panel.hidden=true; panel.innerHTML=''; } show(); return; }   /* daratan: tanpa kondisi air */
  const tit='<div class="cw-t"><b>Kondisi air di titik</b> <span class="num muted">'+lat.toFixed(4)+', '+lon.toFixed(4)+'</span></div>';
  cond='<div class="pop-cw muted">Mengambil kondisi air…</div>'; show();
  if(panel){ panel.hidden=false; panel.innerHTML=tit+'<p class="muted">Mengambil kondisi air…</p>'; }
  if(fsOn()) sheetOpen(true);
  let o=null; const cmP=fetchCm(lat,lon,pm.cmDay).catch(()=>null);
  try{ o=await fetchCond(lat,lon); }catch(_){}
  if(id!==pm.depthReq) return;
  if(!o){ cond='<div class="pop-cw warn-t">Kondisi air perlu sinyal internet.</div>'; const cm=await cmP; if(id!==pm.depthReq) return; if(panel) panel.innerHTML=tit+(cm&&cm.any?cmHtml(cm,null,bmNear(lat,lon),v!=null?-v:null):'<p class="warn-t">Kondisi air perlu sinyal internet. Kedalaman tetap tersedia tanpa sinyal.</p>'); show(); return; }
  const c=condHtml(o);
  cond='<div class="pop-cw">'+c.short+'<br><span class="muted">Rincian di bawah peta</span></div>';
  if(panel) panel.innerHTML=tit+c.full+'<div id="cm-box"><p class="muted">Mengambil data Copernicus…</p></div>';
  show();
  const cm=await cmP; if(id!==pm.depthReq) return; const box=$('#cm-box'); if(box) box.innerHTML=cmHtml(cm,o,bmNear(lat,lon),v!=null?-v:null);
}
/* ---------- Copernicus Marine (WMTS, tanpa akun): lapisan peta dan nilai di titik ---------- */
const CM_BASE='https://wmts.marine.copernicus.eu/teroWmts/';
const CM_PHY='GLOBAL_ANALYSISFORECAST_PHY_001_024/cmems_mod_glo_phy';
const CM_EL={0:'-0.49402499198913574',10:'-9.572997093200684',30:'-29.444730758666992',50:'-47.37369155883789',100:'-92.3260726928711'};
const CM={
  chl:{layer:'OCEANCOLOUR_GLO_BGC_L4_NRT_009_102/cmems_obs-oc_glo_bgc-plankton_nrt_l4-gapfree-multi-4km_P1D_202311/CHL',style:'cmap:algae,logScale',nama:'Klorofil, satelit harian 4 km'},
  sst:{layer:'SST_GLO_SST_L4_NRT_OBSERVATIONS_010_001/METOFFICE-GLO-SST-L4-NRT-OBS-SST-V2/analysed_sst',style:'cmap:thermal',nama:'Suhu permukaan, satelit OSTIA harian'},
  cur:{layer:CM_PHY+'-cur_anfc_0.083deg_P1D-m_202406/sea_water_velocity',style:'cmap:speed,vectorStyle:solidAndVector',nama:'Arus permukaan, model harian ±9 km'},
  tem:{layer:CM_PHY+'-thetao_anfc_0.083deg_P1D-m_202406/thetao',style:'cmap:thermal',nama:'Suhu air, model harian ±9 km',model:1},
  wav:{layer:'GLOBAL_ANALYSISFORECAST_WAV_001_027/cmems_mod_glo_wav_anfc_0.083deg_PT3H-i_202411/VHM0',style:'cmap:amp',nama:'Tinggi gelombang, model 3-jam ±9 km',model:1,h3:1},
  mld:{layer:CM_PHY+'_anfc_0.083deg_P1D-m_202406/mlotst',style:'cmap:deep',nama:'Kedalaman lapisan campuran',model:1}
};
CM.cur.model=1;
/* Tanggal model (0 = hari ini) untuk penggeser waktu: rata-rata harian 00 UTC, gelombang pukul 06 UTC (13.00 WIB) */
function cmDate(k){ const d=new Date(); d.setDate(d.getDate()+(k||0)); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); }
function cmTime(c,k){ return c&&c.model?cmDate(k)+(c.h3?'T06:00:00Z':'T00:00:00Z'):null; }
const cmEnc=encodeURIComponent;
function cmPick(v){ if(!v) return null; if(v[0]==='t') return {...CM.tem,el:CM_EL[+v.slice(1)],dep:+v.slice(1)}; return CM[v]||null; }
function cmUI(){
  const sel=$('#cm-sel'); if(!sel) return; sel.value=pm.cm||'';
  document.querySelectorAll('[data-act=lapis]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.cm===(pm.cm||''))));
  const c=cmPick(pm.cm), leg=$('#cm-leg');
  const tm=$('#cm-time'); if(tm){ tm.hidden=!(c&&c.model); const r=$('#cm-day'); if(r) r.value=String(pm.cmDay); cmDayLbl(); }
  if(pm.cm==='zpi'){ if(leg){ leg.hidden=false; leg.innerHTML=zonaLegend(); } if(pm.cmLayer){ pm.cmLayer.remove(); pm.cmLayer=null; } zonaLoad(); return; }
  zonaClear();
  if(leg){ if(c){ leg.hidden=false; leg.innerHTML='<img alt="Legenda '+esc(c.nama)+'" src="'+CM_BASE+'?SERVICE=WMTS&REQUEST=GetLegend&LAYER='+cmEnc(c.layer)+'&STYLE='+cmEnc(c.style)+'&FORMAT=image%2Fsvg%2Bxml"><span class="muted">'+esc(c.nama+(c.dep!=null?' · kedalaman '+c.dep+' m':''))+' · Copernicus Marine</span>'; } else { leg.hidden=true; leg.innerHTML=''; } }
  cmLayer();
}
function cmDayLbl(){ const o=$('#cm-day-o'); if(!o) return; const k=pm.cmDay||0; o.textContent=k===0?'Hari ini':(()=>{ const d=new Date(cmDate(k)+'T00:00:00Z'); return ['Min','Sen','Sel','Rab','Kam','Jum','Sab'][d.getUTCDay()]+' '+d.getUTCDate()+' '+['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'][d.getUTCMonth()]; })(); }
function setCmDay(k){ pm.cmDay=Math.max(0,Math.min(9,+k||0)); cmDayLbl(); cmLayer(); const pc=$('#peta-cond'); if(pc&&!pc.hidden&&pm.lastTap) tapDepth(pm.lastTap); }
function cmTileUrl(c,k,z,x,y){ const t=cmTime(c,k);
  return CM_BASE+'?service=WMTS&version=1.0.0&request=GetTile&layer='+cmEnc(c.layer)+'&style='+cmEnc(c.style)+'&tilematrixset=EPSG%3A3857&tilematrix='+z+'&tilerow='+y+'&tilecol='+x+'&format=image%2Fpng'+(c.el?'&elevation='+c.el:'')+(t?'&time='+cmEnc(t):''); }
function cmLayer(){
  if(!pm.map) return;
  if(pm.cmLayer){ pm.cmLayer.remove(); pm.cmLayer=null; }
  const c=cmPick(pm.cm); if(!c) return;
  const url=cmTileUrl(c,pm.cmDay,'{z}','{x}','{y}');
  pm.cmLayer=L.tileLayer(url,{pane:'cmems',opacity:0.8,maxNativeZoom:10,maxZoom:19,attribution:'Data laut: Copernicus Marine Service'}).addTo(pm.map);
}
function setCm(v){ pm.cm=v||''; store.set('petaCm',pm.cm); cmUI(); }
/* Nilai di titik: GetFeatureInfo pada ubin zoom 8 */
function cmQuery(c,lat,lon,el,t){
  const z=8, n=2**z, fx=(lon+180)/360*n, r=lat*Math.PI/180, fy=(1-Math.log(Math.tan(r)+1/Math.cos(r))/Math.PI)/2*n;
  return 'service=WMTS&version=1.0.0&request=GetFeatureInfo&layer='+cmEnc(c.layer)+'&tilematrixset=EPSG%3A3857&tilematrix='+z+'&tilerow='+Math.floor(fy)+'&tilecol='+Math.floor(fx)+'&i='+Math.floor((fx%1)*256)+'&j='+Math.floor((fy%1)*256)+'&infoformat=application%2Fjson'+(el?'&elevation='+el:'')+(t?'&time='+cmEnc(t):'');
}
async function cmGet(q){
  const tries=[()=>getJson(CM_BASE+'?'+q)]; if(location.protocol!=='file:') tries.push(()=>getJson('/api/cmems?'+q));
  for(const t of tries){ try{ const j=await t(); const p=j&&j.features&&j.features[0]&&j.features[0].properties; if(p) return p; }catch(_){} }
  return null;
}
async function fetchCm(lat,lon,day){
  day=day||0; const k=lat.toFixed(2)+','+lon.toFixed(2)+'@'+Math.floor(Date.now()/10800000)+'d'+day; pm.cmCache=pm.cmCache||new Map();
  if(pm.cmCache.has(k)) return pm.cmCache.get(k);
  const deps=[0,10,30,50,100], T=c=>cmTime(c,day);
  const res=await Promise.all([cmGet(cmQuery(CM.chl,lat,lon)),cmGet(cmQuery(CM.sst,lat,lon)),cmGet(cmQuery(CM.cur,lat,lon,null,T(CM.cur))),cmGet(cmQuery(CM.wav,lat,lon,null,T(CM.wav))),cmGet(cmQuery(CM.mld,lat,lon,null,T(CM.mld)))].concat(deps.map(d=>cmGet(cmQuery(CM.tem,lat,lon,CM_EL[d],T(CM.tem))))));
  const val=p=>p&&p.value!=null&&isFinite(p.value)?+p.value:null;
  let sst=val(res[1]); if(sst!=null&&sst>100) sst-=273.15;            /* OSTIA dalam kelvin */
  const cu=res[2], out={day,chl:val(res[0]),sst,cur:val(cu),cu:cu&&cu.component1Value,cv:cu&&cu.component2Value,wav:val(res[3]),mld:val(res[4]),prof:deps.map((d,i)=>({d,t:val(res[5+i])})).filter(x=>x.t!=null)};
  out.any=out.chl!=null||out.sst!=null||out.cur!=null||out.prof.length>0||out.wav!=null;
  if(out.chl!=null&&out.prof.length) pm.cmCache.set(k,out); return out;   /* hasil sebagian tidak disimpan */
}
function cmHtml(o,cond,bmE,dep){
  const day=o&&o.day||pm.cmDay||0, tgl=day?' · '+($('#cm-day-o')?$('#cm-day-o').textContent:cmDate(day)):'';
  const wc=waveCheckHtml([{n:'Open-Meteo',v:cond&&cond.wave,now:1},{n:'BMKG',v:bmE&&bmE.wave,now:1},{n:'Copernicus',v:o&&o.wav}],day);
  if(!o||!o.any) return '<div class="cm-sec"><div class="cw-h">Copernicus Marine</div><p class="muted">Data Copernicus tidak tersedia di titik ini (dekat pantai atau tanpa sinyal).</p>'+wc+'</div>';
  const row=(l,v)=>'<div class="cw-r"><span>'+l+'</span><b>'+v+'</b></div>';
  let h='<div class="cm-sec"><div class="cw-h">Copernicus Marine · harian'+esc(tgl)+'</div>';
  if(o.chl!=null) h+=row('Klorofil',fx1(o.chl,2)+' mg/m³ <small>'+chlTxt(o.chl)+'</small>');
  if(o.sst!=null) h+=row('Suhu permukaan (satelit)',fx1(o.sst)+' °C');
  if(o.cur!=null){ const dir=Math.atan2(o.cu||0,o.cv||0)*180/Math.PI; h+=row('Arus (rata-rata harian)',panah(dir)+' '+fx1(o.cur*1.94384)+' knot <small>menuju '+arahTxt(dir)+'</small>'); }
  if(o.wav!=null) h+=row('Gelombang (model)',fx1(o.wav)+' m');
  if(o.prof.length) h+=row('Suhu per kedalaman',o.prof.map(x=>x.d+' m <b>'+fx1(x.t)+'°</b>').join(' · '));
  if(o.mld!=null) h+=row('Lapisan campuran',fx1(o.mld,0)+' m');
  h+=umpanHtml(o,{dep})+wc;
  return h+'<p class="cw-src muted">Sumber: Copernicus Marine Service (satelit klorofil 4 km, OSTIA, model fisika & gelombang global ±9 km).'+(day?' Klorofil dan suhu satelit selalu data terbaru; arus, gelombang, dan suhu bawah permukaan untuk tanggal terpilih.':'')+'</p></div>';
}
/* ---------- Kondisi air di titik yang diketuk (Open-Meteo, model MeteoFrance & cuaca) ---------- */
const ARAH=['Utara','Timur Laut','Timur','Tenggara','Selatan','Barat Daya','Barat','Barat Laut'];
function arahTxt(deg){ return ARAH[Math.round(((deg%360)+360)%360/45)%8]; }
function panah(deg){ return '<span class="cw-ar" style="transform:rotate('+Math.round(deg)+'deg)" aria-hidden="true">↑</span>'; }
const fx1=(x,d)=>x==null?'—':(+x).toFixed(d==null?1:d).replace('.',',');
async function fetchCond(lat,lon){
  const k=lat.toFixed(2)+','+lon.toFixed(2)+'@'+Math.floor(Date.now()/1800000); pm.condCache=pm.condCache||new Map();
  if(pm.condCache.has(k)) return pm.condCache.get(k);
  const ll='latitude='+lat.toFixed(4)+'&longitude='+lon.toFixed(4)+'&timezone=auto';
  const mu='https://marine-api.open-meteo.com/v1/marine?'+ll+'&current=wave_height,wave_direction,wave_period,swell_wave_height,swell_wave_direction,swell_wave_period,ocean_current_velocity,ocean_current_direction,sea_surface_temperature,sea_level_height_msl&hourly=sea_level_height_msl&past_hours=2&forecast_hours=4';
  const wu='https://api.open-meteo.com/v1/forecast?'+ll+'&current=temperature_2m,wind_speed_10m,wind_direction_10m,wind_gusts_10m,weather_code,pressure_msl&wind_speed_unit=kn';
  const [m,w]=await Promise.all([getJson(mu),getJson(wu).catch(()=>null)]);
  const c=m&&m.current||{}, h=m&&m.hourly||{}, wc=w&&w.current||{};
  let trend=null;
  if(h.time&&h.sea_level_height_msl){
    const t=h.time.map(parseLocal), now=Date.now()+(m.utc_offset_seconds||0)*1000; let i=t.findIndex(x=>x>now); if(i<1) i=1;   /* waktu lokal dibaca sebagai UTC, jadi geser 'sekarang' */
    const a=h.sea_level_height_msl[i-1], b=h.sea_level_height_msl[Math.min(i,t.length-1)];
    if(a!=null&&b!=null) trend={dh:b-a, lvl:c.sea_level_height_msl};
  }
  const out={time:c.time||wc.time, cur:c.ocean_current_velocity, curDir:c.ocean_current_direction, sst:c.sea_surface_temperature,
    wave:c.wave_height, waveDir:c.wave_direction, waveT:c.wave_period, sw:c.swell_wave_height, swDir:c.swell_wave_direction, swT:c.swell_wave_period,
    trend, wind:wc.wind_speed_10m, windDir:wc.wind_direction_10m, gust:wc.wind_gusts_10m, air:wc.temperature_2m, code:wc.weather_code};
  pm.condCache.set(k,out); return out;
}
function condHtml(o){
  const row=(lbl,val)=>'<div class="cw-r"><span>'+lbl+'</span><b>'+val+'</b></div>';
  const noSea=o.cur==null&&o.sst==null&&o.wave==null;
  if(noSea&&o.wind==null) return {full:'<p class="muted">Data kondisi air tidak tersedia di titik ini (terlalu dekat pantai untuk model). Coba ketuk sedikit lebih ke tengah.</p>',short:'Data kondisi air tidak tersedia di titik ini'};
  let lv='aman', why=[];
  if(o.code!=null&&o.code>=95){lv='bahaya';why.push('badai petir');}
  if(o.wave!=null&&o.wave>=2.5){lv='bahaya';why.push('gelombang tinggi');}
  else if(o.wave!=null&&o.wave>=1.25){ if(o.wind!=null&&o.wind>15){lv='bahaya';why.push('gelombang + angin');} else {if(lv==='aman')lv='waspada';why.push('gelombang '+fx1(o.wave)+' m');} }
  if(o.wind!=null&&o.wind>15&&!(o.wave!=null&&o.wave>=1.25)){if(lv==='aman')lv='waspada';why.push('angin kencang');}
  if(o.gust!=null&&o.gust>=25){if(lv==='aman')lv='waspada';why.push('hembusan kencang');}
  const jam=o.time?o.time.slice(11,16):'';
  let h='<div class="cw"><div class="cw-h">Perkiraan'+(jam?' pukul '+jam:'')+' <span class="tag '+(lv==='aman'?'ok':lv==='waspada'?'warn':'bad')+'">'+(lv==='aman'?'Aman':lv==='waspada'?'Waspada':'Bahaya')+'</span></div>';
  if(noSea) h+='<p class="muted">Data laut tidak tersedia di titik ini (terlalu dekat pantai untuk model). Coba ketuk sedikit lebih ke tengah.</p>';
  else{
    if(o.cur!=null) h+=row('Arus',panah(o.curDir||0)+' '+fx1(o.cur/1.852)+' knot <small>('+fx1(o.cur/3.6,2)+' m/s) menuju '+arahTxt(o.curDir||0)+'</small>');
    if(o.sst!=null) h+=row('Suhu air',fx1(o.sst)+' °C'+(o.sst>=24&&o.sst<=32?' <small>hangat</small>':o.sst<24?' <small>dingin</small>':''));
    if(o.wave!=null) h+=row('Gelombang',panah((o.waveDir||0)+180)+' '+fx1(o.wave)+' m <small>dari '+arahTxt(o.waveDir||0)+(o.waveT!=null?', '+fx1(o.waveT,0)+' dtk':'')+'</small>');
    if(o.sw!=null) h+=row('Alun (swell)',fx1(o.sw)+' m <small>dari '+arahTxt(o.swDir||0)+(o.swT!=null?', '+fx1(o.swT,0)+' dtk':'')+'</small>');
    if(o.trend) h+=row('Pasang surut',(Math.abs(o.trend.dh)<0.02?'hampir diam (puncak/lembah)':o.trend.dh>0?'air naik':'air turun')+' <small>'+(o.trend.dh>=0?'+':'')+fx1(o.trend.dh*100,0)+' cm/jam</small>');
  }
  if(o.wind!=null) h+=row('Angin',panah((o.windDir||0)+180)+' '+fx1(o.wind,0)+' knot <small>dari '+arahTxt(o.windDir||0)+(o.gust!=null?', hembusan '+fx1(o.gust,0):'')+'</small>');
  if(o.air!=null) h+=row('Suhu udara',fx1(o.air)+' °C');
  if(why.length) h+='<p class="cw-why">'+esc(why.join(', '))+'</p>';
  h+='<p class="cw-src muted">Perkiraan model Open-Meteo (laut: MeteoFrance, sel ±8 km). Di dekat pantai kurang akurat, bukan untuk navigasi.</p></div>';
  const tg='<span class="tag '+(lv==='aman'?'ok':lv==='waspada'?'warn':'bad')+'">'+(lv==='aman'?'Aman':lv==='waspada'?'Waspada':'Bahaya')+'</span>';
  const sh=noSea?'Data laut tidak tersedia di titik ini '+tg:[o.cur!=null?'Arus '+fx1(o.cur/1.852)+' kn':null,o.sst!=null?fx1(o.sst)+' °C':null,o.wave!=null?'ombak '+fx1(o.wave)+' m':null].filter(Boolean).join(' · ')+' '+tg;
  return {full:h,short:sh};
}
function depthHtml(v){
  if(v>=0) return 'Daratan, elevasi <b class="num">'+Math.round(v).toLocaleString('id-ID')+' m</b>';
  const d=-v, lv=[0].concat(KT_LEVELS), lo=lv.filter(x=>x<=d).pop(), hi=lv.find(x=>x>d);
  return 'Kedalaman <b class="num">±'+Math.round(d).toLocaleString('id-ID')+' m</b>'+(hi!=null?'<br><span class="muted">di antara kontur '+lo.toLocaleString('id-ID')+'–'+hi.toLocaleString('id-ID')+' m</span>':'');
}
function renderPeta(){
  const box=$('#peta'); if(!box) return;
  if(!box.dataset.ready){
    const lp=(v,n)=>'<button type="button" data-act="lapis" data-cm="'+v+'">'+n+'</button>';
    box.innerHTML='<div class="lapis" role="group" aria-label="Lapisan peta">'+lp('','Kontur')+lp('sst','Suhu')+lp('chl','Klorofil')+'</div>'
      +'<div id="peta-box" class="peta-box"><div class="peta-wadah"><div id="peta-map" class="map" role="region" aria-label="Peta kontur bawah laut"></div><svg class="bidik" viewBox="0 0 44 44" width="44" height="44" aria-hidden="true"><path d="M22 2v12M22 30v12M2 22h12M30 22h12"/><path d="M22 2v12M22 30v12M2 22h12M30 22h12"/></svg></div>'
      +'<div id="peta-sheet" class="peta-sheet" hidden><button type="button" class="sheet-h" data-act="sheet" aria-expanded="false" aria-controls="sheet-body"><span>Navigasi, data laut, dan kondisi air</span><span class="sheet-ar" aria-hidden="true">▴</span></button><div id="sheet-body" class="sheet-body" hidden></div></div></div>'
      +'<div id="cm-leg" class="cm-leg" hidden></div>'
      +'<section id="peta-tengah" class="tengah-p" aria-labelledby="tp-h"><h1 id="tp-h">Titik di tengah peta</h1><div id="tp-isi" class="tp-g"></div><div class="tp-b"><button type="button" class="primary" id="tp-go" data-act="nv-go">Arahkan ke sini</button><button type="button" id="tp-save" data-act="nv-save">Simpan titik</button></div><p id="tp-st" class="xs muted" role="status">Bentuk umum dasar laut, bukan peta navigasi resmi. Ketuk peta untuk melihat arus, suhu, dan gelombang di titik itu.</p></section>'
      +'<div id="peta-cond" class="cw-panel" hidden aria-live="polite"></div>'
      +'<div id="nav-card" class="card nav-card"></div>'
      +'<details class="card br" id="peta-umpan"><summary>Suhu air dan kedalaman umpan</summary><div id="peta-umpan-isi"></div></details>'
      +'<details class="card br" id="peta-alat"><summary>Lapisan lain, profil, dan legenda</summary>'
      +'<div id="cm-sel-g" class="seg-gaya cm-sel"><label for="cm-sel">Data laut</label><select id="cm-sel"><option value="">Tidak ada</option><option value="chl">Klorofil (makanan ikan)</option><option value="sst">Suhu permukaan (satelit)</option><option value="cur">Arus permukaan</option><option value="t10">Suhu air 10 m</option><option value="t30">Suhu air 30 m</option><option value="t50">Suhu air 50 m</option><option value="t100">Suhu air 100 m</option><option value="wav">Tinggi gelombang</option><option value="zpi">Zona potensi ikan (gabungan)</option></select></div>'
      +'<div id="cm-time" class="seg-gaya cm-time" hidden><label for="cm-day">Tanggal</label><input type="range" id="cm-day" min="0" max="9" step="1" value="0" aria-describedby="cm-day-o"><output id="cm-day-o">Hari ini</output></div>'
      +'<div id="peta-gaya-g" class="seg-gaya" role="group" aria-label="Gaya peta kontur"><span>Gaya</span><button data-act="peta-gaya" data-gaya="pita">Pita warna</button><button data-act="peta-gaya" data-gaya="relief">Relief</button></div>'
      +'<div class="actions"><button data-act="peta-profil" id="btn-prof">Profil kedalaman</button><button data-act="peta-pusat">Ke titik terpilih</button><button data-act="peta-saya">Ke posisi saya</button></div>'
      +'<div id="peta-prof" hidden></div>'
      +'<p id="peta-kt" class="kt-status muted" role="status"></p><div id="kt-legbox"></div></details>';
    box.dataset.ready='1';
  }
  initPeta(); gayaUI(); cmUI(); if(pm.map){ nvSavedDraw(); nvCard(); nvHud(); }
  if(pm.map){ setTimeout(()=>{ pm.map.invalidateSize(); loadKontur(); },0); refreshPeta(false); }
  { const u=$('#peta-umpan-isi'); if(u) u.innerHTML=cmSpotHtml(); }
}
function gayaUI(){
  document.querySelectorAll('[data-act=peta-gaya]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.gaya===pm.style)));
  const lb=$('#kt-legbox'); if(lb) lb.innerHTML=pm.style==='pita'?ktLegendPita():ktLegend();
}
function setGaya(s){ if(s!=='pita'&&s!=='relief') return; pm.style=s; store.set('petaGaya',s); gayaUI(); if(pm.grid) drawKontur(); }
function ktLegendPita(){
  const rgb=c=>'rgb('+c.map(Math.round).join(',')+')';
  const rows=KT_BANDS.filter(b=>b[1]<=3000).map(([a,b,c0,c1])=>'<li><i class="kt-sw" style="background:linear-gradient(90deg,'+rgb(c0)+','+rgb(c1)+')"></i>'+a.toLocaleString('id-ID')+'–'+b.toLocaleString('id-ID')+' m</li>').join('');
  return '<div class="kt-leg"><ul class="kt-bands">'+rows+'<li><i class="kt-sw" style="background:'+rgb(KT_BANDS[KT_BANDS.length-1][2])+'"></i>lebih dari 3.000 m</li></ul>'
    +'<p class="muted">Tiap pita pekat di sisi dangkal dan memudar ke sisi dalam; pita putih adalah jeda. Garis tipis tiap 2 m sampai 50 m, tiap 10 m sampai 200 m, lalu makin jarang; garis tebal berangka = kontur utama. Garis rapat berarti dasar laut curam (tubir). Data: BATNAS (BIG, sel ±180 m) untuk Jawa Timur saat offline, di luar itu ETOPO 2022 NOAA (sel ±450 m). Bukan untuk navigasi.</p></div>';
}
function ktLegend(){
  const sw=d=>{ const c=ktSeaColor(d); return 'rgb('+c.map(Math.round).join(',')+')'; };
  const stops=[0,10,30,100,200,500,1000,2000,4000];
  return '<div class="kt-leg"><div class="kt-grad" style="background:linear-gradient(90deg,'+stops.map(sw).join(',')+')"></div>'
    +'<div class="kt-ticks num">'+stops.map(d=>'<span>'+(d>=1000?(d/1000)+' rb':d)+'</span>').join('')+'</div>'
    +'<ul class="kt-lines"><li><i style="border-color:#18412D;border-top-width:3px"></i>Garis pantai (0 m)</li><li><i style="border-color:#0E6B6B"></i>Dangkal, sampai 30 m</li><li><i style="border-color:#1D5A8A"></i>30–200 m (paparan dan lereng atas)</li><li><i style="border-color:#22407A"></i>200–1.000 m</li><li><i style="border-color:#1A2B5C"></i>Lebih dari 1.000 m</li></ul>'
    +'<p class="muted">Garis tebal = kontur utama (10, 20, 50, 100, 200, 500, 1.000 m …) dan diberi angka. Garis rapat berarti dasar laut curam (tubir). Data: BATNAS (BIG, sel ±180 m) untuk Jawa Timur saat offline, di luar itu ETOPO 2022 NOAA (sel ±450 m). Bentuk umum dasar laut, bukan untuk navigasi.</p></div>';
}
/* ---------- Kontur: ambil grid area layar, gambar ---------- */
function ktStatus(t,warn){ const e=$('#peta-kt'); if(e){ e.textContent=t; e.classList.toggle('warn-t',!!warn); } }
function loadKontur(){
  const map=pm.map; if(!map||$('#peta').hidden) return;
  if(map.getZoom()<8){ ktStatus('Perbesar peta untuk melihat kontur bawah laut.'); return; }
  const b=map.getBounds().pad(0.25), c=map.getCenter(), MAX=1.0, snap=v=>Math.round(v*20)/20;
  let s=b.getSouth(), n=b.getNorth(), w=b.getWest(), e=b.getEast();
  if(n-s>MAX){ s=c.lat-MAX/2; n=c.lat+MAX/2; } if(e-w>MAX){ w=c.lng-MAX/2; e=c.lng+MAX/2; }
  s=Math.max(-89.9,snap(s-0.025)); n=Math.min(89.9,snap(n+0.025)); w=snap(w-0.025); e=snap(e+0.025);
  if(w<-180||e>180){ ktStatus('Kontur belum tersedia di garis bujur 180°.'); return; }
  const stride=Math.max(1,Math.ceil(Math.max(n-s,e-w)/KT_STEP/110));
  if(ktLocalHas(pm.local,c.lat,c.lng)){
    const L=pm.local, lst=Math.max(1,Math.ceil(Math.max(n-s,e-w)/L.step/160)), cs=Math.max(s,L.lat0), cn=Math.min(n,L.lat1), cw=Math.max(w,L.lon0), ce=Math.min(e,L.lon1);
    const lk='L'+[cs,cn,cw,ce,lst].map(v=>+v.toFixed(3)).join(',');
    if(pm.gridKey===lk) return;
    const g=ktLocalSub(L,cs,cn,cw,ce,lst);
    if(g){ ++pm.ktReq; useGrid(g,{s:cs,n:cn,w:cw,e:ce,st:lst,local:true},lk); return; }
  }
  const gb=pm.gridBox;
  if(gb&&!gb.local&&gb.s<=b.getSouth()&&gb.n>=b.getNorth()&&gb.w<=b.getWest()&&gb.e>=b.getEast()&&gb.st<=stride) return;
  const key=[s,n,w,e,stride].map(v=>+v.toFixed(3)).join(',');
  const id=++pm.ktReq;
  if(pm.cache.has(key)){ useGrid(pm.cache.get(key),{s,n,w,e,st:stride},key); return; }
  ktStatus('Mengambil data kedalaman…');
  fetchGrid(s,n,w,e,stride).then(g=>{
    if(pm.cache.size>12) pm.cache.delete(pm.cache.keys().next().value);
    pm.cache.set(key,g); if(id===pm.ktReq) useGrid(g,{s,n,w,e,st:stride},key);
  }).catch(err=>{ if(id===pm.ktReq) ktStatus('Data kontur tidak bisa diambil. Periksa koneksi lalu geser peta untuk mencoba lagi.',true); });
}
async function fetchGrid(s,n,w,e,st){
  const q='z[('+s.toFixed(3)+'):'+st+':('+n.toFixed(3)+')][('+w.toFixed(3)+'):'+st+':('+e.toFixed(3)+')]';
  const tries=[];
  const isFile=location.protocol==='file:';
  if(!isFile) tries.push(()=>getText('/api/kontur?s='+s.toFixed(3)+'&n='+n.toFixed(3)+'&w='+w.toFixed(3)+'&e='+e.toFixed(3)+'&st='+st).then(x=>{ const g=ktParseAsc(x); if(x.startsWith('NCEI_')) g.src='NOAA NCEI DEM'; return g; }));
  tries.push(()=>getText(KT_ERDDAP+'.asc?'+encodeURIComponent(q)).then(ktParseAsc));
  if(isFile) tries.push(()=>jsonp(KT_ERDDAP+'.json?'+encodeURIComponent(q)).then(ktParseJson));
  let last;
  for(const t of tries){ try{ const g=await t(); if(g&&g.nx>1&&g.ny>1) return g; }catch(x){ last=x; } }
  throw last||new Error('gagal');
}
async function getText(u){
  const c=new AbortController(), t=setTimeout(()=>c.abort(),20000);
  try{ const r=await fetch(u,{signal:c.signal}); if(!r.ok) throw new Error('HTTP '+r.status); return await r.text(); } finally{ clearTimeout(t); }
}
/* Versi berkas (tanpa server perantara): ERDDAP menyediakan JSONP sebagai jalur cadangan */
function jsonp(u){
  return new Promise((res,rej)=>{
    const cb='__kt'+Date.now()+Math.floor(Math.random()*1e4), sc=document.createElement('script');
    const done=()=>{ delete window[cb]; sc.remove(); clearTimeout(t); };
    const t=setTimeout(()=>{ done(); rej(new Error('waktu habis')); },25000);
    window[cb]=j=>{ done(); res(j); }; sc.onerror=()=>{ done(); rej(new Error('jsonp gagal')); };
    sc.src=u+'&.jsonp='+cb; document.head.appendChild(sc);
  });
}
function useGrid(g,box,key){ setTimeout(petaTengah,0);
  pm.grid=g; pm.gridBox=box; pm.gridKey=key; drawKontur();
  if(nv.route.length&&nv.check&&nvUnk(nv.check)) nvCheck();   /* data kedalaman baru termuat: cek ulang rute */
}
function drawKontur(){
  const g=pm.grid; if(!g||!pm.map) return;
  pm.fill.clearLayers(); pm.lineL.clearLayers();
  const pita=pm.style==='pita';
  const up=Math.max(3,Math.min(8,Math.round(900/Math.max(g.nx,g.ny))));   /* grid kecil (zoom dekat) digambar lebih halus agar batas pita tidak berundak */
  const r=ktRender(g,up,pm.style), cv=document.createElement('canvas'); cv.width=r.W; cv.height=r.H;
  const cx=cv.getContext('2d'), im=cx.createImageData(r.W,r.H); im.data.set(r.data); cx.putImageData(im,0,0);
  const hy=(g.lat[1]-g.lat[0])/2, hx=(g.lon[1]-g.lon[0])/2;
  L.imageOverlay(cv.toDataURL('image/png'),[[g.lat[0]-hy,g.lon[0]-hx],[g.lat[g.ny-1]+hy,g.lon[g.nx-1]+hx]],{opacity:1,interactive:false,className:'kt-fill',attribution:g.local?'Kontur: BATNAS (BIG), ETOPO 2022 (NOAA NCEI)':g.src?'Kontur: '+g.src+' Global Mosaic':'Kontur: NOAA NCEI ETOPO 2022'}).addTo(pm.fill);
  const stt=ktStats(g), lv=pita?ktLevelsDense(stt.maxDepth):ktLevels(stt.maxDepth), lines=[];
  if(!stt.sea){ ktStatus('Area ini daratan, tidak ada kontur laut.'); pm.lines=[]; drawLabels(); return; }
  lv.forEach(d=>{
    const major=KT_MAJOR.has(d), edge=pita&&KT_EDGES.has(d);
    ktIsolines(g,-d).forEach(l=>{ const sm=ktSmooth(l,2); lines.push({d,major,pts:sm});
      const st=pita?{color:'#1E2A33',weight:major?1.3:edge?0.9:0.55,opacity:major?.85:edge?.6:.38}:{color:ktLineColor(d),weight:major?1.8:0.9,opacity:major?.95:.75};
      L.polyline(sm,Object.assign(st,{interactive:false,smoothFactor:0.5,renderer:pm.canvasR})).addTo(pm.lineL); });
  });
  ktIsolines(g,0).forEach(l=>L.polyline(ktSmooth(l,2),{color:pita?'#1E2A33':'#18412D',weight:pita?1.4:2.4,opacity:1,interactive:false,renderer:pm.canvasR}).addTo(pm.lineL));
  pm.lines=lines; drawLabels();
  const res=Math.round((g.lat[1]-g.lat[0])*111320);
  ktStatus((g.local?'Kontur offline Jawa Timur (BATNAS) · ':'Kontur '+(g.src||'ETOPO 2022')+' · ')+lv.length+' tingkat ('+lv[0]+'–'+lv[lv.length-1].toLocaleString('id-ID')+' m) · terdalam di layar ±'+Math.round(stt.maxDepth).toLocaleString('id-ID')+' m · jarak grid ±'+res+' m');
}
function drawLabels(){
  if(!pm.map||!pm.labL) return; pm.labL.clearLayers(); if(!pm.lines) return;
  const map=pm.map, z=map.getZoom(), minPx=z>=12?120:z>=10?160:220, used=[], per={};
  const cand=pm.lines.filter(l=>l.major||(z>=12&&pm.style!=='pita')).map(l=>{ const P=l.pts.map(p=>map.latLngToLayerPoint(p)); let len=0; for(let i=1;i<P.length;i++) len+=P[i].distanceTo(P[i-1]); return {l,P,len}; }).filter(o=>o.len>=minPx).sort((a,b)=>b.len-a.len);
  for(const o of cand){
    if(used.length>=40) break;
    const k=o.l.d; if((per[k]||0)>=3) continue;
    const step=Math.max(minPx*1.5,o.len/ (o.len>900?3:o.len>500?2:1));
    let acc=0, next=step/2;
    for(let i=1;i<o.P.length&&(per[k]||0)<3;i++){
      const seg=o.P[i].distanceTo(o.P[i-1]); acc+=seg;
      if(acc<next) continue; next+=step;
      const a=o.P[Math.max(0,i-2)], b=o.P[Math.min(o.P.length-1,i+1)], mid=o.P[i];
      if(used.some(u=>u.distanceTo(mid)<70)) continue;
      let ang=Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI; if(ang>90) ang-=180; if(ang<-90) ang+=180;
      used.push(mid); per[k]=(per[k]||0)+1;
      L.marker(map.layerPointToLatLng(mid),{interactive:false,keyboard:false,icon:L.divIcon({className:'kt-lab',iconSize:[0,0],html:'<span style="transform:translate(-50%,-50%) rotate('+ang.toFixed(1)+'deg)">'+k.toLocaleString('id-ID')+'</span>'})}).addTo(pm.labL);
    }
  }
}
/* ---------- Profil kedalaman A→B ---------- */
function profToggle(){
  const P=pm.prof;
  if(P.on||P.layer){ profClear(); return; }
  P.on=true; P.a=null; P.layer=L.layerGroup().addTo(pm.map);
  $('#btn-prof').textContent='Batalkan profil'; ktStatus('Profil: ketuk titik awal di peta, lalu titik akhir.');
}
function profClear(){
  const P=pm.prof; P.on=false; P.a=null; if(P.layer){ P.layer.remove(); P.layer=null; } if(P.chart){ P.chart.destroy(); P.chart=null; }
  const box=$('#peta-prof'); if(box){ box.hidden=true; box.innerHTML=''; } const b=$('#btn-prof'); if(b) b.textContent='Profil kedalaman';
}
function profMark(ll,t){ return L.marker(ll,{interactive:false,icon:L.divIcon({className:'kt-pt',iconSize:[22,22],iconAnchor:[11,11],html:'<span>'+t+'</span>'})}); }
function profTap(ll){
  const P=pm.prof;
  if(!P.a){ P.a=ll; profMark(ll,'A').addTo(P.layer); ktStatus('Profil: sekarang ketuk titik akhir.'); return; }
  const a=[P.a.lat,P.a.lng], b=[ll.lat,ll.lng]; P.on=false;
  profMark(ll,'B').addTo(P.layer); L.polyline([a,b],{color:'#EE4129',weight:3,dashArray:'6 6',interactive:false}).addTo(P.layer);
  $('#btn-prof').textContent='Hapus profil';
  const g=pm.grid, box=$('#peta-prof'); box.hidden=false;
  const pr=g?ktProfile(g,a,b,160):null;
  if(!pr||pr.covered<0.6){ box.innerHTML='<p class="warn-t">Garis profil keluar dari area data kontur. Buat garis yang lebih pendek di area yang terlihat.</p>'; ktStatus(''); return; }
  const f=v=>Math.round(v).toLocaleString('id-ID');
  box.innerHTML='<div class="prof-head"><b>Profil kedalaman A → B</b><span class="muted num">'+pr.km.toFixed(2).replace('.',',')+' km</span></div>'
    +'<div class="prof-chart"><canvas id="prof-cv" aria-label="Grafik profil kedalaman"></canvas></div>'
    +'<div class="prof-stats"><div><span class="muted">Terdalam</span><b class="num">'+(pr.maxDepth!=null?f(pr.maxDepth)+' m':'—')+'</b></div>'
    +'<div><span class="muted">Lereng tercuram</span><b class="num">'+pr.maxSlope.toFixed(1).replace('.',',')+'°</b>'+(pr.slopeAt!=null?'<small class="muted">di km '+pr.slopeAt.toFixed(1).replace('.',',')+'</small>':'')+'</div>'
    +'<div><span class="muted">Ujung A / B</span><b class="num">'+profEnd(pr.pts[0].z)+' / '+profEnd(pr.pts[pr.pts.length-1].z)+'</b></div></div>'
    +'<p class="muted">Lereng di atas ±5° (garis kontur rapat) biasanya tubir, tempat ikan dasar dan predator sering berkumpul. Nilai lereng dari grid ±450 m, lereng sebenarnya bisa lebih curam.</p>';
  ktStatus('Profil selesai. Tekan "Hapus profil" untuk membuat yang baru.');
  if(typeof Chart==='undefined') return;
  const cv=$('#prof-cv'), pts=pr.pts.filter(p=>p.z!=null);
  P.chart=new Chart(cv,{type:'line',data:{datasets:[{data:pts.map(p=>({x:p.km,y:-p.z})),borderColor:'#18412D',borderWidth:2,pointRadius:0,fill:{target:'start'},backgroundColor:'rgba(176,146,102,.38)',tension:.2}]},
    options:{responsive:true,maintainAspectRatio:false,animation:false,parsing:false,
      plugins:{legend:{display:false},tooltip:{intersect:false,mode:'index',callbacks:{title:it=>'km '+it[0].parsed.x.toFixed(2).replace('.',','),label:it=>it.parsed.y>=0?'Kedalaman '+f(it.parsed.y)+' m':'Daratan '+f(-it.parsed.y)+' m'}}},
      scales:{x:{type:'linear',min:0,max:pr.km,title:{display:true,text:'Jarak (km)'},ticks:{maxTicksLimit:6,callback:v=>(+v).toFixed(1).replace('.',',')},grid:{color:'rgba(24,65,45,.08)'}},
        y:{reverse:true,title:{display:true,text:'Kedalaman (m)'},ticks:{callback:v=>f(v)},grid:{color:'rgba(24,65,45,.08)'}}}}});
}
function profEnd(z){ return z==null?'—':z<0?Math.round(-z).toLocaleString('id-ID')+' m':'darat'; }
