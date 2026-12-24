/* node tests/waktu_test.js : matahari, jam arus kuat, waktu yang layak dicoba, musim */
const A=require('assert'), fs=require('fs'), L=require('../src/logic.js'), S=require('../src/spots.json'), off=7*36e5;
const wx=JSON.parse(fs.readFileSync('tests/fixtures/wx.json')); let mx=0;
wx.daily.time.forEach((d,i)=>{ const s=L.sunTimes(d,wx.latitude,wx.longitude,off); mx=Math.max(mx,Math.abs(s.rise+off-L.parseLocal(wx.daily.sunrise[i])),Math.abs(s.set+off-L.parseLocal(wx.daily.sunset[i]))); });
console.log('selisih matahari maks (menit)',(mx/6e4).toFixed(1)); A.ok(mx<=3*6e4);
const H=36e5, sun={rise:5*H,set:18*H};
A.deepEqual(L.waktuLayak(sun,null,0).map(x=>x.arus),[null,null]); A.deepEqual(L.waktuLayak(null),[]);
let w=L.waktuLayak(sun,()=>0.1,0.25); A.deepEqual(w.map(x=>[x.a/6e4,x.b/6e4,x.arus]),[[255,360,0],[1020,1110,0]]);
w=L.waktuLayak(sun,t=>t>=5*H?0.4:0.1,0.25); A.deepEqual([w[0].a,w[0].b,w[0].arus],[5*H,6*H,1]);
w=L.waktuLayak(sun,()=>-0.4,0.25); A.equal(w[0].arus,-1);
/* arus kuat kurang dari 30 menit tidak mempersempit jendela; pergantian arah memisahkan rentang */
w=L.waktuLayak(sun,t=>t>=5*H&&t<=5*H+20*6e4?0.4:0,0.25); A.equal(w[0].arus,0);
A.equal(L.rentangKuat(t=>t<H?0.4:-0.4,0.25,0,2*H,5*6e4).length,2); A.equal(L.rentangKuat(()=>null,0.25,0,2*H,5*6e4).length,0);
const sp=n=>S.find(x=>x.n.includes(n)); A.equal(L.musimTuna(sp('Sendang Biru'),'2026-12-24'),'rendah'); A.equal(L.musimTuna(sp('Cilacap'),'2026-05-01'),'tinggi'); A.equal(L.musimTuna(sp('Palabuhanratu'),'2026-10-31'),'tinggi');
['Muncar','Kenjeran','Situbondo','Semarang','Muara Angke','Labuan','Pengambengan'].forEach(n=>A.equal(L.musimTuna(sp(n),'2026-12-24'),null,n));
/* skor harian */
{ const sn={rise:5*H,set:18*H}; let k=L.skorIkan(sn,()=>0.5,0.5,0,0.5); A.deepEqual([k.nilai,k.bintang],[100,3]); k=L.skorIkan(sn,()=>0,0.5,0,7); A.deepEqual([k.nilai,k.bintang],[0,1]);
  k=L.skorIkan(sn,()=>-0.25,0.5,0,7); A.equal(k.nilai,60); A.equal(k.bintang,2); A.equal(L.skorIkan(sn,null,0.5,0,1),null); A.equal(L.skorIkan(sn,()=>1,0,0,1),null); A.equal(L.skorIkan(null,()=>1,1,0,1),null); }
console.log('LOLOS waktu');
