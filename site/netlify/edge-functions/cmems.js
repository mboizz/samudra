/* Samudra: perantara GetFeatureInfo Copernicus Marine WMTS (layanan publik, tanpa akun). Hanya lapisan yang dipakai aplikasi. */
const BASE='https://wmts.marine.copernicus.eu/teroWmts/?';
const ALLOW=['OCEANCOLOUR_GLO_BGC_L4_NRT_009_102/','SST_GLO_SST_L4_NRT_OBSERVATIONS_010_001/','GLOBAL_ANALYSISFORECAST_PHY_001_024/'];
const KEYS=['service','version','request','layer','tilematrixset','tilematrix','tilerow','tilecol','i','j','infoformat','elevation','time'];
const bad=m=>new Response(JSON.stringify({error:m}),{status:400,headers:{'content-type':'application/json'}});
export default async (req)=>{
  const u=new URL(req.url), q=new URLSearchParams();
  for(const k of KEYS){ const v=u.searchParams.get(k); if(v!=null) q.set(k,v); }
  if(q.get('request')!=='GetFeatureInfo') return bad('hanya GetFeatureInfo');
  const layer=q.get('layer')||''; if(!ALLOW.some(a=>layer.startsWith(a))) return bad('lapisan tidak diizinkan');
  for(const k of ['tilematrix','tilerow','tilecol','i','j']) if(!/^\d{1,6}$/.test(q.get(k)||'')) return bad('parameter tidak valid');
  try{
    const c=new AbortController(), t=setTimeout(()=>c.abort(),15000);
    const r=await fetch(BASE+q.toString(),{signal:c.signal,headers:{'user-agent':'Samudra/1.0'}}); clearTimeout(t);
    const body=await r.text();
    if(!r.ok) return new Response(body,{status:502,headers:{'content-type':'application/json','cache-control':'no-store'}});
    return new Response(body,{status:200,headers:{'content-type':'application/json','cache-control':'public, max-age=10800'}});
  }catch(_){ return new Response('{"error":"gagal"}',{status:502,headers:{'content-type':'application/json','cache-control':'no-store'}}); }
};
export const config={path:'/api/cmems'};
