/* ===== Rencana: jam berangkat terbaik, bandingkan titik, statistik umpan dan jenis ikan ===== */
const TAG=s=>'<span class="tag '+SAFE[s][1]+'">'+SAFE[s][0]+'</span>';
/* ---------- Jam berangkat ---------- */
const brSet=()=>Object.assign({km:10,lama:6,ke:''},store.get('berangkat')||{});
const durTxt=h=>{ const m=Math.round(h*60); return m<60?m+' mnt':Math.floor(m/60)+' j'+(m%60?' '+(m%60)+' mnt':''); };
function brHari(){ const D=(st.daily||[]).map(r=>r.day), t=kalToday(); return st.sel&&D.includes(st.sel)?st.sel:D.includes(t)?t:D[0]; }
function brTujuan(){ const S=brSet(), t=S.ke&&nvSaved().find(x=>x.id===S.ke), d=nvDermaga(); return t&&d?{km:haversineKm(d.lat,d.lon,t.lat,t.lon),n:t.n}:{km:S.km,n:null}; }
function brHasil(){
  const S=brSet(), T=brTujuan(), v=nvSet().speed, day=brHari(); if(!day||!st.all) return '';
  const now=Date.now()+(st.wx&&st.wx.utc_offset_seconds||0)*1000, R=berangkat(st.all,day,now,{jalan:T.km/v,lama:S.lama});
  let h='<p class="sm"><b>'+esc(tglPanjang(day))+'</b> · '+(T.n?esc(T.n)+' ':'')+'±'+fx1(T.km,T.km<10?1:0)+' km, perjalanan '+durTxt(T.km/v)+' sekali jalan pada '+v+' km/jam</p>';
  if(T.km/v>10) return h+'<p class="nv-bad">Perjalanan lebih dari 10 jam sekali jalan. Periksa jarak atau kecepatan perahu di Pengaturan.</p>';
  if(!R.pilih.length) return h+(R.bahaya?'<p class="nv-bad"><b>Tidak ada jam berangkat yang disarankan.</b> Semua pilihan melewati jam berstatus Bahaya'+(R.kurang?' atau tanpa data lengkap':'')+'.</p>':'<p class="sm">Tidak ada pilihan yang bisa dihitung: data prakiraan tidak mencakup seluruh perjalanan, atau harinya sudah lewat.</p>');
  h+='<ol class="br-l">'+R.pilih.map((x,i)=>'<li class="'+(i?'':'br-1')+'"><div class="br-j"><b class="num">'+jam(x.t)+'</b>'+TAG(x.safe)+'</div><p class="sm">Memancing '+jam(x.a)+'–'+jam(x.b)+' · tiba kembali '+jam(x.pulang)+(x.pulangHari?' (besok)':'')+'</p><p class="xs muted">'+(x.aktif?'Mendapat '+x.aktif+' jam fajar atau senja':'Di luar fajar dan senja')+' · angin maks '+n0(x.angin)+' kn · gelombang maks '+(x.gel==null?'tidak diketahui':n1(x.gel)+' m')+(x.hujan>=2?' · hujan maks '+n1(x.hujan)+' mm/jam':'')+'</p>'+(x.gelap.length?'<p class="xs br-g">Gelap saat '+x.gelap.join(' dan ')+'.</p>':'')+(x.petir?'<p class="sm warn-t b">⚠ Ada kemungkinan hujan petir selama melaut.</p>':'')+(x.why.length?'<p class="xs warn-t">Waspada: '+esc(x.why.join(', '))+'</p>':'')+'</li>').join('')+'</ol>';
  return h+(R.bahaya?'<p class="xs warn-t">'+R.bahaya+' jam berangkat lain dilewati karena ada jam berstatus Bahaya.</p>':'')+'<p class="xs muted">Diurutkan dari keamanan, lalu banyaknya jam fajar/senja dan arus pasang surut, lalu terang-gelapnya perjalanan. Cuaca dihitung di titik terpilih, bukan di sepanjang rute. Tetap cek peringatan BMKG sebelum berangkat.</p>';
}
function brHtml(){
  const S=brSet(), T=nvSaved();
  return '<details class="card br" id="br"'+(st.brBuka?' open':'')+'><summary>Jam berangkat terbaik</summary><div class="tk-form"><div class="tk-g br-in">'
    +'<label>Tujuan<select id="br-ke"><option value="">Isi jarak sendiri</option>'+T.map(t=>'<option value="'+esc(t.id)+'"'+(t.id===S.ke?' selected':'')+'>'+esc(t.n)+'</option>').join('')+'</select></label>'
    +'<label>Jarak ke lokasi (km)<input type="number" id="br-km" min="0" max="300" step="1" inputmode="decimal" value="'+S.km+'"'+(S.ke&&T.some(t=>t.id===S.ke)?' disabled':'')+'></label>'
    +'<label>Lama memancing (jam)<input type="number" id="br-lama" min="1" max="24" step="1" inputmode="numeric" value="'+S.lama+'"></label></div></div><div id="br-hasil" aria-live="polite">'+(st.brBuka?brHasil():'')+'</div></details>';
}
document.addEventListener('change',e=>{ const id=e.target.id; if(!/^br-/.test(id||'')) return; const S=brSet(), v=+e.target.value;
  if(id==='br-ke'){ S.ke=e.target.value; const k=$('#br-km'); if(k) k.disabled=!!S.ke; } if(id==='br-km'&&v>=0&&v<=300) S.km=v; if(id==='br-lama'&&v>=1&&v<=24) S.lama=Math.round(v);
  store.set('berangkat',S); if(id==='br-km') e.target.value=S.km; if(id==='br-lama') e.target.value=S.lama; $('#br-hasil').innerHTML=brHasil(); });

