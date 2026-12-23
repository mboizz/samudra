/* Geser tanggal data uji ke hari ini supaya uji tidak kedaluwarsa. Pakai: node -r ./tests/geser.js tests/e2e_all.js */
const fs=require('fs'), asli=fs.readFileSync, HARI=864e5;
const kini=Date.parse(new Date(Date.now()+7*36e5).toISOString().slice(0,10));
const DASAR=[[/fixtures\/(wx|mar)\.json$/,'2026-12-13'],[/fixtures\/bmkg-.*\.json$/,'2026-12-18']];
fs.readFileSync=function(f,...a){ const s=asli.call(fs,f,...a), d=DASAR.find(x=>x[0].test(String(f))); if(!d||typeof s!=='string') return s;
  const g=Math.round((kini-Date.parse(d[1]))/HARI); return s.replace(/\b(20\d\d-\d\d-\d\d)(?=[T "])/g,x=>new Date(Date.parse(x)+g*HARI).toISOString().slice(0,10)); };
