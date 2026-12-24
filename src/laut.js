/* ===== Laut: BMKG resmi, Copernicus di titik terpilih, kedalaman umpan, cek silang gelombang, zona potensi ikan, siap melaut, catatan tangkapan ===== */
const IS_FILE=location.protocol==='file:';
const BMKG_WEB='https://maritim.bmkg.go.id/cuaca/perairan';
const RANK={aman:0,waspada:1,bahaya:2};
const fmtTz=(ms,tz)=>{ const d=new Date(ms+(BM_TZ[tz]||7)*3600000); return HARI[d.getUTCDay()].slice(0,3)+' '+d.getUTCDate()+' '+BLN[d.getUTCMonth()]+' '+pad(d.getUTCHours())+'.'+pad(d.getUTCMinutes())+' '+(tz||'WIB'); };
const umur=ms=>{ const m=Math.round((Date.now()-ms)/60000); return m<60?m+' menit':m<1440?Math.round(m/60)+' jam':Math.round(m/1440)+' hari'; };
function chlTxt(c){ return c<0.1?'sangat rendah, air miskin plankton':c<0.2?'rendah':c<1?'sedang, subur':c<=5?'tinggi, subur':'sangat tinggi, biasanya air keruh'; }

/* ---------- Data tambahan per titik: BMKG + Copernicus (disimpan agar tetap ada saat offline) ---------- */
async function fetchBmkg(sp){
  if(IS_FILE) throw new Error('Data BMKG hanya tersedia di versi situs');
  const g=q=>getJson('/api/bmkg?'+q).catch(()=>null);
  const [w,p,po]=await Promise.all([g('f=warn'),sp.bm?g('f=p&c='+encodeURIComponent(sp.bm)):null,sp.bmo?g('f=p&c='+encodeURIComponent(sp.bmo)):null]);
  const P=bmParse(p), PO=bmParse(po);
  if(!P&&!PO&&!(w&&w.regions)) throw new Error('BMKG tidak menjawab');
  return {p:P,po:PO,warn:bmWarnFor(w,sp.bm),warnO:bmWarnFor(w,sp.bmo),warnOk:!!(w&&w.regions),t:Date.now()};
}
/* ---------- Klorofil dari ubin Copernicus ----------
   Ubin digambar dengan palet abu-abu skala log 0,02-20 mg/m3, lalu tiap piksel diubah kembali menjadi nilai. Satu ubin memuat ribuan sel,
   jadi tidak perlu bertanya titik per titik. Ketelitian sekitar 1% terhadap nilai aslinya. Daratan dan sel kosong transparan. */
const CHL_ABU=(()=>{ const d="000101010110111111112111111111111110111111111111110111111111101111111110111111111011111111101111111111011111111111011111111111111011111111111111111111111111111111111111111111111111111211111111112111111112111111211111211112111121112111211121121121112112121", R=[0]; for(const c of d) R.push(R[R.length-1]+ +c); const inv=[]; for(let g=0;g<256;g++){ const a=R.indexOf(g), b=R.lastIndexOf(g); inv.push(a<0?null:0.02*Math.pow(1000,(a+b)/2/255)); }
  for(let g=1;g<256;g++) if(inv[g]==null) inv[g]=inv[g-1]; return inv; })();
const CHL_Z=7, CHL_SEL=1/24;
async function chlUbin(x,y){
  const q='service=WMTS&version=1.0.0&request=GetTile&layer='+cmEnc(CM.chl.layer)+'&style='+cmEnc('cmap:gray,range:0.02/20,logScale')+'&tilematrixset=EPSG%3A3857&tilematrix='+CHL_Z+'&tilerow='+y+'&tilecol='+x+'&format=image%2Fpng';
  for(const u of (IS_FILE?[]:['/api/cmems?'+q]).concat(CM_BASE+'?'+q)){
    const c=new AbortController(), t=setTimeout(()=>c.abort(),20000);
    try{ const r=await fetch(u,{signal:c.signal}); if(!r.ok) continue;
      const im=await createImageBitmap(await r.blob()), cv=document.createElement('canvas'); cv.width=im.width; cv.height=im.height;
      const cx=cv.getContext('2d',{willReadFrequently:true}); cx.drawImage(im,0,0); return {w:im.width,h:im.height,d:cx.getImageData(0,0,im.width,im.height).data}; }catch(_){} finally{ clearTimeout(t); } }
  return null;
}
/* Grid klorofil untuk kotak {s,n,w,e} pada sel asli 1/24 derajat; null bila tidak ada data */
async function chlGrid(b){
  const n=2**CHL_Z, X=lo=>(lo+180)/360*n, Y=la=>(1-Math.log(Math.tan(la*RAD)+1/Math.cos(la*RAD))/Math.PI)/2*n;
  const ax=lo=>[Math.floor(lo[0]/CHL_SEL),Math.ceil(lo[1]/CHL_SEL)-1], pusat=(a,z)=>{ const o=[]; for(let k=a;k<=z;k++) o.push((k+0.5)*CHL_SEL); return o; };
  const lat=pusat(...ax([b.s,b.n])), lon=pusat(...ax([b.w,b.e])), U=new Map();
  for(const la of [lat[0],lat[lat.length-1]]) for(const lo of [lon[0],lon[lon.length-1]]) U.set(Math.floor(X(lo))+','+Math.floor(Y(la)),null);
  await Promise.all([...U.keys()].map(async k=>{ U.set(k,await chlUbin(...k.split(',').map(Number))); }));
  const z=new Float32Array(lat.length*lon.length).fill(NaN); let ada=0;
  lat.forEach((la,i)=>lon.forEach((lo,j)=>{ const fx=X(lo), fy=Y(la), T=U.get(Math.floor(fx)+','+Math.floor(fy)); if(!T) return;
    const o=(Math.floor(fy%1*T.h)*T.w+Math.floor(fx%1*T.w))*4; if(T.d[o+3]<255) return; z[i*lon.length+j]=CHL_ABU[T.d[o]]; ada++; }));
  return ada?{lat,lon,ny:lat.length,nx:lon.length,z}:null;
}
/* Sel laut terdekat (paling jauh 25 km) yang berisi klorofil */
async function chlDekat(la,lo){
  const g=await chlGrid({s:la-0.25,n:la+0.25,w:lo-0.25,e:lo+0.25}); if(!g) return null; let best=null;
  g.lat.forEach((a,i)=>g.lon.forEach((o,j)=>{ const v=g.z[i*g.nx+j]; if(!isFinite(v)) return; const km=haversineKm(la,lo,a,o); if(km<=25&&(!best||km<best.km)) best={v,la:a,lo:o,km}; }));
  return best;
}
/* Titik pantai sering jatuh di sel darat model: isi yang kosong dari sel laut terdekat, lalu dari titik lebih ke laut */
async function fetchCmSpot(la,lo){
  const o=await fetchCm(la,lo,0).catch(()=>null), r=Object.assign({day:0,chl:null,sst:null,cur:null,wav:null,mld:null,prof:[]},o), utuh=()=>r.chl!=null&&r.prof.length;
  if(utuh()) return r;
  const isi=(v,km)=>{ if(!v) return; for(const k of ['chl','sst','cur','cu','cv','wav','mld']) if(r[k]==null&&v[k]!=null){ r[k]=v[k]; r.off=Math.max(r.off||0,km); } if(!r.prof.length&&v.prof&&v.prof.length){ r.prof=v.prof; r.off=Math.max(r.off||0,km); } };
  const d=await chlDekat(la,lo).catch(()=>null); if(d) isi({chl:d.v},Math.round(d.km));
  if(!utuh()&&d&&d.km>1) for(const f of [1,2.5]){ const pla=la+(d.la-la)*f, plo=lo+(d.lo-lo)*f; isi(await fetchCm(pla,plo,0).catch(()=>null),Math.round(d.km*f)); if(utuh()) break; }
  if(!r.prof.length) for(let k=0;k<8;k++){ const a=k*Math.PI/4, pla=la+12/111*Math.cos(a), plo=lo+12/(111*Math.cos(la*RAD))*Math.sin(a);
    const t=await cmGet(cmQuery(CM.tem,pla,plo,CM_EL[10],cmTime(CM.tem,0))); if(t&&t.value!=null){ isi(await fetchCm(pla,plo,0).catch(()=>null),12); break; } }
  r.any=r.chl!=null||r.sst!=null||r.cur!=null||r.prof.length>0||r.wav!=null; return r;
}
async function loadExtras(sp,force){
  if(!sp) return; const key='xt:'+sp.id, c=store.get(key)||{};
  const fresh=(o,ms)=>o&&o.t&&Date.now()-o.t<ms;
  const la=sp.sla!=null?sp.sla:sp.la, lo=sp.slo!=null?sp.slo:sp.lo;
  let bm=c.bm||null, cm=c.cm||null; const jobs=[];
  /* peringatan BMKG tampil begitu tiba, tidak menunggu Copernicus */
  const tampil=()=>{ store.set(key,{bm,cm}); if(!st.spot||st.spot.id!==sp.id) return; st.xt={spot:sp.id,bm,cm}; if(st.pack&&st.pack.spot===sp.id&&!st.tkForm) apply(st.pack); else bmUpdate(); };
  if(force||!fresh(bm,1800000)) jobs.push(fetchBmkg(sp).then(v=>{ bm=bmGabung(bm,v); tampil(); }).catch(()=>{}));
  /* hasil yang belum lengkap dicoba lagi setelah 15 menit; klorofil lama (≤ 3 hari) tetap dipakai bila yang baru gagal */
  if(force||!fresh(cm,cm&&cm.chl!=null&&cm.prof&&cm.prof.length?3*3600000:900000)) jobs.push(fetchCmSpot(la,lo).then(v=>{ if(v&&v.any){ const kini=Date.now(), lama=cm&&cm.chl!=null?(cm.tc||cm.t):0; v.tc=kini; if(v.chl==null&&kini-lama<3*86400000){ v.chl=cm.chl; v.tc=lama; } cm=Object.assign({},v,{t:kini}); } }).catch(()=>{}));
  if(!jobs.length&&st.xt&&st.xt.spot===sp.id) return;
  await Promise.all(jobs);
  store.set(key,{bm,cm});
  if(!st.spot||st.spot.id!==sp.id) return;
  st.xt={spot:sp.id,bm,cm};
  if(st.pack&&st.pack.spot===sp.id) apply(st.pack); else bmUpdate();
}
function xtNow(){ const sp=st.spot; if(!sp) return null; if(st.xt&&st.xt.spot===sp.id) return st.xt; const c=store.get('xt:'+sp.id); if(c){ st.xt={spot:sp.id,bm:c.bm||null,cm:c.cm||null}; return st.xt; } return null; }
/* Prakiraan BMKG di titik peta: pakai perairan titik terpilih bila titik ketuk dalam 40 km */
function bmNear(lat,lon){ const X=xtNow(), sp=st.spot; if(!X||!X.bm||!sp) return null; if(haversineKm(lat,lon,sp.la,sp.lo)>40) return null; return bmAt(X.bm.p&&X.bm.p.fc,Date.now()); }

