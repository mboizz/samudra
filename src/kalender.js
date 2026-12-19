/* ---------- Kalender mancing: fase bulan sebulan (minggu mulai Senin) ----------
   Satu tanggal terpilih (st.sel, awalnya hari ini di zona titik mancing) dipakai bersama oleh
   Pasang surut, Aktivitas, Cuaca, dan tanggal data laut di Peta.
   Warna penilaian: skor harian Aktivitas (Bagus >= SANGAT_MIN, Sedang >= AKTIF_MIN) bila tanggal itu ada datanya;
   di luar itu perkiraan dari fase bulan saja (garis putus-putus). Fase bulan dari moonPhase(), pukul 12.00 waktu setempat. */
const KAL_BLN=['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
const KAL_UTAMA=[[0,'Bulan baru'],[SYN/4,'Kuartal pertama'],[SYN/2,'Purnama'],[SYN*3/4,'Kuartal akhir']];
const KAL_Q=[['Tidak aktif','#EE4129'],['Aktif','#D9A441'],['Sangat aktif','#1F5C3D']];
const kal={y:null,m:null};
const kalOff=()=>(ps.off!=null?ps.off:25200000);
const kalToday=()=>new Date(Date.now()+kalOff()).toISOString().slice(0,10);
const kalAdd=(key,n)=>new Date(Date.parse(key+'T00:00:00Z')+n*DAY).toISOString().slice(0,10);
const kalDiff=(a,b)=>Math.round((Date.parse(a+'T00:00:00Z')-Date.parse(b+'T00:00:00Z'))/DAY);
const kalTgl=key=>{ const d=new Date(key+'T00:00:00Z'); return d.getUTCDate()+' '+BLN[d.getUTCMonth()]; };
const kalDaily=()=>(st.daily&&st.spot&&st.rowsSpot===st.spot.id)?st.daily:[];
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
  const D=kalDaily().find(d=>d.day===key);
  if(D&&D.score!=null) return {ph,utama,src:'skor',score:D.score,q:D.score>=SANGAT_MIN?2:D.score>=AKTIF_MIN?1:0};
  return {ph,utama,src:'bulan',q:ph.toNewFull<=1.5?2:ph.toNewFull<=3.5?1:0};
}
/* Rentang data tiap menu untuk tanggal key */
function kalAvail(key){
  const k=kalDiff(key,kalToday()), cd=cw.data&&cw.data.daily&&cw.data.daily.time;
  return {pasut:k>=0&&k<PS_DAYS, ikan:kalDaily().some(d=>d.day===key), cuaca:cd?cd.includes(key):k>=0&&k<16, peta:k>=0&&k<=9};
}
function kalHtml(){
  const today=kalToday(), sel=st.sel||today;
  if(kal.y==null){ const d=new Date(sel+'T00:00:00Z'); kal.y=d.getUTCFullYear(); kal.m=d.getUTCMonth(); }
  const y=kal.y, m=kal.m, n=new Date(Date.UTC(y,m+1,0)).getUTCDate(), lead=(new Date(Date.UTC(y,m,1)).getUTCDay()+6)%7;
  const curMonth=y===+today.slice(0,4)&&m===+today.slice(5,7)-1;
  let cells='';
  for(let i=0;i<lead;i++) cells+='<span class="kal-c kal-x" aria-hidden="true"></span>';
  for(let d=1;d<=n;d++){
    const key=y+'-'+pad(m+1)+'-'+pad(d), I=kalInfo(key), now=key===today, on=key===sel, Q=KAL_Q[I.q];
    const lbl=HARI[new Date(key+'T00:00:00Z').getUTCDay()]+' '+d+' '+KAL_BLN[m]+': '+(I.utama||I.ph.name)+', cahaya '+Math.round(I.ph.illum*100)+'%, '
      +(I.src==='skor'?'skor aktivitas '+n1(I.score)+' ('+Q[0].toLowerCase()+')':'perkiraan fase bulan '+Q[0].toLowerCase())+(now?', hari ini':'');
    cells+='<button class="kal-c'+(now?' kal-now':'')+(on?' kal-on':'')+(I.utama?' kal-key':'')+(key<today?' kal-past':'')+'" data-kal="'+key+'" aria-pressed="'+on+'"'+(now?' aria-current="date"':'')+' aria-label="'+esc(lbl)+'" title="'+esc(lbl)+'">'
      +kalMoon(I,22)+'<span class="kal-d num">'+d+'</span><i class="kal-q'+(I.src==='bulan'?' kal-q2':'')+'" style="--q:'+Q[1]+'"></i></button>';
  }
  for(let i=(7-(lead+n)%7)%7;i>0;i--) cells+='<span class="kal-c kal-x" aria-hidden="true"></span>';
  /* Satu baris rincian tanggal terpilih, plus catatan hanya bila sebagian data tidak tersedia */
  const S=kalInfo(sel), A=kalAvail(sel), SQ=KAL_Q[S.q];
  const miss=[['pasut','pasang surut'],['ikan','aktivitas'],['cuaca','cuaca'],['peta','data laut Peta']].filter(x=>!A[x[0]]).map(x=>x[1]);
  const det='<div class="kal-det" aria-live="polite">'+kalMoon(S,36)
    +'<p><b>'+esc(tglPanjang(sel))+'</b>'+(sel===today?' <span class="kal-tag">Hari ini</span>':'')
    +'<br><span class="muted">'+esc(S.utama||S.ph.name)+' · cahaya '+Math.round(S.ph.illum*100)+'%</span></p>'
    +'<p class="kal-sk"><span class="num">'+(S.src==='skor'?n1(S.score):'–')+'</span><span><i class="kal-q'+(S.src==='bulan'?' kal-q2':'')+'" style="--q:'+SQ[1]+'"></i>'+(S.src==='skor'?SQ[0]:'perkiraan: '+SQ[0].toLowerCase())+'</span></p></div>'
    +(miss.length?'<p class="kal-note">Belum ada data '+miss.join(', ')+' untuk tanggal ini'+(!A.pasut&&ps.day&&ps.day!==sel?'; grafik di bawah tetap '+esc(tglPendek(ps.day)):'')+'.</p>':'');
  return '<section class="kal" aria-labelledby="kal-h">'
    +'<div class="kal-head"><button class="kal-nav" data-act="kal-prev" aria-label="Bulan sebelumnya">‹</button>'
    +'<h2 id="kal-h">'+KAL_BLN[m]+' '+y+'</h2>'
    +(sel===today&&curMonth?'':'<button class="kal-tdy" data-act="kal-today">Hari ini</button>')
    +'<button class="kal-nav" data-act="kal-next" aria-label="Bulan berikutnya">›</button></div>'
    +'<div class="kal-g kal-wd" aria-hidden="true"><span>Sen</span><span>Sel</span><span>Rab</span><span>Kam</span><span>Jum</span><span>Sab</span><span>Min</span></div>'
    +'<div class="kal-g" role="group" aria-label="Pilih tanggal, '+KAL_BLN[m]+' '+y+'">'+cells+'</div>'
    +'<p class="kal-leg"><span><i class="kal-q" style="--q:#1F5C3D"></i>Sangat aktif</span><span><i class="kal-q" style="--q:#D9A441"></i>Aktif</span><span><i class="kal-q" style="--q:#EE4129"></i>Tidak aktif</span><span><i class="kal-q kal-q2" style="--q:#5A665C"></i>dari fase bulan</span></p>'
    +det+'</section>';
}
function renderKalender(){ const el=$('#kal'); if(el) el.innerHTML=kalHtml(); }
/* src: 'kal' (kalender), 'ps' (tombol/geser grafik pasang surut), 'ikan' (chip/baris Aktivitas) */
function pilihTanggal(key,src){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(key)) return;
  st.sel=key; cw.sel=key;
  const d=new Date(key+'T00:00:00Z'); kal.y=d.getUTCFullYear(); kal.m=d.getUTCMonth();
  const A=kalAvail(key);
  if(A.ikan){ st.day=key; if(src==='kal') st.view='jam'; }
  if(A.peta){ const k=kalDiff(key,kalToday()); if(pm.map) setCmDay(k); else pm.cmDay=k; }
  if(src!=='ps'&&A.pasut&&ps.fit&&ps.d0&&$('#ps-info')) psGoDay(key);
  renderKalender();
  if(st.tab==='ikan'&&src!=='ikan') renderData();
  if(st.tab==='cuaca'&&cw.data) renderCuaca();
}
function kalFromPs(day){ if(st.sel!==day) pilihTanggal(day,'ps'); }
