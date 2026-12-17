/* ===== Pasang surut 30 hari: analisis harmonik dari deret tinggi muka air (Open-Meteo, 92 hari lalu + 16 hari ke depan). ===== */
/* Argumen astronomi (Doodson) dalam derajat untuk waktu UTC ms. */
function doodsonArgs(ms){
  const T=(ms/DAY+2440587.5-2451545.0)/36525; const hUT=((ms%DAY)+DAY)%DAY/3600000;
  const s=218.3164477+481267.88123421*T, h=280.46645+36000.7697489*T, p=83.3532465+4069.0137287*T, N=125.04452-1934.136261*T, p1=282.94+1.7192*T;
  const tau=15*hUT+180+h-s;
  return [tau,s,h,p,-N,p1];
}
/* Konstituen: [nama, angka Doodson (tau,s,h,p,N',p1), fase tambahan] */
const TC=[
  ['M2',[2,0,0,0,0,0],0],['S2',[2,2,-2,0,0,0],0],['N2',[2,-1,0,1,0,0],0],['K2',[2,2,0,0,0,0],0],
  ['K1',[1,1,0,0,0,0],90],['O1',[1,-1,0,0,0,0],-90],['P1',[1,1,-2,0,0,0],-90],['Q1',[1,-2,0,1,0,0],-90],
  ['L2',[2,1,0,-1,0,0],180],['MU2',[2,-2,2,0,0,0],0],['M4',[4,0,0,0,0,0],0],['MS4',[4,2,-2,0,0,0],0],['MN4',[4,-1,0,1,0,0],0],['MSF',[0,2,-2,0,0,0],0]
];
const TCI={}; TC.forEach((c,i)=>TCI[c[0]]=i);
/* Pasangan yang tak terpisahkan dalam ~108 hari dipakai rasio setimbang: P1 = 0,331·K1, K2 = 0,272·S2 (beda fase sama). */
const GROUPS=[['M2'],['S2',['K2',0.272]],['N2'],['K1',['P1',0.331]],['O1'],['Q1'],['L2'],['MU2'],['M4'],['MS4'],['MN4'],['MSF']];
function tideV(ms,name){ const a=doodsonArgs(ms), c=TC[TCI[name]]; let v=c[2]; for(let k=0;k<6;k++) v+=c[1][k]*a[k]; return v*RAD; }
function basisRow(ms){
  const row=[1];
  for(const g of GROUPS){ let cs=Math.cos(tideV(ms,g[0])), sn=Math.sin(tideV(ms,g[0]));
    if(g[1]){ const v=tideV(ms,g[1][0]); cs+=g[1][1]*Math.cos(v); sn+=g[1][1]*Math.sin(v); }
    row.push(cs,sn); }
  return row;
}
function solve(A,b){ const n=b.length; for(let i=0;i<n;i++){ let m=i; for(let r=i+1;r<n;r++) if(Math.abs(A[r][i])>Math.abs(A[m][i])) m=r; [A[i],A[m]]=[A[m],A[i]]; [b[i],b[m]]=[b[m],b[i]];
    for(let r=i+1;r<n;r++){ const f=A[r][i]/A[i][i]; for(let c=i;c<n;c++) A[r][c]-=f*A[i][c]; b[r]-=f*b[i]; } }
  const x=Array(n).fill(0); for(let i=n-1;i>=0;i--){ let s=b[i]; for(let c=i+1;c<n;c++) s-=A[i][c]*x[c]; x[i]=s/A[i][i]; } return x; }
/* Fit kuadrat terkecil. times: ms UTC; vals: meter. */
function tideFit(times,vals){
  const n=1+GROUPS.length*2, AtA=[...Array(n)].map(()=>Array(n).fill(0)), Atb=Array(n).fill(0); let cnt=0;
  for(let i=0;i<times.length;i++){ const y=vals[i]; if(y==null||!isFinite(y)) continue; const r=basisRow(times[i]); cnt++;
    for(let a=0;a<n;a++){ Atb[a]+=r[a]*y; for(let b=a;b<n;b++) AtA[a][b]+=r[a]*r[b]; } }
  for(let a=0;a<n;a++) for(let b=0;b<a;b++) AtA[a][b]=AtA[b][a];
  for(let a=0;a<n;a++) AtA[a][a]+=1e-9;
  const x=solve(AtA,Atb); let ss=0;
  for(let i=0;i<times.length;i++){ const y=vals[i]; if(y==null||!isFinite(y)) continue; const r=basisRow(times[i]); let p=0; for(let a=0;a<n;a++) p+=r[a]*x[a]; ss+=(p-y)**2; }
  const amp={}; GROUPS.forEach((g,k)=>amp[g[0]]=Math.hypot(x[1+2*k],x[2+2*k]));
  return {x,rms:Math.sqrt(ss/Math.max(1,cnt)),n:cnt,amp};
}
function tidePredict(fit,ms){ const r=basisRow(ms); let p=0; for(let a=0;a<r.length;a++) p+=r[a]*fit.x[a]; return p; }
/* Puncak dan lembah dari prediksi tiap 10 menit, disempurnakan parabola. */
function tideSeries(fit,fromMs,toMs,stepMin){
  const st=(stepMin||10)*60000, t=[], h=[]; for(let m=fromMs;m<=toMs;m+=st){ t.push(m); h.push(tidePredict(fit,m)); } return {t,h};
}
function tideTurns(t,h){
  const out=[]; for(let i=1;i<h.length-1;i++){ const a=h[i-1],b=h[i],c=h[i+1]; const hi=b>a&&b>=c, lo=b<a&&b<=c; if(!hi&&!lo) continue;
    const den=a-2*b+c, off=den===0?0:Math.max(-1,Math.min(1,0.5*(a-c)/den)), dt=t[i+1]-t[i];
    out.push({type:hi?'pasang':'surut',t:t[i]+off*dt,h:b-0.25*(a-c)*off}); }
  return out;
}
if(typeof module!=='undefined') module.exports={tideFit,tidePredict,tideSeries,tideTurns,doodsonArgs};
