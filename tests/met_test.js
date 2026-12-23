/* node tests/met_test.js : konversi MET Norway -> bentuk Open-Meteo */
const A=require('assert'), {metOM,matahari,zonaJam,metKode}=require('../src/met.js');
const now=Date.parse('2026-12-23T16:20:00Z'), S=[]; let t=Date.parse('2026-12-23T16:00:00Z');
const e=(t,n)=>({time:new Date(t).toISOString().replace('.000',''),data:{instant:{details:{air_temperature:27,air_pressure_at_sea_level:1008+n*0.1,wind_speed:5,wind_from_direction:n%2?10:350,cloud_area_fraction:80,relative_humidity:85,ultraviolet_index_clear_sky:0}}}});
for(let i=0;i<60;i++,t+=36e5){ const x=e(t,i); x.data.next_1_hours={summary:{symbol_code:i===3?'rainshowersandthunder_night':'lightrain'},details:{precipitation_amount:0.4}}; S.push(x); }
for(let i=0;i<30;i++,t+=6*36e5){ const x=e(t,60+i); if(i<29) x.data.next_6_hours={summary:{symbol_code:'heavyrainshowers_day'},details:{precipitation_amount:12}}; S.push(x); }
const {wx,cuaca}=metOM({properties:{timeseries:S}},-8.4314,112.6865,7,now), H=wx.hourly;
A.equal(H.time[0],'2026-12-23T00:00'); A.equal(H.time.length,168); A.equal(wx.daily.time.length,7); A.ok(cuaca.daily.time.length>7); H.time.forEach((s,i)=>A.equal(Date.parse(s+'Z')-Date.parse(H.time[0]+'Z'),i*36e5)); Object.values(H).forEach(a=>A.equal(a.length,H.time.length));
A.equal(H.temperature_2m[22],null); A.equal(H.temperature_2m[23],27); A.ok(Math.abs(H.wind_speed_10m[23]-9.72)<0.01); A.equal(H.precipitation[23+61],2); A.equal(H.weather_code[23+3],95); A.equal(H.weather_code[23+62],82);
const d=H.wind_direction_10m[23+62]; A.ok(d>=340||d<=20,'interpolasi arah lewat utara '+d); A.equal(H.wind_gusts_10m[30],null);
A.equal(cuaca.hourly.time[0],'2026-12-23T23:00'); A.equal(cuaca.hourly.time.length,24); A.equal(cuaca.current.wind_speed_10m,18); A.equal(cuaca.current.is_day,0); A.ok(cuaca.current.apparent_temperature>27); A.equal(cuaca.daily.time[0],'2026-12-23');
A.deepEqual(['Jawa Timur','Kalimantan Barat','Bali','Sulawesi Tengah','Maluku Utara','Papua'].map(p=>zonaJam({p})),[7,7,8,8,9,9]); A.equal(metKode('fair_night'),1); A.equal(metKode(null),null); A.throws(()=>metOM({},0,0,7,now));
/* bandingkan matahari dengan Open-Meteo di data uji */
const F=JSON.parse(require('fs').readFileSync(__dirname+'/fixtures/wx.json','utf8')); let mk=0; const o=(F.utc_offset_seconds||25200)*1000;
F.daily.time.forEach((x,i)=>{ const [a,b]=matahari(x,F.latitude,F.longitude); mk=Math.max(mk,Math.abs(a+o-Date.parse(F.daily.sunrise[i]+'Z')),Math.abs(b+o-Date.parse(F.daily.sunset[i]+'Z'))); }); console.log('selisih matahari maks',(mk/6e4).toFixed(1),'menit'); A.ok(mk<3*6e4);
S.forEach(x=>{ x.data.instant.details.apparent_air_temperature=31; x.data.instant.details.fog_area_fraction=40; }); const c2=metOM({properties:{timeseries:S}},-8.4314,112.6865,7,now).cuaca.current; A.equal(c2.apparent_temperature,31); A.equal(c2.fog,40); A.equal(cuaca.current.fog,null);
/* tanpa data gelombang tidak disebut aman; gelombang BMKG mengisi */
const L=require('../src/logic.js'), sp={la:-8.43,lo:112.69}, R=L.buildRows(wx,null,sp,now,true,{}), ada=R.filter(r=>r.wind!=null); A.ok(ada.length>100&&ada.every(r=>r.safe!=='aman')); A.ok(ada.some(r=>r.safeWhy.includes('data gelombang belum ada'))); A.ok(R.every(r=>r.ptSurf===0));
L.applyBmkg(R,{p:{fc:[{t:now,wave:0.8,wind:5}]},warnOk:true},252e5); const isi=R.filter(r=>r.waveBm&&r.code<80); A.ok(isi.length>0&&isi.every(r=>r.safe==='aman'&&!r.safeWhy.length));
console.log('LOLOS met');
