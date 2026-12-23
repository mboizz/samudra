/* ===== Tampilan ===== */
(function(){
'use strict';
const $=s=>document.querySelector(s);
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const HARI=['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'], BLN=['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
const pad=n=>String(n).padStart(2,'0');
const jam=ms=>{const d=new Date(ms);return pad(d.getUTCHours())+'.'+pad(d.getUTCMinutes());};
const tglPanjang=day=>{const d=new Date(day+'T00:00:00Z');return HARI[d.getUTCDay()]+', '+d.getUTCDate()+' '+BLN[d.getUTCMonth()]+' '+d.getUTCFullYear();};
const tglPendek=day=>{const d=new Date(day+'T00:00:00Z');return HARI[d.getUTCDay()].slice(0,3)+' '+d.getUTCDate()+' '+BLN[d.getUTCMonth()];};
const n1=v=>v==null?'–':(Math.round(v*10)/10).toFixed(1).replace('.',',');
const n0=v=>v==null?'–':String(Math.round(v));
const KOMPAS=['U','TL','T','TG','S','BD','B','BL'];
const arah=d=>d==null?'':KOMPAS[Math.round(((d%360)+360)%360/45)%8];
const store={get(k){try{return JSON.parse(localStorage.getItem('samudra2:'+k));}catch(e){return null;}},
  /* true bila benar-benar tersimpan. Saat penuh, buang dulu cache prakiraan titik lain (bisa diambil ulang); data buatan pengguna tidak pernah dibuang. */
  set(k,v){ const put=()=>{ try{ localStorage.setItem('samudra2:'+k,JSON.stringify(v)); return true; }catch(e){ return false; } };
    if(put()) return true; storeSisih(); return put(); }};
function storeSisih(){
  const sp=st.spot, id=sp?sp.id:'', cu=sp?'cuaca:'+sp.la.toFixed(3)+','+sp.lo.toFixed(3):'';
  try{ Object.keys(localStorage).forEach(K=>{ if(!K.startsWith('samudra2:')) return; const k=K.slice(9);
    if(/^dep:/.test(k)||(/^(data|xt|pasut):/.test(k)&&k.split(':')[1]!==id)||(/^cuaca:/.test(k)&&k!==cu)) localStorage.removeItem(K); }); }catch(e){}
}
const PENUH='Penyimpanan HP untuk Samudra penuh, jadi data ini belum tersimpan. Hapus jejak lama di menu Peta, lalu coba lagi.';

const st={gps:null,gpsErr:null,spot:null,auto:null,manual:false,rows:null,all:null,daily:null,view:'hari',wx:null,day:null,onlyActive:false,loading:false,error:null,fetched:null,seaNote:null};

/* ---------- Lokasi ---------- */
function getGps(){
  return new Promise((res,rej)=>{
    if(!('geolocation' in navigator)) return rej(new Error('Perangkat tidak mendukung GPS di browser ini.'));
    navigator.geolocation.getCurrentPosition(p=>res({lat:p.coords.latitude,lon:p.coords.longitude,acc:p.coords.accuracy,t:p.timestamp||Date.now()}),
      e=>rej(new Error(e.code===1?'Izin lokasi ditolak. Izinkan lokasi untuk halaman ini, atau pilih titik mancing secara manual.':e.code===3?'GPS tidak merespons. Coba lagi di tempat terbuka.':'Posisi GPS tidak tersedia.')),
      {enableHighAccuracy:true,timeout:20000,maximumAge:300000});
  });
}
async function locate(){
  st.gpsErr=null; renderLoc(); $('#btn-gps').disabled=true;
  try{
    st.gps=await getGps(); store.set('gps',st.gps);
    st.auto=pickSpot(SPOTS,st.gps.lat,st.gps.lon);
    if(!st.manual||!st.spot){ st.spot=st.auto.spot; st.manual=false; store.set('pilihan',null); }
    renderLoc(); load(); if(st.tab==='cuaca') loadCuaca(); if(st.tab==='pasut') loadPasut(); refreshPeta(true);
  }catch(e){ st.gpsErr=e.message; renderLoc(); if(st.spot) load(); }
  $('#btn-gps').disabled=false;
}
function renderLoc(){
  const g=st.gps, sp=st.spot;
  let h='';
  if(g) h+='<p class="sm"><span class="muted">Posisi GPS Anda</span> <span class="num">'+g.lat.toFixed(4)+', '+g.lon.toFixed(4)+'</span>'+(g.acc?' <span class="muted">(±'+Math.round(g.acc)+' m)</span>':'')+'</p>';
  if(st.gpsErr) h+='<p class="sm warn-t" role="alert">'+esc(st.gpsErr)+'</p>';
  if(!g&&!st.gpsErr) h+='<p class="sm muted" role="status">Mencari posisi GPS…</p>';
  if(sp){
    const km=g?haversineKm(g.lat,g.lon,sp.la,sp.lo):null;
    h+='<p class="spot-name">'+esc(sp.n)+'</p><p class="sm muted">'+esc(sp.p)+' · <span class="num">'+sp.la.toFixed(4)+', '+sp.lo.toFixed(4)+'</span>'+(km!=null?' · <span class="num">'+Math.round(km)+' km</span> dari Anda':'')+'</p>'
      +'<p class="sm" style="margin-top:6px">Koreksi waktu pasang surut: <b class="num">'+(sp.tc?'+'+sp.tc+' menit':'tidak ada')+'</b></p>';
  }
  $('#loc-body').innerHTML=h;
  const sel=$('#spot-sel'), g2=st.gps;
  const byProv={}; SPOTS.forEach(s=>(byProv[s.p]=byProv[s.p]||[]).push(s));
  let o='<option value="">Pilih titik mancing…</option>';
  if(g2&&st.auto){ o+='<optgroup label="Terdekat dari Anda">'+st.auto.ranked.slice(0,6).map(x=>'<option value="'+x.s.id+'">'+esc(x.s.n)+' · '+Math.round(x.km)+' km</option>').join('')+'</optgroup>'; }
  Object.keys(byProv).forEach(p=>{ o+='<optgroup label="'+esc(p)+'">'+byProv[p].map(s=>'<option value="'+s.id+'">'+esc(s.n)+'</option>').join('')+'</optgroup>'; });
  sel.innerHTML=o; if(sp) sel.value=sp.id;
}

/* ---------- Data ---------- */
async function getJson(url,ms){
  const c=new AbortController(), to=setTimeout(()=>c.abort(),ms||25000);
  try{ const r=await fetch(url,{signal:c.signal}); if(!r.ok) throw new Error('HTTP '+r.status); return await r.json(); }
  finally{ clearTimeout(to); }
}
/* Cadangan cuaca MET Norway lewat situs: dipakai Aktivitas dan Cuaca, satu permintaan untuk keduanya */
const metMem={k:null,t:0,p:null};
function getMet(sp){
  if(IS_FILE) return Promise.reject(new Error('cadangan hanya ada di versi situs'));
  const k=sp.la.toFixed(3)+','+sp.lo.toFixed(3);
  if(metMem.k!==k||Date.now()-metMem.t>1200000){ metMem.k=k; metMem.t=Date.now(); metMem.p=getJson('/api/cuaca?lat='+sp.la.toFixed(3)+'&lon='+sp.lo.toFixed(3),15000); metMem.p.catch(()=>{ if(metMem.k===k) metMem.k=null; }); }
  return metMem.p.then(j=>metOM(j,sp.la,sp.lo,zonaJam(sp),Date.now()));
}
const MET_KET='<p class="xs muted" style="margin:8px 0">Open-Meteo sedang tidak menjawab. Cuaca memakai <a href="https://api.met.no/" target="_blank" rel="noopener">MET Norway</a> (<a href="https://creativecommons.org/licenses/by/4.0/deed.id" target="_blank" rel="noopener">CC BY 4.0</a>, diolah ke per jam). Hembusan angin tidak tersedia, jadi periksa juga peringatan BMKG.</p>';
const hasData=m=>!!(m&&m.hourly&&(m.hourly.sea_level_height_msl||[]).some(v=>v!=null)&&(m.hourly.wave_height||[]).some(v=>v!=null));
const MH='&hourly=wave_height,wave_period,sea_level_height_msl,sea_surface_temperature,ocean_current_velocity';
async function marineAt(la,lo){ return getJson('https://marine-api.open-meteo.com/v1/marine?latitude='+la.toFixed(4)+'&longitude='+lo.toFixed(4)+'&timezone=auto&past_days=1&forecast_days=7'+MH); }
/* Titik di darat atau teluk sempit sering tanpa data laut: cari sel laut terdekat dalam 8 arah, 8 dan 16 km. */
async function nearestSea(la,lo){
  const pts=[]; for(const km of [8,16]) for(let k=0;k<8;k++){ const a=k*45*Math.PI/180; pts.push([la+km/111*Math.cos(a), lo+km/(111*Math.cos(la*Math.PI/180))*Math.sin(a)]); }
  const r=await getJson('https://marine-api.open-meteo.com/v1/marine?latitude='+pts.map(p=>p[0].toFixed(3)).join(',')+'&longitude='+pts.map(p=>p[1].toFixed(3)).join(',')+'&current=wave_height,sea_level_height_msl');
  const arr=Array.isArray(r)?r:[r];
  for(let i=0;i<arr.length;i++){ const c=arr[i]&&arr[i].current; if(c&&c.wave_height!=null&&c.sea_level_height_msl!=null) return {la:pts[i][0],lo:pts[i][1],km:i<8?8:16}; }
  return null;
}
/* Ambil prakiraan cuaca dan laut satu titik */
async function ambilPack(sp){
  const la=sp.sla!=null?sp.sla:sp.la, lo=sp.slo!=null?sp.slo:sp.lo;
  const wxUrl='https://api.open-meteo.com/v1/forecast?latitude='+sp.la.toFixed(4)+'&longitude='+sp.lo.toFixed(4)+'&timezone=auto&past_days=1&forecast_days=7&wind_speed_unit=kn&hourly=temperature_2m,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m,cloud_cover,precipitation,precipitation_probability,weather_code&daily=sunrise,sunset';
  let [wx,mar]=await Promise.all([getJson(wxUrl,IS_FILE?25000:9000).catch(e=>getMet(sp).then(m=>m.wx,()=>{ throw e; })),marineAt(la,lo).catch(()=>null)]);
  let seaNote=sp.sla!=null?'Data laut diambil dari perairan di depan titik ini.':null;
  if(!hasData(mar)){ const s=await nearestSea(la,lo).catch(()=>null); if(s){ mar=await marineAt(s.la,s.lo).catch(()=>null); seaNote='Titik ini tidak punya data laut; dipakai sel laut sekitar '+s.km+' km dari titik.'; } }
  return {t:Date.now(),spot:sp.id,wx,mar,seaNote};
}
async function load(force){
  const sp=st.spot; if(!sp) return;
  const key='data:'+sp.id, cached=store.get(key);
  if(cached&&!force&&Date.now()-cached.t<3600000){ apply(cached); loadExtras(sp); return; }
  st.loading=true; st.error=null; renderData();
  try{
    const pack=await ambilPack(sp);
    store.set(key,pack); if(!st.spot||st.spot.id!==sp.id) return; apply(pack); loadExtras(sp,force);
  }catch(e){
    if(!st.spot||st.spot.id!==sp.id) return;
    st.loading=false;
    st.error=navigator.onLine===false?'Tidak ada sambungan internet.':'Gagal mengambil data prakiraan ('+(e.name==='AbortError'?'waktu habis':e.message)+').';
    if(cached){ apply(cached); st.error+=' Menampilkan data tersimpan.'; }
    loadExtras(sp);   /* peringatan BMKG tetap diambil walau prakiraan model gagal */
    renderData();
  }
}
function apply(pack){
  st.loading=false; st.wx=pack.wx; st.fetched=pack.t; st.seaNote=pack.seaNote||null; st.pack=pack;
  const X=xtNow();
  st.all=buildRows(pack.wx,pack.mar,st.spot,Date.now(),true,{chl:X&&X.cm?X.cm.chl:null});
  if(X&&X.bm) applyBmkg(st.all,X.bm,(pack.wx.utc_offset_seconds||0)*1000);
  const cur=Math.floor((Date.now()+(pack.wx.utc_offset_seconds||0)*1000)/3600000)*3600000;
  st.rows=st.all.filter(r=>r.t>=cur);
  st.daily=dailyRows(st.all); st.rowsSpot=st.spot&&st.spot.id;
  if(st.tab==='pasut'&&ps.fit) renderPasut();
  st.noMar=!hasData(pack.mar);
  const days=st.daily.map(r=>r.day);
  if(!st.sel) st.sel=kalToday();
  st.day=days.includes(st.sel)?st.sel:days.includes(kalToday())?kalToday():(days.includes(st.day)?st.day:days[0]||null);
  renderKalender();
  renderLoc(); renderData(); bmUpdate();
}

/* ---------- Render tabel ---------- */
const SAFE={aman:['Aman','ok'],waspada:['Waspada','warn'],bahaya:['Bahaya','bad']};
function moonTxt(r){
  const ev=r.moonEv.map(e=>({terbit:'Bulan terbit',terbenam:'Bulan terbenam',atas:'Bulan di atas',bawah:'Bulan di bawah'}[e.type]+' '+jam(e.t))).join(', ');
  return '<span class="b">'+(r.solunar==='mayor'?'Mayor':r.solunar==='minor'?'Minor':'–')+'</span><br><span class="xs muted">'+esc(r.phase.name)+' '+Math.round(r.phase.illum*100)+'%'+(ev?' · '+esc(ev):'')+'</span>';
}
function tideTxt(r){
  if(r.sea==null) return '<span class="muted">–</span>';
  const e=r.tideExt?'<br><span class="xs b">'+(r.tideExt.type==='pasang'?'Pasang tertinggi':'Surut terendah')+' '+jam(r.tideExt.t)+'</span>':'';
  return '<span class="num">'+n1(r.sea)+' m</span> '+(r.tideDir==='naik'?'↑ naik':r.tideDir==='turun'?'↓ turun':'· diam')+e;
}
/* ---------- Penanda keaktifan per faktor ---------- */
const FX={tide:{n:'Arus pasang surut',max:2,get:r=>r.ptTide},sol:{n:'Solunar',max:2,get:r=>r.ptSol},phase:{n:'Fase bulan',max:1,get:r=>r.ptPhase},
  light:{n:'Fajar/senja',max:2,get:r=>r.ptLight},p:{n:'Tekanan udara',max:1.5,get:r=>r.ptP},sst:{n:'Suhu air',max:1,get:r=>r.ptSst},
  surf:{n:'Angin dan gelombang',max:0.5,get:r=>r.ptSurf},rain:{n:'Hujan',max:0,get:r=>r.ptRain},chl:{n:'Klorofil (Copernicus)',max:0.5,get:r=>r.ptChl||0}};
const FXT={full:'mendukung penuh',part:'mendukung',nol:'netral',neg:'menghambat'};
function fxLv(k,v){ if(v<0) return 'neg'; if(!(v>0)) return 'nol'; return v>=FX[k].max-1e-9?'full':'part'; }
function fxChip(k,r){ const f=FX[k], v=f.get(r), lv=fxLv(k,v), txt=v>0?'+'+n1(v):v<0?n1(v).replace('-','−'):'0';
  return '<span class="fx fx-'+lv+'" title="'+f.n+': '+FXT[lv]+'" aria-label="'+f.n+': '+FXT[lv]+' ('+txt+')">'+txt+'</span>'; }
/* Harian: jumlah jam faktor mendukung (hujan: jam yang menghambat) */
function fxDayInfo(k,R){ const v=R.map(r=>FX[k].get(r));
  if(k==='rain'){ const n=v.filter(x=>x<0).length; return {lv:n?'neg':'nol',n}; }
  if(k==='chl'){ const x=v[0]||0; return {lv:x>0?'full':x<0?'neg':'nol',n:x>0?v.length:0}; }
  const n=v.filter(x=>x>0).length; return {lv:n>=4?'full':n>=1?'part':'nol',n}; }
function fxDayChip(k,R){ const f=FX[k], o=fxDayInfo(k,R); if(k==='chl'){ const t=o.lv==='full'?'air subur':o.lv==='neg'?'air miskin plankton':'netral'; return '<span class="fx fx-'+o.lv+'" title="'+f.n+': '+t+'" aria-label="'+f.n+': '+t+'">'+(o.lv==='full'?'+':o.lv==='neg'?'−':'0')+'</span>'; }
  const t=k==='rain'?(o.n?'menghambat '+o.n+' jam':'tidak menghambat'):(o.n?'mendukung '+o.n+' jam':'tidak mendukung');
  return '<span class="fx fx-'+o.lv+'" title="'+f.n+': '+t+'" aria-label="'+f.n+': '+t+'">'+o.n+' j</span>'; }
const dayHours=day=>(st.all||[]).filter(r=>r.day===day);
const FX_LEGEND='<p class="fx-legend xs"><span class="lbl">Penanda faktor:</span> <span class="fx fx-full">+</span> mendukung penuh <span class="fx fx-part">+</span> mendukung <span class="fx fx-nol">0</span> netral <span class="fx fx-neg">−</span> menghambat</p>';
/* ---------- Keterangan singkat kondisi keaktifan ---------- */
function kdOk(k,r){ /* alasan pendek bila faktor mendukung, null bila tidak */
  const v=FX[k].get(r); if(!(v>0)) return null;
  switch(k){
    case 'tide': return v>=2?'arus kuat':'arus sedang';
    case 'sol': return v>=2?'jam mayor bulan':'jam minor bulan';
    case 'phase': return v>=1?'dekat '+(r.phase&&r.phase.illum>0.5?'purnama':'bulan baru'):'menjelang '+(r.phase&&r.phase.illum>0.5?'purnama':'bulan baru');
    case 'light': return r.light==='fajar'?'fajar':'senja';
    case 'p': return r.dp==null?'tekanan normal':v>=1.5?'tekanan turun pelan':v>=1?'tekanan stabil':r.dp<=-4?'tekanan turun tajam':'tekanan naik pelan';
    case 'sst': return 'air hangat '+n1(r.sst)+'°'+(v<1?' (berubah cepat)':'');
    case 'surf': return 'angin & ombak bersahabat';
    case 'chl': return 'air subur (klorofil '+n1(r.chl).replace(/,0$/,'')+')';
  } return null; }
function kdNo(r){ /* penghambat atau faktor utama yang hilang */
  const o=[];
  if(r.ptRain<0) o.push('hujan');
  if(r.wave!=null&&r.wave>=1.25) o.push('ombak tinggi'); else if(r.wind!=null&&r.wind>12) o.push('angin kencang');
  if(r.sst!=null&&r.ptSst===0) o.push(r.sst<24?'air dingin '+n1(r.sst)+'°':'air terlalu panas '+n1(r.sst)+'°');
  if(r.ptTide===0&&r.sea!=null) o.push('arus lemah');
  if(r.dp!=null&&r.ptP===0) o.push('tekanan naik tajam');
  if(r.ptChl<0) o.push('air miskin plankton');
  return o; }
function kdHtml(ok,no,aktif){
  const a=ok.length?'<span class="kd-ok">✓ '+esc(ok.join(' · '))+'</span>':'';
  const b=no.length?'<span class="kd-no">✗ '+esc(no.join(' · '))+'</span>':'';
  return '<div class="kd">'+(a||(aktif?'':'<span class="kd-none">belum ada faktor pendukung</span>'))+b+'</div>'; }
function kdRow(r){ const ok=Object.keys(FX).map(k=>kdOk(k,r)).filter(Boolean); if(tkCocok(r)) ok.unshift('♦ mirip saat Anda dapat ikan'); return kdHtml(ok,kdNo(r),r.aktif); }
/* Harian: alasan yang paling sering muncul pada jam aktif (atau 3 jam terbaik bila tidak ada jam aktif) */
function kdDay(d){
  const R=dayHours(d.day); if(!R.length) return '';
  let A=R.filter(r=>r.aktif); if(!A.length) A=R.slice().sort((x,y)=>y.score-x.score).slice(0,3);
  const cnt=new Map(), bump=(m,t)=>m.set(t,(m.get(t)||0)+1);
  A.forEach(r=>Object.keys(FX).forEach(k=>{ const t=kdOk(k,r); if(t) bump(cnt,t.replace(/ [\d,]+°.*$/,'')); }));
  const ok=[...cnt].filter(([,n])=>n>=Math.max(1,A.length/2)).sort((a,b)=>b[1]-a[1]).map(([t])=>t==='air hangat'&&d.sst!=null?'air hangat '+n1(d.sst)+'°':t);
  const nc=new Map(); R.forEach(r=>kdNo(r).forEach(t=>bump(nc,t.replace(/ [\d,]+°.*$/,''))));
  const no=[...nc].filter(([t,n])=>t==='arus lemah'?n>=R.length*0.75:n>=2).sort((a,b)=>b[1]-a[1]).slice(0,3).map(([t,n])=>t+' '+n+' jam');
  return kdHtml(ok.slice(0,5),no,d.aktif); }
/* Baris keterangan selebar tabel; isinya menempel di kiri agar terbaca tanpa geser */
function kdTr(html,on,cols,day){ return '<tr class="kd-row'+(on?' is-on':'')+(day?' kd-click':'')+'"'+(day?' data-open="'+day+'" aria-hidden="true"':'')+'><td colspan="'+cols+'"><div class="kd-stick"><span class="kd-lbl">Kondisi</span>'+html+'</div></td></tr>'; }
const KD_LEGEND='<details class="kd-leg"><summary>Kapan ikan aktif?</summary><ul class="sm">'
  +'<li><b>Arus</b>: kuat saat air naik atau turun cepat, lemah di puncak pasang dan surut.</li>'
  +'<li><b>Jam mayor bulan</b>: sekitar 1 jam saat bulan di atas atau di bawah kepala. <b>Jam minor</b>: sekitar bulan terbit dan terbenam.</li>'
  +'<li><b>Fase bulan</b>: paling mendukung dekat bulan baru dan purnama.</li>'
  +'<li><b>Fajar dan senja</b>: sekitar 1 jam dari matahari terbit dan terbenam.</li>'
  +'<li><b>Tekanan udara</b>: turun pelan atau stabil mendukung, naik tajam menghambat.</li>'
  +'<li><b>Suhu air</b>: hangat 24–32 °C mendukung, kurang bila berubah cepat.</li>'
  +'<li><b>Angin dan ombak</b>: angin 2–12 knot dengan ombak di bawah 1,25 m.</li>'
  +'<li><b>Hujan</b> lebat atau badai menghambat.</li>'
  +'<li><b>Klorofil</b> (satelit Copernicus): air subur 0,2–5 mg/m³ menambah nilai, air sangat miskin plankton (di bawah 0,1) mengurangi.</li></ul>'
  +'<p class="xs muted">Aktif bila cukup banyak faktor mendukung sekaligus; ★ bila sangat banyak.</p></details>';
function rowHtml(r){
  const s=SAFE[r.safe], pct=Math.round(r.score/10*100);
  return '<tr class="has-kd'+(r.aktif?' is-on':'')+'">'
   +'<th scope="row" class="c-dt"><span class="d">'+tglPendek(r.day)+'</span><span class="h num">'+r.hour+'</span></th>'
   +'<td class="c-ak">'+(r.aktif?'<span class="tag on">'+(r.sangat?'Aktif ★':'Aktif')+'</span>':'<span class="tag off">Tidak</span>')+'</td>'
   +'<td class="c-sk"><span class="num b">'+n1(r.score)+'</span><span class="bar" aria-hidden="true"><i style="width:'+pct+'%"></i></span></td>'
   +'<td>'+fxChip('tide',r)+' '+tideTxt(r)+'</td>'
   +'<td class="num">'+fxChip('tide',r)+' '+(r.rate==null?'–':(r.rate>0?'+':'')+Math.round(r.rate*100)+' cm/j')+'<br><span class="xs muted">'+(r.ptTide===2?'arus kuat':r.ptTide===1?'arus sedang':'arus lemah')+(r.cur!=null?' · '+n1(r.cur)+' km/j':'')+'</span></td>'
   +'<td>'+fxChip('sol',r)+' '+fxChip('phase',r)+' '+moonTxt(r)+'</td>'
   +'<td>'+fxChip('light',r)+' '+(r.light==='fajar'?'<span class="b">Fajar</span>':r.light==='senja'?'<span class="b">Senja</span>':r.light==='siang'?'Siang':'Malam')+(r.sunrise&&r.light==='fajar'?'<br><span class="xs muted">terbit '+jam(r.sunrise)+'</span>':'')+(r.sunset&&r.light==='senja'?'<br><span class="xs muted">terbenam '+jam(r.sunset)+'</span>':'')+'</td>'
   +'<td class="num">'+fxChip('p',r)+' '+n1(r.p)+' hPa<br><span class="xs muted">'+(r.dp==null?'':(r.dp>0?'+':'')+n1(r.dp)+'/24j · ')+esc(r.pTrend||'')+'</span></td>'
   +'<td class="num">'+fxChip('sst',r)+' '+(r.sst==null?'–':n1(r.sst)+' °C')+'</td>'
   +'<td class="num">'+fxChip('chl',r)+' '+(r.chl==null?'–':fx1(r.chl,2))+'</td>'
   +'<td class="num">'+fxChip('surf',r)+' '+n0(r.wind)+' kn '+arah(r.wdir)+'<br><span class="xs muted">hembusan '+n0(r.gust)+'</span></td>'
   +'<td class="num">'+fxChip('surf',r)+' '+(r.wave==null?'–':n1(r.wave)+' m')+(r.wper!=null?'<br><span class="xs muted">'+n0(r.wper)+' dtk</span>':'')+'</td>'
   +'<td class="num">'+fxChip('rain',r)+' '+(r.rainP==null?'–':r.rainP+'%')+(r.rain?' · '+n1(r.rain)+' mm':'')+'<br><span class="xs muted">awan '+n0(r.cloud)+'%</span></td>'
   +'<td><span class="tag '+s[1]+'">'+s[0]+'</span>'+(r.safeWhy.length?'<br><span class="xs muted">'+esc(r.safeWhy.join(', '))+'</span>':'')+'</td>'
   +'</tr>'+kdTr(kdRow(r),r.aktif,14,'');
}
function dayRowHtml(d){
  const s=SAFE[d.safe], pct=Math.round((d.score||0)/10*100);
  const hi=d.ext.filter(e=>e.type==='pasang'), lo=d.ext.filter(e=>e.type==='surut');
  const maj=d.moonEv.filter(e=>e.type==='atas'||e.type==='bawah').map(e=>jam(e.t)).join(', '), R=dayHours(d.day), C=k=>fxDayChip(k,R)+' ';
  return '<tr class="day-row has-kd'+(d.aktif?' is-on':'')+(d.day===st.sel?' is-sel':'')+'" data-open="'+d.day+'" tabindex="0" role="button" aria-label="Lihat nilai per jam '+esc(tglPanjang(d.day))+'">'
   +'<th scope="row" class="c-dt"><span class="d">'+HARI[new Date(d.day+'T00:00:00Z').getUTCDay()]+'</span><span class="h">'+esc(tglPendek(d.day).slice(4))+'</span><span class="xs link">per jam ›</span></th>'
   +'<td class="c-ak">'+(d.aktif?'<span class="tag on">'+(d.sangat?'Aktif ★':'Aktif')+'</span><br><span class="xs muted">'+d.activeHours+' jam</span>':'<span class="tag off">Tidak</span>')+'</td>'
   +'<td class="c-sk"><span class="num b">'+n1(d.score)+'</span><span class="bar" aria-hidden="true"><i style="width:'+pct+'%"></i></span></td>'
   +'<td class="num nw">'+(d.win.length?d.win.map(w=>jam(w.start)+'–'+jam(w.end)).join('<br>'):'–')+'</td>'
   +'<td class="num">'+C('tide')+(d.sea==null?'–':'rentang '+n1(d.sea)+' m')+'<br><span class="xs muted">'+d.ext.slice().sort((x,y)=>x.t-y.t).map(e=>(e.type==='pasang'?'↑':'↓')+jam(e.t)).join(' ')+'</span></td>'
   +'<td class="num">'+C('tide')+(d.rate==null?'–':Math.round(d.rate*100)+' cm/j')+'</td>'
   +'<td>'+C('sol')+C('phase')+esc(d.phase.name)+' '+Math.round(d.phase.illum*100)+'%<br><span class="xs muted">mayor '+(maj||'–')+'</span></td>'
   +'<td class="num">'+C('light')+(d.sunrise?jam(d.sunrise):'–')+' / '+(d.sunset?jam(d.sunset):'–')+'</td>'
   +'<td class="num">'+C('p')+n1(d.p)+' hPa<br><span class="xs muted">'+n1(d.pMin)+'–'+n1(d.pMax)+'</span></td>'
   +'<td class="num">'+C('sst')+(d.sst==null?'–':n1(d.sst)+' °C')+'</td>'
   +'<td class="num">'+C('chl')+(d.chl==null?'–':fx1(d.chl,2))+'</td>'
   +'<td class="num">'+C('surf')+n0(d.wind)+' kn<br><span class="xs muted">hembusan '+n0(d.gust)+'</span></td>'
   +'<td class="num">'+C('surf')+(d.wave==null?'–':n1(d.wave)+' m')+'</td>'
   +'<td class="num">'+C('rain')+(d.rainP==null?'–':d.rainP+'%')+(d.rain?' · '+n1(d.rain)+' mm':'')+'<br><span class="xs muted">awan '+n0(d.cloud)+'%</span></td>'
   +'<td><span class="tag '+s[1]+'">'+s[0]+'</span>'+(d.safeWhy.length?'<br><span class="xs muted">'+esc(d.safeWhy.join(', '))+'</span>':'')+'</td></tr>'+kdTr(kdDay(d),d.aktif,15,d.day);
}
function openDay(day){ st.view='jam'; st.day=day; pilihTanggal(day,'ikan'); renderData(); const el=$('#data'); if(el&&el.scrollIntoView) el.scrollIntoView({block:'start'}); }
/* Keterangan bila data bukan dari sumber utama atau pasang surut tidak ada */
function aktKet(){
  return (st.wx&&st.wx.sumber==='met'?MET_KET:'')+(st.noMar?'<p class="sm warn-t">Data pasang surut dan gelombang model tidak tersedia, jadi skor bisa lebih rendah dari seharusnya.</p>':'');
}
function renderData(){
  const box=$('#data');
  if(!st.spot){ box.innerHTML='<div class="card empty"><p>Pilih titik mancing atau izinkan GPS untuk menampilkan data.</p></div>'; return; }
  if(st.loading&&!st.rows){ box.innerHTML='<div class="card empty" role="status"><p>Mengambil data cuaca, laut, dan pasang surut…</p></div>'; return; }
  let h='';
  if(st.error) h+='<div class="card alert" role="alert"><p class="sm">'+esc(st.error)+'</p><button data-act="retry">Coba lagi</button></div>';
  if(!st.rows){ box.innerHTML=h; return; }
  const days=st.daily.map(r=>r.day);
  if(st.view==='hari'){
    h+='<section class="card"><h2>Harian · '+days.length+' hari</h2><p class="sm muted">'+esc(st.spot.n)+'</p>'+(st.sel&&days.includes(st.sel)?'<p class="sm sel-line">Tanggal terpilih: <b>'+esc(tglPanjang(st.sel))+'</b> <button data-open="'+st.sel+'">Lihat per jam</button></p>':(st.sel?'<p class="sm sel-line muted">Tanggal terpilih ('+esc(tglPanjang(st.sel))+') di luar rentang data Aktivitas.</p>':''))+aktKet()+cmSpotHtml()+KD_LEGEND+'</section>';
    h+=rencanaHtml()+chartsHtml(st.daily,true);
    h+=FX_LEGEND+'<div class="tbl-wrap" tabindex="0" role="region" aria-label="Tabel faktor aktivitas ikan per hari"><table><thead><tr><th scope="col" class="c-dt">Tanggal</th><th scope="col">Aktif?</th><th scope="col">Skor maks</th><th scope="col">Jendela aktif</th><th scope="col">Pasang surut</th><th scope="col">Laju maks</th><th scope="col">Bulan · mayor</th><th scope="col">Matahari terbit/terbenam</th><th scope="col">Tekanan rata-rata</th><th scope="col">Suhu air rata-rata</th><th scope="col">Klorofil</th><th scope="col">Angin maks</th><th scope="col">Gelombang maks</th><th scope="col">Hujan · awan</th><th scope="col">Keamanan</th></tr></thead><tbody>'
      +st.daily.map(dayRowHtml).join('')+'</tbody></table></div>';
    h+='<div class="actions"><button data-act="csv">Unduh CSV</button><button data-act="retry">Perbarui data</button></div>'+tkHtml();
    killCharts(); box.innerHTML=h; drawCharts(st.daily,true); if(st.bdBuka) bdMuat(); return;
  }
  const dayRows=st.rows.filter(r=>r.day===st.day);
  const shown=st.onlyActive?dayRows.filter(r=>r.aktif):dayRows;
  const win=windows(dayRows);
  /* Ringkasan */
  h+='<button class="back" data-act="harian">‹ Harian</button>';
  h+='<section class="card"><h2>'+esc(tglPanjang(st.day))+' · per jam</h2><p class="sm muted">'+esc(st.spot.n)+'</p>';
  { const ph=dayRows[0]&&dayRows[0].phase; if(ph) h+='<p class="sm muted">Fase bulan: '+esc(ph.name)+' ('+Math.round(ph.illum*100)+'% terang)'+'</p>'; }
  h+=win.length?'<p class="sm" style="margin-top:8px">Jendela ikan aktif:</p><ul class="win">'+win.map(w=>'<li><span class="num b">'+jam(w.start)+'–'+jam(w.end)+'</span> <span class="xs muted">skor tertinggi '+n1(w.best)+'</span></li>').join('')+'</ul>'
     :'<p class="sm" style="margin-top:8px">Tidak ada jam aktif.</p>';
  h+=aktKet()+cmSpotHtml()+KD_LEGEND+'</section>';
  /* Saringan */
  h+='<div class="chips" role="group" aria-label="Pilih tanggal">'+days.map(d=>'<button data-day="'+d+'" aria-pressed="'+(st.day===d)+'">'+esc(tglPendek(d))+'</button>').join('')+'</div>';
  h+='<label class="chk"><input type="checkbox" id="only-act"'+(st.onlyActive?' checked':'')+'> Tampilkan jam aktif saja</label>';
  /* Grafik */
  h+=chartsHtml(dayRows);
  /* Tabel */
  h+=FX_LEGEND+'<div class="tbl-wrap" tabindex="0" role="region" aria-label="Tabel faktor aktivitas ikan per jam"><table><thead><tr><th scope="col" class="c-dt">Tanggal · Jam</th><th scope="col">Aktif?</th><th scope="col">Skor /10</th><th scope="col">Pasang surut</th><th scope="col">Laju pasut</th><th scope="col">Bulan · solunar</th><th scope="col">Cahaya</th><th scope="col">Tekanan udara</th><th scope="col">Suhu air</th><th scope="col">Klorofil</th><th scope="col">Angin</th><th scope="col">Gelombang</th><th scope="col">Hujan · awan</th><th scope="col">Keamanan</th></tr></thead><tbody>'
    +(shown.length?shown.map(rowHtml).join(''):'<tr><td colspan="14" class="muted" style="padding:16px">Tidak ada jam aktif pada tanggal ini.</td></tr>')+'</tbody></table></div>';
  h+='<div class="actions"><button data-act="csv">Unduh CSV</button><button data-act="retry">Perbarui data</button></div>'+tkHtml();
  killCharts(); box.innerHTML=h; drawCharts(dayRows);
}

/* ---------- Grafik per jam (kiri ke kanan) ---------- */
let charts=[];
function killCharts(){ charts.forEach(c=>c.destroy()); charts=[]; }
const COL={spruce:'#18412D',tomato:'#EE4129',muted:'#8A9186',teal:'#2F7D8C',gold:'#B8860B',blue:'#3B6EA8',sand:'#CDBE9A',grid:'rgba(24,65,45,.10)'};
const FACTORS=[
  {id:'skor',t:'Skor aktivitas',tD:'Skor maksimum',u:'0–10',wide:1,tall:1},
  {id:'pasut',t:'Pasang surut',tD:'Rentang pasang surut',u:'m',k:'arus kuat saat air naik atau turun cepat'},
  {id:'laju',t:'Laju pasang surut',tD:'Laju pasang surut maksimum',u:'cm/jam',k:'laju tinggi = arus kuat, ikan aktif makan'},
  {id:'waktu',t:'Solunar dan cahaya',tD:'Periode solunar',u:'poin',uD:'kali',k:'jam mayor/minor bulan, fajar dan senja'},
  {id:'bulan',t:'Terang bulan',u:'%',k:'dekat bulan baru atau purnama'},
  {id:'tekanan',t:'Tekanan udara',tD:'Tekanan udara rata-rata',u:'hPa',k:'turun pelan atau stabil'},
  {id:'sst',t:'Suhu air',tD:'Suhu air rata-rata',u:'°C',k:'air hangat 24–32 °C'},
  {id:'angin',t:'Angin',tD:'Angin maksimum',u:'knot',k:'angin 2–12 knot dan ombak tenang'},
  {id:'gel',t:'Gelombang',tD:'Gelombang maksimum',u:'m',k:'ombak di bawah 1,25 m dan angin 2–12 knot'},
  {id:'hujan',t:'Hujan dan awan',tD:'Peluang hujan maks · awan rata-rata',u:'%',k:'tidak hujan',kn:'hujan lebat atau badai'}
];
function chartsHtml(rows,D){
  if(!rows.length) return '';
  const wide=!D&&rows.length>30, w=wide?Math.max(rows.length*9,600)+'px':'auto';
  const note=f=>f.k?'<p class="ch-k">'+(f.kn?'<span class="ik-neg">✕</span> '+f.kn:'<span class="ik-full">★</span> '+f.k)+'</p>':'';
  const leg='<div class="ch-leg"><span class="lbl">Tanda di grafik:</span><span><b class="ik-full">★</b> mendukung penuh</span><span><b class="ik-part">☆</b> mendukung sebagian</span><span><b class="ik-neg">✕</b> menghambat</span><span class="muted">tanpa tanda = netral</span></div>';
  const card=f=>'<div class="ch'+(f.wide?' wide':'')+(f.tall?' tall':'')+(f.all?' all':'')+'"><h3>'+(D&&f.tD||f.t)+'<span>'+(D&&f.uD||f.u)+'</span></h3>'+note(f)+'<div class="chart-scroll"><div class="cv" style="min-width:'+w+'"><canvas id="ch-'+f.id+'" role="img" aria-label="Grafik '+(D&&f.tD||f.t)+(D?' per hari':' per jam')+'"></canvas></div></div></div>';
  const rest=FACTORS.filter(f=>f.id!=='skor');
  return '<section class="charts" aria-label="Grafik aktivitas">'+card(FACTORS[0])+'</section>'
    +'<details class="ch-more" id="ch-more"'+(st.fxOpen?' open':'')+'><summary>Rincian faktor <span class="muted">('+rest.length+' grafik)</span></summary>'
    +'<section class="charts" aria-label="Grafik faktor">'+leg+rest.map(card).join('')+'</section></details>';
}
const shadePlugin={id:'shade',beforeDatasetsDraw(ch,_,o){
  const rows=o&&o.rows; if(!rows) return; const a=ch.chartArea,x=ch.scales.x; if(!a||!x) return;
  const step=rows.length>1?Math.abs(x.getPixelForValue(1)-x.getPixelForValue(0)):(a.right-a.left);
  const c=ch.ctx; c.save(); c.fillStyle='rgba(95,181,135,.20)';
  rows.forEach((r,i)=>{ if(r.aktif){ const cx=x.getPixelForValue(i); c.fillRect(Math.max(a.left,cx-step/2),a.top,step,a.bottom-a.top); } });
  c.restore(); }};
function drawCharts(rows,D){
  if(typeof Chart==='undefined'||!rows.length) return;
  const multi=!D&&rows.length>30;
  const labels=D?rows.map(r=>tglPendek(r.day)):rows.map(r=>(multi&&r.hour==='00:00'?tglPendek(r.day)+' ':'')+r.hour.slice(0,2));
  const shadeRows=D?null:rows;
  const dayClick=D?{onClick:(e,els,ch)=>{ let i=els&&els.length?els[0].index:null; if(i==null&&ch.scales.x){ i=Math.round(ch.scales.x.getValueForPixel(e.x)); } if(rows[i]) openDay(rows[i].day); },onHover:(e)=>{ if(e.native&&e.native.target) e.native.target.style.cursor='pointer'; }}:{};
  Chart.defaults.font.family="'IBM Plex Sans',system-ui,sans-serif"; Chart.defaults.font.size=11; Chart.defaults.color='#5A665C'; Chart.defaults.locale='id-ID';
  const reduce=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
  const merge=(t,src)=>{ for(const k in src){ if(src[k]&&typeof src[k]==='object'&&!Array.isArray(src[k])&&t[k]&&typeof t[k]==='object') merge(t[k],src[k]); else t[k]=src[k]; } return t; };
  const base=(extra)=>merge(merge({responsive:true,maintainAspectRatio:false,animation:reduce?false:{duration:300},interaction:{mode:'index',intersect:false},
    scales:{x:{grid:{color:COL.grid},ticks:{autoSkip:true,maxRotation:0,callback:(v,i)=>D?labels[i]:multi?(rows[i]&&rows[i].hour==='00:00'?labels[i]:(rows[i]&&rows[i].hour.slice(0,2)%6===0?labels[i]:'')):labels[i]}},y:{grid:{color:COL.grid}}},
    plugins:{legend:{display:false},shade:{rows:shadeRows},tooltip:{callbacks:{title:it=>{const r=rows[it[0].dataIndex];return (D?tglPanjang(r.day):tglPendek(r.day)+' '+r.hour)+(r.aktif?' · Aktif':'');}}}}},dayClick),extra||{});
  const line=(label,data,color,opt)=>Object.assign({type:'line',label,data,borderColor:color,backgroundColor:color+'22',pointRadius:0,pointHitRadius:6,borderWidth:2,tension:.3,spanGaps:true},opt||{});
  const bar=(label,data,color,opt)=>Object.assign({type:'bar',label,data,backgroundColor:color,borderRadius:2,barPercentage:.9,categoryPercentage:.9},opt||{});

  /* Strip penanda faktor di dasar grafik */
  const FXMAP={pasut:['tide'],laju:['tide'],waktu:['sol','light'],bulan:['phase'],tekanan:['p'],sst:['sst'],angin:['surf'],gel:['surf'],hujan:['rain']};
  const FXC={full:'#1F5C3D',part:'#7FC49B',nol:'#D9CCAB',neg:'#EE4129'}, rank={neg:0,nol:1,part:2,full:3};
  const lvOf=(keys,r)=>{ if(D){ const R=dayHours(r.day); return keys.map(k=>fxDayInfo(k,R).lv).sort((a,b)=>rank[b]-rank[a])[0]; } return keys.map(k=>fxLv(k,FX[k].get(r))).sort((a,b)=>rank[b]-rank[a])[0]; };
  const ICON={full:['★','#1F5C3D'],part:['☆','#2E7D52'],neg:['✕','#D6361F']};
  const fxStrip=keys=>({id:'fxstrip',afterDatasetsDraw(ch){ const a=ch.chartArea,x=ch.scales.x,c=ch.ctx; if(!a||!x) return; const step=rows.length>1?Math.abs(x.getPixelForValue(1)-x.getPixelForValue(0)):(a.right-a.left);
      c.save();
      if(step<8){ /* terlalu rapat untuk ikon: pakai strip tipis */
        rows.forEach((r,i)=>{ const lv=lvOf(keys,r); if(lv==='nol') return; const cx=x.getPixelForValue(i); c.fillStyle=ICON[lv][1]; c.globalAlpha=lv==='part'?.45:1; c.fillRect(cx-step/2+.5,a.top-7,Math.max(1,step-1),5); });
      } else {
        const fs=Math.max(9,Math.min(15,step*.75)); c.font='700 '+fs+'px "IBM Plex Sans",system-ui,sans-serif'; c.textAlign='center'; c.textBaseline='middle';
        rows.forEach((r,i)=>{ const lv=lvOf(keys,r); if(lv==='nol') return; const cx=x.getPixelForValue(i); if(cx<a.left-1||cx>a.right+1) return; c.fillStyle=ICON[lv][1]; c.fillText(ICON[lv][0],cx,a.top-fs/2-2); });
      }
      c.restore(); }});
  const LVTXT={full:'★ mendukung penuh',part:'☆ mendukung sebagian',neg:'✕ menghambat',nol:'netral'};
  const mk=(id,datasets,extra)=>{ const el=document.getElementById('ch-'+id); if(!el) return; const keys=FXMAP[id], o=base(extra);
    if(keys){ o.layout=Object.assign({},o.layout,{padding:{top:20}}); o.plugins.tooltip=o.plugins.tooltip||{}; o.plugins.tooltip.callbacks=Object.assign({},o.plugins.tooltip.callbacks,{footer:it=>it.length?'Tanda: '+LVTXT[lvOf(keys,rows[it[0].dataIndex])]:''}); }
    charts.push(new Chart(el,{data:{labels,datasets},options:o,plugins:keys?[shadePlugin,fxStrip(keys)]:[shadePlugin]})); };
  const legend={plugins:{legend:{display:true,position:'top',align:'end',labels:{boxWidth:10,boxHeight:10}},shade:{rows:shadeRows},tooltip:{callbacks:{title:it=>{const r=rows[it[0].dataIndex];return D?tglPanjang(r.day):tglPendek(r.day)+' '+r.hour;}}}}};

  mk('skor',[bar('Skor',rows.map(r=>r.score),rows.map(r=>r.aktif?COL.spruce:COL.sand)),line('Ambang aktif',rows.map(()=>AKTIF_MIN),COL.tomato,{borderDash:[5,4],borderWidth:1.5,tension:0,fill:false})],{scales:{x:{grid:{display:false},ticks:{maxRotation:0,autoSkip:true}},y:{min:0,max:10,ticks:{stepSize:2},grid:{color:COL.grid}}}});
  mk('pasut',[line('Tinggi air',rows.map(r=>r.sea),COL.teal,{fill:true})]);
  mk('laju',[bar(D?'Laju maks':'Laju',rows.map(r=>r.rate==null?null:Math.round(r.rate*100)),rows.map(r=>r.rate>0?COL.teal:COL.gold))]);
  mk('waktu',[bar(D?'Mayor':'Solunar',rows.map(r=>r.ptSol),COL.spruce,{stack:'w'}),bar(D?'Minor':'Fajar/senja',rows.map(r=>r.ptLight),COL.gold,{stack:'w'})],Object.assign({scales:{x:{stacked:true,grid:{display:false}},y:{stacked:true,min:0,max:D?5:4,ticks:{stepSize:1},grid:{color:COL.grid}}}},legend));
  mk('bulan',[line('Terang bulan',rows.map(r=>Math.round(r.phase.illum*100)),COL.gold,{fill:true,tension:0})],{scales:{x:{grid:{color:COL.grid}},y:{min:0,max:100,grid:{color:COL.grid}}}});
  { const pv=rows.map(r=>r.p).filter(v=>v!=null&&isFinite(v)), lo=pv.length?Math.min(...pv):1005, hi=pv.length?Math.max(...pv):1015, mid=(lo+hi)/2, half=Math.max(5,(hi-lo)/2+1);
    const stp=half>8?5:2;
    mk('tekanan',[line('Tekanan',rows.map(r=>r.p),COL.blue)],{scales:{y:{min:Math.floor((mid-half)/stp)*stp,max:Math.ceil((mid+half)/stp)*stp,ticks:{stepSize:stp}}}}); }
  mk('sst',[line('Suhu air',rows.map(r=>r.sst),COL.tomato)]);
  mk('angin',[line('Angin',rows.map(r=>r.wind),COL.spruce),line('Hembusan',rows.map(r=>r.gust),COL.muted,{borderDash:[4,3],borderWidth:1.5})],Object.assign({scales:{x:{grid:{color:COL.grid}},y:{min:0,grid:{color:COL.grid}}}},legend));
  mk('gel',[line('Gelombang',rows.map(r=>r.wave),COL.blue,{fill:true})],{scales:{x:{grid:{color:COL.grid}},y:{min:0,grid:{color:COL.grid}}}});
  mk('hujan',[bar('Peluang hujan',rows.map(r=>r.rainP),COL.blue),line('Awan',rows.map(r=>r.cloud),COL.muted,{borderWidth:1.5})],Object.assign({scales:{x:{grid:{display:false}},y:{min:0,max:100,grid:{color:COL.grid}}}},legend));
}
function csv(){
  const head=['tanggal','jam','aktif','skor','tinggi_air_m','arah_pasut','laju_cm_per_jam','solunar','fase_bulan','terang_bulan_persen','cahaya','tekanan_hpa','perubahan_tekanan_24j','suhu_air_c','angin_knot','hembusan_knot','gelombang_m','peluang_hujan_persen','hujan_mm','awan_persen','keamanan','klorofil_mg_m3','gelombang_bmkg_m','keamanan_bmkg'];
  const q=v=>v==null?'':/[",;\n]/.test(String(v))?'"'+String(v).replace(/"/g,'""')+'"':String(v);
  const lines=[head.join(',')].concat(st.rows.map(r=>[r.day,r.hour,r.aktif?'Aktif':'Tidak',r.score.toFixed(1),r.sea,r.tideDir,r.rate==null?'':Math.round(r.rate*100),r.solunar||'',r.phase.name,Math.round(r.phase.illum*100),r.light,r.p,r.dp==null?'':r.dp.toFixed(1),r.sst,r.wind,r.gust,r.wave,r.rainP,r.rain,r.cloud,r.safe,r.chl==null?'':r.chl.toFixed(2),r.bm&&r.bm.wave!=null?r.bm.wave:'',r.bmLv||''].map(q).join(',')));
  const blob=new Blob(['﻿'+lines.join('\n')],{type:'text/csv;charset=utf-8'}), a=document.createElement('a');
  a.href=URL.createObjectURL(blob); a.download='aktivitas-ikan-'+st.spot.n.replace(/[^A-Za-z0-9]+/g,'-').replace(/^-|-$/g,'').toLowerCase()+'.csv'; document.body.appendChild(a); a.click(); a.remove();
}

/*CUACA*/
/*PASUT*/
/*PETA*/
/*LAUT*/
/*NAVI*/
/*AMAN*/
/*RENCANA*/
/*KALENDER*/
const TABS=['pasut','ikan','cuaca','peta','seting'], PANEL={ikan:'data',pasut:'pasut',cuaca:'cuaca',peta:'peta',seting:'seting'};
function showTab(t){
  if(!TABS.includes(t)) t='pasut';
  st.tab=t; store.set('tab',t);
  document.querySelectorAll('[role="tab"]').forEach(b=>{ const on=b.dataset.tab===t; b.setAttribute('aria-selected',on); b.tabIndex=on?0:-1; });
  TABS.forEach(k=>{ $('#'+PANEL[k]).hidden=k!==t; });
  if(t==='ikan') renderData();
  if(t==='cuaca'){ const p=wxPoint(), key=p?'cuaca:'+p.la.toFixed(3)+','+p.lo.toFixed(3):null; if(!cw.data||cw.key!==key) loadCuaca(); else renderCuaca(); }
  if(t==='pasut'){ if(st.spot&&ps.key!=='pasut:'+st.spot.id) loadPasut(); else renderPasut(); }
  if(t==='peta') renderPeta();
}
/* ---------- Peristiwa ---------- */
document.addEventListener('click',e=>{
  const tb=e.target.closest('[role="tab"]'); if(tb){ showTab(tb.dataset.tab); return; }
  const go=e.target.closest('[data-go]'); if(go){ showTab(go.dataset.go); return; }
  const pst=e.target.closest('[data-psstep]'); if(pst){ const i=Math.round((Date.parse(ps.day+'T00:00:00Z')-ps.d0)/DAY)+(+pst.dataset.psstep); if(i>=0&&i<PS_DAYS) psGoDay(new Date(ps.d0+i*DAY).toISOString().slice(0,10)); return; }
  const kd=e.target.closest('[data-kal]'); if(kd){ pilihTanggal(kd.dataset.kal,'kal'); return; }
  const d=e.target.closest('[data-day]'); if(d){ st.day=d.dataset.day; pilihTanggal(d.dataset.day,'ikan'); renderData(); return; }
  const o=e.target.closest('[data-open]'); if(o){ openDay(o.dataset.open); return; }
  const td=e.target.closest('[data-tkdel]'); if(td){ tkDel(td.dataset.tkdel); return; }
  const b=e.target.closest('[data-act]'); if(!b) return;
  if(b.dataset.act==='harian'){ st.view='hari'; renderData(); return; }
  if(b.dataset.act==='retry') load(true);
  if(b.dataset.act==='wx-retry'){ loadCuaca(true); if(st.spot) loadExtras(st.spot,true); }
  if(b.dataset.act==='bm-retry'&&st.spot){ b.disabled=true; loadExtras(st.spot,true); }
  if(b.dataset.act==='cadang') cadangUnduh();
  if(b.dataset.act==='pulih') $('#pulih-file').click();
  if(b.dataset.act==='ps-retry') loadPasut(true);
  if(b.dataset.act==='peta-profil'&&pm.map) profToggle();
  if(b.dataset.act==='peta-gaya') setGaya(b.dataset.gaya);
  if(b.dataset.act==='peta-pusat'&&pm.map&&st.spot) pm.map.setView([st.spot.la,st.spot.lo],Math.max(pm.map.getZoom(),11));
  if(b.dataset.act==='peta-saya'&&pm.map&&st.gps) pm.map.setView([st.gps.lat,st.gps.lon],Math.max(pm.map.getZoom(),11));
  if(b.dataset.act==='kal-prev'||b.dataset.act==='kal-next'){ const dm=b.dataset.act==='kal-prev'?-1:1, x=new Date(Date.UTC(kal.y,kal.m+dm,1)); kal.y=x.getUTCFullYear(); kal.m=x.getUTCMonth(); renderKalender(); const f=$('[data-act='+b.dataset.act+']'); if(f) f.focus(); return; }
  if(b.dataset.act==='kal-today'){ pilihTanggal(kalToday(),'kal'); const f=$('#kal [aria-current=date]'); if(f) f.focus(); return; }
  if(b.dataset.act==='csv') csv();
  if(b.dataset.act==='siap') siapMelaut();
  if(b.dataset.act==='sheet') sheetOpen();
  if(b.dataset.act==='tk-baru'){ st.tkForm=true; renderData(); const f=$('#tk-form'); if(f){ f.scrollIntoView({block:'start'}); const i=f.querySelector('[name=ikan]'); if(i) i.focus(); } }
  if(b.dataset.act==='tk-batal'){ st.tkForm=false; renderData(); }
  if(b.dataset.act==='tk-csv') tkCsv();
});
document.addEventListener('keydown',e=>{ if(e.target.getAttribute&&e.target.getAttribute('role')==='tab'&&(e.key==='ArrowRight'||e.key==='ArrowLeft')){ const i=TABS.indexOf(st.tab), n=TABS[(i+(e.key==='ArrowRight'?1:TABS.length-1))%TABS.length]; showTab(n); $('#tab-'+n).focus(); e.preventDefault(); return; }
   const o=e.target.closest&&e.target.closest('[data-open]'); if(o&&(e.key==='Enter'||e.key===' ')){ e.preventDefault(); openDay(o.dataset.open); } });
document.addEventListener('change',e=>{
  if(e.target.id==='only-act'){ st.onlyActive=e.target.checked; renderData(); }
  if(e.target.id==='spot-sel'){ const s=SPOTS.find(x=>x.id===e.target.value); if(s) chooseSpot(s); }
  if(e.target.id==='cm-sel') setCm(e.target.value);
  if(e.target.id==='pulih-file'){ const f=e.target.files&&e.target.files[0]; e.target.value=''; if(f) cadangPulih(f); }
});
document.addEventListener('toggle',e=>{ if(e.target&&e.target.id==='ch-more'){ st.fxOpen=e.target.open; if(e.target.open) charts.forEach(c=>{ try{ c.resize(); }catch(_){} }); } },true);
document.addEventListener('input',e=>{ if(e.target.id==='cm-day') setCmDay(e.target.value); });
document.addEventListener('submit',e=>{ if(e.target.id==='tk-form'){ e.preventDefault(); tkSave(e.target); } });
function chooseSpot(s){
  st.spot=s; st.manual=!(st.auto&&st.auto.spot.id===s.id); store.set('pilihan',st.manual?s.id:null); st.rows=null; st.day=null; st.view='hari';
  renderLoc(); load(); if(st.tab==='cuaca') loadCuaca(); if(st.tab==='pasut') loadPasut(); refreshPeta(true);
}
$('#btn-gps').addEventListener('click',()=>{ st.manual=false; store.set('pilihan',null); locate(); });

/* ---------- Mulai ---------- */
const saved=store.get('pilihan'), lastGps=store.get('gps');
if(saved){ const s=SPOTS.find(x=>x.id===saved); if(s){ st.spot=s; st.manual=true; } }
if(lastGps&&isFinite(lastGps.lat)){ st.gps=lastGps; st.auto=pickSpot(SPOTS,lastGps.lat,lastGps.lon); if(!st.spot) st.spot=st.auto.spot; }
st.sel=kalToday();
renderLoc(); renderData(); if(st.spot) load();
showTab('pasut');
locate();
})();
