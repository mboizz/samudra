/* ===== Cadangan cuaca: ubah prakiraan MET Norway ke bentuk jawaban Open-Meteo supaya dipakai logika yang sama ===== */
const WITA_P=['Bali','Nusa Tenggara Barat','Nusa Tenggara Timur','Kalimantan Selatan','Kalimantan Timur','Kalimantan Utara'];
function zonaJam(sp){ const p=sp.p||''; return /Papua|Maluku/.test(p)?9:/Sulawesi|Gorontalo/.test(p)||WITA_P.includes(p)?8:7; }
/* Terbit dan terbenam matahari (UTC ms) untuk tanggal lokal, ketelitian sekitar 1-2 menit */
function matahari(day,la,lo){
  const n=Date.parse(day+'T12:00:00Z')/86400000+2440587.5-2451545-lo/360, R=Math.PI/180;
  const M=(357.5291+0.98560028*n)%360, C=1.9148*Math.sin(M*R)+0.02*Math.sin(2*M*R)+0.0003*Math.sin(3*M*R), L=(M+C+282.9372)%360;
  const J=2451545+n+0.0053*Math.sin(M*R)-0.0069*Math.sin(2*L*R), d=Math.asin(Math.sin(L*R)*Math.sin(23.4397*R));
  const w=Math.acos(Math.max(-1,Math.min(1,(Math.sin(-0.833*R)-Math.sin(la*R)*Math.sin(d))/(Math.cos(la*R)*Math.cos(d)))))/R/360;
  return [(J-w-2440587.5)*86400000,(J+w-2440587.5)*86400000];
}
/* Simbol MET -> kode cuaca WMO */
function metKode(s){
  s=String(s||'').replace(/_(day|night|polartwilight)$/,''); if(!s) return null;
  if(/thunder/.test(s)) return 95; if(/snow|sleet/.test(s)) return 71;
  if(/showers/.test(s)) return /^heavy/.test(s)?82:/^light/.test(s)?80:81; if(/rain/.test(s)) return /^heavy/.test(s)?65:/^light/.test(s)?61:63;
  return {clearsky:0,fair:1,partlycloudy:2,cloudy:3,fog:45}[s]!=null?{clearsky:0,fair:1,partlycloudy:2,cloudy:3,fog:45}[s]:3;
}
/* j: jawaban MET. la, lo: titik. jam: selisih zona waktu. nowMs: sekarang.
   Hasil: {wx: untuk Aktivitas, cuaca: untuk menu Cuaca}. Langkah 6 jam di hari-hari akhir diinterpolasi ke per jam. */
