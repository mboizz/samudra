/* Uji pembungkus Cloudflare Pages dengan jawaban hulu tiruan: node tests/functions_test.mjs */
import assert from 'node:assert';
import {readFileSync,writeFileSync,mkdtempSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os'; import {join} from 'node:path';
const T=mkdtempSync(join(tmpdir(),'fn-')); mkdirSync(join(T,'src')); mkdirSync(join(T,'functions/api'),{recursive:true}); writeFileSync(join(T,'package.json'),'{"type":"module"}');
const KASUS={cuaca:['lat=-8.43&lon=112.69','{"properties":{}}','api.met.no'],bmkg:['f=warn','{"regions":{}}','dataweb.bmkg.go.id'],cmems:['request=GetFeatureInfo&layer=GLOBAL_ANALYSISFORECAST_WAV_001_027/x&tilematrix=1&tilerow=1&tilecol=1&i=1&j=1','{}','wmts.marine.copernicus.eu'],kedalaman:['lat=-8.6&lon=112.7','{"results":[]}','api.opentopodata.org'],kontur:['s=-8.6&n=-8.4&w=112.6&e=112.8&st=2','z.z[1][1]','coastwatch.pfeg.noaa.gov'],zona:['v=sst&s=-9&n=-8&w=112&e=113&k=4','{"table":{}}','coastwatch.pfeg.noaa.gov']};
let hulu; for(const [n,[q,isi,host]] of Object.entries(KASUS)){
  for(const f of ['src/'+n+'.edge.js','functions/api/'+n+'.js']) writeFileSync(join(T,f),readFileSync(f));
  const {onRequestGet:h}=await import(join(T,'functions/api',n+'.js'));
  globalThis.fetch=async u=>{ hulu=new URL(u).host; return new Response(isi,{status:200}); };
  const r=await h({request:new Request('https://x.pages.dev/api/'+n+'?'+q)}); assert.equal(r.status,200,n); const isiJ=await r.text(); assert.ok(n==='zona'?isiJ==='{"sumber":"MUR","table":{}}':isiJ===isi,n+isiJ); assert.equal(hulu,host);
  globalThis.fetch=async()=>{ throw new Error('putus'); }; assert.equal((await h({request:new Request('https://x.pages.dev/api/'+n+'?'+q)})).status,502,n);
  assert.equal((await h({request:new Request('https://x.pages.dev/api/'+n)})).status,400,n); console.log('LOLOS',n);
}

/* Sumber utama macet: sumber cadangan harus dipakai, arah utara-selatan benar */
{ const {onRequestGet:h}=await import(join(T,'functions/api/kontur.js')); const macet=o=>new Promise((_,no)=>o.signal.addEventListener('abort',()=>no(new Error('batal'))));
  let ukuran; globalThis.fetch=async(u,o)=>{ if(!String(u).includes('gis.ngdc')) return macet(o); const q=new URL(u).searchParams, [nx,ny]=q.get('size').split(',').map(Number); ukuran=[nx,ny,q.get('bbox')]; const a=new Float32Array(nx*ny+1); for(let i=0;i<ny;i++) for(let j=0;j<nx;j++) a[i*nx+j]=-(1000-i*100+j); return new Response(a.buffer,{headers:{'content-type':'application/octet-stream'}}); };
  const t=Date.now(), r=await h({request:new Request('https://x/api/kontur?s=-10.3&n=-10.1&w=123.4&e=123.6&st=8')}), x=await r.text(); assert.equal(r.status,200);
  const {createRequire}=await import('node:module'); writeFileSync(join(T,'k.cjs'),readFileSync('src/kontur.js','utf8')+'\nmodule.exports={ktParseAsc};'); const g=createRequire(import.meta.url)(join(T,'k.cjs')).ktParseAsc(x);
  assert.deepEqual(ukuran.slice(0,2),[7,7]); assert.ok(g.lat[0]<g.lat[6]&&Math.abs(g.lat[0]+10.3)<1e-5&&Math.abs(g.lon[6]-123.6)<1e-5); assert.equal(g.z[0],-400); assert.equal(g.z[6*7],-1000); assert.ok(Date.now()-t<4000); console.log('LOLOS kontur cadangan NCEI',Date.now()-t,'ms');
  const {onRequestGet:z}=await import(join(T,'functions/api/zona.js')); globalThis.fetch=async(u,o)=>String(u).includes('pacioos')?new Response('{"table":{}}'):macet(o);
  assert.match(await (await z({request:new Request('https://x/api/zona?v=sst&s=-9&n=-8&w=112&e=113&k=5')})).text(),/CRW/); console.log('LOLOS zona cadangan CRW');
  globalThis.fetch=async()=>{ throw 0; }; assert.equal((await z({request:new Request('https://x/api/zona?v=sst&s=-9&n=-8&w=112&e=113&k=5')})).status,502); console.log('LOLOS semua gagal -> 502'); }
