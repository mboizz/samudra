const fs=require('fs'); const vm=require('vm');
const ctx={module:{exports:{}},console}; vm.createContext(ctx);
vm.runInContext(fs.readFileSync('src/logic.js','utf8').replace(/if\(typeof module[^\n]*\n?$/,'')+'\n'+fs.readFileSync('src/tides.js','utf8').replace(/if\(typeof module[^\n]*\n?$/,'')+'\nthis.T={tideFit,tidePredict,tideSeries,tideTurns};',ctx);
const T=ctx.T; const d=JSON.parse(fs.readFileSync('tests/fixtures/sea108.json'));
const off=d.utc_offset_seconds*1000, times=d.hourly.time.map(s=>Date.parse(s+':00Z')-off), v=d.hourly.sea_level_height_msl;
const cut=Date.parse('2026-12-13T00:00:00Z')-off;
// 1) hindcast: fit hanya data sebelum 13 Des, uji terhadap prakiraan model 13-28 Des
const iT=times.map((t,i)=>i).filter(i=>times[i]<cut);
const fitPast=T.tideFit(iT.map(i=>times[i]),iT.map(i=>v[i]));
let se=0,n=0,mx=0; times.forEach((t,i)=>{ if(t>=cut&&v[i]!=null){ const e=T.tidePredict(fitPast,t)-v[i]; se+=e*e; n++; mx=Math.max(mx,Math.abs(e)); } });
console.log('Fit masa lalu: rms residual',fitPast.rms.toFixed(3),'m, n',fitPast.n,'| uji 16 hari ke depan: RMSE',Math.sqrt(se/n).toFixed(3),'m, maks',mx.toFixed(2),'m');
console.log('Amplitudo (m):',Object.entries(fitPast.amp).map(([k,a])=>k+' '+a.toFixed(3)).join(', '));
// 2) fit penuh (dipakai aplikasi)
const fit=T.tideFit(times,v); console.log('Fit penuh rms',fit.rms.toFixed(3));
const s=T.tideSeries(fit,cut,cut+31*864e5,10); const turns=T.tideTurns(s.t,s.h).map(x=>({type:x.type,t:new Date(x.t+off).toISOString().slice(0,16),h:x.h}));
fs.writeFileSync('tests/fixtures/turns_app.json',JSON.stringify(turns));
// ekstrem dari model Open-Meteo per jam (parabola) untuk 13-28 Des
const mt=[],mh=[]; times.forEach((t,i)=>{ if(t>=cut-3600e3&&v[i]!=null){mt.push(t);mh.push(v[i]);} });
const mturns=T.tideTurns(mt,mh).map(x=>({type:x.type,t:new Date(x.t+off).toISOString().slice(0,16),h:x.h}));
fs.writeFileSync('tests/fixtures/turns_model.json',JSON.stringify(mturns));
console.log('Contoh 13 Des harmonik:',turns.filter(x=>x.t.startsWith('2026-12-13')).map(x=>x.type+' '+x.t.slice(11)+' '+x.h.toFixed(2)).join(' | '));
console.log('Contoh 13 Des model   :',mturns.filter(x=>x.t.startsWith('2026-12-13')).map(x=>x.type+' '+x.t.slice(11)+' '+x.h.toFixed(2)).join(' | '));
console.log('Contoh 31 Des harmonik:',turns.filter(x=>x.t.startsWith('2026-12-31')).map(x=>x.type+' '+x.t.slice(11)+' '+x.h.toFixed(2)).join(' | '));
console.log('jumlah ekstrem 31 hari',turns.length);
// 3) koreksi muka air rata-rata: offset = rata-rata residual 72 jam terakhir data
const last=iT.slice(-72); const offMean=last.reduce((a,i)=>a+(v[i]-T.tidePredict(fitPast,times[i])),0)/last.length;
let se2=0,n2=0,mx2=0; times.forEach((t,i)=>{ if(t>=cut&&v[i]!=null){ const e=T.tidePredict(fitPast,t)+offMean-v[i]; se2+=e*e; n2++; mx2=Math.max(mx2,Math.abs(e)); } });
console.log('Dengan koreksi offset',offMean.toFixed(3),'m: RMSE',Math.sqrt(se2/n2).toFixed(3),'maks',mx2.toFixed(2));
// residual per hari ke depan
const byd={}; times.forEach((t,i)=>{ if(t>=cut&&v[i]!=null){ const k=new Date(t+off).toISOString().slice(0,10); (byd[k]=byd[k]||[]).push(T.tidePredict(fitPast,t)+offMean-v[i]); } });
console.log('RMSE per hari:',Object.entries(byd).map(([k,a])=>k.slice(8)+':'+Math.sqrt(a.reduce((s,e)=>s+e*e,0)/a.length).toFixed(2)).join(' '));
