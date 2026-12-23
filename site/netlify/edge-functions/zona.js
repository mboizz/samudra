/* Samudra: perantara grid ERDDAP NOAA untuk peta zona potensi ikan.
   v=sst: suhu permukaan MUR (JPL, 0,01°, harian), cadangan NOAA Coral Reef Watch CoralTemp (0,05°, harian) dari server PacIOOS.
   v=chl: klorofil VIIRS NOAA-20 (4 km, harian, 8 hari terakhir). */
const kotak=(b,k)=>'%5B('+b.s+'):'+k+':('+b.n+')%5D%5B('+b.w+'):'+k+':('+b.e+')%5D';
const SRC={
  sst:(b,k)=>[
    {nama:'MUR',mulai:0,url:'https://coastwatch.pfeg.noaa.gov/erddap/griddap/jplMURSST41.json?analysed_sst%5B(last)%5D'+kotak(b,k)},
    {nama:'NOAA CRW 5 km',mulai:2000,url:'https://pae-paha.pacioos.hawaii.edu/erddap/griddap/dhw_5km.json?CRW_SST%5B(last)%5D'+kotak(b,Math.max(1,Math.round(k/5)))}],
  chl:(b,k,t0)=>[{nama:'VIIRS',mulai:0,url:'https://coastwatch.noaa.gov/erddap/griddap/noaacwN20VIIRSchlaDaily.json?chlor_a%5B('+t0+'):1:(last)%5D%5B(0.0)%5D'+kotak(b,k)}]
};
const bad=m=>new Response(JSON.stringify({error:m}),{status:400,headers:{'content-type':'application/json'}});
/* Coba sumber berurutan tanpa menunggu yang macet: sumber berikutnya ikut dimulai bila yang sebelumnya gagal atau belum menjawab
   dalam "mulai" ms. Jawaban sah pertama dipakai, sisanya dibatalkan. */
async function susul(daftar){
  const ac=new AbortController(); let sisa=daftar.length;
  return new Promise((ok,no)=>{
    const jalan=daftar.map(()=>false), T=[];
    const mulai=i=>{ if(i>=daftar.length||jalan[i]||ac.signal.aborted) return; jalan[i]=true;
      const c=new AbortController(), t=setTimeout(()=>c.abort(),daftar[i].batas); T.push(t); ac.signal.addEventListener('abort',()=>c.abort());
      Promise.resolve().then(()=>daftar[i].ambil(c.signal)).then(v=>{ clearTimeout(t); if(ac.signal.aborted) return; ok(v); T.forEach(clearTimeout); ac.abort(); },()=>{ clearTimeout(t); if(--sisa===0) no(new Error('semua sumber gagal')); else mulai(i+1); }); };
    daftar.forEach((d,i)=>{ if(i) T.push(setTimeout(()=>mulai(i),d.mulai)); }); mulai(0);
  });
}
export default async (req)=>{
  const u=new URL(req.url), v=u.searchParams.get('v'), q=k=>+u.searchParams.get(k), b={s:q('s'),n:q('n'),w:q('w'),e:q('e')}, k=Math.round(q('k'));
  if(v!=='sst'&&v!=='chl') return bad('v tidak valid');
  if(![b.s,b.n,b.w,b.e].every(isFinite)||b.s<-60||b.n>60||b.w<-180||b.e>180||b.n<=b.s||b.e<=b.w||b.n-b.s>3||b.e-b.w>3) return bad('kotak tidak valid');
  if(!(k>=1&&k<=40)) return bad('k tidak valid');
  for(const x of ['s','n','w','e']) b[x]=b[x].toFixed(3);
  const t0=new Date(Date.now()-9*86400000).toISOString().slice(0,10)+'T12:00:00Z';
  try{
    const body=await susul(SRC[v](b,k,t0).map(x=>({mulai:x.mulai,batas:v==='chl'?12000:18000,ambil:async g=>{
      const r=await fetch(x.url,{signal:g,headers:{'user-agent':'Samudra/1.0'}}), t=(await r.text()).trim();
      if(!r.ok||t[0]!=='{') throw new Error('ERDDAP '+r.status); return '{"sumber":"'+x.nama+'",'+t.slice(1); }})));
    return new Response(body,{status:200,headers:{'content-type':'application/json','cache-control':'public, max-age=21600'}});
  }catch(_){ return new Response('{"error":"gagal"}',{status:502,headers:{'content-type':'application/json','cache-control':'no-store'}}); }
};
export const config={path:'/api/zona'};
