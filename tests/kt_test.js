const fs=require('fs'); const {haversineKm}=require('../src/logic.js'); global.haversineKm=haversineKm;
const K=require('../src/kontur.js');
const g=K.ktParseAsc(fs.readFileSync('tests/fixtures/etopo_sb.asc','utf8'));
console.log('grid',g.ny,g.nx,'lat',g.lat[0].toFixed(4),g.lat[g.ny-1].toFixed(4),'lon',g.lon[0].toFixed(4),g.lon[g.nx-1].toFixed(4));
const s=K.ktStats(g); console.log('stats',s);
// cek titik yang sama dengan permintaan JSON lain (stride 4): (-8.497916,112.660416)=-158 ; (-8.48125,112.69375)=-29
console.log('sample', K.ktSample(g,-8.497916666666667,112.66041666666666), K.ktSample(g,-8.48125,112.69375));
const L=K.ktLevels(s.maxDepth); console.log('levels',L.join(','));
let t0=Date.now(), tot=0;
for(const d of L){ const ls=K.ktIsolines(g,-d); tot+=ls.length;
  // validasi: setiap titik garis harus bernilai ~ -d menurut sampel bilinear di sepanjang tepi sel
  let maxErr=0; ls.forEach(l=>l.forEach(p=>{ const v=K.ktSample(g,p[0],p[1]); if(v!=null) maxErr=Math.max(maxErr,Math.abs(v+d)); }));
  console.log(String(d).padStart(5),'m  garis',String(ls.length).padStart(3),' titik',ls.reduce((a,l)=>a+l.length,0),' panjang km',ls.reduce((a,l)=>a+K.ktLenKm(l),0).toFixed(1),' galat maks',maxErr.toFixed(3));
}
const coast=K.ktIsolines(g,0); console.log('garis pantai', coast.length, 'garis');
console.log('waktu ms',Date.now()-t0,'total garis',tot);
const pr=K.ktProfile(g,[-8.435,112.683],[-8.60,112.683]); console.log('profil km',pr.km.toFixed(1),'maks',pr.maxDepth,'lereng maks',pr.maxSlope.toFixed(1),'° di km',pr.slopeAt&&pr.slopeAt.toFixed(2),'cakupan',pr.covered);
t0=Date.now(); const r=K.ktRender(g,3); console.log('render',r.W,r.H,'ms',Date.now()-t0);
// gambar pratinjau PNG
const {PNG}=(()=>{try{return require('/opt/npm-tools/node_modules/pngjs')}catch(e){return {}}})();
fs.writeFileSync('/tmp/kt.raw',Buffer.from(r.data.buffer)); fs.writeFileSync('/tmp/kt.json',JSON.stringify({W:r.W,H:r.H}));
const lines={}; for(const d of L.concat([0])) lines[d]=K.ktIsolines(g,-d).map(l=>K.ktSmooth(l,2));
fs.writeFileSync('/tmp/kt_lines.json',JSON.stringify({g:{la0:g.lat[0],la1:g.lat[g.ny-1],lo0:g.lon[0],lo1:g.lon[g.nx-1]},lines}));
