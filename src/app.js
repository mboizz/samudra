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

const st={gps:null,gpsErr:null,spot:null,auto:null,manual:false,rows:null,all:null,daily:null,wx:null,loading:false,error:null,fetched:null,seaNote:null};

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
    renderLoc(); load(); loadPasut(); if(st.tab==='cuaca') loadCuaca(); refreshPeta(true);
  }catch(e){ st.gpsErr=e.message; renderLoc(); if(st.spot){ load(); loadPasut(); } }
  $('#btn-gps').disabled=false;
}
function renderLoc(){
  const g=st.gps, sp=st.spot;
  { const a=$('#kepala-titik'); if(a){ a.textContent=sp?sp.n.replace(/ \(.*\)$/,'').replace(/^Pantai /,''):st.gpsErr?'Pilih titik':'Mencari lokasi…'; a.parentNode.setAttribute('aria-label',sp?'Ganti titik, sekarang '+sp.n:'Pilih titik mancing'); } }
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
  st.loading=true; st.error=null; if(st.tab==='ikan'&&!st.tkForm) renderData();
  try{
    const pack=await ambilPack(sp);
    store.set(key,pack); if(!st.spot||st.spot.id!==sp.id) return; apply(pack); loadExtras(sp,force);
  }catch(e){
    if(!st.spot||st.spot.id!==sp.id) return;
    st.loading=false;
    st.error=navigator.onLine===false?'Tidak ada sambungan internet.':'Gagal mengambil data prakiraan ('+(e.name==='AbortError'?'waktu habis':e.message)+').';
    if(cached){ apply(cached); st.error+=' Menampilkan data tersimpan.'; }
    loadExtras(sp);   /* peringatan BMKG tetap diambil walau prakiraan model gagal */
    if(st.tab==='ikan'&&!st.tkForm) renderData(); bmUpdate();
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
  st.noMar=!hasData(pack.mar);
  if(!st.sel) st.sel=kalToday();
  renderKalender(); renderLoc(); if(st.tab==='ikan'&&!st.tkForm) renderData(); bmUpdate();
}

const SAFE={aman:['Aman','ok'],waspada:['Waspada','warn'],bahaya:['Bahaya','bad']};
const COL={spruce:'#18412D',tomato:'#EE4129',muted:'#8A9186',teal:'#2F7D8C',gold:'#B8860B',blue:'#3B6EA8',sand:'#CDBE9A',grid:'rgba(24,65,45,.10)'};
/* ---------- Halaman Catatan dan rencana (dibuka dari Pengaturan) ---------- */
const kembali=(t)=>'<div class="sub-h"><button type="button" class="ico" data-act="kembali" aria-label="Kembali">‹</button><h1>'+t+'</h1></div>';
function renderData(){
  const box=$('#data'); if(!box) return;
  let h=kembali('Catatan dan rencana');
  if(!st.spot){ box.innerHTML=h+'<div class="card empty"><p>Pilih titik mancing dulu.</p><div class="actions tengah"><button data-go="seting">Pilih titik</button></div></div>'; return; }
  if(st.error) h+='<div class="card alert" role="alert"><p class="sm">'+esc(st.error)+'</p><button data-act="retry">Coba lagi</button></div>';
  h+=tkHtml();
  if(st.all) h+=(st.wx&&st.wx.sumber==='met'?MET_KET:'')+(st.noMar?'<p class="sm warn-t" style="margin-bottom:12px">Data pasang surut dan gelombang model tidak tersedia, jadi urutan jam berangkat kurang lengkap.</p>':'')+rencanaHtml();
  else if(st.loading) h+='<div class="card empty" role="status"><p>Mengambil data cuaca dan laut…</p></div>';
  box.innerHTML=h; if(st.all&&st.bdBuka) bdMuat();
}

/*CUACA*/
/*PASUT*/
/*PETA*/
/*LAUT*/
/*NAVI*/
/*AMAN*/
/*RENCANA*/
/*KALENDER*/
/* Tiga menu utama. Halaman lain dibuka dari kepala halaman atau Pengaturan, dan selalu punya tombol kembali. */
const TABS=['kal','pasut','peta'], SUB=['cuaca','seting','ikan'], PANEL={kal:'kalender',pasut:'pasut',peta:'peta',cuaca:'cuaca',seting:'seting',ikan:'data'};
function showTab(t,diam){
  if(!TABS.includes(t)&&!SUB.includes(t)) t='kal';
  const sub=SUB.includes(t), dariSub=SUB.includes(st.tab), ganti=t!==st.tab;
  if(!sub) st.utama=t;
  st.tab=t;
  /* tombol kembali HP menutup halaman lain dulu, bukan keluar dari aplikasi */
  if(!diam&&sub&&!dariSub){ try{ history.pushState({sub:1},''); }catch(_){} }
  document.querySelectorAll('[role="tab"]').forEach(b=>{ const on=b.dataset.tab===t; b.setAttribute('aria-selected',on); b.tabIndex=on||(sub&&b.dataset.tab===st.utama)?0:-1; });
  Object.keys(PANEL).forEach(k=>{ $('#'+PANEL[k]).hidden=k!==t; });
  $('#bm-bar').hidden=t==='cuaca';
  if(t==='kal') renderKalender();
  if(t==='ikan') renderData();
  if(t==='cuaca'){ const p=wxPoint(), key=p?'cuaca:'+p.la.toFixed(3)+','+p.lo.toFixed(3):null; if(!cw.data||cw.key!==key) loadCuaca(); else renderCuaca(); }
  if(t==='pasut'){ if(st.spot&&ps.key!=='pasut:'+st.spot.id) loadPasut(); else renderPasut(); }
  if(t==='peta') renderPeta();
  if(ganti) window.scrollTo(0,0);
}
function tutupSub(){ if(history.state&&history.state.sub) history.back(); else showTab(st.utama||'kal'); }
window.addEventListener('popstate',()=>{ if(SUB.includes(st.tab)) showTab(st.utama||'kal',true); });
/* ---------- Peristiwa ---------- */
document.addEventListener('click',e=>{
  const tb=e.target.closest('[role="tab"]'); if(tb){ showTab(tb.dataset.tab); return; }
  const go=e.target.closest('[data-go]'); if(go){ showTab(go.dataset.go); return; }
  const pd=e.target.closest('[data-psday]'); if(pd){ psGoDay(pd.dataset.psday); return; }
  const kd=e.target.closest('[data-kal]'); if(kd){ pilihTanggal(kd.dataset.kal,'kal'); return; }
  const td=e.target.closest('[data-tkdel]'); if(td){ tkDel(td.dataset.tkdel); return; }
  const b=e.target.closest('[data-act]'); if(!b) return;
  if(b.dataset.act==='kembali'){ tutupSub(); return; }
  if(b.dataset.act==='lapis'){ setCm(b.dataset.cm); return; }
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
  if(b.dataset.act==='kal-today'){ pilihTanggal(kalToday(),'kal'); const f=$('#kalender [aria-current=date]'); if(f) f.focus(); return; }
  if(b.dataset.act==='siap') siapMelaut();
  if(b.dataset.act==='sheet') sheetOpen();
  if(b.dataset.act==='tk-baru'){ st.tkForm=true; renderData(); const f=$('#tk-form'); if(f){ f.scrollIntoView({block:'start'}); const i=f.querySelector('[name=ikan]'); if(i) i.focus(); } }
  if(b.dataset.act==='tk-batal'){ st.tkForm=false; renderData(); }
  if(b.dataset.act==='tk-csv') tkCsv();
});
document.addEventListener('keydown',e=>{ if(e.target.getAttribute&&e.target.getAttribute('role')==='tab'&&(e.key==='ArrowRight'||e.key==='ArrowLeft')){ const i=TABS.indexOf(e.target.dataset.tab), n=TABS[(i+(e.key==='ArrowRight'?1:TABS.length-1))%TABS.length]; showTab(n); $('#tab-'+n).focus(); e.preventDefault(); } });
document.addEventListener('change',e=>{
  if(e.target.id==='spot-sel'){ const s=SPOTS.find(x=>x.id===e.target.value); if(s) chooseSpot(s); }
  if(e.target.id==='cm-sel') setCm(e.target.value);
  if(e.target.id==='pulih-file'){ const f=e.target.files&&e.target.files[0]; e.target.value=''; if(f) cadangPulih(f); }
});
document.addEventListener('input',e=>{ if(e.target.id==='cm-day') setCmDay(e.target.value); });
document.addEventListener('submit',e=>{ if(e.target.id==='tk-form'){ e.preventDefault(); tkSave(e.target); } });
function chooseSpot(s){
  st.spot=s; st.manual=!(st.auto&&st.auto.spot.id===s.id); store.set('pilihan',st.manual?s.id:null); st.rows=st.all=st.daily=null;
  renderLoc(); bmUpdate(); renderKalender(); load(); loadPasut(); if(st.tab==='cuaca') loadCuaca(); if(st.tab==='ikan') renderData(); refreshPeta(true);
}
$('#btn-gps').addEventListener('click',()=>{ st.manual=false; store.set('pilihan',null); locate(); });

/* ---------- Tetap segar ----------
   Aplikasi sering dibiarkan terbuka semalaman: tanggal "hari ini", status BMKG, dan prakiraan diperiksa tiap menit dan setiap kali layar dibuka lagi. */
const segarSt={hari:null,cek:Date.now()};
function segarkan(kembali){
  if(document.visibilityState==='hidden') return; const h=kalToday(), ganti=segarSt.hari&&segarSt.hari!==h, now=Date.now();
  if(ganti){ if(st.sel===segarSt.hari){ st.sel=cw.sel=h; kal.y=null; if(ps.day===segarSt.hari) ps.day=h; } ps.ambang=0; kal.wl={}; }
  segarSt.hari=h;
  if(ganti||kembali||now-segarSt.cek>=600000){ segarSt.cek=now;
    const isi=document.activeElement&&document.activeElement.closest('#data input,#data select');
    if(st.spot&&!st.loading&&!isi) load();   /* memakai simpanan bila umurnya di bawah 1 jam */
    if(st.spot&&!ps.loading&&(ganti||now-(ps.t||0)>6*3600000)) loadPasut();
    if(ganti) renderPasut();
  }
  if(st.tab==='kal'&&!(document.activeElement&&document.activeElement.closest('#kalender'))) renderKalender(); bmUpdate();
}
setInterval(()=>segarkan(false),60000);
document.addEventListener('visibilitychange',()=>segarkan(true)); window.addEventListener('online',()=>segarkan(true));
/* ---------- Mulai ---------- */
const saved=store.get('pilihan'), lastGps=store.get('gps');
if(saved){ const s=SPOTS.find(x=>x.id===saved); if(s){ st.spot=s; st.manual=true; } }
if(lastGps&&isFinite(lastGps.lat)){ st.gps=lastGps; st.auto=pickSpot(SPOTS,lastGps.lat,lastGps.lon); if(!st.spot) st.spot=st.auto.spot; }
st.sel=segarSt.hari=kalToday();
renderLoc(); bmUpdate(); showTab('kal'); if(st.spot){ load(); loadPasut(); }
locate();
})();