/* ---------- Kartu peringatan resmi BMKG ---------- */
const BM_ULANG='<div class="actions"><button data-act="bm-retry">Perbarui BMKG</button></div>';
function bmCardHtml(){
  const sp=st.spot; if(!sp) return '';
  const X=xtNow(), B=X&&X.bm, link='<a href="'+BMKG_WEB+'" target="_blank" rel="noopener">maritim.bmkg.go.id</a>';
  if(!B) return '<section class="card bm"><div class="bm-h"><h2>Peringatan resmi BMKG</h2></div><p class="sm muted">'+(IS_FILE?'Versi berkas tidak bisa mengambil data BMKG (server BMKG hanya melayani lewat situs). Buka samudra-laut.pages.dev atau cek langsung di ':'Data BMKG belum tersedia. Cek langsung di ')+link+'.</p>'+(IS_FILE?'':BM_ULANG)+'</section>';
  const now=Date.now(), P=B.p, e=P?bmAt(P.fc,now):null, L=bmLevel(e), w=B.warn&&now<B.warn.to?B.warn:null;
  let lv=e?L.lv:'aman'; if(w&&now>=w.from&&RANK[w.lv]>RANK[lv]) lv=w.lv;
  /* peringatan yang mulai dalam 24 jam ikut menaikkan status, dengan keterangan jam mulainya */
  const soon=w&&now<w.from&&w.from-now<=24*3600000;
  if(soon&&RANK[w.lv]>RANK[lv]) lv=w.lv;
  /* tanpa peringatan aktif dan status peringatan basi: jangan tampil hijau */
  const basi=!w&&bmBasi(B,now); if(basi&&lv==='aman') lv='waspada';
  const s=SAFE[lv], tag=basi&&(!e||L.lv==='aman')?'Perlu dicek ulang':soon&&lv===w.lv?s[0]+' mulai '+fmtTz(w.from,w.tz).replace(/^\S+ \d+ \S+ /,'').replace(/ \S+$/,''):(e||w?s[0]:'Belum ada data');
  let h='<section class="card bm bm-'+lv+'"><div class="bm-h"><h2>Peringatan resmi BMKG</h2><span class="tag '+(e||w||basi?s[1]:'')+'">'+esc(tag)+'</span></div>';
  h+='<p class="sm muted">'+esc(P?P.name:sp.bm)+' · titik '+esc(sp.n)+'</p>';
  if(w) h+='<p class="bm-w"><b>Peringatan gelombang '+esc(w.label.toLowerCase())+' ('+w.range+')</b> berlaku '+esc(fmtTz(w.from,w.tz))+' – '+esc(fmtTz(w.to,w.tz))+'.</p>';
  else if(basi) h+='<p class="nv-warn2"><b>'+(B.warnOk?'Status peringatan sudah '+umur(B.tw||B.t)+' tidak diperbarui.':'Status peringatan belum berhasil diambil.')+'</b> Bisa saja ada peringatan baru. Perbarui saat ada sinyal sebelum melaut.</p>'+BM_ULANG;
  else h+='<p class="sm">Tidak ada peringatan gelombang tinggi untuk perairan ini dalam 3 hari.</p>';
  if(e&&now<e.t) h+='<p class="xs muted">Rilis BMKG terbaru mulai '+esc(fmtTz(e.t,'WIB'))+'; angka di bawah untuk jam itu.</p>';
  if(!e) h+='<p class="sm muted">Prakiraan BMKG untuk jam ini belum tersedia.</p>';
  if(e) h+='<p class="sm">'+(now<e.t?'Pukul '+esc(fmtTz(e.t,'WIB').replace(/^\S+ \d+ \S+ /,'')):'Sekarang')+': gelombang <b>'+n1(e.wave)+' m</b>'+(e.cat?' ('+esc(e.cat)+')':'')+' · angin <b>'+n0(e.wind)+' knot</b>'+(e.windFrom?' dari '+esc(e.windFrom):'')+(e.gust!=null?', hembusan '+n0(e.gust):'')+(e.cur!=null?' · arus '+n1(e.cur)+' knot'+(e.curTo?' ke '+esc(e.curTo):''):'')+(e.weather?' · '+esc(e.weather):'')+'</p>';
  const eo=B.po?bmAt(B.po.fc,now):null, wo=B.warnO&&now<B.warnO.to?B.warnO:null;
  if(eo||wo) h+='<p class="sm muted">Lepas pantai ('+esc(B.po?B.po.name:sp.bmo)+'): '+(eo?'gelombang '+n1(eo.wave)+' m'+(eo.cat?' ('+esc(eo.cat)+')':'')+', angin '+n0(eo.wind)+' knot':'')+(wo?(eo?' · ':'')+'<b>peringatan '+esc(wo.label.toLowerCase())+'</b>':'')+'</p>';
  const r0=st.rows&&st.rows[0];
  h+=waveCheckHtml([{n:'Open-Meteo',v:r0&&!r0.waveBm?r0.wave:null},{n:'BMKG',v:e&&e.wave},{n:'Copernicus',v:X.cm&&X.cm.wav}],0,w&&(now>=w.from||soon)?w.range:null);
  h+='<p class="xs muted">Sumber: BMKG Maritim'+(P&&P.issued?', terbit '+esc(fmtTz(P.issued,'WIB')):'')+((B.tp||B.t)&&now-(B.tp||B.t)>3*3600000?' · prakiraan diambil '+umur(B.tp||B.t)+' lalu':'')+(w&&now-(B.tw||B.t)>3*3600000?' · peringatan diambil '+umur(B.tw||B.t)+' lalu':'')+'. Status keamanan di Samudra memakai penilaian yang lebih ketat antara model dan BMKG. '+link+'</p></section>';
  return h;
}
/* Satu baris di atas semua menu utama. Hijau hanya bila status BMKG masih segar dan kondisi jam ini aman di semua sumber. */
function bmRingkas(){
  const sp=st.spot, X=xtNow(), B=X&&X.bm, now=Date.now(), r=st.rows&&st.rowsSpot===(sp&&sp.id)?st.rows[0]:null, e=B&&B.p?bmAt(B.p.fc,now):null, L=bmLevel(e);
  if(!sp) return {lv:'waspada',t:'BMKG: pilih titik mancing dulu'};
  const w=B&&B.warn&&now<B.warn.to?B.warn:null, tgl=t=>{ const p=fmtTz(t,w.tz).split(' '); return p.slice(0,3).join(' '); };
  let o;
  if(w) o={lv:w.lv,t:'BMKG: peringatan gelombang '+w.label.toLowerCase()+' ('+w.range+')'+(now<w.from?' mulai '+tgl(w.from):'')};
  else if(!B) o={lv:'waspada',t:IS_FILE?'BMKG: cek di maritim.bmkg.go.id':st.loading?'BMKG: mengambil data…':'BMKG: data belum ada, cek dulu'};
  else if(bmBasi(B,now)) o={lv:'waspada',t:'BMKG: status sudah lama, perlu dicek ulang'};
  else if(L.lv!=='aman') o={lv:L.lv,t:'BMKG: '+L.why.join(', ')};
  else o={lv:'aman',t:'BMKG: tidak ada peringatan'};
  if(r&&RANK[r.safe]>RANK[o.lv]) o={lv:r.safe,t:(o.lv==='aman'?'Tanpa peringatan BMKG, tetapi model: ':o.t+'; model: ')+(r.safeWhy.filter(x=>!/^BMKG/.test(x)).slice(0,2).join(', ')||SAFE[r.safe][0].toLowerCase())};
  return o;
}
function bmUpdate(){
  const c=$('#cuaca-bm'); if(c) c.innerHTML=bmCardHtml();
  const u=$('#peta-umpan-isi'); if(u&&st.tab==='peta') u.innerHTML=cmSpotHtml();
  const b=$('#bm-bar'); if(!b) return; const o=bmRingkas(), k='bm-bar bb-'+o.lv; if(b.className!==k) b.className=k;
  const t=(o.lv==='aman'?'':o.lv==='bahaya'?'Bahaya. ':'Waspada. ')+o.t, h='<span class="bb-i" aria-hidden="true">'+(o.lv==='aman'?'✓':'!')+'</span><span>'+esc(t)+'</span><span class="bb-a" aria-hidden="true">›</span>'; if(b.dataset.h!==h){ b.dataset.h=h; b.innerHTML=h; }
}

