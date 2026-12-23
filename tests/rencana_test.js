/* node tests/rencana_test.js : jam berangkat dan statistik tangkapan */
const A=require('assert'), {berangkat,tkStat}=require('../src/logic.js'), H=36e5, d0=Date.parse('2026-12-24T00:00:00Z');
const R=(f)=>Array.from({length:48},(_,i)=>Object.assign({t:d0+i*H,score:5,aktif:false,safe:'aman',safeWhy:[],wind:6,wave:0.8,rain:0,sunrise:d0+(i>23?24:0)*H+5.2*H,sunset:d0+(i>23?24:0)*H+17.8*H},f(i)));
let x=berangkat(R(i=>i>=6&&i<9?{score:9,aktif:true}:{}),'2026-12-24',d0,{jalan:1,lama:3}); A.equal((x.pilih[0].t-d0)/H,5); A.equal(x.pilih[0].aktif,3); A.equal(x.pilih[0].jamMancing,3); A.equal((x.pilih[0].pulang-d0)/H,10); A.ok(x.pilih.length===3&&x.pilih.every((a,i)=>x.pilih.every((b,j)=>i===j||Math.abs(a.t-b.t)>=2*H)));
/* jam Bahaya di perjalanan pulang membuang pilihan walau skornya tertinggi */
x=berangkat(R(i=>({score:i>=6&&i<9?9:5,safe:i===9?'bahaya':'aman'})),'2026-12-24',d0,{jalan:1,lama:3}); A.ok(x.bahaya>=4); A.ok(x.pilih.every(p=>p.t+0<=d0+9*H?p.pulang<=d0+9*H:p.t>=d0+10*H));
x=berangkat(R(()=>({safe:'bahaya'})),'2026-12-24',d0,{jalan:1,lama:3}); A.equal(x.pilih.length,0); A.equal(x.bahaya,24);
/* tanpa data angin tidak disarankan; jam lewat dibuang; aman didahulukan dari skor */
x=berangkat(R(()=>({wind:null})),'2026-12-24',d0,{jalan:1,lama:3}); A.equal(x.pilih.length,0); A.equal(x.kurang,24);
x=berangkat(R(()=>({})),'2026-12-24',d0+20.5*H,{jalan:0,lama:2}); A.ok(x.pilih.every(p=>p.t>=d0+21*H));
x=berangkat(R(i=>i<12?{score:9,safe:'waspada',safeWhy:['gelombang 1,8 m','gelombang 1,7 m']}:{}),'2026-12-24',d0,{jalan:1,lama:2}); A.equal(x.pilih[0].safe,'aman');
x=berangkat(R(()=>({safe:'waspada',safeWhy:['gelombang 1,8 m']})),'2026-12-24',d0,{jalan:1,lama:2}); A.deepEqual(x.pilih[0].why,['gelombang']); A.deepEqual(x.pilih[0].gelap,[]);
x=berangkat(R(i=>({safe:'waspada',score:i<12?9:5,safeWhy:i<12?['gelombang 1,8 m','BMKG: petir','BMKG: gelombang 1,7 m']:['gelombang 1,8 m']})),'2026-12-24',d0,{jalan:1,lama:2}); A.equal(x.pilih[0].petir,false); A.deepEqual(x.pilih[0].why,['gelombang']);
x=berangkat(R(()=>({})),'2026-12-30',d0,{jalan:1,lama:2}); A.equal(x.pilih.length,0);
const c=(ikan,umpan,jml,light)=>({ikan,umpan,jml,snap:{light,tide:'naik'}});
const S=tkStat([c('Tongkol','Jigging 40 g',3,'fajar'),c('tongkol','jigging 40g',2,'fajar'),c('Tenggiri','jigging  40 gr',1,'fajar'),c('Tenggiri','umpan hidup',4,'siang'),c('Kakap','',1,'malam')]);
A.equal(S.umpan.length,2); A.equal(S.umpan[0].ekor,6); A.equal(S.umpan[0].cahaya,'fajar'); A.equal(S.umpan[0].top.toLowerCase(),'tongkol'); A.equal(S.kosong,1); A.equal(S.ikan.length,3); A.equal(S.ikan[0].ekor,5); A.equal(tkStat([]),null);
tkStat([c('__proto__','constructor',1),c('toString','__proto__',1)]); console.log('LOLOS rencana');
