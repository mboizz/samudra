/* Skor dari prediksi pasut dibanding skor dari data tinggi air asli, pada hari yang tidak dipakai menghitung. node tests/skor_test.js */
const fs=require('fs'),vm=require('vm'),c={module:{exports:{}},console};vm.createContext(c);const s=f=>fs.readFileSync(f,'utf8').replace(/if\(typeof module[^\n]*\n?$/,'');
vm.runInContext(s('src/logic.js')+s('src/tides.js')+';this.T={tideFit,tidePredict,skorIkan,sunTimes,moonPhase}',c);const T=c.T,d=JSON.parse(fs.readFileSync('tests/fixtures/sea108.json')),oo=d.utc_offset_seconds*1000,t=d.hourly.time.map(x=>Date.parse(x+':00Z')-oo),v=d.hourly.sea_level_height_msl,lag=35*6e4;
let sama=0,n=0,mx=0,sum=0;
for(const [a,b] of [[0,78],[30,108]]){const I=t.map((x,i)=>i).filter(i=>i>=a*24&&i<b*24&&v[i]!=null),f=T.tideFit(I.map(i=>t[i]),I.map(i=>v[i]));
 const it=x=>{const k=(x-t[0])/36e5,i=Math.floor(k);if(v[i-1]==null||v[i]==null||v[i+1]==null||v[i+2]==null)return NaN;const u=k-i,p=[v[i-1],v[i],v[i+1],v[i+2]];return p[1]+.5*u*(p[2]-p[0]+u*(2*p[0]-5*p[1]+4*p[2]-p[3]+u*(3*(p[1]-p[2])+p[3]-p[0])))};
 const L=h=>x=>h(x-lag+18e5)-h(x-lag-18e5),rp=L(x=>T.tidePredict(f,x)),ro=L(it);let m=0;for(let x=t[a*24];x<t[a*24]+30*864e5;x+=12e5)m=Math.max(m,Math.abs(rp(x)));
 for(let k=1;k<106;k++){if(k>=a&&k<b)continue;const t0=t[k*24],day=new Date(t0+oo).toISOString().slice(0,10),q=T.sunTimes(day,-8.4314,112.6865,oo),tn=T.moonPhase(t0+432e5).toNewFull,P=T.skorIkan(q,rp,m,t0,tn),O=T.skorIkan(q,ro,m,t0,tn);if(isNaN(O.nilai))continue;n++;sama+=P.bintang===O.bintang;mx=Math.max(mx,Math.abs(P.nilai-O.nilai));sum+=Math.abs(P.nilai-O.nilai)}}
console.log('skor prediksi vs data asli, hari yang tidak dipakai:',n,'hari, bintang sama',sama,'| selisih rata',(sum/n).toFixed(1),'maks',mx);
if(sama/n<0.85||mx>10) process.exit(1);
