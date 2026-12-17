/* Samudra: kedalaman/elevasi GEBCO di satu titik (diteruskan ke Open Topo Data, disimpan 30 hari). */
export default async (req)=>{
  const u=new URL(req.url), lat=parseFloat(u.searchParams.get('lat')), lon=parseFloat(u.searchParams.get('lon'));
  if(!isFinite(lat)||!isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180) return new Response(JSON.stringify({error:'koordinat tidak valid'}),{status:400,headers:{'content-type':'application/json'}});
  const q=lat.toFixed(4)+','+lon.toFixed(4);
  try{
    const c=new AbortController(), t=setTimeout(()=>c.abort(),10000);
    const r=await fetch('https://api.opentopodata.org/v1/gebco2020?locations='+q,{signal:c.signal,headers:{'user-agent':'Samudra/1.0 (pemakaian pribadi)'}}); clearTimeout(t);
    const body=await r.text();
    return new Response(body,{status:r.ok?200:502,headers:{'content-type':'application/json; charset=utf-8','cache-control':r.ok?'public, max-age=2592000':'no-store'}});
  }catch(e){ return new Response(JSON.stringify({error:'gagal'}),{status:502,headers:{'content-type':'application/json'}}); }
};
export const config={path:'/api/kedalaman'};
