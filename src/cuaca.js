/* ---------- Tab Cuaca ---------- */
const WMO={0:['Cerah','☀️','🌙'],1:['Cerah berawan','🌤️','🌙'],2:['Berawan sebagian','⛅','☁️'],3:['Berawan','☁️','☁️'],45:['Berkabut','🌫️','🌫️'],48:['Kabut beku','🌫️','🌫️'],
  51:['Gerimis ringan','🌦️','🌧️'],53:['Gerimis','🌦️','🌧️'],55:['Gerimis lebat','🌧️','🌧️'],56:['Gerimis beku','🌧️','🌧️'],57:['Gerimis beku','🌧️','🌧️'],
  61:['Hujan ringan','🌦️','🌧️'],63:['Hujan sedang','🌧️','🌧️'],65:['Hujan lebat','🌧️','🌧️'],66:['Hujan beku','🌧️','🌧️'],67:['Hujan beku','🌧️','🌧️'],71:['Salju','🌨️','🌨️'],73:['Salju','🌨️','🌨️'],75:['Salju lebat','🌨️','🌨️'],77:['Butiran salju','🌨️','🌨️'],
  80:['Hujan lokal ringan','🌦️','🌧️'],81:['Hujan lokal','🌧️','🌧️'],82:['Hujan lokal deras','⛈️','⛈️'],85:['Salju lokal','🌨️','🌨️'],86:['Salju lokal','🌨️','🌨️'],
  95:['Badai petir','⛈️','⛈️'],96:['Badai petir + es','⛈️','⛈️'],99:['Badai petir + es','⛈️','⛈️']};