/* ---------- Cek silang gelombang antarsumber ---------- */
function waveCheckHtml(src,day,warn){
  const v=src.filter(x=>x.v!=null&&isFinite(x.v)&&!(day&&x.now)); if(v.length<2) return '';
  const a=v.map(x=>+x.v), mx=Math.max(...a), mn=Math.min(...a), mean=a.reduce((p,q)=>p+q,0)/a.length, unsure=mx-mn>=0.5&&(mx-mn)/mean>0.35;
  return '<div class="wc"><span class="wc-l">Cek silang gelombang</span> '+v.map(x=>esc(x.n)+' <b>'+n1(x.v)+' m</b>').join(' · ')
    +' <span class="tag '+(unsure?'warn':'ok')+'">'+(unsure?'data tidak pasti':'sepakat')+'</span>'
    +(warn?'<p class="xs">'+(unsure?'Selisih antarsumber besar. ':'')+'BMKG memperingatkan gelombang <b>'+warn+'</b>: ikuti peringatan itu, bukan angka model.</p>':unsure?'<p class="xs">Selisih antarsumber besar. Anggap gelombang bisa setinggi <b>'+n1(mx)+' m</b> dan utamakan peringatan BMKG.</p>':'')+'</div>';
}

/* ---------- Saran kedalaman umpan dari profil suhu ---------- */
function umpan(cm){
  if(!cm||!cm.prof||cm.prof.length<3) return null;
  const P=cm.prof; let tc=null;
  for(let i=1;i<P.length;i++){ const dt=P[i-1].t-P[i].t, g=dt/(P[i].d-P[i-1].d); if(dt>=1&&(!tc||g>tc.g)) tc={a:P[i-1].d,b:P[i].d,ta:P[i-1].t,tb:P[i].t,g}; }
  const mld=cm.mld!=null&&isFinite(cm.mld)?Math.round(cm.mld):null;
  if(!tc) return {mixed:true,mld};
  /* batas atas termoklin: kedalaman lapisan campuran bila jatuh di antara dua titik profil, selain itu tengah-tengahnya */
  const top=Math.max(5,Math.round(mld!=null&&mld>=tc.a&&mld<=tc.b?mld:(tc.a+tc.b)/2));
  return {tc,mld,top,lo:Math.max(0,top-10)};
}
/* Suhu pada kedalaman d dari profil (interpolasi linear antartitik) */
function profT(P,d){ if(!P.length) return null; if(d<=P[0].d) return P[0].t; for(let i=1;i<P.length;i++) if(d<=P[i].d){ const a=P[i-1],b=P[i]; return a.t+(b.t-a.t)*(d-a.d)/(b.d-a.d); } return null; }
/* Rentang kedalaman (m) yang suhunya di antara lo..hi, dibatasi dasar laut; hasil: [atas,bawah], 'dalam' (lebih dalam dari profil) atau null */
function profBand(P,lo,hi,maxD){
  const end=Math.min(P[P.length-1].d,maxD!=null?maxD:999); let top=null,bot=null;
  for(let d=0;d<=end;d++){ const t=profT(P,d); if(t==null) break; if(t>=lo&&t<=hi){ if(top==null) top=d; bot=d; } else if(top!=null) break; }
  if(top!=null) return [top,bot];
  const tl=profT(P,end); return tl!=null&&tl>hi&&(maxD==null||maxD>end+5)?'dalam':null;
}
/* Kedalaman dasar laut (m, positif) di titik: grid BATNAS lokal, grid kontur di layar, atau cache ketukan */
function spotDepth(la,lo){
  try{ const L=pm.local; if(ktLocalHas(L,la,lo)){ const i=Math.round((la-L.lat0)/L.step), j=Math.round((lo-L.lon0)/L.step), z=L.z[i*L.nx+j]; if(isFinite(z)&&z<0) return -z; } }catch(_){}
  if(pm.grid){ const z=ktSample(pm.grid,la,lo); if(z!=null&&z<0) return -z; }
  const c=store.get('dep:'+la.toFixed(3)+','+lo.toFixed(3)); return c!=null&&c<0?-c:null;
}
/* Jenis ikan dan suhu kesukaan umum (perkiraan dari pustaka perikanan, rentang lebar) */
const IKAN_SUHU=[
  {n:'Tongkol & cakalang',lo:24,hi:31,cap:'tc',t:'Gerombolan di lapisan hangat atas; cari buih, burung, dan riak.'},
  {n:'Tenggiri & lemadang',lo:25,hi:31,t:'Pemburu permukaan; tonda (trolling) 4–7 knot atau umpan hidup.',top:15},
  {n:'Tuna sirip kuning',lo:20,hi:31,cap:'tc20',t:'Lapisan campuran sampai sedikit di bawah termoklin; siang lebih dalam.'},
  {n:'Tuna mata besar',lo:13,hi:25,t:'Air dingin di bawah termoklin; siang bisa ratusan meter.'}
];
function umpanHtml(cm,ctx){
  const u=umpan(cm); if(!u) return '';
  ctx=ctx||{}; const P=cm.prof, dep=ctx.dep!=null&&isFinite(ctx.dep)&&ctx.dep>0?Math.round(ctx.dep):null, maxD=dep!=null?Math.max(2,dep-2):null;
  const curKn=cm.cur!=null?cm.cur*1.94384:null;
  let h='<div class="umpan"><div class="umpan-h">Saran kedalaman umpan</div>';
  /* ringkasan */
  if(u.mixed) h+='<p>Air hangat tercampur sampai ±100 m. Ikan pelagis bisa di kedalaman mana saja: mulai <b>0–20 m</b>, turunkan bertahap bila sepi.</p>';
  else h+='<p>Ikan pelagis paling banyak di lapisan hangat <b>0–'+Math.min(u.top,maxD||u.top)+' m</b>. Termoklin (suhu turun cepat) di <b>'+u.tc.a+'–'+u.tc.b+' m</b>.</p>';
  if(dep!=null) h+='<p class="sm">Kedalaman dasar di titik ini <b>±'+dep.toLocaleString('id-ID')+' m</b>'+(dep<u.top?': seluruh kolom air hangat, ikan pelagis dan dasar berdekatan.':'.')+'</p>';
  /* profil suhu */
  const tMin=Math.min(...P.map(x=>x.t)), tMax=Math.max(...P.map(x=>x.t)), span=Math.max(2,tMax-tMin+1);
  h+='<div class="up-prof" role="img" aria-label="Profil suhu: '+P.map(x=>x.d+' meter '+fx1(x.t)+' derajat').join(', ')+'">';
  P.forEach(x=>{ const inT=u.tc&&x.d>=u.tc.a&&x.d<=u.tc.b, below=dep!=null&&x.d>dep;
    h+='<div class="up-r'+(inT?' up-tc':'')+(below?' up-off':'')+'"><span class="up-d">'+x.d+' m</span><span class="up-bar"><i style="width:'+Math.round(25+75*(x.t-tMin+0.5)/span)+'%"></i></span><span class="up-t">'+fx1(x.t)+' °C</span></div>'; });
  if(dep!=null&&dep<=P[P.length-1].d) h+='<div class="up-r up-dasar"><span class="up-d">'+dep+' m</span><span class="up-bar"></span><span class="up-t">dasar</span></div>';
  h+='</div>'+(u.tc?'<p class="xs muted">Baris bergaris = termoklin.'+(dep!=null&&dep<P[P.length-1].d?' Baris pudar = di bawah dasar laut.':'')+'</p>':'');
  /* per jenis ikan */
  const rows=IKAN_SUHU.map(f=>{ let b=profBand(P,f.lo,f.hi,maxD), txt;
    if(Array.isArray(b)){ if(f.top) b=[b[0],Math.min(b[1],f.top)]; if(f.cap&&u.tc) b=[b[0],Math.max(b[0],Math.min(b[1],u.tc.b+(f.cap==='tc20'?20:0)))];
      const end=P[P.length-1].d, open=b[1]>=end&&(maxD==null||maxD>end); txt=open?'dari '+b[0]+' m ke bawah':b[0]===b[1]?'±'+b[0]+' m':b[0]+'–'+b[1]+' m'; }
    else if(b==='dalam') txt='lebih dalam dari '+P[P.length-1].d+' m'; else txt=dep!=null&&dep<60?'jarang di perairan sedangkal ini':'—';
    return '<li class="up-i"><div class="up-k">'+f.n+'<small>'+f.lo+'–'+f.hi+' °C</small></div><div class="up-v"><b>'+txt+'</b><small>'+f.t+'</small></div></li>'; });
  const deepB=dep!=null&&dep>200;
  rows.push('<li class="up-i"><div class="up-k">Kakap, kerapu, kurisi<small>ikan dasar, umumnya 20–200 m</small></div><div class="up-v"><b>'+(deepB?'terlalu dalam di sini (±'+dep.toLocaleString('id-ID')+' m)':dep!=null?'di dasar ±'+dep.toLocaleString('id-ID')+' m':'di dasar')+'</b><small>'+(deepB?'Cari tubir atau karang yang lebih dangkal (garis kontur rapat 30–200 m di Peta).':'Turunkan sampai dasar lalu angkat 1–3 m; cari tubir dan karang (garis kontur rapat di Peta).')+'</small></div></li>');
  rows.push('<li class="up-i"><div class="up-k">Cumi-cumi<small>malam, dengan lampu</small></div><div class="up-v"><b>0–15 m'+(dep!=null&&dep<=60?', siang dekat dasar':'')+'</b><small>Cumi naik ke cahaya; paling ramai saat bulan gelap.</small></div></li>');
  h+='<div class="up-sub">Per jenis ikan (dari suhu kesukaan)</div><ul class="up-list">'+rows.join('')+'</ul>';
  /* per waktu */
  const hr=new Date().getHours(), slot=hr>=4&&hr<7?0:hr>=7&&hr<16?1:hr>=16&&hr<19?2:3, top=u.mixed?20:Math.min(u.top,maxD||u.top), lo=u.mixed?0:Math.min(u.lo,top);
  const W=[['Fajar','04–07','0–10 m','ikan naik mengejar umpan kecil; waktu terbaik untuk popping dan tonda'],
           ['Siang','07–16',(lo>0?lo+'–':'0–')+top+' m','cahaya terang, pelagis turun mendekati batas termoklin'],
           ['Senja','16–19','0–15 m','ikan naik lagi; jigging cepat dan casting'],
           ['Malam','19–04','0–20 m','dengan lampu: cumi, layur, dan ikan kecil naik; pelagis besar ikut di bawahnya']];
  h+='<div class="up-sub">Per waktu</div><ul class="up-list">'+W.map((w,i)=>'<li class="up-i'+(i===slot?' up-now':'')+'"><div class="up-k">'+w[0]+(i===slot?' <span class="tag ok">sekarang</span>':'')+'<small>'+w[1]+'</small></div><div class="up-v"><b>'+w[2]+'</b><small>'+w[3]+'</small></div></li>').join('')+'</ul>';
  /* patokan peralatan dari arus */
  if(curKn!=null){ const tgt=Math.max(10,Math.min(dep!=null?dep:top,top>0?Math.max(top,20):20)), lv=curKn<0.5?['lemah',1,1.1]:curKn<1?['sedang',1.5,1.3]:['kuat',2,1.6];
    const g=Math.max(20,Math.round(tgt*lv[1]/10)*10), lin=Math.round(tgt*lv[2]);
    h+='<p class="sm up-alat"><b>Patokan peralatan</b> (arus '+lv[0]+' '+fx1(curKn)+' knot): untuk kedalaman '+tgt+' m, jig sekitar <b>'+g+' g</b>'+(dep!=null&&dep>tgt+20&&dep<=200?' (ikan dasar di '+dep+' m: '+Math.max(20,Math.round(dep*lv[1]/10)*10)+' g)':'')+', tali keluar sekitar <b>'+lin+' m</b> karena terseret arus. Patokan kasar; tambah berat bila jig tidak tegak ke bawah.</p>'; }
  h+='<p class="xs muted">Dari profil suhu model Copernicus (0, 10, 30, 50, 100 m)'+(u.tc?'; termoklin '+u.tc.a+'–'+u.tc.b+' m ('+fx1(u.tc.ta)+'→'+fx1(u.tc.tb)+' °C)':'')+(u.mld!=null?'; lapisan campuran ±'+u.mld+' m':'')+'. Suhu kesukaan ikan dari pustaka perikanan, rentang umum. Semua perkiraan, bukan pengukuran.</p></div>';
  return h;
}
/* Ringkasan Copernicus di titik terpilih, untuk menu Peta */
function cmSpotHtml(){
  const X=xtNow(), cm=X&&X.cm; if(!cm) return '<p class="xs muted">Klorofil dan profil suhu Copernicus belum tersedia'+(navigator.onLine===false?' (tanpa sinyal)':'')+'.</p>';
  let h='<p class="sm">Klorofil '+(cm.chl!=null?'<b>'+fx1(cm.chl,2)+' mg/m³</b> <span class="muted">'+chlTxt(cm.chl)+(cm.tc&&Date.now()-cm.tc>6*3600000?', tersimpan '+umur(cm.tc)+' lalu':'')+'</span>':'<span class="muted">belum tersedia</span>')+(cm.sst!=null?' · suhu satelit <b>'+fx1(cm.sst)+' °C</b>':'')+'</p>';
  if(cm.off) h+='<p class="xs muted">Nilai Copernicus diambil ±'+cm.off+' km dari titik (sel terdekat yang berisi data laut).</p>';
  const sp=st.spot, sla=sp&&(sp.sla!=null?sp.sla:sp.la), slo=sp&&(sp.slo!=null?sp.slo:sp.lo);
  return h+umpanHtml(cm,{dep:sp?spotDepth(sla,slo):null})+(cm.t&&Date.now()-cm.t>6*3600000?'<p class="xs muted">Data tersimpan '+umur(cm.t)+' lalu.</p>':'');
}