/* ---------- Bandingkan titik mancing ---------- */
const bd={cache:{},req:0};
/* Titik tersimpan dipakai seperti titik mancing: koreksi pasut dan wilayah BMKG dari titik terdekat (≤ 40 km) */
function bdSpot(id){ const s=SPOTS.find(x=>x.id===id); if(s) return s; const t=nvSaved().find(x=>'t:'+x.id===id); if(!t) return null;
  const k=SPOTS.map(x=>[haversineKm(t.lat,t.lon,x.la,x.lo),x]).sort((a,b)=>a[0]-b[0])[0], d=k&&k[0]<=40?k[1]:{}; return {id,n:t.n,p:d.p||(k&&k[1].p)||'',la:t.lat,lo:t.lon,tc:d.tc,bm:d.bm,bmo:d.bmo}; }
function bdPilih(){ const L0=(store.get('banding')||[]).filter(bdSpot).slice(0,4); if(L0.length||store.get('banding')) return L0; const s=st.spot; if(!s) return [];
  return SPOTS.map(x=>[haversineKm(s.la,s.lo,x.la,x.lo),x.id]).sort((a,b)=>a[0]-b[0]).slice(0,3).map(x=>x[1]); }
async function bdAmbil(sp){
  const c=bd.cache[sp.id]; if(c&&Date.now()-c.t<3600000) return c;
  const simpan=store.get('data:'+sp.id), xs=store.get('xt:'+sp.id)||{}, segar=simpan&&Date.now()-simpan.t<3600000;
  const [pack,bm,chl]=await Promise.all([segar?simpan:ambilPack(sp).catch(()=>simpan||null), xs.bm&&Date.now()-xs.bm.t<1800000?xs.bm:fetchBmkg(sp).catch(()=>xs.bm||null),
    xs.cm&&xs.cm.chl!=null&&Date.now()-xs.cm.t<86400000?xs.cm.chl:chlDekat(sp.la,sp.lo).then(d=>d&&d.v).catch(()=>null)]);
  if(!pack) throw new Error('data tidak bisa diambil'); return bd.cache[sp.id]={t:pack.t,pack,bm,chl};
}
function bdBaris(sp,c){ const off=(c.pack.wx.utc_offset_seconds||0)*1000, all=buildRows(c.pack.wx,c.pack.mar,sp,Date.now(),true,{chl:c.chl}); if(c.bm) applyBmkg(all,c.bm,off); return dailyRows(all); }
async function bdMuat(){
  const id=++bd.req, box=$('#bd-hasil'); if(!box) return; const P=bdPilih(), day=brHari();
  if(!P.length){ box.innerHTML='<p class="sm muted">Tambahkan minimal dua titik untuk dibandingkan.</p>'; return; }
  box.innerHTML='<p class="sm muted" role="status">Mengambil data '+P.length+' titik…</p>';
  const H=await Promise.all(P.map(async k=>{ const sp=bdSpot(k); try{ const c=await bdAmbil(sp), d=bdBaris(sp,c).find(x=>x.day===day); return {sp,d,c}; }catch(e){ return {sp,err:1}; } }));
  if(id!==bd.req) return; const b2=$('#bd-hasil'); if(b2) b2.innerHTML=bdTabel(H,day);
}
function bdTabel(H,day){
  const ada=H.filter(x=>x.d), rk={aman:0,waspada:1,bahaya:2}, dm0=nv.pos||(st.gps&&isFinite(st.gps.lat)?st.gps:null);
  const boleh=ada.filter(x=>x.d.safe!=='bahaya').sort((a,b)=>rk[a.d.safe]-rk[b.d.safe]||(a.d.wave==null?99:a.d.wave)-(b.d.wave==null?99:b.d.wave)||a.d.wind-b.d.wind), top=boleh[0];
  const urut=boleh.concat(ada.filter(x=>x.d.safe==='bahaya'),H.filter(x=>!x.d));
  let h='<p class="sm"><b>'+esc(tglPanjang(day))+'</b></p>';
  if(ada.length>1) h+=top?'<p class="nv-ok">Paling tenang: '+esc(top.sp.n)+'</p>':'<p class="nv-bad">Semua titik berstatus Bahaya pada tanggal ini.</p>';
  h+='<ul class="bd-l">'+urut.map(x=>{ const s=x.sp, d=x.d, km=dm0?haversineKm(dm0.lat,dm0.lon,s.la,s.lo):null, act='<button type="button" class="tk-del" data-act="bd-hapus" data-id="'+esc(s.id)+'" aria-label="Hapus '+esc(s.n)+' dari perbandingan">✕</button>';
    if(!d) return '<li><div class="br-j"><b>'+esc(s.n)+'</b>'+act+'</div><p class="sm warn-t">'+(x.err?'Data tidak bisa diambil.':'Tidak ada data untuk tanggal ini.')+'</p></li>';
    return '<li><div class="br-j"><b>'+esc(s.n)+'</b>'+act+'</div><div class="bd-s">'+TAG(d.safe)+'<span>Laju air terkuat <b class="num">'+(d.rate==null?'–':Math.round(d.rate*100)+' cm/jam')+'</b></span></div>'
      +'<dl class="bd-k"><div><dt>Gelombang</dt><dd>'+(d.wave==null?'–':n1(d.wave)+' m')+'</dd></div><div><dt>Angin</dt><dd>'+n0(d.wind)+' kn</dd></div><div><dt>Hujan</dt><dd>'+n1(d.rain)+' mm</dd></div><div><dt>Dari Anda</dt><dd>'+(km==null?'–':Math.round(km)+' km')+'</dd></div></dl>'
      +'<p class="xs muted">Matahari terbit '+(d.sunrise?jam(d.sunrise):'–')+', terbenam '+(d.sunset?jam(d.sunset):'–')+(Date.now()-x.c.t>10800000?' · data tersimpan '+umur(x.c.t)+' lalu':'')+'</p></li>'; }).join('')+'</ul>';
  return h+'<p class="xs muted">Diurutkan dari keamanan, lalu gelombang terendah. Angka gelombang, angin, dan hujan adalah nilai sehari penuh. “Dari Anda” adalah jarak lurus, bukan jarak tempuh.</p>';
}
function bdHtml(){
  const P=bdPilih(), prov={}; SPOTS.forEach(s=>(prov[s.p]=prov[s.p]||[]).push(s)); const o=(v,n)=>P.includes(v)?'':'<option value="'+esc(v)+'">'+esc(n)+'</option>', T=nvSaved();
  return '<details class="card br" id="bd"'+(st.bdBuka?' open':'')+'><summary>Bandingkan titik mancing</summary>'+(P.length<4?'<div class="tk-form"><label>Tambah titik (paling banyak 4)<select id="bd-tambah"><option value="">Pilih titik…</option>'+(T.length?'<optgroup label="Titik tersimpan">'+T.map(t=>o('t:'+t.id,t.n)).join('')+'</optgroup>':'')+Object.keys(prov).map(p=>'<optgroup label="'+esc(p)+'">'+prov[p].map(s=>o(s.id,s.n)).join('')+'</optgroup>').join('')+'</select></label></div>':'<p class="xs muted">Sudah 4 titik. Hapus satu untuk menambah yang lain.</p>')+'<div id="bd-hasil" aria-live="polite"></div></details>';
}
function bdUbah(L0){ store.set('banding',L0); const el=$('#bd'); if(!el) return; el.outerHTML=bdHtml(); bdMuat(); }
document.addEventListener('change',e=>{ if(e.target.id==='bd-tambah'&&e.target.value) bdUbah(bdPilih().concat(e.target.value).slice(0,4)); });
document.addEventListener('click',e=>{ const b=e.target.closest('[data-act="bd-hapus"]'); if(b) bdUbah(bdPilih().filter(x=>x!==b.dataset.id)); });
/* status buka disimpan saat diketuk, supaya panel tidak tertutup sendiri ketika data baru tiba */
document.addEventListener('click',e=>{ const s=e.target.closest('#br>summary,#bd>summary,#sk>summary'); if(!s) return; e.preventDefault(); const d=s.parentNode, k={br:'brBuka',bd:'bdBuka',sk:'skBuka'}[d.id]; st[k]=d.open=!d.open;
  if(d.open&&d.id==='br') $('#br-hasil').innerHTML=brHasil(); if(d.open&&d.id==='bd') bdMuat(); });
