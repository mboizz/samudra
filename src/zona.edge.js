/* Samudra: perantara grid ERDDAP NOAA untuk peta zona potensi ikan.
   v=sst: suhu permukaan MUR (JPL, 0,01°, harian). v=chl: klorofil VIIRS NOAA-20 (4 km, harian, 8 hari terakhir). */
const SRC={
  sst:(b,k)=>'https://coastwatch.pfeg.noaa.gov/erddap/griddap/jplMURSST41.json?analysed_sst%5B(last)%5D%5B('+b.s+'):'+k+':('+b.n+')%5D%5B('+b.w+'):'+k+':('+b.e+')%5D',
  chl:(b,k,t0)=>'https://coastwatch.noaa.gov/erddap/griddap/noaacwN20VIIRSchlaDaily.json?chlor_a%5B('+t0+'):1:(last)%5D%5B(0.0)%5D%5B('+b.s+'):'+k+':('+b.n+')%5D%5B('+b.w+'):'+k+':('+b.e+')%5D'
};
const bad=m=>new Response(JSON.stringify({error:m}),{status:400,headers:{'content-type':'application/json'}});
export default async (req)=>{
  const u=new URL(req.url), v=u.searchParams.get('v'), q=k=>+u.searchParams.get(k), b={s:q('s'),n:q('n'),w:q('w'),e:q('e')}, k=Math.round(q('k'));
  if(!SRC[v]) return bad('v tidak valid');
  if(![b.s,b.n,b.w,b.e].every(isFinite)||b.s<-60||b.n>60||b.w<-180||b.e>180||b.n<=b.s||b.e<=b.w||b.n-b.s>3||b.e-b.w>3) return bad('kotak tidak valid');
  if(!(k>=1&&k<=40)) return bad('k tidak valid');
  for(const x of ['s','n','w','e']) b[x]=b[x].toFixed(3);
  const t0=new Date(Date.now()-9*86400000).toISOString().slice(0,10)+'T12:00:00Z';
  try{
    const ac=new AbortController(), t=setTimeout(()=>ac.abort(),25000);
    const r=await fetch(SRC[v](b,k,t0),{signal:ac.signal,headers:{'user-agent':'Samudra/1.0'}}); clearTimeout(t);
    const body=await r.text();
    if(!r.ok) return new Response(JSON.stringify({error:'ERDDAP '+r.status}),{status:502,headers:{'content-type':'application/json','cache-control':'no-store'}});
    return new Response(body,{status:200,headers:{'content-type':'application/json','cache-control':'public, max-age=21600'}});
  }catch(_){ return new Response('{"error":"gagal"}',{status:502,headers:{'content-type':'application/json','cache-control':'no-store'}}); }
};
export const config={path:'/api/zona'};
