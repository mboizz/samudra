/* Samudra: grid kedalaman untuk kontur, disimpan 30 hari. Sumber: ETOPO 2022 15" (ERDDAP NOAA), cadangan DEM Global Mosaic NOAA NCEI, lalu ETOPO 2022 30". */
const UTAMA='https://coastwatch.pfeg.noaa.gov/erddap/griddap/ETOPO_2022_v1_15s.asc?';
const NCEI='https://gis.ngdc.noaa.gov/arcgis/rest/services/DEM_mosaics/DEM_global_mosaic/ImageServer/exportImage?';
const KASAR='https://oceanwatch.pfeg.noaa.gov/noaa_wide/erddap/griddap/ETOPO_2022_v1_30s.asc?';
const bad=m=>new Response(JSON.stringify({error:m}),{status:400,headers:{'content-type':'application/json'}});
const UA={'user-agent':'Samudra/1.0 (pemakaian pribadi)'};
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
async function erddap(url,signal){
  const r=await fetch(url,{signal,headers:UA}), b=await r.text();
  if(!r.ok||b.indexOf('z.z[')<0) throw new Error('grid tidak sah'); return b;
}
/* Citra F32 mentah (utara di atas) -> teks grid berformat sama dengan ERDDAP .asc (lintang naik) */
async function ncei(s,w,ny,nx,d,signal){
  const h=d/2, q=new URLSearchParams({bbox:[w-h,s-h,w+(nx-1)*d+h,s+(ny-1)*d+h].map(v=>v.toFixed(6)).join(','),bboxSR:'4326',imageSR:'4326',size:nx+','+ny,format:'bsq',pixelType:'F32',interpolation:'RSP_BilinearInterpolation',f:'image'});
  const r=await fetch(NCEI+q,{signal,headers:UA}), b=await r.arrayBuffer();
  if(!r.ok||/json|html|text/.test(r.headers.get('content-type')||'')||b.byteLength<nx*ny*4) throw new Error('citra tidak sah');
  const v=new DataView(b), L=[]; let sah=0;
  for(let i=0;i<ny;i++){ const row=['['+i+']'], o=(ny-1-i)*nx; for(let j=0;j<nx;j++){ const z=v.getFloat32((o+j)*4,true), k=isFinite(z)&&z>-12000&&z<9000; if(k) sah++; row.push(k?String(Math.round(z*10)/10):'NaN'); } L.push(row.join(', ')); }
  if(sah<nx*ny*0.5) throw new Error('citra kosong');
  const ax=(a,n)=>Array.from({length:n},(_,i)=>(a+i*d).toFixed(6)).join(', ');
  return 'NCEI_DEM_global_mosaic\nz.z['+ny+']['+nx+']\n'+L.join('\n')+'\n\nz.latitude['+ny+']\n'+ax(s,ny)+'\n\nz.longitude['+nx+']\n'+ax(w,nx)+'\n';
}
export default async (req)=>{
  const u=new URL(req.url), f=k=>parseFloat(u.searchParams.get(k));
  const s=f('s'),n=f('n'),w=f('w'),e=f('e'),st=parseInt(u.searchParams.get('st'),10);
  if(![s,n,w,e].every(isFinite)||!(st>=1&&st<=40)) return bad('parameter tidak valid');
  if(s<-90||n>90||w<-180||e>180||n<=s||e<=w) return bad('batas tidak valid');
  if(n-s>1.3||e-w>1.3) return bad('area terlalu luas');
  const cells=((n-s)*240/st+1)*((e-w)*240/st+1); if(cells>40000) return bad('grid terlalu besar');
  const q=k=>encodeURIComponent('z[('+s.toFixed(3)+'):'+k+':('+n.toFixed(3)+')][('+w.toFixed(3)+'):'+k+':('+e.toFixed(3)+')]');
  const d=st/240, ny=Math.floor((n-s)/d+1e-6)+1, nx=Math.floor((e-w)/d+1e-6)+1;
  try{
    const body=await susul([
      {mulai:0,batas:15000,ambil:g=>erddap(UTAMA+q(st),g)},
      {mulai:2000,batas:14000,ambil:g=>ncei(s,w,ny,nx,d,g)},
      {mulai:6000,batas:11000,ambil:g=>erddap(KASAR+q(Math.max(1,Math.round(st/2))),g)}]);
    return new Response(body,{status:200,headers:{'content-type':'text/plain; charset=utf-8','cache-control':'public, max-age=2592000'}});
  }catch(_){ return new Response('gagal',{status:502,headers:{'content-type':'text/plain','cache-control':'no-store'}}); }
};
export const config={path:'/api/kontur'};
