/* ===== Logika murni (tanpa DOM): jarak, titik, astronomi, pasang surut, skor. ===== */
const RAD=Math.PI/180, DAY=864e5, J2000=2451545;
function haversineKm(a1,o1,a2,o2){const a=Math.sin((a2-a1)*RAD/2)**2+Math.cos(a1*RAD)*Math.cos(a2*RAD)*Math.sin((o2-o1)*RAD/2)**2;return 12742*Math.asin(Math.sqrt(a));}

/* Zona kota pedalaman: titik mancing yang lazim dipakai warganya, menimpa aturan "paling dekat". */
const ZONES=[{n:'Malang Raya',la:-7.97,lo:112.63,r:40,spot:'Pantai Sendang Biru (PPP Pondokdadap)'}];
function pickSpot(spots,lat,lon){
  const ranked=spots.map(s=>({s,km:haversineKm(lat,lon,s.la,s.lo)})).sort((a,b)=>a.km-b.km);
  for(const z of ZONES){ if(haversineKm(lat,lon,z.la,z.lo)<=z.r){ const hit=ranked.find(x=>x.s.n===z.spot); if(hit) return {spot:hit.s,km:hit.km,why:'zona '+z.n,ranked}; } }
  return {spot:ranked[0].s,km:ranked[0].km,why:'terdekat',ranked};
}

/* --- Astronomi (rumus presisi rendah, cukup untuk jadwal per jam; galat beberapa menit) --- */
const OBL=23.4397*RAD;
const toDays=ms=>ms/DAY+2440587.5-J2000;
const raOf=(l,b)=>Math.atan2(Math.sin(l)*Math.cos(OBL)-Math.tan(b)*Math.sin(OBL),Math.cos(l));
const decOf=(l,b)=>Math.asin(Math.sin(b)*Math.cos(OBL)+Math.cos(b)*Math.sin(OBL)*Math.sin(l));
function moonEcl(d){const L=RAD*(218.316+13.176396*d),M=RAD*(134.963+13.064993*d),F=RAD*(93.272+13.22935*d),D=RAD*(297.85+12.190749*d),Ms=RAD*(357.529+0.98560028*d);return {l:L+RAD*(6.289*Math.sin(M)+1.274*Math.sin(2*D-M)+0.658*Math.sin(2*D)-0.186*Math.sin(Ms)+0.214*Math.sin(2*M)),b:RAD*5.128*Math.sin(F),dist:385001-20905*Math.cos(M)};}
function sunLon(d){const M=RAD*(357.5291+0.98560028*d),C=RAD*(1.9148*Math.sin(M)+0.02*Math.sin(2*M)+0.0003*Math.sin(3*M));return M+C+RAD*102.9372+Math.PI;}
function wrapPi(x){x=(x+Math.PI)%(2*Math.PI);if(x<0)x+=2*Math.PI;return x-Math.PI;}
function moonState(ms,lat,lon){
  const d=toDays(ms),m=moonEcl(d),ra=raOf(m.l,m.b),dec=decOf(m.l,m.b);
  const H=wrapPi(RAD*(280.16+360.9856235*d)+lon*RAD-ra), phi=lat*RAD;
  return {alt:Math.asin(Math.sin(phi)*Math.sin(dec)+Math.cos(phi)*Math.cos(dec)*Math.cos(H)),H};
}
const SYN=29.530589;
function moonPhase(ms){
  const d=toDays(ms); let e=(moonEcl(d).l-sunLon(d))%(2*Math.PI); if(e<0)e+=2*Math.PI;
  const age=e/(2*Math.PI)*SYN, illum=(1-Math.cos(e))/2;
  const names=['Bulan baru','Sabit awal','Kuartal pertama','Cembung awal','Purnama','Cembung akhir','Kuartal akhir','Sabit akhir'];
  return {age,illum,name:names[Math.floor((age/SYN)*8+0.5)%8],toNewFull:daysToNewFull(ms)};
}
/* Jarak waktu (hari) ke bulan baru atau purnama terdekat: cari saat elongasi 0° atau 180° (sin elongasi = 0) lalu persempit dengan bagi dua. */
const _nf={};
function daysToNewFull(ms){
  const key=Math.floor(ms/3600000); if(_nf[key]!=null) return _nf[key];
  const f=t=>{const d=toDays(t);return Math.sin(moonEcl(d).l-sunLon(d));};
  let best=Infinity; const step=6*3600000;
  for(let t=ms-9*DAY;t<ms+9*DAY;t+=step){ let a=t,b=t+step,fa=f(a),fb=f(b); if(fa===0||fa*fb<0){ for(let k=0;k<30;k++){const m=(a+b)/2,fm=f(m); if(fa*fm<=0){b=m;fb=fm;}else{a=m;fa=fm;}} best=Math.min(best,Math.abs((a+b)/2-ms)/DAY);} }
  return (_nf[key]=best);
}
/* Terbit, terbenam, transit atas (bulan di atas kepala) dan bawah (di bawah kaki) dalam rentang UTC. */
function moonEvents(fromMs,toMs,lat,lon){
  const ev=[], step=5*60000, h0=0.125*RAD;
  let p=moonState(fromMs,lat,lon), pt=fromMs;
  for(let t=fromMs+step;t<=toMs;t+=step){
    const c=moonState(t,lat,lon);
    const a0=p.alt-h0,a1=c.alt-h0;
    if(a0<0&&a1>=0) ev.push({type:'terbit',t:pt+step*(-a0/(a1-a0))});
    if(a0>=0&&a1<0) ev.push({type:'terbenam',t:pt+step*(a0/(a0-a1))});
    if(p.H<0&&c.H>=0&&c.H-p.H<1) ev.push({type:'atas',t:pt+step*(-p.H/(c.H-p.H))});
    if(p.H>2&&c.H<-2) ev.push({type:'bawah',t:pt+step*((Math.PI-p.H)/(c.H+2*Math.PI-p.H))});
    p=c; pt=t;
  }
  return ev;
}