const wmo=(c,day)=>{const w=WMO[c]||['–','·','·'];return {t:w[0],i:day===0?w[2]:w[1]};};
const UVK=u=>u==null?'':u<3?'rendah':u<6?'sedang':u<8?'tinggi':u<11?'sangat tinggi':'ekstrem';
const AQI=a=>a==null?['–','off']:a<=50?['Baik','ok']:a<=100?['Sedang','warn']:a<=150?['Tidak sehat bagi kelompok sensitif','warn']:a<=200?['Tidak sehat','bad']:a<=300?['Sangat tidak sehat','bad']:['Berbahaya','bad'];
const cw={src:null,data:null,aq:null,loading:false,error:null,key:null};
function wxPoint(){
  /* Lokasi cuaca = titik di menu Pengaturan, sama dengan menu Pasang surut dan Aktivitas */
  if(st.spot) return {la:st.spot.la,lo:st.spot.lo,nama:st.spot.n,src:'spot',id:st.spot.id};
  return null;
}
async function loadCuaca(force){
  const p=wxPoint(); if(!p){ renderCuaca(); return; }
  const key='cuaca:'+p.la.toFixed(3)+','+p.lo.toFixed(3), cached=store.get(key);
  if(cached&&!force&&Date.now()-cached.t<1800000){ cw.data=cached.d; cw.aq=cached.a; cw.key=key; cw.t=cached.t; renderCuaca(); return; }
  if(cw.key!==key){ cw.data=null; cw.aq=null; } cw.key=key; cw.loading=true; cw.error=null; renderCuaca();
  const q='latitude='+p.la.toFixed(4)+'&longitude='+p.lo.toFixed(4)+'&timezone=auto';
  try{
    const [d,a]=await Promise.all([
      getJson('https://api.open-meteo.com/v1/forecast?'+q+'&forecast_days=16&forecast_hours=24'
        +'&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,is_day,wind_speed_10m,wind_direction_10m,wind_gusts_10m,pressure_msl,cloud_cover,precipitation,uv_index,visibility'
        +'&hourly=temperature_2m,precipitation_probability,precipitation,weather_code,relative_humidity_2m,wind_speed_10m,uv_index,is_day'
        +'&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,wind_speed_10m_max,uv_index_max,sunrise,sunset'),
      getJson('https://air-quality-api.open-meteo.com/v1/air-quality?'+q+'&current=us_aqi,pm2_5,pm10,ozone,nitrogen_dioxide,sulphur_dioxide,carbon_monoxide').catch(()=>null)
    ]);
    store.set(key,{t:Date.now(),d,a});
    if(cw.key!==key) return;
    cw.data=d; cw.aq=a; cw.t=Date.now();
  }catch(e){
    cw.error=navigator.onLine===false?'Tidak ada sambungan internet.':'Gagal mengambil data cuaca ('+(e.name==='AbortError'?'waktu habis':e.message)+').';
    if(cw.key!==key) return;
    if(cached){ cw.data=cached.d; cw.aq=cached.a; cw.t=cached.t; }
  }
  cw.loading=false; renderCuaca();
}
let wxCharts=[];
function renderCuaca(){
  const box=$('#cuaca'); if(!box) return;
  wxCharts.forEach(c=>c.destroy()); wxCharts=[];
  const p=wxPoint();
  let h='';
  if(!p){ box.innerHTML=h+'<div class="card empty"><p>Pilih titik mancing di menu Pengaturan.</p><div class="actions" style="justify-content:center"><button data-go="seting">Buka Pengaturan</button></div></div>'; return; }
  if(cw.error) h+='<div class="card alert" role="alert"><p class="sm">'+esc(cw.error)+'</p><button data-act="wx-retry">Coba lagi</button></div>';
  if(!cw.data){ box.innerHTML=h+(cw.loading?'<div class="card empty" role="status"><p>Mengambil data cuaca…</p></div>':''); return; }
  const d=cw.data, c=d.current, w=wmo(c.weather_code,c.is_day);
  h+='<div id="cuaca-bm">'+bmCardHtml()+'</div>';
  /* Sekarang */
  h+='<section class="card now"><p class="sm muted">'+esc(p.nama)+' · <span class="num">'+p.la.toFixed(3)+', '+p.lo.toFixed(3)+'</span></p>'
    +'<div class="now-main"><span class="now-ic" aria-hidden="true">'+w.i+'</span><div><p class="now-t num">'+n0(c.temperature_2m)+'°C</p><p class="b">'+esc(w.t)+'</p><p class="sm muted">Terasa '+n0(c.apparent_temperature)+'°C</p></div></div>'
    +'<dl class="kv">'
    +'<div><dt>Kelembapan</dt><dd class="num">'+n0(c.relative_humidity_2m)+'%</dd></div>'
    +'<div><dt>Angin</dt><dd class="num">'+n0(c.wind_speed_10m)+' km/j '+arah(c.wind_direction_10m)+'</dd></div>'
    +'<div><dt>Hembusan</dt><dd class="num">'+n0(c.wind_gusts_10m)+' km/j</dd></div>'
    +'<div><dt>Tekanan</dt><dd class="num">'+n1(c.pressure_msl)+' hPa</dd></div>'
    +'<div><dt>Awan</dt><dd class="num">'+n0(c.cloud_cover)+'%</dd></div>'
    +'<div><dt>UV</dt><dd class="num">'+n1(c.uv_index)+' <span class="xs muted">'+UVK(c.uv_index)+'</span></dd></div>'
    +'<div><dt>Jarak pandang</dt><dd class="num">'+(c.visibility==null?'–':n1(c.visibility/1000)+' km')+'</dd></div>'
    +'<div><dt>Hujan</dt><dd class="num">'+n1(c.precipitation)+' mm</dd></div>'
    +'</dl></section>';
  /* 24 jam */
  const H=d.hourly;
  h+='<section class="card"><h2>24 jam</h2><div class="hstrip" role="list">'+H.time.map((t,i)=>{const x=wmo(H.weather_code[i],H.is_day[i]);
      return '<div class="hcell" role="listitem"><span class="xs muted num">'+t.slice(11,16)+'</span><span class="hic" aria-hidden="true">'+x.i+'</span><span class="num b">'+n0(H.temperature_2m[i])+'°</span><span class="xs num rain">'+n0(H.precipitation_probability[i])+'%</span><span class="sr">'+esc(x.t)+'</span></div>';}).join('')+'</div>'
    +'<div class="ch" style="margin-top:10px"><h3>Suhu dan peluang hujan<span>°C · %</span></h3><div class="cv"><canvas id="wx-24" role="img" aria-label="Grafik suhu dan peluang hujan 24 jam"></canvas></div></div></section>';
  /* 16 hari */
  const D=d.daily;
  h+='<section class="card"><h2>'+D.time.length+' hari</h2><div class="tbl-wrap" style="max-height:none"><table class="wx-days"><thead><tr><th scope="col" class="c-dt">Tanggal</th><th scope="col">Cuaca</th><th scope="col">Suhu</th><th scope="col">Hujan</th><th scope="col">Angin maks</th><th scope="col">UV maks</th><th scope="col">Matahari</th></tr></thead><tbody>'
    +D.time.map((t,i)=>{const x=wmo(D.weather_code[i],1);return '<tr><th scope="row" class="c-dt"><span class="d">'+HARI[new Date(t+'T00:00:00Z').getUTCDay()]+'</span><span class="h">'+esc(tglPendek(t).slice(4))+'</span></th>'
      +'<td><span aria-hidden="true">'+x.i+'</span> '+esc(x.t)+'</td>'
      +'<td class="num">'+n0(D.temperature_2m_min[i])+'° / <b>'+n0(D.temperature_2m_max[i])+'°</b></td>'
      +'<td class="num">'+n0(D.precipitation_probability_max[i])+'%<br><span class="xs muted">'+n1(D.precipitation_sum[i])+' mm</span></td>'
      +'<td class="num">'+n0(D.wind_speed_10m_max[i])+' km/j</td>'
      +'<td class="num">'+n1(D.uv_index_max[i])+'<br><span class="xs muted">'+UVK(D.uv_index_max[i])+'</span></td>'
      +'<td class="num">'+D.sunrise[i].slice(11,16).replace(':','.')+' / '+D.sunset[i].slice(11,16).replace(':','.')+'</td></tr>';}).join('')+'</tbody></table></div></section>';
  /* Kualitas udara */
  if(cw.aq&&cw.aq.current){ const a=cw.aq.current, k=AQI(a.us_aqi);
    h+='<section class="card"><h2>Kualitas udara</h2><p style="margin:6px 0"><span class="num aqi">'+n0(a.us_aqi)+'</span> <span class="tag '+k[1]+'">'+k[0]+'</span> <span class="xs muted">AQI (US)</span></p><dl class="kv">'
      +[['PM2,5',a.pm2_5],['PM10',a.pm10],['Ozon (O₃)',a.ozone],['NO₂',a.nitrogen_dioxide],['SO₂',a.sulphur_dioxide],['CO',a.carbon_monoxide]].map(x=>'<div><dt>'+x[0]+'</dt><dd class="num">'+n1(x[1])+' µg/m³</dd></div>').join('')+'</dl></section>'; }
  h+='<div class="actions"><button data-act="wx-retry">Perbarui cuaca</button></div>';
  box.innerHTML=h;
  /* Grafik 24 jam */
  if(typeof Chart!=='undefined'){ const el=$('#wx-24'); if(el) wxCharts.push(new Chart(el,{data:{labels:H.time.map(t=>t.slice(11,13)),datasets:[
      {type:'line',label:'Suhu',data:H.temperature_2m,borderColor:'#EE4129',backgroundColor:'#EE412922',pointRadius:0,pointHitRadius:6,borderWidth:2,tension:.3,yAxisID:'y'},
      {type:'bar',label:'Peluang hujan',data:H.precipitation_probability,backgroundColor:'rgba(59,110,168,.45)',borderRadius:2,yAxisID:'y2'}]},
    options:{responsive:true,maintainAspectRatio:false,animation:false,interaction:{mode:'index',intersect:false},
      plugins:{legend:{display:true,position:'top',align:'end',labels:{boxWidth:10,boxHeight:10}},tooltip:{callbacks:{title:it=>H.time[it[0].dataIndex].slice(11,16)}}},
      scales:{x:{grid:{display:false},ticks:{maxRotation:0,autoSkip:true}},y:{grid:{color:'rgba(24,65,45,.10)'},ticks:{callback:v=>v+'°'}},y2:{position:'right',min:0,max:100,grid:{display:false},ticks:{callback:v=>v+'%'}}}}})); }
}
