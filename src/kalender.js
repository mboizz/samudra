/* ---------- Kalender: waktu yang layak dicoba, fase bulan sebulan (minggu mulai Senin), musim ----------
   Satu tanggal terpilih (st.sel, awalnya hari ini di zona titik mancing) dipakai bersama oleh Kalender, Pasang surut, Cuaca,
   dan tanggal data laut di Peta. Bintang 1-3 = skor aktivitas ikan harian (lihat skorIkan di logic.js); tanda ! = semua waktu fajar dan senja hari itu berstatus Bahaya. */
const KAL_BLN=['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
const KAL_UTAMA=[[0,'Bulan baru'],[SYN/4,'Kuartal pertama'],[SYN/2,'Purnama'],[SYN*3/4,'Kuartal akhir']];
const kal={y:null,m:null,wl:{}};
const kalOff=()=>st.spot?(ps.fit&&ps.key==='pasut:'+st.spot.id?ps.off:zonaJam(st.spot)*3600000):25200000;
const kalToday=()=>new Date(Date.now()+kalOff()).toISOString().slice(0,10);
const kalAdd=(key,n)=>new Date(Date.parse(key+'T00:00:00Z')+n*DAY).toISOString().slice(0,10);
const kalDiff=(a,b)=>Math.round((Date.parse(a+'T00:00:00Z')-Date.parse(b+'T00:00:00Z'))/DAY);
function kalMoonPath(age,illum){
  if(illum<0.03) return '';
  if(illum>0.97) return 'M10 2A8 8 0 1 1 10 18A8 8 0 1 1 10 2Z';
  const th=2*Math.PI*age/SYN, k=Math.cos(th), rx=(8*Math.abs(k)).toFixed(2), wax=th<Math.PI;
  return 'M10 2A8 8 0 0 '+(wax?1:0)+' 10 18A'+rx+' 8 0 0 '+(wax?(k>0?0:1):(k>0?1:0))+' 10 2Z';
}
const kalMoon=(I,sz)=>'<svg width="'+sz+'" height="'+sz+'" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8" fill="#18412D"/><path d="'+kalMoonPath(I.ph.age,I.ph.illum)+'" fill="#FFFDF5"/><circle cx="10" cy="10" r="8.4" fill="none" stroke="#18412D" stroke-width="1.2"/></svg>';
function kalInfo(key){
  const ph=moonPhase(Date.parse(key+'T12:00:00Z')-kalOff());
  let utama=''; KAL_UTAMA.forEach(k=>{ let x=Math.abs(ph.age-k[0]); x=Math.min(x,SYN-x); if(x<0.5) utama=k[1]; });
  return {ph,utama};
}
/* Pasang surut dihitung dari 31 hari lalu sampai 30 hari ke depan; di luar itu hanya jam fajar dan senja */
const kalAdaPasut=key=>{ const k=kalDiff(key,kalToday()); return psSiap()&&k>=-31&&k<PS_DAYS; };
function kalWaktu(key){
  const sp=st.spot; if(!sp) return []; const ada=kalAdaPasut(key), k=sp.id+'|'+key+'|'+(ada?ps.versi:'-'); if(kal.wl[k]) return kal.wl[k];
  if(Object.keys(kal.wl).length>400) kal.wl={};
  return kal.wl[k]=waktuLayak(sunTimes(key,sp.la,sp.lo,kalOff()),ada?psLaju:null,ada?psAmbang():0);
}
function kalSkor(key){
  const sp=st.spot; if(!sp||!kalAdaPasut(key)) return null; const k='s|'+sp.id+'|'+key+'|'+ps.versi; if(kal.wl[k]) return kal.wl[k];
  const off=kalOff(), t0=Date.parse(key+'T00:00:00Z')-off; return kal.wl[k]=skorIkan(sunTimes(key,sp.la,sp.lo,off),psLaju,psAmbang()/PS_KUAT,t0,moonPhase(t0+DAY/2).toNewFull);
}
/* Semua waktu fajar/senja yang belum lewat berstatus Bahaya (hanya 7 hari yang ada prakiraannya) */
const kalBahaya=key=>{ const W=kalWaktu(key).filter(w=>w.b>=Date.now()).map(kalAman); return W.length>0&&W.every(r=>r&&r.safe==='bahaya'); };
const BTG='<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 1.2l2.7 5.7 6.200.8-4.600 4.300 1.200 6.200L10 15.200 4.500 18.200l1.200-6.200L1.100 7.700l6.200-.8z"/></svg>';
const SKN=['','rendah','sedang','tinggi'];
const ARUS=a=>a==null?'':a>0?', arus naik kuat':a<0?', arus turun kuat':', arus lemah';
/* Status keamanan terburuk pada jam-jam yang disentuh jendela (tersedia 7 hari); null bila di luar rentang data */
function kalAman(w){
  if(!st.all||!st.spot||st.rowsSpot!==st.spot.id) return null; const off=kalOff(), R=st.all.filter(r=>r.t<w.b+off&&r.t+3600000>w.a+off); if(!R.length) return null;
  const safe=R.reduce((x,r)=>RANK[r.safe]>RANK[x]?r.safe:x,'aman'), m={};
  /* satu alasan per jenis; bila ada angka, ambil yang terbesar */
  const ang=x=>{ const q=/(\d+(?:,\d+)?) (m|knot)$/.exec(x); return q?parseFloat(q[1].replace(',','.')):0; };
  R.filter(r=>r.safe===safe).forEach(r=>r.safeWhy.forEach(w=>{ const x=w.replace(/^BMKG: /,''), j=/^peringatan/.test(x)?'peringatan':/petir/.test(x)?'petir':x.split(' ')[0]; if(!m[j]||ang(x)>ang(m[j])) m[j]=x; }));
  return {safe,why:Object.values(m).sort((a,b)=>/^peringatan/.test(b)-/^peringatan/.test(a))};
}
const jamOff=ms=>jam(ms+kalOff());
function kalKartu(sel){
  const today=kalToday(), W=kalWaktu(sel), S=kalInfo(sel), K=kalSkor(sel), now=Date.now();
  if(!st.spot) return '<section class="wl"><h1>Pilih titik mancing</h1><p class="wl-k">Jam fajar, senja, dan pasang surut dihitung untuk titik itu.</p><button type="button" class="wl-b" data-go="seting">Pilih titik</button></section>';
  const isi=W.map(w=>{ const lewat=w.b<now, r=lewat?null:kalAman(w), b=r&&r.safe!=='aman';
    return '<div class="wl-w'+(lewat?' wl-lewat':'')+'"><b class="num">'+jamOff(w.a)+'</b><span class="wl-s">sampai '+jamOff(w.b)+(lewat?' · sudah lewat':'')+'</span><span class="wl-k">'+w.nama+ARUS(w.arus)+'</span>'
      +(b?'<span class="wl-a wl-'+r.safe+'">'+(r.safe==='bahaya'?'Bahaya, jangan melaut':'Waspada')+': '+esc(r.why.slice(0,2).join(', '))+'</span>':'')+'</div>'; }).join('');
  return '<section class="wl" aria-live="polite"><div class="wl-h"><h1>'+(sel===today?'Hari ini, ':'')+esc(HARI[new Date(sel+'T00:00:00Z').getUTCDay()]+' '+tglPendek(sel).slice(4))+'</h1><span class="wl-k">'+esc(S.utama||S.ph.name)+'</span></div>'
    +(K?'<p class="wl-sk"><span class="btg">'+BTG.repeat(K.bintang)+'</span><b class="num">'+K.nilai+'</b><span>dari 100, aktivitas ikan '+SKN[K.bintang]+'</span></p>':'')
    +'<p class="wl-k">'+(W.length&&W.every(w=>w.arus===0)?'Arus lemah hari ini. Fajar dan senja tetap paling layak dicoba':'Waktu yang layak dicoba')+'</p><div class="wl-g">'+isi+'</div></section>';
}
function kalRinci(sel){
  const K=kalSkor(sel); if(!K) return ''; const B=[['fajar','Arus saat fajar'],['senja','Arus saat senja'],['hari','Arus sepanjang hari'],['bulan','Dekat bulan baru atau purnama']];
  return '<details class="sk-r" id="sk-r"'+(kal.rinci?' open':'')+'><summary>Dari mana skor '+K.nilai+'?</summary>'+B.map(([k,n])=>'<div class="sk-b"><span>'+n+'</span><span class="num">'+Math.round(SKOR_BOBOT[k]*K.f[k])+' / '+SKOR_BOBOT[k]+'</span><i><u style="width:'+Math.round(100*K.f[k])+'%"></u></i></div>').join('')
    +'<p class="xs muted">Skor membandingkan hari di titik ini, bukan peluang dapat ikan. Bobotnya ditetapkan sendiri dan belum diuji dengan data tangkapan. Gelombang dan cuaca tidak ikut dihitung, jadi tetap cek BMKG.</p></details>';
}
document.addEventListener('toggle',e=>{ if(e.target&&e.target.id==='sk-r') kal.rinci=e.target.open; },true);
function kalHtml(){
  const today=kalToday(), sel=st.sel||today;
  if(kal.y==null){ const d=new Date(sel+'T00:00:00Z'); kal.y=d.getUTCFullYear(); kal.m=d.getUTCMonth(); }
  const y=kal.y, m=kal.m, n=new Date(Date.UTC(y,m+1,0)).getUTCDate(), lead=(new Date(Date.UTC(y,m,1)).getUTCDay()+6)%7;
  const curMonth=y===+today.slice(0,4)&&m===+today.slice(5,7)-1;
  let cells='', tanpa=0, adaBhy=false;
  for(let i=0;i<lead;i++) cells+='<span aria-hidden="true"></span>';
  for(let d=1;d<=n;d++){
    const key=y+'-'+pad(m+1)+'-'+pad(d), I=kalInfo(key), now=key===today, on=key===sel, ada=kalAdaPasut(key), K=ada?kalSkor(key):null, bhy=key>=today&&kalBahaya(key); if(!ada) tanpa++; if(bhy) adaBhy=true;
    const lbl=HARI[new Date(key+'T00:00:00Z').getUTCDay()]+' '+d+' '+KAL_BLN[m]+': '+(I.utama||I.ph.name)+', cahaya '+Math.round(I.ph.illum*100)+'%'+(K?', skor aktivitas ikan '+K.nilai+' dari 100, '+K.bintang+' bintang':'')+(bhy?', berbahaya untuk melaut':'')+(now?', hari ini':'');
    cells+='<button class="kal-c'+(now?' kal-now':'')+(on?' kal-on':'')+(key<today?' kal-past':'')+'" data-kal="'+key+'" aria-pressed="'+on+'"'+(now?' aria-current="date"':'')+' aria-label="'+esc(lbl)+'"><span class="kal-d">'+d+'</span>'+kalMoon(I,22)+'<span class="btg'+(bhy?' btg-x':'')+'">'+(bhy?'!':K?BTG.repeat(K.bintang):'')+'</span></button>';
  }
  const mt=musimTuna(st.spot,sel);
  return kalKartu(sel)+'<section class="kal" aria-labelledby="kal-h">'
    +'<div class="kal-head"><h2 id="kal-h">'+KAL_BLN[m]+' '+y+'</h2>'
    +(sel===today&&curMonth?'':'<button class="kal-tdy" data-act="kal-today">Hari ini</button>')
    +'<button class="kal-nav" data-act="kal-prev" aria-label="Bulan sebelumnya">‹</button><button class="kal-nav" data-act="kal-next" aria-label="Bulan berikutnya">›</button></div>'
    +'<div class="kal-g kal-wd" aria-hidden="true"><span>Sen</span><span>Sel</span><span>Rab</span><span>Kam</span><span>Jum</span><span>Sab</span><span>Min</span></div>'
    +'<div class="kal-g" role="group" aria-label="Pilih tanggal, '+KAL_BLN[m]+' '+y+'">'+cells+'</div>'
    +'<div class="kal-leg"><span><i class="btg">'+BTG+'</i>rendah</span><span><i class="btg">'+BTG+BTG+'</i>sedang</span><span><i class="btg">'+BTG.repeat(3)+'</i>tinggi</span>'+(adaBhy?'<span><i class="btg btg-x">!</i>bahaya melaut</span>':'')
    +(st.spot&&tanpa?'<span class="kal-ket">'+(psSiap()?'Skor dihitung sampai '+esc(tglPendek(kalAdd(today,PS_DAYS-1)).slice(4)):ps.loading?'Skor sedang dihitung…':'Skor belum bisa dihitung')+'</span>':'')+'</div>'
    +kalRinci(sel)
    +(ps.error&&!psSiap()?'<p class="sm warn-t" role="alert">'+esc(ps.error)+' <button data-act="ps-retry">Coba lagi</button></p>':'')
    +(mt?'<p class="kal-musim"><b>Musim tuna sirip kuning: '+mt+'.</b> '+(mt==='rendah'?'Biasanya naik lagi mulai Mei.':'Biasanya sampai Oktober.')+'</p>':'')+'</section>';
}
function renderKalender(){ const el=$('#kalender'); if(el&&st.tab==='kal') el.innerHTML=kalHtml(); }
/* src: 'kal' (kalender) atau 'ps' (menu Pasang surut) */
function pilihTanggal(key,src){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(key)) return;
  st.sel=key; cw.sel=key;
  const d=new Date(key+'T00:00:00Z'), k=kalDiff(key,kalToday()); kal.y=d.getUTCFullYear(); kal.m=d.getUTCMonth();
  if(k>=0&&k<=9){ if(pm.map) setCmDay(k); else pm.cmDay=k; }
  if(src!=='ps'&&k>=0&&k<PS_DAYS) ps.day=key;
  const f=document.activeElement&&document.activeElement.dataset.kal; renderKalender(); if(f){ const b=$('[data-kal="'+f+'"]'); if(b) b.focus({preventScroll:true}); }
}
function kalFromPs(day){ if(st.sel!==day) pilihTanggal(day,'ps'); }