/* Matahari terbit dan terbenam (UTC ms) pada tanggal setempat; galat sekitar 1-2 menit di Indonesia */
function sunTimes(day,lat,lon,off){
  const phi=lat*RAD; let t=Date.parse(day+'T12:00:00Z')-off, dec=0;
  for(let k=0;k<3;k++){ const d=toDays(t), l=sunLon(d); dec=decOf(l,0); t-=wrapPi(RAD*(280.16+360.9856235*d)+lon*RAD-raOf(l,0))/(2*Math.PI)*DAY; }
  const c=(Math.sin(-0.833*RAD)-Math.sin(phi)*Math.sin(dec))/(Math.cos(phi)*Math.cos(dec)); if(Math.abs(c)>1) return null;
  const h=Math.acos(c)/(2*Math.PI)*DAY; return {rise:t-h,set:t+h};
}
/* ---------- Waktu yang layak dicoba ----------
   Fajar: 45 menit sebelum sampai 60 menit sesudah matahari terbit. Senja: 60 menit sebelum sampai 30 menit sesudah terbenam.
   Bila ada arus pasang surut kuat minimal 30 menit di dalamnya, jendelanya dipersempit ke bagian itu.
   laju(ms) = laju naik-turun air (m/jam) atau null; ambang = batas "kuat". arus: 1 naik kuat, -1 turun kuat, 0 lemah, null belum diketahui. */
const MNT=60000, bulat5=t=>Math.round(t/(5*MNT))*5*MNT;
function rentangKuat(laju,ambang,a,b,step){
  const out=[]; let c=null;
  for(let t=a;t<=b;t+=step){ const v=laju(t), s=v==null||Math.abs(v)<ambang?0:v>0?1:-1; if(s&&c&&c.arah===s) c.b=t; else if(s){ c={a:t,b:t,arah:s}; out.push(c); } else c=null; }
  return out.filter(x=>x.b-x.a>=30*MNT);
}
function waktuLayak(sun,laju,ambang){
  if(!sun) return [];
  return [['Fajar',sun.rise-45*MNT,sun.rise+60*MNT],['Senja',sun.set-60*MNT,sun.set+30*MNT]].map(([nama,a,b])=>{
    if(!laju||!(ambang>0)) return {nama,a:bulat5(a),b:bulat5(b),arus:null};
    const k=rentangKuat(laju,ambang,a,b,5*MNT).sort((x,y)=>(y.b-y.a)-(x.b-x.a))[0];
    return k?{nama,a:bulat5(k.a),b:bulat5(k.b),arus:k.arah}:{nama,a:bulat5(a),b:bulat5(b),arus:0}; });
}
/* ---------- Skor aktivitas ikan harian (0-100) ----------
   Membandingkan hari di satu titik, bukan peluang dapat ikan. Bobot ditetapkan sendiri mengikuti kuatnya bukti penelitian, belum diuji dengan data tangkapan:
   laju air saat fajar 35, saat senja 35, laju air sepanjang hari 20, dekat bulan baru atau purnama 10.
   laju(ms) = m/jam; maks = laju terkuat 30 hari di titik itu. Laju rata-rata dianggap penuh pada 75% dari maks. */
