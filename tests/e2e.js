const {chromium}=require('playwright'); const path=require('path');
const off=7*3600e3;
function times(){const n=new Date(Date.now()+off);const s=Date.UTC(n.getUTCFullYear(),n.getUTCMonth(),n.getUTCDate())-864e5;const t=[];for(let i=0;i<8*24;i++)t.push(new Date(s+i*3600e3).toISOString().slice(0,16));return t;}
function wx(){const t=times();const days=[...new Set(t.map(x=>x.slice(0,10)))];
 return {utc_offset_seconds:25200,timezone:'Asia/Jakarta',hourly:{time:t,temperature_2m:t.map(()=>27),pressure_msl:t.map((_,i)=>+(1010+1.4*Math.cos((i%12)/12*2*Math.PI)).toFixed(1)),wind_speed_10m:t.map((_,i)=>3+3*Math.sin(i/24*2*Math.PI)),wind_direction_10m:t.map(()=>150),wind_gusts_10m:t.map(()=>12),cloud_cover:t.map(()=>60),precipitation:t.map((_,i)=>i%24===15?2.5:0),precipitation_probability:t.map(()=>25),weather_code:t.map((_,i)=>i%24===15?81:2)},
 daily:{time:days,sunrise:days.map(d=>d+'T05:04'),sunset:days.map(d=>d+'T17:41')}};}
function mar(){const t=times();return {utc_offset_seconds:25200,hourly:{time:t,wave_height:t.map(()=>1.1),wave_period:t.map(()=>12),sea_level_height_msl:t.map((_,i)=>+(0.45+0.7*Math.cos((i-3)/12.42*2*Math.PI)+0.2*Math.cos(i/24.84*2*Math.PI)).toFixed(2)),sea_surface_temperature:t.map(()=>29.8),ocean_current_velocity:t.map(()=>0.6)}};}
(async()=>{
 const b=await chromium.launch(); 
 for(const [w,h] of [[390,844],[1280,900]]){
 const ctx=await b.newContext({viewport:{width:w,height:h},geolocation:{latitude:-7.9666,longitude:112.6326,accuracy:20},permissions:['geolocation'],acceptDownloads:true}); await ctx.route(/wmts\.marine\.copernicus\.eu|\/api\/(cmems|bmkg|zona)|coastwatch\.noaa\.gov\/erddap\/griddap\/noaacw|jplMURSST/,r=>r.abort());
 const urls=[];
 await ctx.route(/open-meteo\.com/,r=>{const u=r.request().url();urls.push(u.split('?')[0]+' lat='+new URL(u).searchParams.get('latitude'));r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(u.includes('marine')?mar():wx())});});
 await ctx.route(/fonts\./,r=>r.abort());
 const p=await ctx.newPage(); const errs=[];
 p.on('console',m=>{if(m.type()==='error'&&!/ERR_FAILED/.test(m.text()))errs.push(m.text());}); p.on('pageerror',e=>errs.push(e.message));
 await p.goto('file://'+path.resolve('samudra.html')); await p.waitForSelector('table tbody tr',{timeout:15000});
 console.log('VIEW',w,'| spot:',await p.textContent('.spot-name'),'|',(await p.textContent('#loc-body')).replace(/\s+/g,' ').slice(0,260));
 console.log(' calls',JSON.stringify(urls));
 const rows=await p.$$eval('tbody tr',rs=>rs.map(r=>[...r.querySelectorAll('th,td')].map(c=>c.innerText.replace(/\s+/g,' ').trim())));
 console.log(' rows today',rows.length); rows.slice(0,6).forEach(r=>console.log('  ',r.slice(0,8).join(' | ')));
 console.log(' windows',(await p.textContent('.card ul.win').catch(()=>'-')).replace(/\s+/g,' '));
 const chips=await p.$$eval('.chips button',bs=>bs.map(b=>b.textContent)); console.log(' chips',chips.join(','));
 await p.click('.chips button:nth-child(2)'); await p.check('#only-act'); const ra=await p.$$eval('tbody tr',rs=>rs.length); console.log(' day2 aktif rows',ra, await p.$eval('tbody tr',r=>r.innerText.replace(/\s+/g,' ').slice(0,90)));
 await p.screenshot({path:'shot_'+w+'.png',fullPage:false});
 const [dl]=await Promise.all([p.waitForEvent('download'),p.click('[data-act="csv"]')]); console.log(' csv',dl.suggestedFilename());
 await p.selectOption('#spot-sel',{label:'Pantai Prigi (PPN Prigi)'}); await p.waitForTimeout(800); console.log(' manual ->',await p.textContent('.spot-name'),'|',(await p.textContent('#loc-body')).includes('Dipilih manual'));
 await p.reload(); await p.waitForSelector('table tbody tr'); console.log(' after reload spot',await p.textContent('.spot-name'));
 await p.click('#btn-gps'); await p.waitForTimeout(1000); console.log(' after GPS button',await p.textContent('.spot-name'));
 console.log(' ERRORS',errs.length?errs:'none'); await ctx.close();}
 // GPS ditolak
 const ctx=await b.newContext({viewport:{width:390,height:844}}); await ctx.route(/fonts\./,r=>r.abort());
 const p=await ctx.newPage(); await p.goto('file://'+path.resolve('samudra.html')); await p.waitForTimeout(1500);
 console.log('DENIED',(await p.textContent('#loc-body')).slice(0,160),'|',(await p.textContent('#data')).slice(0,80));
 await b.close();
})().catch(e=>{console.error('FAIL',e);process.exit(1);});