const rencanaHtml=()=>brHtml()+bdHtml();

/* ---------- Statistik umpan dan jenis ikan ---------- */
function skHtml(L0){
  const S=tkStat(L0); if(!S) return ''; const mx=Math.max(...S.ikan.map(x=>x.ekor),1), mu=Math.max(...S.umpan.map(x=>x.ekor),1);
  const CH={fajar:'fajar',senja:'senja',siang:'siang',malam:'malam'}, br=(x,m,anak)=>'<li><div class="sk-h"><b>'+esc(x.n)+'</b><span class="num">'+x.ekor+' ekor</span></div><span class="bar"><i style="width:'+Math.round(x.ekor/m*100)+'%"></i></span><p class="xs muted">'+[x.k+' catatan',x.kg?n1(x.kg)+' kg':'',anak,x.cahaya?'paling sering '+CH[x.cahaya]:'',x.pasut?'air '+x.pasut:'',x.dalam!=null?'umpan ±'+Math.round(x.dalam)+' m':''].filter(Boolean).map(esc).join(' · ')+'</p></li>';
  return '<details class="sk" id="sk"'+(st.skBuka?' open':'')+'><summary>Statistik umpan &amp; jenis ikan</summary>'
    +'<div class="up-sub">Umpan / teknik</div>'+(S.umpan.length?'<ul class="sk-l">'+S.umpan.slice(0,8).map(x=>br(x,mu,x.top?'terutama '+x.top:'')).join('')+'</ul>':'<p class="sm muted">Isi kolom umpan saat mencatat supaya bisa dibandingkan.</p>')+(S.kosong&&S.umpan.length?'<p class="xs muted">'+S.kosong+' catatan tanpa umpan tidak dihitung di sini.</p>':'')
    +'<div class="up-sub">Jenis ikan</div><ul class="sk-l">'+S.ikan.slice(0,8).map(x=>br(x,mx,x.top?'umpan tersering '+x.top:'')).join('')+'</ul>'
    +'<p class="xs muted">'+(S.n<10?'Baru '+S.n+' catatan, jadi polanya belum bisa dipegang. ':'')+'Hanya menghitung hasil yang dicatat. Umpan yang sering dipakai otomatis terlihat lebih banyak, dan hari tanpa hasil tidak ikut terhitung.</p></details>';
}