/* ---------- Zona potensi ikan ---------- */
const zn={layer:null,marks:null,req:0,key:'',data:null};
function zonaLegend(){
  return '<div class="zl"><span class="zl-bar" aria-hidden="true"></span><span class="zl-t"><b>Zona potensi ikan</b>: makin merah makin berpotensi. Gabungan front suhu (MUR NOAA/JPL), front dan kadar klorofil (Copernicus harian, cadangan VIIRS NOAA-20), tepi paparan dan tubir (BATNAS/ETOPO), serta arus (Open-Meteo). Ketuk tanda Z1–Z3 untuk alasannya.</span></div>'
    +'<p id="zona-st" class="xs muted" role="status"></p>';
}
function zonaSt(t,warn){ const e=$('#zona-st'); if(e){ e.textContent=t; e.classList.toggle('warn-t',!!warn); } }
function zonaClear(){ if(zn.layer){ zn.layer.remove(); zn.layer=null; } if(zn.marks){ zn.marks.remove(); zn.marks=null; } zn.key=''; }
function erddapRows(j){ const t=j&&j.table; if(!t) return null; const c=t.columnNames, la=c.indexOf('latitude'), lo=c.indexOf('longitude'), v=c.length-1; return t.rows.map(r=>[+r[la],+r[lo],r[v]==null?null:+r[v]]); }
/* Baris ERDDAP -> grid teratur (median bila ada beberapa hari) */
function rowsGrid(rows){
  const LA=[...new Set(rows.map(r=>r[0].toFixed(4)))].map(Number).sort((a,b)=>a-b), LO=[...new Set(rows.map(r=>r[1].toFixed(4)))].map(Number).sort((a,b)=>a-b);
  const iLa=new Map(LA.map((v,i)=>[v.toFixed(4),i])), iLo=new Map(LO.map((v,i)=>[v.toFixed(4),i])), bag=new Array(LA.length*LO.length);
  rows.forEach(r=>{ if(r[2]==null||!isFinite(r[2])) return; const k=iLa.get(r[0].toFixed(4))*LO.length+iLo.get(r[1].toFixed(4)); (bag[k]=bag[k]||[]).push(r[2]); });
  const z=new Float32Array(LA.length*LO.length).fill(NaN);
  for(let k=0;k<z.length;k++){ const b=bag[k]; if(b&&b.length){ b.sort((x,y)=>x-y); z[k]=b[b.length>>1]; } }
  return {lat:LA,lon:LO,ny:LA.length,nx:LO.length,z};
}
async function zonaGet(v,b,k){
  const qs='v='+v+'&s='+b.s.toFixed(3)+'&n='+b.n.toFixed(3)+'&w='+b.w.toFixed(3)+'&e='+b.e.toFixed(3)+'&k='+k;
  const t0=new Date(Date.now()-9*86400000).toISOString().slice(0,10)+'T12:00:00Z', E=encodeURIComponent;
  const direct=v==='sst'?'https://coastwatch.pfeg.noaa.gov/erddap/griddap/jplMURSST41.json?'+E('analysed_sst[(last)][('+b.s.toFixed(3)+'):'+k+':('+b.n.toFixed(3)+')][('+b.w.toFixed(3)+'):'+k+':('+b.e.toFixed(3)+')]')
    :'https://coastwatch.noaa.gov/erddap/griddap/noaacwN20VIIRSchlaDaily.json?'+E('chlor_a[('+t0+'):1:(last)][(0.0)][('+b.s.toFixed(3)+'):'+k+':('+b.n.toFixed(3)+')][('+b.w.toFixed(3)+'):'+k+':('+b.e.toFixed(3)+')]');
  const tries=IS_FILE?[direct]:['/api/zona?'+qs,direct];
  for(const u of tries){ try{ const j=await getJson(u); const r=erddapRows(j); if(r&&r.length){ const times=j.table.rows.map(x=>x[0]); return {g:rowsGrid(r),t0:times[0],t1:times[times.length-1],src:j.sumber||(v==='sst'?'MUR':'VIIRS')}; } }catch(_){} }
  return null;
}
async function zonaChl(b,k){ const g=await chlGrid(b).catch(()=>null); return g&&g.nx>2&&g.ny>2?{g,src:'Copernicus'}:zonaGet('chl',b,k); }
async function zonaCur(b){
  const P=[]; for(let i=0;i<6;i++) for(let j=0;j<6;j++) P.push([b.s+(b.n-b.s)*(i+0.5)/6,b.w+(b.e-b.w)*(j+0.5)/6]);
  try{ const r=await getJson('https://marine-api.open-meteo.com/v1/marine?latitude='+P.map(p=>p[0].toFixed(3)).join(',')+'&longitude='+P.map(p=>p[1].toFixed(3)).join(',')+'&current=ocean_current_velocity');
    const A=Array.isArray(r)?r:[r]; return P.map((p,i)=>({la:p[0],lo:p[1],v:A[i]&&A[i].current?A[i].current.ocean_current_velocity:null})); }catch(_){ return null; }
}
const near=(g,la,lo)=>{ if(!g) return NaN; const i=Math.round((la-g.lat[0])/((g.lat[g.ny-1]-g.lat[0])/(g.ny-1)||1)), j=Math.round((lo-g.lon[0])/((g.lon[g.nx-1]-g.lon[0])/(g.nx-1)||1)); return i<0||j<0||i>=g.ny||j>=g.nx?NaN:g.z[i*g.nx+j]; };
/* Gradien besaran per km pada grid teratur */
function gradKm(g,tf){
  const out=new Float32Array(g.ny*g.nx).fill(NaN), dy=Math.abs(g.lat[1]-g.lat[0])*111.32||1, f=v=>tf?tf(v):v;
  for(let i=0;i<g.ny;i++){ const dx=Math.abs(g.lon[1]-g.lon[0])*111.32*Math.cos(g.lat[i]*RAD)||1;
    for(let j=0;j<g.nx;j++){ const c=g.z[i*g.nx+j]; if(!isFinite(c)) continue;
      const v=(a,b)=>{ const x=a>=0&&a<g.ny&&b>=0&&b<g.nx?g.z[a*g.nx+b]:NaN; return isFinite(x)?f(x):f(c); };
      const gx=(v(i,j+1)-v(i,j-1))/(2*dx), gy=(v(i+1,j)-v(i-1,j))/(2*dy); out[i*g.nx+j]=Math.hypot(gx,gy); } }
  return out;
}
/* Skor 0-1 per sel: 30% front suhu, 25% front klorofil, 15% kadar klorofil, 20% tepi paparan/tubir, 10% arus */
function zonaScore(S,C,bath,cur){
  const gS=gradKm(S), Cg=C?C.g:null, gC=Cg?gradKm(Cg,v=>Math.log10(Math.max(0.01,v))):null, Cgrid=Cg&&{lat:Cg.lat,lon:Cg.lon,ny:Cg.ny,nx:Cg.nx,z:gC};
  const cl=(x,a,b)=>Math.max(0,Math.min(1,(x-a)/(b-a)));
  const out=new Float32Array(S.ny*S.nx).fill(NaN), parts=new Array(S.ny*S.nx);
  for(let i=0;i<S.ny;i++) for(let j=0;j<S.nx;j++){ const k=i*S.nx+j; if(!isFinite(S.z[k])) continue;
    const la=S.lat[i], lo=S.lon[j];
    const fS=cl(gS[k],0.01,0.06);
    const chl=Cg?near(Cg,la,lo):NaN, gc=Cgrid?near(Cgrid,la,lo):NaN;
    const fC=isFinite(gc)?cl(gc,0.005,0.035):0.3, fL=isFinite(chl)?(chl>=0.2&&chl<=5?1:chl>=0.1&&chl<0.2?0.4:0.1):0.3;
    let fB=0.3, dep=null, slope=null;
    if(bath){ const z=ktSample(bath,la,lo); if(z!=null){ if(z>=0){ continue; } dep=-z; const d=0.02, zx=ktSample(bath,la,lo+d), zy=ktSample(bath,la+d,lo);
      if(zx!=null&&zy!=null){ slope=Math.hypot((zx-z)/(d*111.32*Math.cos(la*RAD)),(zy-z)/(d*111.32)); fB=dep<30?0.25:dep<=600?Math.max(0.35,cl(slope,5,60)):0.15; } } }
    let fU=0.5, cv=null; if(cur){ let best=null,bd=1e9; cur.forEach(c=>{ const dd=(c.la-la)**2+(c.lo-lo)**2; if(c.v!=null&&dd<bd){ bd=dd; best=c; } }); if(best){ cv=best.v; fU=cv>=0.5&&cv<=3?1:cv<0.5?0.4:0.5; } }
    out[k]=0.30*fS+0.25*fC+0.15*fL+0.20*fB+0.10*fU;
    parts[k]={fS,fC,fL,fB,fU,gs:gS[k],gc,chl,dep,slope,cv,sst:S.z[k]};
  }
  /* haluskan 3x3 agar tidak berbintik */
  const sm=new Float32Array(out.length).fill(NaN);
  for(let i=0;i<S.ny;i++) for(let j=0;j<S.nx;j++){ const k=i*S.nx+j; if(!isFinite(out[k])) continue; let s=0,n=0;
    for(let a=-1;a<=1;a++) for(let b=-1;b<=1;b++){ const ii=i+a, jj=j+b; if(ii<0||jj<0||ii>=S.ny||jj>=S.nx) continue; const v=out[ii*S.nx+jj]; if(isFinite(v)){ s+=v; n++; } }
    sm[k]=s/n; }
  return {z:sm,parts};
}
async function zonaLoad(){
  const map=pm.map; if(!map||pm.cm!=='zpi') return;
  if(map.getZoom()<8){ zonaSt('Perbesar peta (zoom 8 ke atas) untuk menghitung zona potensi ikan.'); return; }
  const c=map.getCenter(), bb=map.getBounds(), MAX=1.2, snap=v=>Math.round(v*20)/20;
  let s=bb.getSouth(), n=bb.getNorth(), w=bb.getWest(), e=bb.getEast();
  if(n-s>MAX){ s=c.lat-MAX/2; n=c.lat+MAX/2; } if(e-w>MAX){ w=c.lng-MAX/2; e=c.lng+MAX/2; }
  const b={s:snap(s-0.05),n:snap(n+0.05),w:snap(w-0.05),e:snap(e+0.05)};
  const key=[b.s,b.n,b.w,b.e].join(',');
  if(zn.key===key&&zn.layer) return;
  const id=++zn.req; zonaSt('Menghitung zona potensi ikan (suhu, klorofil, kedalaman, arus)…');
  const span=Math.max(b.n-b.s,b.e-b.w), kS=Math.max(1,Math.ceil(span/0.01/70)), kC=Math.max(1,Math.ceil(span/0.0375/40));
  const [S,C,cur]=await Promise.all([zonaGet('sst',b,kS),zonaChl(b,kC),zonaCur(b)]);
  if(id!==zn.req||pm.cm!=='zpi') return;
  if(!S||S.g.nx<3||S.g.ny<3){ zonaSt('Data suhu permukaan tidak bisa diambil. Zona perlu sinyal internet; coba lagi atau geser peta.',true); return; }
  const R=zonaScore(S.g,C,pm.grid,cur);
  zonaDraw(S.g,R,b); zn.key=key;
  const tg=t=>t?tglPendek(t.slice(0,10)):'–';
  zonaSt('Suhu: '+S.src+' '+tg(S.t1)+(C?' · klorofil: '+(C.t0?C.src+' '+tg(C.t0)+'–'+tg(C.t1):C.src+' harian terbaru'):' · klorofil tidak tersedia')+(pm.grid?'':' · kedalaman belum dimuat')+(cur?'':' · arus tidak tersedia')+'. Perkiraan peluang, bukan jaminan ada ikan.');
}
function zonaDraw(g,R,b){
  zonaClear(); if(!pm.map) return;
  const up=6, W=g.nx*up, H=g.ny*up, cv=document.createElement('canvas'); cv.width=W; cv.height=H;
  const cx=cv.getContext('2d'), im=cx.createImageData(W,H), z=R.z;
  const at=(i,j)=>{ i=Math.max(0,Math.min(g.ny-1,i)); j=Math.max(0,Math.min(g.nx-1,j)); return z[i*g.nx+j]; };
  const col=v=>v<0.42?null:v<0.52?[217,177,91,0.30]:v<0.62?[226,140,60,0.45]:[238,65,41,0.6];
  for(let y=0;y<H;y++){ const fi=(H-1-y)/up-0.5+0.5/up; const i=Math.floor(fi), a=fi-i;    /* baris lintang naik, kanvas turun */
    for(let x=0;x<W;x++){ const fj=x/up-0.5+0.5/up, j=Math.floor(fj), bb=fj-j;
      const q=[at(i,j),at(i,j+1),at(i+1,j),at(i+1,j+1)]; if(q.some(v=>!isFinite(v))){ const v0=at(Math.round(fi),Math.round(fj)); if(!isFinite(v0)) continue; q.fill(v0); }
      const v=q[0]*(1-a)*(1-bb)+q[1]*(1-a)*bb+q[2]*a*(1-bb)+q[3]*a*bb, c=col(v); if(!c) continue;
      const o=(y*W+x)*4; im.data[o]=c[0]; im.data[o+1]=c[1]; im.data[o+2]=c[2]; im.data[o+3]=Math.round(c[3]*255); } }
  cx.putImageData(im,0,0);
  const hy=(g.lat[1]-g.lat[0])/2, hx=(g.lon[1]-g.lon[0])/2;
  zn.layer=L.imageOverlay(cv.toDataURL('image/png'),[[g.lat[0]-hy,g.lon[0]-hx],[g.lat[g.ny-1]+hy,g.lon[g.nx-1]+hx]],{pane:'zona',opacity:1,interactive:false,className:'zona-fill',attribution:'Zona: NOAA, Copernicus Marine'}).addTo(pm.map);
  /* tiga puncak terkuat, berjarak minimal 8 km */
  const peaks=[]; for(let i=1;i<g.ny-1;i++) for(let j=1;j<g.nx-1;j++){ const v=z[i*g.nx+j]; if(!(v>=0.55)) continue; let top=true; for(let a=-1;a<=1&&top;a++) for(let c=-1;c<=1;c++){ if((a||c)&&z[(i+a)*g.nx+j+c]>v){ top=false; break; } } if(top) peaks.push({i,j,v}); }
  peaks.sort((p,q)=>q.v-p.v); const pick=[];
  for(const p of peaks){ if(pick.length>=3) break; if(pick.every(q=>haversineKm(g.lat[p.i],g.lon[p.j],g.lat[q.i],g.lon[q.j])>=8)) pick.push(p); }
  zn.marks=L.layerGroup().addTo(pm.map);
  pick.forEach((p,n)=>{ const k=p.i*g.nx+p.j, P=R.parts[k]||{};
    L.marker([g.lat[p.i],g.lon[p.j]],{keyboard:true,title:'Zona '+(n+1),icon:L.divIcon({className:'zpi-pt',iconSize:[30,30],iconAnchor:[15,15],html:'<span>Z'+(n+1)+'</span>'})})
      .bindPopup(zonaPop(n+1,p.v,P,g.lat[p.i],g.lon[p.j]),{maxWidth:270}).addTo(zn.marks); });
  if(!pick.length) zonaSt('Tidak ada zona menonjol di area ini. Coba geser atau perkecil peta.');
}
function zonaPop(n,v,P,la,lo){
  const lv=x=>x>=0.7?'kuat':x>=0.35?'sedang':'lemah', r=(l,t)=>'<div class="cw-r"><span>'+l+'</span><b>'+t+'</b></div>';
  return '<div class="pop zpi-pop"><b>Zona '+n+'</b> <span class="tag '+(v>=0.62?'bad':'warn')+'">skor '+fx1(v,2)+'</span><br><span class="num muted">'+la.toFixed(3)+', '+lo.toFixed(3)+'</span>'
    +r('Front suhu',lv(P.fS)+(P.gs!=null&&isFinite(P.gs)?' <small>'+fx1(P.gs,3)+' °C/km</small>':''))
    +r('Front klorofil',isFinite(P.gc)?lv(P.fC):'—')
    +r('Klorofil',isFinite(P.chl)?fx1(P.chl,2)+' mg/m³':'—')
    +r('Kedalaman',P.dep!=null?Math.round(P.dep).toLocaleString('id-ID')+' m'+(P.slope!=null&&P.slope>=20?' <small>tubir</small>':''):'—')
    +r('Arus',P.cv!=null?fx1(P.cv)+' km/j':'—')
    +r('Suhu permukaan',isFinite(P.sst)?fx1(P.sst)+' °C':'—')
    +'<p class="muted" style="margin-top:4px">Front = batas dua massa air; plankton dan ikan kecil berkumpul di sini, lalu ikan besar ikut.</p>'+nvTapActs(la,lo,'Zona '+n)+'</div>';
}

