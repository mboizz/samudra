const {chromium}=require('playwright'); const path=require('path'); const fs=require('fs');
function cuaca(){const n=new Date(Date.now()+7*3600e3);n.setUTCMinutes(0,0,0);const H=[...Array(24)].map((_,i)=>new Date(n.getTime()+i*3600e3).toISOString().slice(0,16));
 const d0=Date.UTC(n.getUTCFullYear(),n.getUTCMonth(),n.getUTCDate());const D=[...Array(16)].map((_,i)=>new Date(d0+i*864e5).toISOString().slice(0,10));
 return {utc_offset_seconds:25200,current:{temperature_2m:26.6,apparent_temperature:31.7,relative_humidity_2m:77,weather_code:51,is_day:1,wind_speed_10m:4.6,wind_direction_10m:99,wind_gusts_10m:18.7,pressure_msl:1012.6,cloud_cover:83,precipitation:0.03,uv_index:5.5,visibility:8320},
 hourly:{time:H,temperature_2m:H.map((_,i)=>22+5*Math.sin(i/24*6.28)),precipitation_probability:H.map((_,i)=>(i*7)%100),precipitation:H.map(()=>0.2),weather_code:H.map((_,i)=>[1,51,80,3,95][i%5]),relative_humidity_2m:H.map(()=>80),wind_speed_10m:H.map(()=>3),uv_index:H.map(()=>2),is_day:H.map((_,i)=>i<10?1:0)},
 daily:{time:D,weather_code:D.map((_,i)=>[81,51,53,3][i%4]),temperature_2m_max:D.map(()=>28.4),temperature_2m_min:D.map(()=>21.9),precipitation_probability_max:D.map(()=>90),precipitation_sum:D.map(()=>8.7),wind_speed_10m_max:D.map(()=>6),uv_index_max:D.map(()=>9.1),sunrise:D.map(d=>d+'T05:06'),sunset:D.map(d=>d+'T17:41')}};}
const aq={current:{us_aqi:135,pm2_5:26.8,pm10:27.6,ozone:88,nitrogen_dioxide:8.1,sulphur_dioxide:8.2,carbon_monoxide:494}};
(async()=>{const b=await chromium.launch();
for(const [w,h] of [[390,844],[1280,900]]){
 const ctx=await b.newContext({viewport:{width:w,height:h},geolocation:{latitude:-7.949,longitude:112.63},permissions:['geolocation']}); await ctx.route(/wmts\.marine\.copernicus\.eu|\/api\/(cmems|bmkg|zona)|coastwatch\.noaa\.gov\/erddap\/griddap\/noaacw|jplMURSST/,r=>r.abort());
 const calls=[];
 await ctx.route(/open-meteo\.com/,r=>{const u=r.request().url();calls.push(u.split('?')[0]+' '+new URL(u).searchParams.get('latitude'));
   const body=u.includes('air-quality')?JSON.stringify(aq):u.startsWith('https://api.open-meteo.com')&&u.includes('forecast_days=16')?JSON.stringify(cuaca()):u.includes('past_days=92')?fs.readFileSync('tests/fixtures/sea108.json','utf8'):fs.readFileSync(u.includes('marine')?'tests/fixtures/mar.json':'tests/fixtures/wx.json','utf8');
   r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body});});
 await ctx.route(/fonts\.|weahunter/,r=>r.abort());
 const p=await ctx.newPage(); const errs=[]; p.on('console',m=>{if(m.type()==='error'&&!/ERR_FAILED/.test(m.text()))errs.push(m.text());}); p.on('pageerror',e=>errs.push(e.message));
 await p.goto('file://'+path.resolve('samudra.html')); await p.waitForSelector('#ps-chart');
 await p.click('#tab-cuaca'); await p.waitForSelector('.now-t');
 console.log(w,'cuaca now:',(await p.textContent('.now')).replace(/\s+/g,' ').slice(0,200));
 console.log(' jam',await p.$$eval('.hcell',c=>c.length),'| tabel hari dihapus?',(await p.$$('table.wx-days')).length===0,'| aqi',(await p.textContent('.aqi'))+' '+(await p.textContent('.aqi + .tag')));
 
 console.log(' sisa menu (harus 0 false):',await p.$$eval('.seg,[data-wx],details.wh,iframe',e=>e.length),(await p.textContent('#cuaca')).includes('Weahunter'));
 console.log(' panel ikan hidden?',await p.$eval('#data',e=>e.hidden));
 if(w===390){ await p.screenshot({path:'c_390.png',fullPage:true}); }
 
 await p.reload(); await p.waitForSelector('#ps-chart'); console.log(' setelah muat ulang, tab cuaca terpilih? (harus false):',await p.getAttribute('#tab-cuaca','aria-selected')); await p.click('#tab-cuaca'); await p.waitForSelector('.now-t');
 await p.click('#tab-ikan'); await p.waitForSelector('#data tr.day-row'); console.log(' kembali ke ikan OK');
 console.log(' calls',[...new Set(calls)].join(' ; '));
 console.log(' ERRORS',errs.length?errs:'none'); await ctx.close();}
await b.close();})();
