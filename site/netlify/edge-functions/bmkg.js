/* Samudra: perantara data terbuka BMKG Maritim (API FISP, tanpa akun). Server BMKG tidak mengizinkan CORS dari browser. */
const BASE='https://dataweb.bmkg.go.id/maritim/fisp/multi-api/';
const bad=m=>new Response(JSON.stringify({error:m}),{status:400,headers:{'content-type':'application/json'}});
export default async (req)=>{
  const u=new URL(req.url), f=u.searchParams.get('f'), c=u.searchParams.get('c')||'';
  let path;
  if(f==='warn') path='wave-warning.json';
  else if(f==='p'&&/^[PM](\.[A-Z]{1,2})?\.\d{2}$/.test(c)) path='perairan/'+c+'.json';
  else return bad('parameter tidak valid');
  try{
    const ac=new AbortController(), t=setTimeout(()=>ac.abort(),15000);
    const r=await fetch(BASE+path,{signal:ac.signal,headers:{'accept':'application/json','user-agent':'Samudra/1.0'}}); clearTimeout(t);
    const body=await r.text();
    if(!r.ok||body.trim()[0]!=='{') return new Response('{"error":"BMKG tidak menjawab"}',{status:502,headers:{'content-type':'application/json','cache-control':'no-store'}});
    return new Response(body,{status:200,headers:{'content-type':'application/json','cache-control':'public, max-age=1800'}});
  }catch(_){ return new Response('{"error":"gagal"}',{status:502,headers:{'content-type':'application/json','cache-control':'no-store'}}); }
};
export const config={path:'/api/bmkg'};
