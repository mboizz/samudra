/* Samudra: perantara Copernicus Marine WMTS (layanan publik, tanpa akun). Nilai titik (GetFeatureInfo) dan ubin (GetTile, untuk disimpan offline). Hanya lapisan yang dipakai aplikasi. */
const BASE='https://wmts.marine.copernicus.eu/teroWmts/?';
const ALLOW=['OCEANCOLOUR_GLO_BGC_L4_NRT_009_102/','SST_GLO_SST_L4_NRT_OBSERVATIONS_010_001/','GLOBAL_ANALYSISFORECAST_PHY_001_024/','GLOBAL_ANALYSISFORECAST_WAV_001_027/'];
const KEYS=['service','version','request','layer','style','tilematrixset','tilematrix','tilerow','tilecol','i','j','infoformat','format','elevation','time'];
const bad=m=>new Response(JSON.stringify({error:m}),{status:400,headers:{'content-type':'application/json'}});
export default async (req)=>{
  const u=new URL(req.url), q=new URLSearchParams();
  for(const k of KEYS){ const v=u.searchParams.get(k); if(v!=null) q.set(k,v); }
  const rq=q.get('request'); if(rq!=='GetFeatureInfo'&&rq!=='GetTile') return bad('permintaan tidak diizinkan');
  const layer=q.get('layer')||''; if(!ALLOW.some(a=>layer.startsWith(a))) return bad('lapisan tidak diizinkan');
  const need=rq==='GetTile'?['tilematrix','tilerow','tilecol']:['tilematrix','tilerow','tilecol','i','j'];
  for(const k of need) if(!/^\d{1,6}$/.test(q.get(k)||'')) return bad('parameter tidak valid');
  if(rq==='GetTile'&&q.get('format')!=='image/png') return bad('format tidak valid');
  try{
    const c=new AbortController(), t=setTimeout(()=>c.abort(),15000);
    const r=await fetch(BASE+q.toString(),{signal:c.signal,headers:{'user-agent':'Samudra/1.0'}}); clearTimeout(t);
    const ct=rq==='GetTile'?'image/png':'application/json';
    if(!r.ok) return new Response(await r.text(),{status:502,headers:{'content-type':'text/plain','cache-control':'no-store'}});
    return new Response(await r.arrayBuffer(),{status:200,headers:{'content-type':ct,'cache-control':'public, max-age=10800'}});
  }catch(_){ return new Response('{"error":"gagal"}',{status:502,headers:{'content-type':'application/json','cache-control':'no-store'}}); }
};
export const config={path:'/api/cmems'};
