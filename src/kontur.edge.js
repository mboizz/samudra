/* Samudra: grid kedalaman ETOPO 2022 (15") untuk kontur, diteruskan dari ERDDAP NOAA dan disimpan 30 hari. */
const SRC='https://coastwatch.pfeg.noaa.gov/erddap/griddap/ETOPO_2022_v1_15s.asc?';
const bad=m=>new Response(JSON.stringify({error:m}),{status:400,headers:{'content-type':'application/json'}});
export default async (req)=>{
  const u=new URL(req.url), f=k=>parseFloat(u.searchParams.get(k));
  const s=f('s'),n=f('n'),w=f('w'),e=f('e'),st=parseInt(u.searchParams.get('st'),10);
  if(![s,n,w,e].every(isFinite)||!(st>=1&&st<=40)) return bad('parameter tidak valid');
  if(s<-90||n>90||w<-180||e>180||n<=s||e<=w) return bad('batas tidak valid');
  if(n-s>1.3||e-w>1.3) return bad('area terlalu luas');
  const cells=((n-s)*240/st+1)*((e-w)*240/st+1); if(cells>40000) return bad('grid terlalu besar');
  const q='z[('+s.toFixed(3)+'):'+st+':('+n.toFixed(3)+')][('+w.toFixed(3)+'):'+st+':('+e.toFixed(3)+')]';
  try{
    const c=new AbortController(), t=setTimeout(()=>c.abort(),20000);
    const r=await fetch(SRC+encodeURIComponent(q),{signal:c.signal,headers:{'user-agent':'Samudra/1.0 (pemakaian pribadi)'}}); clearTimeout(t);
    const body=await r.text();
    if(!r.ok||body.indexOf('z.z[')<0) return new Response('gagal mengambil grid',{status:502,headers:{'content-type':'text/plain; charset=utf-8','cache-control':'no-store'}});
    return new Response(body,{status:200,headers:{'content-type':'text/plain; charset=utf-8','cache-control':'public, max-age=2592000'}});
  }catch(_){ return new Response('gagal',{status:502,headers:{'content-type':'text/plain','cache-control':'no-store'}}); }
};
export const config={path:'/api/kontur'};