/* ---------- Siapkan untuk melaut: simpan data dan ubin peta agar terbuka tanpa sinyal ---------- */
function siapSt(t){ document.querySelectorAll('.siap-st').forEach(e=>{ e.innerHTML=t; }); }
function siapInfo(){ const sp=st.spot; if(!sp) return ''; const s=store.get('siap:'+sp.id); return s?'Terakhir disiapkan '+umur(s.t)+' lalu'+(s.tiles?' · '+s.tiles+' ubin peta tersimpan':'')+'.':''; }
const tileXY=(la,lo,z)=>{ const n=2**z, r=la*RAD; return [Math.floor((lo+180)/360*n),Math.floor((1-Math.log(Math.tan(r)+1/Math.cos(r))/Math.PI)/2*n)]; };
async function siapMelaut(){
  const sp=st.spot; if(!sp){ siapSt('<span class="warn-t">Pilih titik mancing dulu.</span>'); return; }
  if(navigator.onLine===false){ siapSt('<span class="warn-t">Perlu sinyal internet untuk menyiapkan data.</span>'); return; }
  document.querySelectorAll('[data-act=siap]').forEach(b=>b.disabled=true);
  const step=[]; const say=t=>{ step.push(t); siapSt(step.map(x=>'<span>'+x+'</span>').join('<br>')); };
  try{
    say('1/4 Prakiraan pasang surut, angin dan gelombang…'); await load(true);
    say('2/4 Peringatan BMKG dan data Copernicus…'); await loadExtras(sp,true);
    try{ if(typeof loadPasut==='function') await loadPasut(true); }catch(_){}
    try{ if(typeof loadCuaca==='function') await loadCuaca(true); }catch(_){}
    let n=0;
    if(!IS_FILE&&'caches' in window&&navigator.serviceWorker&&navigator.serviceWorker.controller){
      say('3/4 Ubin peta di sekitar '+esc(sp.n)+'…');
      const cache=await caches.open('samudra-ubin'), jobs=[];
      /* Copernicus (klorofil, arus, gelombang hari ini) lewat perantara situs: disimpan dengan alamat aslinya */
      for(const key of ['chl','cur','wav']){ const c=CM[key];
        for(let z=6;z<=10;z++){ const R=z>=9?0.35:0.8, [x0,y0]=tileXY(sp.la+R,sp.lo-R,z), [x1,y1]=tileXY(sp.la-R,sp.lo+R,z);
          for(let x=x0;x<=x1;x++) for(let y=y0;y<=y1;y++){ const orig=cmTileUrl(c,0,z,x,y); jobs.push(()=>fetch('/api/cmems?'+orig.split('?')[1]).then(r=>r.ok?cache.put(orig,r).then(()=>{ n++; }):null).catch(()=>{})); } } }
      /* Peta dasar GEBCO (lapisan yang aktif) di zoom 8-12 */
      const base=pm.map&&Object.values(pm.map._layers).find(l=>l.wmsParams);
      if(base) for(let z=8;z<=12;z++){ const R=z>=11?0.12:0.3, [x0,y0]=tileXY(sp.la+R,sp.lo-R,z), [x1,y1]=tileXY(sp.la-R,sp.lo+R,z);
        for(let x=x0;x<=x1;x++) for(let y=y0;y<=y1;y++){ let u; try{ const pt=L.point(x,y); pt.z=z; u=base.getTileUrl(pt); }catch(_){ continue; }
          jobs.push(()=>fetch(u,{mode:'no-cors'}).then(r=>cache.put(u,r).then(()=>{ n++; })).catch(()=>{})); } }
      let i=0; const run=async()=>{ while(i<jobs.length){ const j=jobs[i++]; await j(); if(i%10===0) siapSt(step.map(x=>'<span>'+x+'</span>').join('<br>')+'<br><span class="muted">'+i+'/'+jobs.length+' ubin</span>'); } };
      await Promise.all([run(),run(),run(),run()]);
    } else say('3/4 Ubin peta dilewati'+(IS_FILE?' (versi berkas: kontur BATNAS Jawa Timur sudah tertanam).':' (service worker belum aktif; muat ulang halaman sekali lalu coba lagi).'));
    store.set('siap:'+sp.id,{t:Date.now(),tiles:n});
    { const X=xtNow(); if(!IS_FILE&&bmBasi(X&&X.bm,Date.now())) say('<span class="warn-t"><b>Peringatan BMKG gagal diperbarui.</b> Cek langsung di '+BMKG_WEB.replace('https://','')+' sebelum berangkat.</span>'); }
    say('4/4 Selesai. '+siapInfo()+' Data tetap bisa dibuka tanpa sinyal; prakiraan berlaku sampai 7 hari, peringatan BMKG perlu diperbarui saat ada sinyal.');
  }catch(e){ say('<span class="warn-t">Gagal: '+esc(e.message||e)+'</span>'); }
  document.querySelectorAll('[data-act=siap]').forEach(b=>b.disabled=false);
}