const SKOR_BOBOT={fajar:35,senja:35,hari:20,bulan:10}, BINTANG=[45,70];
function skorIkan(sun,laju,maks,t0,toNewFull){
  if(!sun||!laju||!(maks>0)) return null;
  const rata=(a,b,st)=>{ let s=0,n=0; for(let t=a;t<=b;t+=st){ s+=Math.abs(laju(t)); n++; } return Math.min(1,s/n/(0.75*maks)); };
  const f={fajar:rata(sun.rise-45*MNT,sun.rise+60*MNT,15*MNT),senja:rata(sun.set-60*MNT,sun.set+30*MNT,15*MNT),hari:rata(t0,t0+DAY,60*MNT),bulan:toNewFull<=2?1:toNewFull<=4?0.5:0};
  const nilai=Math.round(Object.keys(SKOR_BOBOT).reduce((s,k)=>s+SKOR_BOBOT[k]*f[k],0));
  return {nilai,bintang:nilai>=BINTANG[1]?3:nilai>=BINTANG[0]?2:1,f};
}
/* Musim tuna sirip kuning di selatan Jawa: hasil tangkapan per upaya diperkirakan tinggi Mei-Oktober, rendah November-April (Semedi dkk. 2025).
   Hanya untuk titik di pesisir selatan Jawa. */
function musimTuna(sp,day){ if(!sp||!(sp.lo>105.5&&sp.lo<114.2&&sp.la<-6.5-(sp.lo-105)*0.19&&sp.la>-9)) return null; const m=+day.slice(5,7); return m>=5&&m<=10?'tinggi':'rendah'; }

/* --- Data per jam --- */
const parseLocal=s=>Date.parse((s.length===16?s+':00':s)+'Z');
function tideExtremes(t,h){
  const out=[];
  for(let i=1;i<h.length-1;i++){const a=h[i-1],b=h[i],c=h[i+1]; if(a==null||b==null||c==null) continue;
    const hi=b>a&&b>=c, lo=b<a&&b<=c; if(!hi&&!lo) continue;
    const den=a-2*b+c; let off=den===0?0:0.5*(a-c)/den; off=Math.max(-1,Math.min(1,off));
    out.push({type:hi?'pasang':'surut',t:t[i]+off*3600000,h:b-0.25*(a-c)*off});}
  return out;
}
const ov=(a0,a1,b0,b1)=>Math.max(0,Math.min(a1,b1)-Math.max(a0,b0));

