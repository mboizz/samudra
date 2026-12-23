/* Uji pembungkus Cloudflare Pages dengan jawaban hulu tiruan: node tests/functions_test.mjs */
import assert from 'node:assert';
import {readFileSync,writeFileSync,mkdtempSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os'; import {join} from 'node:path';
const T=mkdtempSync(join(tmpdir(),'fn-')); mkdirSync(join(T,'src')); mkdirSync(join(T,'functions/api'),{recursive:true}); writeFileSync(join(T,'package.json'),'{"type":"module"}');
const KASUS={bmkg:['f=warn','{"regions":{}}','dataweb.bmkg.go.id'],cmems:['request=GetFeatureInfo&layer=GLOBAL_ANALYSISFORECAST_WAV_001_027/x&tilematrix=1&tilerow=1&tilecol=1&i=1&j=1','{}','wmts.marine.copernicus.eu'],kedalaman:['lat=-8.6&lon=112.7','{"results":[]}','api.opentopodata.org'],kontur:['s=-8.6&n=-8.4&w=112.6&e=112.8&st=2','z.z[1][1]','coastwatch.pfeg.noaa.gov'],zona:['v=sst&s=-9&n=-8&w=112&e=113&k=4','{"table":{}}','coastwatch.pfeg.noaa.gov']};
let hulu; for(const [n,[q,isi,host]] of Object.entries(KASUS)){
  for(const f of ['src/'+n+'.edge.js','functions/api/'+n+'.js']) writeFileSync(join(T,f),readFileSync(f));
  const {onRequestGet:h}=await import(join(T,'functions/api',n+'.js'));
  globalThis.fetch=async u=>{ hulu=new URL(u).host; return new Response(isi,{status:200}); };
  const r=await h({request:new Request('https://x.pages.dev/api/'+n+'?'+q)}); assert.equal(r.status,200,n); assert.equal(await r.text(),isi); assert.equal(hulu,host);
  globalThis.fetch=async()=>{ throw new Error('putus'); }; assert.equal((await h({request:new Request('https://x.pages.dev/api/'+n+'?'+q)})).status,502,n);
  assert.equal((await h({request:new Request('https://x.pages.dev/api/'+n)})).status,400,n); console.log('LOLOS',n);
}
