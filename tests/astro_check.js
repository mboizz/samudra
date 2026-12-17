const L=require('../src/logic.js');
const lat=-8.4314, lon=112.6865, from=Date.UTC(2026,11,12,17), to=from+3*864e5;
const ev=L.moonEvents(from,to,lat,lon);
console.log(JSON.stringify(ev.map(e=>[e.type,new Date(e.t).toISOString().slice(0,16)])));
for(const d of [Date.UTC(2024,0,11,11,57),Date.UTC(2024,0,25,17,54),Date.UTC(2026,11,13,0)]){const p=L.moonPhase(d);console.log(new Date(d).toISOString(),p.name,p.age.toFixed(2),p.illum.toFixed(3));}