const GEL_KOSONG='data gelombang belum ada';
/* wx, mar: jawaban Open-Meteo (timezone=auto, past_days=1). Mengembalikan baris per jam mulai jam ini. */
function buildRows(wx,mar,spot,nowMs,fromDayStart,xt){
  const chl=xt&&xt.chl!=null&&isFinite(xt.chl)?+xt.chl:null;   /* hanya dicatat, tidak dinilai */
  const off=(wx.utc_offset_seconds||0)*1000, T=wx.hourly.time.map(parseLocal), n=T.length;
  const idxMar={}; if(mar&&mar.hourly) mar.hourly.time.forEach((s,i)=>idxMar[s]=i);
  const g=(k,i)=>{ if(!mar||!mar.hourly||!mar.hourly[k]) return null; const j=idxMar[wx.hourly.time[i]]; return j==null?null:mar.hourly[k][j]; };
  const W=k=>wx.hourly[k]||[];
  /* Koreksi waktu pasang surut per titik (menit), hasil uji terhadap stasiun pasut: nilai di jam t = model pada (t - koreksi) */
  const lag=(spot.tc||0)*60000, mT=mar&&mar.hourly?mar.hourly.time.map(parseLocal):[], mS=mar&&mar.hourly?mar.hourly.sea_level_height_msl||[]:[];
  const seaAt=t=>{ if(!mT.length) return null; let lo=0,hi=mT.length-1; if(t<mT[0]||t>mT[hi]) return null; while(hi-lo>1){const m=(lo+hi)>>1; if(mT[m]<=t) lo=m; else hi=m;} const a=mS[lo],b=mS[hi]; if(a==null||b==null) return null; return hi===lo?a:a+(b-a)*(t-mT[lo])/(mT[hi]-mT[lo]); };
  const sea=T.map(t=>seaAt(t-lag));
  const ext=tideExtremes(T,sea);
  const rate=sea.map((v,i)=>(i>0&&i<n-1&&sea[i-1]!=null&&sea[i+1]!=null)?(sea[i+1]-sea[i-1])/2:null);
  const sun={}; (wx.daily&&wx.daily.time||[]).forEach((d,i)=>sun[d]={rise:parseLocal(wx.daily.sunrise[i]),set:parseLocal(wx.daily.sunset[i])});
  const ev=moonEvents(T[0]-off-DAY,T[n-1]-off+DAY,spot.la,spot.lo).map(e=>({type:e.type,t:e.t+off}));
  const nowL=nowMs+off, start=fromDayStart?Math.floor(nowL/DAY)*DAY:Math.floor(nowL/3600000)*3600000, rows=[];
  for(let i=0;i<n;i++){
    const t0=T[i], t1=t0+3600000; if(t0<start) continue;
    const day=wx.hourly.time[i].slice(0,10), r={t:t0,day,hour:wx.hourly.time[i].slice(11,16)};
    /* Pasang surut */
    r.sea=sea[i]; r.rate=rate[i];
    let mx=0; for(let k=Math.max(0,i-12);k<=Math.min(n-1,i+12);k++) if(rate[k]!=null) mx=Math.max(mx,Math.abs(rate[k]));
    r.rateRel=r.rate!=null&&mx>0?Math.abs(r.rate)/mx:null;
    r.tideDir=r.rate==null?null:(r.rate>0.02?'naik':r.rate<-0.02?'turun':'diam');
    r.tideExt=ext.find(e=>e.t>=t0&&e.t<t1)||null;
    r.ptTide=r.rateRel==null?0:r.rateRel>=0.6?2:r.rateRel>=0.3?1:0;
    /* Bulan: solunar mayor (transit +-1 jam) dan minor (terbit/terbenam +-30 menit) */
    const maj=ev.filter(e=>(e.type==='atas'||e.type==='bawah')&&ov(t0,t1,e.t-3600000,e.t+3600000)>=15*60000);
    const min=ev.filter(e=>(e.type==='terbit'||e.type==='terbenam')&&ov(t0,t1,e.t-1800000,e.t+1800000)>=15*60000);
    r.moonEv=ev.filter(e=>e.t>=t0&&e.t<t1);
    r.solunar=maj.length?'mayor':min.length?'minor':null;
    const ph=moonPhase(t0-off+1800000); r.phase=ph;
    r.ptPhase=ph.toNewFull<=2?1:ph.toNewFull<=4?0.5:0;
    /* Matahari: fajar dan senja (+-1 jam dari terbit/terbenam) */
    const s=sun[day]; r.light='malam';
    if(s){ if(ov(t0,t1,s.rise-3600000,s.rise+3600000)>=20*60000) r.light='fajar'; else if(ov(t0,t1,s.set-3600000,s.set+3600000)>=20*60000) r.light='senja'; else if(t0>=s.rise&&t1<=s.set) r.light='siang'; }
    r.ptLight=r.light==='fajar'||r.light==='senja'?2:0;
    r.sunrise=s&&s.rise; r.sunset=s&&s.set;
    /* Tekanan udara: dibanding jam yang sama kemarin (24 jam), agar pasang-surut atmosfer harian di tropis tidak terhitung sebagai perubahan cuaca */
    const p=W('pressure_msl'); r.p=p[i]; r.dp=i>=24&&p[i]!=null&&p[i-24]!=null?p[i]-p[i-24]:null;
    r.pTrend=r.dp==null?'stabil':r.dp<=-4?'turun tajam':r.dp<=-1?'turun':r.dp<1?'stabil':r.dp<3?'naik':'naik tajam';
    /* Suhu air */
    r.sst=g('sea_surface_temperature',i); const sst24=i>=24?g('sea_surface_temperature',i-24):null;
    r.dsst=r.sst!=null&&sst24!=null?r.sst-sst24:null;
    /* Permukaan: angin, gelombang, hujan */
    r.wind=W('wind_speed_10m')[i]; r.wdir=W('wind_direction_10m')[i]; r.gust=W('wind_gusts_10m')[i];
    r.wave=g('wave_height',i); r.wper=g('wave_period',i); r.cur=g('ocean_current_velocity',i);
    r.rain=W('precipitation')[i]; r.rainP=W('precipitation_probability')[i]; r.cloud=W('cloud_cover')[i]; r.code=W('weather_code')[i];
    r.chl=chl;
    /* Nilai 0-4 hanya untuk mengurutkan jam berangkat dan tidak ditampilkan: fajar/senja (0/2) + laju pasang surut (0-2).
       Solunar, tekanan udara, suhu, dan klorofil tidak dinilai: bukti penelitiannya lemah, atau berlaku untuk lokasi dan musim, bukan jam. */
    r.score=r.ptLight+r.ptTide; r.aktif=r.ptLight>0; r.sangat=r.aktif&&r.ptTide===2;
    /* Keamanan melaut (imbauan BMKG perahu nelayan: angin > 15 knot, gelombang > 1,25 m) */
    const why=[]; let lv='aman';
    if(r.code!=null&&r.code>=95){lv='bahaya';why.push('badai petir');}
    if(r.wave!=null&&r.wave>=2.5){lv='bahaya';why.push('gelombang tinggi');}
    else if(r.wave!=null&&r.wave>=1.25){ if(r.wind!=null&&r.wind>15){lv='bahaya';why.push('gelombang + angin');} else {if(lv==='aman')lv='waspada';why.push('gelombang '+r.wave.toFixed(1).replace('.',',')+' m');} }
    if(r.wind!=null&&r.wind>15&&!(r.wave!=null&&r.wave>=1.25)){if(lv==='aman')lv='waspada';why.push('angin kencang');}
    if(r.gust!=null&&r.gust>=25){if(lv==='aman')lv='waspada';why.push('hembusan kencang');}
    /* tanpa data gelombang tidak boleh disebut aman */
    r.noWave=r.wave==null&&lv==='aman'; if(r.noWave){ lv='waspada'; why.push(GEL_KOSONG); }
    r.safe=lv; r.safeWhy=why;
    rows.push(r);
  }
  return rows;
}
/* ---------- Prakiraan resmi BMKG Maritim ---------- */
const BM_CAT=[['Tenang',0,0.5],['Rendah',0.5,1.25],['Sedang',1.25,2.5],['Tinggi',2.5,4],['Sangat tinggi',4,6],['Ekstrem',6,9],['Sangat ekstrem',9,99]];
const BM_WARN={sedang:['Sedang','1,25–2,5 m','waspada'],tinggi:['Tinggi','2,5–4 m','bahaya'],sangat_tinggi:['Sangat tinggi','4–6 m','bahaya'],ekstrem:['Ekstrem','6–9 m','bahaya']};
const BM_TZ={WIB:7,WITA:8,WIT:9};
const bmTime=s=>Date.parse(String(s).replace(' UTC','').replace(' ','T')+(String(s).length<=16?':00':'')+'Z');
/* Ubah jawaban perairan/{kode}.json menjadi deret waktu (UTC ms) */
function bmParse(j){
  if(!j||!j.code) return null;
  const all=[].concat(j.forecast_day1||[],j['forecast_day2-4']||[]).map(e=>({t:bmTime(e.time),wave:e.wave_height!=null?+e.wave_height:null,cat:e.wave_cat||null,wind:e.wind_speed!=null?+e.wind_speed:null,gust:e.wind_gust!=null?+e.wind_gust:null,windFrom:e.wind_from||null,cur:e.current_speed!=null?+e.current_speed:null,curTo:e.current_to||null,weather:e.weather||null})).filter(e=>isFinite(e.t)).sort((a,b)=>a.t-b.t);
  return {code:j.code,name:(j.name&&j.name.id)||j.code,issued:j.issued?bmTime(j.issued):null,fc:all};
}
/* Cari kode perairan di wave-warning.json: kategori terburuk dan masa berlakunya (UTC ms) */
function bmWarnFor(w,code){
  if(!w||!w.regions||!code) return null;
  const ord=['ekstrem','sangat_tinggi','tinggi','sedang'];
  for(const reg of Object.values(w.regions)){ const W=reg&&reg.warning; if(!W) continue;
    for(const k of ord){ const hit=(W[k]||[]).find(x=>x.code===code); if(hit){ const tz=(BM_TZ[reg.time_zone]||7)*3600000;
      return {cat:k,label:BM_WARN[k][0],range:BM_WARN[k][1],lv:BM_WARN[k][2],from:bmTime(reg.valid_from)-tz,to:bmTime(reg.valid_until)-tz,tz:reg.time_zone||'WIB',name:hit.id}; } } }
  return null;
}
/* Entri prakiraan yang berlaku pada u (UTC ms). Rilis BMKG baru mulai 00 UTC (07.00 WIB): sebelum itu pakai entri pertama bila jaraknya ≤ 3 jam. */
/* Gabungkan hasil ambil BMKG baru dengan yang tersimpan: bagian yang gagal diambil tidak menghapus bagian lama.
   tw = kapan peringatan terakhir berhasil diambil, tp = kapan prakiraan terakhir berhasil diambil, t = yang tertua (penentu ambil ulang). */