function metOM(j,la,lo,jam,nowMs){
  const S=(j&&j.properties&&j.properties.timeseries||[]).map(e=>{ const i=e.data.instant.details, a=e.data.next_1_hours, b=e.data.next_6_hours, x=a||b;
    return {t:Date.parse(e.time),T:i.air_temperature,p:i.air_pressure_at_sea_level,w:i.wind_speed,d:i.wind_from_direction,g:i.wind_speed_of_gust,c:i.cloud_area_fraction,h:i.relative_humidity,uv:i.ultraviolet_index_clear_sky,at:i.apparent_air_temperature,fg:i.fog_area_fraction,
      r:x&&x.details&&x.details.precipitation_amount!=null?x.details.precipitation_amount/(a?1:6):null,pr:x&&x.details?x.details.probability_of_precipitation:null,k:x?metKode(x.summary&&x.summary.symbol_code):null}; }).filter(e=>isFinite(e.t)).sort((a,b)=>a.t-b.t);
  if(S.length<12) throw new Error('data MET tidak lengkap');
  const off=jam*3600000, H=3600000, D=86400000, iso=ms=>new Date(ms).toISOString().slice(0,16);
  const t0=Math.floor((nowMs+off)/D)*D-off, tN=S[S.length-1].t, N=[]; let k=0;
  const mix=(a,b,f)=>a==null?(b==null?null:f>0.5?b:null):b==null?(f<0.5?a:null):a+(b-a)*f, bul=v=>v==null?null:Math.round(v*100)/100;
  for(let t=t0;t<=tN;t+=H){
    if(t<S[0].t){ N.push({t}); continue; }
    while(k<S.length-1&&S[k+1].t<=t) k++;
    const a=S[k], b=S[k+1]||a, f=b.t>a.t?(t-a.t)/(b.t-a.t):0, o={t,r:a.r,pr:a.pr,k:a.k};
    for(const q of ['T','p','w','g','c','h','uv','at','fg']) o[q]=bul(mix(a[q],b[q],f));
    o.d=a.d==null?null:b.d==null?a.d:Math.round((a.d+((b.d-a.d+540)%360-180)*f+360)%360); N.push(o);
  }
  /* buang hari terakhir yang tidak utuh */
  while(N.length%24&&N.length>24) N.pop();
  const kol=f=>N.map(o=>{ const v=f(o); return v==null||!isFinite(v)?null:bul(v); }), time=N.map(o=>iso(o.t+off)), hari=[...new Set(time.map(s=>s.slice(0,10)))];
  const sun=hari.map(d=>matahari(d,la,lo)), terbit=sun.map(s=>iso(s[0]+off)), benam=sun.map(s=>iso(s[1]+off)), siang=t=>sun.some(s=>t>=s[0]&&t<s[1])?1:0;
  /* Aktivitas: 7 hari saja, sama dengan rentang data laut */
  const h7=a=>a.slice(0,168), d7=a=>a.slice(0,7);
  const wx={sumber:'met',utc_offset_seconds:jam*3600,hourly:{time,temperature_2m:kol(o=>o.T),pressure_msl:kol(o=>o.p),wind_speed_10m:kol(o=>o.w*1.943844),wind_direction_10m:kol(o=>o.d),wind_gusts_10m:kol(o=>o.g==null?null:o.g*1.943844),cloud_cover:kol(o=>o.c),precipitation:kol(o=>o.r),precipitation_probability:kol(o=>o.pr),weather_code:kol(o=>o.k)},daily:{time:hari,sunrise:terbit,sunset:benam}};
  /* menu Cuaca: km/jam, 24 jam mulai jam ini, ringkasan harian */
  const i0=Math.max(0,N.findIndex(o=>o.t+H>nowMs&&o.T!=null)), J=N.slice(i0,i0+24), c=J[0]||{}, kmj=v=>v==null?null:bul(v*3.6);
  const terasa=c.at!=null?c.at:c.T==null||c.h==null?null:bul(c.T+0.33*(c.h/100*6.105*Math.exp(17.27*c.T/(237.7+c.T)))-0.7*(c.w||0)-4);
  const per=hari.map(d=>N.filter((o,i)=>time[i].slice(0,10)===d&&o.T!=null)), mx=(L,q)=>{ const v=L.map(o=>o[q]).filter(x=>x!=null); return v.length?Math.max(...v):null; }, mn=(L,q)=>{ const v=L.map(o=>o[q]).filter(x=>x!=null); return v.length?Math.min(...v):null; };
  const cuaca={sumber:'met',utc_offset_seconds:jam*3600,
    current:{time:iso((c.t||nowMs)+off),temperature_2m:c.T,apparent_temperature:terasa,relative_humidity_2m:c.h,weather_code:c.k,is_day:siang(nowMs),wind_speed_10m:kmj(c.w),wind_direction_10m:c.d,wind_gusts_10m:kmj(c.g),pressure_msl:c.p,cloud_cover:c.c,precipitation:c.r,uv_index:c.uv,fog:c.fg},
    hourly:{time:J.map(o=>iso(o.t+off)),temperature_2m:J.map(o=>o.T),precipitation_probability:J.map(o=>o.pr==null?null:o.pr),precipitation:J.map(o=>o.r),weather_code:J.map(o=>o.k),relative_humidity_2m:J.map(o=>o.h),wind_speed_10m:J.map(o=>kmj(o.w)),uv_index:J.map(o=>o.uv),is_day:J.map(o=>siang(o.t))},
    daily:{time:hari,weather_code:per.map(L=>mx(L,'k')),temperature_2m_max:per.map(L=>mx(L,'T')),temperature_2m_min:per.map(L=>mn(L,'T')),precipitation_probability_max:per.map(L=>mx(L,'pr')),precipitation_sum:per.map(L=>{ const v=L.map(o=>o.r).filter(x=>x!=null); return v.length?bul(v.reduce((a,b)=>a+b,0)):null; }),wind_speed_10m_max:per.map(L=>kmj(mx(L,'w'))),uv_index_max:per.map(L=>mx(L,'uv')),sunrise:terbit,sunset:benam}};
  for(const q in wx.hourly) wx.hourly[q]=h7(wx.hourly[q]); for(const q in wx.daily) wx.daily[q]=d7(wx.daily[q]);
  return {wx,cuaca};
}
if(typeof module!=='undefined') module.exports=Object.assign(module.exports||{},{metOM,matahari,zonaJam,metKode});