/* ---------- Catatan tangkapan (disimpan di perangkat ini saja) ---------- */
const IKAN=['Tongkol','Cakalang','Tenggiri','Kakap merah','Kerapu','Baronang','Layur','Kuwe (GT)','Barakuda','Lemadang','Marlin','Cumi-cumi','Bawal','Kurisi'];
const tkAll=()=>store.get('tangkapan')||[];
function tkLocal(){ const d=new Date(Date.now()-new Date().getTimezoneOffset()*60000); return d.toISOString().slice(0,16); }
function tkSnap(dtLocal){
  const t=Date.parse(dtLocal+':00Z'), h=Math.floor(t/3600000)*3600000, r=(st.all||[]).find(x=>x.t===h); if(!r) return null;
  return {score:r.score,tide:r.tideDir,ptTide:r.ptTide,sol:r.solunar,light:r.light,ptPhase:r.ptPhase,phase:r.phase&&r.phase.name,sst:r.sst,chl:r.chl,wave:r.wave,hour:r.hour};
}
function tkPola(list){
  const S=list.filter(x=>x.snap); if(S.length<3) return null;
  const pct=f=>Math.round(S.filter(f).length/S.length*100);
  const P={n:S.length,arus:pct(x=>x.snap.ptTide>=1),fs:pct(x=>x.snap.light==='fajar'||x.snap.light==='senja'),bulan:pct(x=>x.snap.ptPhase>0),naik:pct(x=>x.snap.tide==='naik'),turun:pct(x=>x.snap.tide==='turun')};
  const hr={}; S.forEach(x=>{ const h=+String(x.snap.hour||'00').slice(0,2); hr[h]=(hr[h]||0)+1; }); P.jam=Object.entries(hr).sort((a,b)=>b[1]-a[1]).slice(0,2).map(([h])=>pad(+h)+'.00');
  const sp={}; list.forEach(x=>{ if(x.ikan) sp[x.ikan]=(sp[x.ikan]||0)+(+x.jml||1); }); P.ikan=Object.entries(sp).sort((a,b)=>b[1]-a[1]).slice(0,3);
  return P;
}
function tkHtml(){
  const L0=tkAll(); st.tkPola=tkPola(L0);
  let h='<section class="card tk" id="tk"><div class="bm-h"><h2>Catatan tangkapan</h2><span class="xs muted">'+L0.length+' catatan</span></div>';
  if(st.tkForm){
    const sp=st.spot, gps=st.gps, tap=pm.lastTap;
    h+='<form id="tk-form" class="tk-form" autocomplete="off"><div class="tk-g">'
      +'<label>Waktu<input type="datetime-local" name="t" required value="'+tkLocal()+'"></label>'
      +'<label>Lokasi<select name="loc">'+(sp?'<option value="spot">'+esc(sp.n)+'</option>':'')+(gps?'<option value="gps">Posisi GPS saya</option>':'')+(tap?'<option value="tap">Titik terakhir di peta ('+tap.lat.toFixed(3)+', '+tap.lng.toFixed(3)+')</option>':'')+'</select></label>'
      +'<label>Jenis ikan<input name="ikan" list="tk-ikan" required maxlength="40" placeholder="mis. Tongkol"></label><datalist id="tk-ikan">'+IKAN.map(x=>'<option value="'+x+'">').join('')+'</datalist>'
      +'<label>Jumlah (ekor)<input type="number" name="jml" min="1" max="999" value="1" inputmode="numeric"></label>'
      +'<label>Berat total (kg)<input type="number" name="kg" min="0" max="9999" step="0.1" inputmode="decimal"></label>'
      +'<label>Kedalaman umpan (m)<input type="number" name="dalam" min="0" max="2000" step="1" inputmode="numeric"></label>'
      +'<label class="tk-w">Umpan / teknik<input name="umpan" list="tk-umpan" maxlength="60" placeholder="mis. jigging 40 g, umpan hidup"></label><datalist id="tk-umpan">'+[...new Set(L0.map(x=>x.umpan).filter(Boolean))].slice(-20).map(x=>'<option value="'+esc(x)+'">').join('')+'</datalist>'
      +'<label class="tk-w">Catatan<input name="cat" maxlength="140"></label></div>'
      +'<p class="xs muted">Kondisi saat itu (pasang surut, bulan, cahaya, suhu, klorofil) ikut disimpan otomatis bila waktunya ada di data prakiraan.</p>'
      +'<div class="actions"><button type="submit">Simpan</button><button type="button" data-act="tk-batal">Batal</button></div></form>';
  } else h+='<div class="actions"><button data-act="tk-baru">+ Catat tangkapan</button>'+(L0.length?'<button data-act="tk-csv">Unduh CSV catatan</button>':'')+'</div>';
  const P=st.tkPola;
  if(P){ h+='<div class="tk-pola"><div class="umpan-h">Pola tangkapan Anda ('+P.n+' catatan berdata)</div><ul class="sm">'
      +'<li>'+P.arus+'% saat arus pasang surut kuat atau sedang · '+P.fs+'% saat fajar/senja</li>'
      +'<li>Air naik '+P.naik+'% · air turun '+P.turun+'% · dekat bulan baru/purnama '+P.bulan+'%</li>'
      +'<li>Jam paling sering dapat ikan: <b>'+P.jam.join(', ')+'</b></li>'
      +(P.ikan.length?'<li>Paling banyak: '+P.ikan.map(([k,v])=>esc(k)+' ('+v+')').join(', ')+'</li>':'')+'</ul>'+'</div>'; }
  else if(L0.length) h+='<p class="xs muted">Pola tangkapan muncul setelah 3 catatan yang waktunya ada di data prakiraan.</p>';
  h+=skHtml(L0);
  if(L0.length) h+='<ul class="tk-list">'+L0.slice().sort((a,b)=>b.t-a.t).slice(0,8).map(x=>'<li><div><b>'+esc(x.ikan)+'</b> '+(x.jml?x.jml+' ekor':'')+(x.kg?' · '+n1(x.kg)+' kg':'')+(x.dalam!=null&&x.dalam!==''?' · '+x.dalam+' m':'')+'<br><span class="xs muted">'+esc(x.tl)+' · '+esc(x.lokasi||'')+(x.snap&&x.snap.light?' · '+esc(x.snap.light)+(x.snap.tide==='naik'||x.snap.tide==='turun'?', air '+x.snap.tide:''):'')+(x.umpan?' · '+esc(x.umpan):'')+'</span></div>'+(x.lat!=null?'<button class="tk-go" data-act="nv-go" data-lat="'+x.lat+'" data-lon="'+x.lon+'" data-n="'+esc('Tangkapan '+x.ikan)+'" aria-label="Tuju lokasi tangkapan '+esc(x.ikan)+'">➤</button>':'')+'<button class="tk-del" data-tkdel="'+x.id+'" aria-label="Hapus catatan '+esc(x.ikan)+'">✕</button></li>').join('')+'</ul>'+(L0.length>8?'<p class="xs muted">'+(L0.length-8)+' catatan lama ada di CSV.</p>':'');
  return h+'<p class="xs muted">Catatan hanya tersimpan di perangkat ini.</p></section>';
}
function tkSave(f){
  const fd=new FormData(f), v=k=>(fd.get(k)||'').toString().trim(), sp=st.spot, loc=v('loc');
  const ll=loc==='gps'&&st.gps?[st.gps.lat,st.gps.lon]:loc==='tap'&&pm.lastTap?[pm.lastTap.lat,pm.lastTap.lng]:sp?[sp.la,sp.lo]:[null,null];
  const t=v('t'); if(!t||!v('ikan')) return;
  const L0=tkAll(); L0.push({id:Date.now().toString(36),t:Date.parse(t+':00Z'),tl:t.replace('T',' '),spot:sp&&sp.id,lokasi:loc==='gps'?'GPS':loc==='tap'?'titik peta':sp&&sp.n,lat:ll[0],lon:ll[1],ikan:v('ikan'),jml:+v('jml')||1,kg:v('kg')?+v('kg'):null,dalam:v('dalam')?+v('dalam'):null,umpan:v('umpan'),cat:v('cat'),snap:tkSnap(t)});
  if(!store.set('tangkapan',L0)){ let m=f.querySelector('.tk-gagal'); if(!m){ m=document.createElement('p'); m.className='tk-gagal nv-bad'; m.setAttribute('role','alert'); f.appendChild(m); } m.textContent=PENUH; return; }
  st.tkForm=false; renderData(); const e=$('#tk'); if(e&&e.scrollIntoView) e.scrollIntoView({block:'start'});
}
function tkDel(id){ if(!window.confirm('Hapus catatan ini?')) return; store.set('tangkapan',tkAll().filter(x=>x.id!==id)); renderData(); const e=$('#tk'); if(e&&e.scrollIntoView) e.scrollIntoView({block:'start'}); }
function tkCsv(){
  const head=['waktu','lokasi','lintang','bujur','ikan','jumlah','berat_kg','kedalaman_m','umpan','catatan','skor','pasut','solunar','cahaya','fase_bulan','suhu_air_c','klorofil_mg_m3','gelombang_m'];
  const q=v=>{ v=v==null?'':String(v); return /[",;\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v; };
  const rows=tkAll().sort((a,b)=>a.t-b.t).map(x=>{ const s=x.snap||{}; return [x.tl,x.lokasi,x.lat,x.lon,x.ikan,x.jml,x.kg,x.dalam,x.umpan,x.cat,s.score!=null?s.score.toFixed(1):'',s.tide,s.sol,s.light,s.phase,s.sst!=null?s.sst.toFixed(1):'',s.chl!=null?s.chl.toFixed(2):'',s.wave!=null?s.wave.toFixed(1):''].map(q).join(','); });
  const blob=new Blob(['\ufeff'+head.join(',')+'\n'+rows.join('\n')],{type:'text/csv;charset=utf-8'}), a=document.createElement('a');
  a.href=URL.createObjectURL(blob); a.download='catatan-tangkapan.csv'; document.body.appendChild(a); a.click(); a.remove();
}

/* ---------- Cadangkan dan pulihkan data buatan pengguna (satu berkas JSON) ---------- */
function cadangSt(t,bad){ const e=$('#cadang-st'); if(e){ e.textContent=t; e.className=bad?'nv-bad':'nv-ok'; } }
function cadangUnduh(){
  const d={tangkapan:tkAll(),titik:nvSaved(),jejak:store.get('jejak')||[],dermaga:store.get('dermaga'),navSet:store.get('navSet')};
  if(!d.tangkapan.length&&!d.titik.length&&!d.jejak.length&&!d.dermaga){ cadangSt('Belum ada catatan, titik, atau jejak untuk dicadangkan.',true); return; }
  const blob=new Blob([JSON.stringify({app:'samudra',versi:1,dibuat:new Date().toISOString(),data:d})],{type:'application/json'}), a=document.createElement('a');
  a.href=URL.createObjectURL(blob); a.download='samudra-cadangan-'+tkLocal().slice(0,10)+'.json'; document.body.appendChild(a); a.click(); a.remove();
  cadangSt('Berkas cadangan dibuat: '+d.tangkapan.length+' catatan, '+d.titik.length+' titik, '+d.jejak.length+' jejak.');
}
/* Isi berkas dianggap tidak tepercaya: tiap kolom diperiksa jenis dan panjangnya sebelum dipakai */
const cdNum=(v,a,b)=>{ if(v==null||v==='') return null; v=+v; return isFinite(v)&&v>=a&&v<=b?v:null; };
const cdStr=(v,n)=>v==null?'':String(v).slice(0,n);
const cdId=v=>/^[a-z0-9]{1,24}$/i.test(String(v))?String(v):null;
const cdLL=o=>{ const la=cdNum(o.lat,-90,90), lo=cdNum(o.lon,-180,180); return la==null||lo==null?null:{lat:la,lon:lo}; };
const cdArr=v=>Array.isArray(v)?v.filter(x=>x&&typeof x==='object').slice(0,5000):[];
function cadangBersih(d){
  const T=8.64e15, o={tangkapan:[],titik:[],jejak:[],dermaga:null,navSet:null};
  cdArr(d.tangkapan).forEach(x=>{ const id=cdId(x.id), t=cdNum(x.t,0,T), ikan=cdStr(x.ikan,40); if(!id||t==null||!ikan) return; const ll=cdLL(x)||{lat:null,lon:null}, s=x.snap&&typeof x.snap==='object'?x.snap:null;
    o.tangkapan.push({id,t,tl:cdStr(x.tl,20),spot:x.spot?cdStr(x.spot,10):null,lokasi:cdStr(x.lokasi,80),lat:ll.lat,lon:ll.lon,ikan,jml:cdNum(x.jml,1,999)||1,kg:cdNum(x.kg,0,9999),dalam:cdNum(x.dalam,0,2000),umpan:cdStr(x.umpan,60),cat:cdStr(x.cat,140),
      snap:s&&cdNum(s.score,0,10)!=null?{score:+s.score,tide:s.tide==null?null:cdStr(s.tide,10),ptTide:cdNum(s.ptTide,-9,9),sol:s.sol==null?null:cdStr(s.sol,10),light:s.light==null?null:cdStr(s.light,12),ptPhase:cdNum(s.ptPhase,-9,9),phase:s.phase==null?null:cdStr(s.phase,40),sst:cdNum(s.sst,-5,50),chl:cdNum(s.chl,0,1000),wave:cdNum(s.wave,0,40),hour:cdStr(s.hour,5)}:null}); });
  cdArr(d.titik).forEach(x=>{ const id=cdId(x.id), ll=cdLL(x); if(id&&ll) o.titik.push({id,n:cdStr(x.n,40)||'Titik',lat:ll.lat,lon:ll.lon,t:cdNum(x.t,0,T)||0}); });
  cdArr(d.jejak).slice(0,30).forEach(x=>{ const id=cdId(x.id), t0=cdNum(x.t0,0,T), t1=cdNum(x.t1,0,T); if(!id||t0==null||t1==null||!Array.isArray(x.pts)) return;
    const pts=x.pts.slice(0,4000).map(p=>Array.isArray(p)?[cdNum(p[0],-90,90),cdNum(p[1],-180,180),cdNum(p[2],0,T)||0]:[null]).filter(p=>p[0]!=null&&p[1]!=null);
    if(pts.length>=2) o.jejak.push({id,n:cdStr(x.n,60)||'Jejak',t0,t1,km:cdNum(x.km,0,1e5)||0,pts}); });
  if(d.dermaga&&typeof d.dermaga==='object'){ const ll=cdLL(d.dermaga); if(ll) o.dermaga={lat:ll.lat,lon:ll.lon,n:cdStr(d.dermaga.n,60)||'Dermaga saya'}; }
  if(d.navSet&&typeof d.navSet==='object'){ const v=cdNum(d.navSet.speed,2,120), r=cdNum(d.navSet.radius,20,2000); if(v&&r) o.navSet={speed:v,radius:r,suara:d.navSet.suara!==false}; }
  return o;
}
/* Digabung, bukan menimpa: catatan yang sudah ada di HP tetap dipakai, yang belum ada ditambahkan */
async function cadangPulih(file){
  let j; try{ if(file.size>12e6) throw 0; j=JSON.parse(await file.text()); }catch(_){ cadangSt('Berkas tidak bisa dibaca. Pilih berkas samudra-cadangan-….json.',true); return; }
  if(!j||j.app!=='samudra'||!j.data||typeof j.data!=='object'){ cadangSt('Ini bukan berkas cadangan Samudra.',true); return; }
  const N=cadangBersih(j.data), old={}, add={};
  for(const k of ['tangkapan','titik','jejak']){ old[k]=store.get(k)||[]; const ada=new Set(old[k].map(x=>x.id)); add[k]=N[k].filter(x=>!ada.has(x.id)&&ada.add(x.id)); }
  if(add.jejak.length+old.jejak.length>30) add.jejak=add.jejak.slice(0,Math.max(0,30-old.jejak.length));
  const done=[]; let ok=true;
  for(const k of ['tangkapan','titik','jejak']){ if(!add[k].length) continue; const L0=old[k].concat(add[k]); if(k==='jejak') L0.sort((a,b)=>b.t0-a.t0); if(store.set(k,L0)) done.push(k); else { ok=false; break; } }
  if(!ok){ done.forEach(k=>store.set(k,old[k])); cadangSt(PENUH+' Tidak ada yang diubah.',true); return; }
  if(N.dermaga&&!store.get('dermaga')) store.set('dermaga',N.dermaga);
  if(N.navSet&&!store.get('navSet')) store.set('navSet',N.navSet);
  const n=add.tangkapan.length+add.titik.length+add.jejak.length;
  cadangSt(n?'Dipulihkan: '+add.tangkapan.length+' catatan, '+add.titik.length+' titik, '+add.jejak.length+' jejak.':'Semua isi cadangan sudah ada di HP ini.');
  renderData(); nvSetUI(); nvSavedDraw(); nvCard();
}