function bmGabung(old,nw){
  const o=old||{}, r=Object.assign({},nw);
  if(nw.warnOk){ r.tw=nw.t; } else { r.warn=o.warn||null; r.warnO=o.warnO||null; r.warnOk=!!o.warnOk; r.tw=o.warnOk?(o.tw||o.t||0):0; }
  if(nw.p){ r.tp=nw.t; } else { r.p=o.p||null; r.tp=o.p?(o.tp||o.t||0):0; }
  if(!nw.po) r.po=o.po||null;
  r.t=Math.min(r.tw,r.tp); return r;
}
/* Status "tidak ada peringatan" hanya dipercaya bila diambil dalam 6 jam terakhir */
const BM_BASI=6*3600000;
function bmBasi(b,now){ return !b||!b.warnOk||now-(b.tw||b.t||0)>BM_BASI; }
function bmAt(fc,u){ if(!fc||!fc.length) return null;
  if(u<fc[0].t) return fc[0].t-u<=3*3600000?fc[0]:null;
  for(let i=0;i<fc.length;i++){ const nx=fc[i+1]?fc[i+1].t:fc[i].t+3*3600000; if(u>=fc[i].t&&u<nx) return fc[i]; }
  return null; }
function bmLevel(e){
  const why=[]; let lv='aman'; if(!e) return {lv,why};
  if(e.wave!=null&&e.wave>=2.5){lv='bahaya';why.push('gelombang '+e.wave.toFixed(1).replace('.',',')+' m');}
  else if(e.wave!=null&&e.wave>=1.25){ if(e.wind!=null&&e.wind>15){lv='bahaya';why.push('gelombang + angin');} else {lv='waspada';why.push('gelombang '+e.wave.toFixed(1).replace('.',',')+' m');} }
  if(e.wind!=null&&e.wind>15&&!(e.wave!=null&&e.wave>=1.25)){ if(lv==='aman') lv='waspada'; why.push('angin '+Math.round(e.wind)+' knot'); }
  if(e.weather&&/petir/i.test(e.weather)){ if(lv==='aman') lv='waspada'; why.push(e.weather.toLowerCase()); }
  return {lv,why};
}
/* Terapkan BMKG ke baris per jam: keamanan yang ditampilkan adalah yang lebih ketat antara Samudra dan BMKG. off = selisih waktu lokal (ms). */
function applyBmkg(rows,bm,off){
  if(!bm||!rows) return rows; const rank={aman:0,waspada:1,bahaya:2};
  rows.forEach(r=>{ const u=r.t-off+1800000, e=bmAt(bm.p&&bm.p.fc,u), L=bmLevel(e);
    r.bm=e; if((r.wave==null||r.waveBm)&&e&&e.wave!=null){ r.wave=e.wave; r.waveBm=true; if(r.noWave){ r.noWave=false; r.safe='aman'; r.safeWhy=r.safeWhy.filter(x=>x!==GEL_KOSONG); } }   /* model laut kosong: pakai gelombang BMKG */
    let lv=e?L.lv:null, why=L.why.slice();
    const w=bm.warn; if(w&&u>=w.from&&u<w.to){ if(lv==null||rank[w.lv]>rank[lv]) lv=w.lv; why.unshift('peringatan gelombang '+w.label.toLowerCase()); }
    r.bmLv=lv; if(lv&&rank[lv]>rank[r.safe]){ r.safe=lv; }
    if(lv&&lv!=='aman') r.safeWhy=r.safeWhy.concat(why.map(x=>'BMKG: '+x)).filter((x,i,a)=>a.indexOf(x)===i);
  });
  return rows;
}
/* Gabungkan jam aktif berurutan menjadi jendela waktu. */
function windows(rows){
  const out=[]; let cur=null;
  for(const r of rows){ if(r.aktif){ if(cur&&r.t-cur.end<=1){cur.end=r.t+3600000; cur.best=Math.max(cur.best,r.score); cur.n++; if(r.safe!=='aman') cur.unsafe=true;} else {cur={day:r.day,start:r.t,end:r.t+3600000,best:r.score,n:1,unsafe:r.safe!=='aman'}; out.push(cur);} } else cur=null; }
  return out;
}
/* Ringkasan harian: nilai faktor per hari dengan nama field yang sama seperti baris per jam. */
function dailyRows(all){
  const by={}; all.forEach(r=>(by[r.day]=by[r.day]||[]).push(r));
  const num=a=>a.filter(v=>v!=null&&isFinite(v));
  const mx=a=>{a=num(a);return a.length?Math.max(...a):null;}, mn=a=>{a=num(a);return a.length?Math.min(...a):null;}, avg=a=>{a=num(a);return a.length?a.reduce((x,y)=>x+y,0)/a.length:null;};
  const rank={aman:0,waspada:1,bahaya:2};
  return Object.keys(by).sort().map(day=>{
    const R=by[day], sea=num(R.map(r=>r.sea)), noon=R.find(r=>r.hour==='12:00')||R[Math.floor(R.length/2)];
    const ext=R.map(r=>r.tideExt).filter(Boolean), mev=[].concat(...R.map(r=>r.moonEv));
    const worst=R.reduce((w,r)=>rank[r.safe]>rank[w.safe]?r:w,R[0]);
    const reasons=[...new Set([].concat(...R.filter(r=>r.safe===worst.safe).map(r=>r.safeWhy)))];
    return {day,hour:'',isDay:true,hours:R.length,
      score:mx(R.map(r=>r.score)),aktif:R.some(r=>r.aktif),sangat:R.some(r=>r.sangat),activeHours:R.filter(r=>r.aktif).length,win:windows(R),
      sea:sea.length?Math.max(...sea)-Math.min(...sea):null,seaHi:mx(sea),seaLo:mn(sea),ext,
      rate:mx(R.map(r=>r.rate==null?null:Math.abs(r.rate))),
      moonEv:mev,phase:noon.phase,
      sunrise:R[0].sunrise,sunset:R[0].sunset,
      p:avg(R.map(r=>r.p)),pMin:mn(R.map(r=>r.p)),pMax:mx(R.map(r=>r.p)),
      sst:avg(R.map(r=>r.sst)),chl:R[0].chl,wind:mx(R.map(r=>r.wind)),gust:mx(R.map(r=>r.gust)),wave:mx(R.map(r=>r.wave)),
      rainP:mx(R.map(r=>r.rainP)),rain:num(R.map(r=>r.rain)).reduce((a,b)=>a+b,0),cloud:avg(R.map(r=>r.cloud)),
      safe:worst.safe,safeWhy:reasons};
  });
}
/* Jam berangkat terbaik pada satu hari. o.jalan = lama perjalanan sekali jalan (jam), o.lama = lama memancing (jam). nowL = waktu lokal sekarang (ms).
   Pilihan yang melewati jam Bahaya atau jam tanpa data angin dibuang. Urutan: keamanan, lalu skor ikan dikurangi perjalanan dalam gelap. */
