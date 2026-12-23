/* Samudra: perantara prakiraan MET Norway (Locationforecast 2.0, CC BY 4.0), cadangan saat Open-Meteo menolak atau macet.
   Ketentuan MET: beri identitas di User-Agent, koordinat paling banyak 4 desimal, simpan jawaban sampai kedaluwarsa. */
const bad=m=>new Response(JSON.stringify({error:m}),{status:400,headers:{'content-type':'application/json'}});
export default async (req)=>{
  const u=new URL(req.url), lat=parseFloat(u.searchParams.get('lat')), lon=parseFloat(u.searchParams.get('lon'));
  if(!isFinite(lat)||!isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180) return bad('koordinat tidak valid');
  try{
    const c=new AbortController(), t=setTimeout(()=>c.abort(),12000);
    const r=await fetch('https://api.met.no/weatherapi/locationforecast/2.0/complete?lat='+lat.toFixed(3)+'&lon='+lon.toFixed(3),{signal:c.signal,headers:{'user-agent':'Samudra/1.0 https://github.com/mboizz/samudra','accept':'application/json'},cf:{cacheTtl:1800,cacheEverything:true}});
    const body=await r.text(); clearTimeout(t);
    if(!r.ok||body.trim()[0]!=='{') throw new Error('MET '+r.status);
    const sisa=Math.round((Date.parse(r.headers.get('expires')||'')-Date.now())/1000), umur=Math.max(1800,Math.min(7200,isFinite(sisa)?sisa:1800));
    return new Response(body,{status:200,headers:{'content-type':'application/json','cache-control':'public, max-age='+umur}});
  }catch(_){ return new Response('{"error":"gagal"}',{status:502,headers:{'content-type':'application/json','cache-control':'no-store'}}); }
};
export const config={path:'/api/cuaca'};
