/* Geser tanggal data uji ke hari ini supaya uji tidak kedaluwarsa. Pakai: node -r ./tests/geser.js tests/e2e_all.js */
const fs=require('fs'), asli=fs.readFileSync, HARI=864e5;
const kini=Date.parse(new Date(Date.now()+7*36e5).toISOString().slice(0,10));
const DASAR=[[/fixtures\/(wx|mar)\.json$/,'2026-12-13'],[/fixtures\/bmkg-.*\.json$/,'2026-12-18']];
fs.readFileSync=function(f,...a){ const s=asli.call(fs,f,...a), d=DASAR.find(x=>x[0].test(String(f))); if(!d||typeof s!=='string') return s;
  const g=Math.round((kini-Date.parse(d[1]))/HARI); return s.replace(/\b(20\d\d-\d\d-\d\d)(?=[T "])/g,x=>new Date(Date.parse(x)+g*HARI).toISOString().slice(0,10)); };
/* Uji lama mengetuk menu langsung. Sekarang Catatan (#tab-ikan) dan Cuaca (#tab-cuaca) ada di Pengaturan, dan alat peta lanjutan ada di panel lipat:
   jalankan langkah yang sama dengan pengguna sebelum mengetuk. */
{ const Module=require('module'), muat=Module._load; let sudah=false;
  Module._load=function(n,...a){ const m=muat.call(this,n,...a); if(n==='playwright'&&!sudah){ sudah=true; const la=m.chromium.launch.bind(m.chromium);
    const bungkus=p=>{ const k=p.click.bind(p); p.click=async(s,o)=>{ if((s==='#tab-ikan'||s==='#tab-cuaca')&&!(await p.isVisible(s))) await k('#tab-seting'); await k(s,o); if(s==='#tab-peta') await p.evaluate(()=>{ for(const i of ['peta-alat','peta-umpan']){ const d=document.getElementById(i); if(d) d.open=true; } }); }; return p; };
    m.chromium.launch=async(...x)=>{ const b=await la(...x), nc=b.newContext.bind(b), np=b.newPage.bind(b); b.newPage=async(...y)=>bungkus(await np(...y)); b.newContext=async(...y)=>{ const c=await nc(...y), q=c.newPage.bind(c); c.newPage=async(...z)=>bungkus(await q(...z)); return c; }; return b; }; } return m; }; }