function berangkat(rows,day,nowL,o){
  const H=3600000, by=new Map(rows.map(r=>[r.t,r])), d0=Date.parse(day+'T00:00:00Z'), rk={aman:0,waspada:1,bahaya:2}, C=[]; let bahaya=0, kurang=0;
  const lap=(a,b)=>{ const L=[]; for(let t=Math.floor(a/H)*H;t<b;t+=H) L.push(by.get(t)||null); return L; };
  const gelap=(a,b)=>{ if(b<=a) return false; for(const t of [a,b]){ const r=by.get(Math.floor(t/H)*H); if(r&&r.sunrise!=null&&(t<r.sunrise-1200000||t>r.sunset+1200000)) return true; } return false; };
  for(let h=0;h<24;h++){ const t=d0+h*H; if(t<nowL) continue; const a=t+o.jalan*H, b=a+o.lama*H, p=b+o.jalan*H, L=lap(t,p);
    if(L.some(r=>r&&r.safe==='bahaya')){ bahaya++; continue; } if(L.some(r=>!r||r.wind==null)){ kurang++; continue; }
    const M=lap(a,b), w=L.reduce((x,r)=>rk[r.safe]>rk[x]?r.safe:x,'aman'), g=[]; if(gelap(t,a)) g.push('berangkat'); if(gelap(b,p)) g.push('pulang');
    const skor=M.reduce((x,r)=>x+r.score,0)/M.length, G=L.map(r=>r.wave).filter(v=>v!=null);
    C.push({t,a,b,pulang:p,pulangHari:Math.floor(p/DAY)>Math.floor(t/DAY),safe:w,why:[...new Set([].concat(...L.filter(r=>r.safe===w&&w!=='aman').map(r=>r.safeWhy.map(x=>x.replace(/^BMKG: /,'').replace(/ [\d,]+ (m|knot)$/,'')))))].filter(x=>!/petir/i.test(x)).slice(0,4),petir:L.some(r=>r.safeWhy.some(x=>/petir/i.test(x))),skor,aktif:M.filter(r=>r.aktif).length,jamMancing:M.length,angin:Math.max(...L.map(r=>r.wind)),gel:G.length?Math.max(...G):null,hujan:Math.max(0,...L.map(r=>r.rain||0)),gelap:g,nilai:skor-0.2*g.length}); }
  /* jam berpetir selalu di bawah pilihan tanpa petir */
  C.sort((x,y)=>rk[x.safe]-rk[y.safe]||x.petir-y.petir||y.nilai-x.nilai||x.t-y.t);
  const pilih=[]; for(const c of C){ if(pilih.length<3&&pilih.every(q=>Math.abs(q.t-c.t)>=2*H)) pilih.push(c); }
  return {pilih,bahaya,kurang};
}
/* Statistik catatan tangkapan per umpan dan per jenis ikan */
const umpanKunci=s=>String(s||'').toLowerCase().replace(/(\d)\s*(gr?|gram)\b/g,'$1g').replace(/\s+/g,' ').trim();
function tkStat(list){
  if(!list||list.length<2) return null;
  const grup=(kunci,nama,lawan)=>{ const G={}; list.forEach(x=>{ const k=kunci(x); if(!k) return; const g=G['k'+k]=G['k'+k]||{n:String(nama(x)).trim(),k:0,ekor:0,kg:0,D:[],c:{},p:{},l:{}}; const e=+x.jml||1; g.k++; g.ekor+=e; g.kg+=+x.kg||0; if(x.dalam!=null&&x.dalam!==''&&isFinite(x.dalam)) g.D.push(+x.dalam);
      const s=x.snap||{}; if(s.light) g.c[s.light]=(g.c[s.light]||0)+1; if(s.tide==='naik'||s.tide==='turun') g.p[s.tide]=(g.p[s.tide]||0)+1; const l=lawan(x); if(l) g.l[l]=(g.l[l]||0)+e; });
    /* "paling sering" hanya disebut bila minimal 3 catatan dan lebih dari separuhnya */
    const sering=(o,n)=>{ const a=Object.entries(o).sort((x,y)=>y[1]-x[1])[0]; return a&&a[1]>=3&&a[1]>n/2?a[0]:null; }, top=o=>{ const a=Object.entries(o).sort((x,y)=>y[1]-x[1])[0]; return a?a[0]:null; };
    return Object.values(G).map(g=>{ g.D.sort((a,b)=>a-b); return {n:g.n,k:g.k,ekor:g.ekor,kg:g.kg,dalam:g.D.length?g.D[g.D.length>>1]:null,cahaya:sering(g.c,g.k),pasut:sering(g.p,g.k),top:top(g.l)}; }).sort((a,b)=>b.ekor-a.ekor||b.k-a.k); };
  return {n:list.length,kosong:list.filter(x=>!umpanKunci(x.umpan)).length,ikan:grup(x=>String(x.ikan||'').toLowerCase().trim(),x=>x.ikan,x=>x.umpan&&String(x.umpan).trim()),umpan:grup(x=>umpanKunci(x.umpan),x=>x.umpan,x=>x.ikan)};
}
if(typeof module!=='undefined') module.exports={skorIkan,sunTimes,waktuLayak,rentangKuat,musimTuna,berangkat,tkStat,bmGabung,bmBasi,bmParse,bmWarnFor,bmAt,bmLevel,applyBmkg,dailyRows,haversineKm,pickSpot,ZONES,moonState,moonPhase,moonEvents,tideExtremes,buildRows,windows,parseLocal};
