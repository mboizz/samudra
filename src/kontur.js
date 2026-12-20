/* ---------- Kontur bawah laut dari grid ETOPO 2022 (15") ---------- */
/* Grid: {ny,nx,lat[] naik,lon[] naik,z Float32Array baris=lat} ; z<0 = laut (meter) */
function ktParseAsc(txt){
  const m=/z\.z\[(\d+)\]\[(\d+)\]/.exec(txt); if(!m) throw new Error('format grid tidak dikenal');
  const ny=+m[1], nx=+m[2], z=new Float32Array(ny*nx);
  const body=txt.slice(m.index+m[0].length), latPos=body.indexOf('z.latitude['), lonPos=body.indexOf('z.longitude[');
  if(latPos<0||lonPos<0) throw new Error('sumbu grid tidak ada');
  const rows=body.slice(0,latPos).trim().split('\n'); if(rows.length<ny) throw new Error('grid terpotong');
  for(let i=0;i<ny;i++){
    const p=rows[i].split(','); if(p.length<nx+1) throw new Error('baris grid terpotong');
    for(let j=0;j<nx;j++){ const v=parseFloat(p[j+1]); z[i*nx+j]=isFinite(v)?v:NaN; }
  }
  const nums=s=>s.slice(s.indexOf('\n')+1).trim().split('\n')[0].split(',').map(Number);
  let lat=nums(body.slice(latPos,lonPos)), lon=nums(body.slice(lonPos));
  if(lat.length!==ny||lon.length!==nx) throw new Error('panjang sumbu tidak cocok');
  return ktNormalize({ny,nx,lat,lon,z});
}
/* Format JSON ERDDAP (rows [lat,lon,z]) — dipakai jalur JSONP pada versi berkas */
function ktParseJson(j){
  const r=j&&j.table&&j.table.rows; if(!r||!r.length) throw new Error('grid kosong');
  const la=[...new Set(r.map(x=>x[0]))].sort((a,b)=>a-b), lo=[...new Set(r.map(x=>x[1]))].sort((a,b)=>a-b);
  const ny=la.length,nx=lo.length,z=new Float32Array(ny*nx).fill(NaN), li=new Map(la.map((v,i)=>[v,i])), oi=new Map(lo.map((v,i)=>[v,i]));
  r.forEach(x=>{ const v=+x[2]; z[li.get(x[0])*nx+oi.get(x[1])]=isFinite(v)?v:NaN; });
  return {ny,nx,lat:la,lon:lo,z};
}
function ktNormalize(g){
  if(g.lat[0]>g.lat[g.ny-1]){ const z=new Float32Array(g.z.length); for(let i=0;i<g.ny;i++) z.set(g.z.subarray((g.ny-1-i)*g.nx,(g.ny-i)*g.nx),i*g.nx); g={...g,lat:g.lat.slice().reverse(),z}; }
  return g;
}
function ktStats(g){ let mn=Infinity,mx=-Infinity,sea=0; for(const v of g.z){ if(!isFinite(v)) continue; if(v<mn) mn=v; if(v>mx) mx=v; if(v<0) sea++; } return {min:mn,max:mx,sea,maxDepth:mn<0?-mn:0}; }

/* Nilai di titik (bilinear). null bila di luar grid. */
function ktSample(g,la,lo){
  const fi=(la-g.lat[0])/(g.lat[g.ny-1]-g.lat[0])*(g.ny-1), fj=(lo-g.lon[0])/(g.lon[g.nx-1]-g.lon[0])*(g.nx-1);
  if(!(fi>=0&&fj>=0&&fi<=g.ny-1&&fj<=g.nx-1)) return null;
  const i=Math.min(g.ny-2,Math.floor(fi)), j=Math.min(g.nx-2,Math.floor(fj)), a=fi-i, b=fj-j, Z=(p,q)=>g.z[(i+p)*g.nx+j+q];
  const v=Z(0,0)*(1-a)*(1-b)+Z(0,1)*(1-a)*b+Z(1,0)*a*(1-b)+Z(1,1)*a*b;
  return isFinite(v)?v:null;
}

/* Tingkat kontur (kedalaman positif, meter) sesuai rentang kedalaman di layar */
const KT_LEVELS=[5,10,20,30,50,75,100,150,200,300,400,500,750,1000,1250,1500,2000,2500,3000,4000,5000,6000,7000];
const KT_MAJOR=new Set([10,20,50,100,200,500,1000,1500,2000,3000,4000,5000,6000,7000]);
function ktLevels(maxDepth){
  let L=KT_LEVELS.filter(d=>d<maxDepth);
  if(L.length>16) L=L.filter(d=>KT_MAJOR.has(d)||d<=50);
  if(L.length>16) L=L.filter(d=>KT_MAJOR.has(d));
  return L;
}

/* Marching squares + penyambungan segmen menjadi garis. level = nilai z (negatif untuk laut). */
function ktIsolines(g,level){
  const {nx,ny,z,lat,lon}=g, ends=new Map(), segs=[];
  const pt=(i,j,i2,j2)=>{ const v1=z[i*nx+j], v2=z[i2*nx+j2], t=(level-v1)/(v2-v1); return [lat[i]+(lat[i2]-lat[i])*t, lon[j]+(lon[j2]-lon[j])*t]; };
  const add=(k1,p1,k2,p2)=>{ const s={k:[k1,k2],p:[p1,p2],used:false}; segs.push(s); [k1,k2].forEach(k=>{ const a=ends.get(k); a?a.push(s):ends.set(k,[s]); }); };
  for(let i=0;i<ny-1;i++) for(let j=0;j<nx-1;j++){
    const a=z[i*nx+j], b=z[i*nx+j+1], c=z[(i+1)*nx+j+1], d=z[(i+1)*nx+j];
    if(!(isFinite(a)&&isFinite(b)&&isFinite(c)&&isFinite(d))) continue;
    const cs=(a>level?1:0)|(b>level?2:0)|(c>level?4:0)|(d>level?8:0);
    if(cs===0||cs===15) continue;
    const B=['h'+i+','+j,()=>pt(i,j,i,j+1)], R=['v'+i+','+(j+1),()=>pt(i,j+1,i+1,j+1)], T=['h'+(i+1)+','+j,()=>pt(i+1,j,i+1,j+1)], Lf=['v'+i+','+j,()=>pt(i,j,i+1,j)];
    const S=(e1,e2)=>add(e1[0],e1[1](),e2[0],e2[1]());
    switch(cs){
      case 1: case 14: S(Lf,B); break;
      case 2: case 13: S(B,R); break;
      case 3: case 12: S(Lf,R); break;
      case 4: case 11: S(R,T); break;
      case 6: case 9: S(B,T); break;
      case 7: case 8: S(Lf,T); break;
      case 5: case 10: { const ctr=(a+b+c+d)/4>level; if((cs===5)===ctr){ S(Lf,T); S(B,R); } else { S(Lf,B); S(R,T); } break; }
    }
  }
  const lines=[];
  for(const s of segs){
    if(s.used) continue;
    s.used=true; const fwd=walk2(s,1), back=walk2(s,0);
    lines.push(back.reverse().concat([s.p[0],s.p[1]],fwd));
  }
  function walk2(s,side){ const out=[]; let k=s.k[side]; for(;;){ const nb=(ends.get(k)||[]).find(x=>!x.used); if(!nb) break; nb.used=true; const idx=nb.k[0]===k?0:1; out.push(nb.p[1-idx]); k=nb.k[1-idx]; } return out; }
  return lines.filter(l=>l.length>=3);
}
function ktSmooth(line,it){
  const closed=line.length>3&&Math.abs(line[0][0]-line[line.length-1][0])<1e-9&&Math.abs(line[0][1]-line[line.length-1][1])<1e-9;
  let p=line;
  for(let k=0;k<(it||2);k++){
    const q=closed?[]:[p[0]];
    for(let i=0;i<p.length-1;i++){ const a=p[i],b=p[i+1]; q.push([a[0]*.75+b[0]*.25,a[1]*.75+b[1]*.25],[a[0]*.25+b[0]*.75,a[1]*.25+b[1]*.75]); }
    if(closed) q.push(q[0]); else q.push(p[p.length-1]);
    p=q;
  }
  return p;
}
function ktLenKm(line){ let s=0; for(let i=1;i<line.length;i++) s+=haversineKm(line[i-1][0],line[i-1][1],line[i][0],line[i][1]); return s; }

/* Profil kedalaman sepanjang garis A→B */
function ktProfile(g,a,b,n){
  n=n||120; const tot=haversineKm(a[0],a[1],b[0],b[1]), pts=[];
  for(let k=0;k<=n;k++){ const t=k/n, la=a[0]+(b[0]-a[0])*t, lo=a[1]+(b[1]-a[1])*t; pts.push({km:tot*t,la,lo,z:ktSample(g,la,lo)}); }
  let maxD=null,maxSlope=0,slopeAt=null;
  for(let k=0;k<pts.length;k++){
    const p=pts[k]; if(p.z!=null&&p.z<0&&(maxD==null||-p.z>maxD)) maxD=-p.z;
    if(k>0&&p.z!=null&&pts[k-1].z!=null&&(p.z<0||pts[k-1].z<0)){ const dz=Math.abs(p.z-pts[k-1].z), dx=(p.km-pts[k-1].km)*1000; const s=dx>0?Math.atan(dz/dx)*180/Math.PI:0; if(s>maxSlope){ maxSlope=s; slopeAt=p.km; } }
  }
  return {km:tot,pts,maxDepth:maxD,maxSlope,slopeAt,covered:pts.filter(p=>p.z!=null).length/pts.length};
}

/* Warna dasar laut + bayangan relief, digambar ke kanvas (skala up 3x, bilinear) */
const KT_SEA=[[0,[214,238,236]],[10,[188,226,226]],[30,[160,210,216]],[100,[126,186,206]],[200,[100,160,196]],[500,[78,132,182]],[1000,[62,108,164]],[2000,[50,86,142]],[4000,[40,66,118]],[7000,[30,48,92]]];
function ktSeaColor(d){ for(let k=1;k<KT_SEA.length;k++) if(d<=KT_SEA[k][0]){ const [d0,c0]=KT_SEA[k-1],[d1,c1]=KT_SEA[k], t=(d-d0)/(d1-d0); return c0.map((v,i)=>v+(c1[i]-v)*t); } return KT_SEA[KT_SEA.length-1][1]; }
/* Gaya "pita warna": tiap rentang kedalaman punya warna, pekat di sisi dangkal lalu memudar; pita putih sebagai jeda */
const KT_W=[255,255,255];
const KT_BANDS=[[0,5,[24,150,235],[178,224,252]],[5,10,[96,190,245],[214,238,253]],[10,20,[245,140,30],[255,222,178]],[20,30,KT_W,KT_W],
  [30,50,[52,200,170],[206,244,234]],[50,75,KT_W,KT_W],[75,100,[90,88,214],[206,205,245]],[100,150,KT_W,KT_W],[150,200,[176,58,236],[240,214,252]],
  [200,300,KT_W,KT_W],[300,500,[24,150,235],[200,232,252]],[500,750,[245,140,30],[255,226,186]],[750,1000,[52,200,170],[210,244,236]],
  [1000,1500,[90,88,214],[210,209,246]],[1500,2000,[176,58,236],[242,220,252]],[2000,3000,KT_W,KT_W],[3000,8000,[120,128,206],[224,227,246]]];
function ktBandColor(d){
  for(const [a,b,c0,c1] of KT_BANDS) if(d<b){ const t=Math.max(0,Math.min(1,(d-a)/(b-a))); return c0.map((v,i)=>v+(c1[i]-v)*t); }
  const L=KT_BANDS[KT_BANDS.length-1]; return L[3];
}
const KT_EDGES=new Set(KT_BANDS.map(b=>b[0]).filter(Boolean));
/* Garis rapat: 2 m sampai 50 m, 10 m sampai 200 m, 50 m sampai 1.000 m, 250 m di bawahnya; dijarangkan bila terlalu banyak */
function ktLevelsDense(maxDepth,maxN){
  maxN=maxN||80; const L=[];
  for(let d=2;d<=50;d+=2) L.push(d); for(let d=60;d<=200;d+=10) L.push(d); for(let d=250;d<=1000;d+=50) L.push(d); for(let d=1250;d<=8000;d+=250) L.push(d);
  let out=L.filter(d=>d<maxDepth);
  if(out.length>maxN) out=out.filter(d=>d>50?(d<=200?d%20===0:d<=1000?d%100===0:d%500===0):d%5===0||KT_EDGES.has(d));
  if(out.length>maxN) out=out.filter(d=>KT_EDGES.has(d)||KT_MAJOR.has(d));
  return out;
}
function ktRender(g,up,style){
  up=up||3; const W=(g.nx-1)*up+1, H=(g.ny-1)*up+1, zz=new Float32Array(W*H);
  for(let y=0;y<H;y++) for(let x=0;x<W;x++){
    const fi=y/up, fj=x/up, i=Math.min(g.ny-2,Math.floor(fi)), j=Math.min(g.nx-2,Math.floor(fj)), a=fi-i, b=fj-j, Z=(p,q)=>g.z[(i+p)*g.nx+j+q];
    zz[y*W+x]=Z(0,0)*(1-a)*(1-b)+Z(0,1)*(1-a)*b+Z(1,0)*a*(1-b)+Z(1,1)*a*b;
  }
  const midLat=(g.lat[0]+g.lat[g.ny-1])/2, cdeg=(g.lat[g.ny-1]-g.lat[0])/(g.ny-1)/up;
  const dy=cdeg*110574, dx=cdeg*111320*Math.cos(midLat*Math.PI/180);
  const az=315*Math.PI/180, alt=45*Math.PI/180, Lx=Math.sin(az)*Math.cos(alt), Ly=Math.cos(az)*Math.cos(alt), Lz=Math.sin(alt);
  const data=new Uint8ClampedArray(W*H*4);
  for(let y=0;y<H;y++) for(let x=0;x<W;x++){
    const v=zz[y*W+x], o=((H-1-y)*W+x)*4;           /* baris kanvas atas = lintang tertinggi */
    if(!isFinite(v)){ data[o+3]=0; continue; }
    const pita=style==='pita', ex=v<0?(pita?5:3):1.5, Z=(yy,xx)=>{ const w=zz[Math.max(0,Math.min(H-1,yy))*W+Math.max(0,Math.min(W-1,xx))]; return isFinite(w)?w:v; };
    const dzdx=(Z(y,x+1)-Z(y,x-1))/(2*dx)*ex, dzdy=(Z(y+1,x)-Z(y-1,x))/(2*dy)*ex;
    /* normal permukaan (timur, utara, atas) · arah cahaya barat laut 45° */
    const raw=(-dzdx*Lx-dzdy*Ly+Lz)/Math.sqrt(dzdx*dzdx+dzdy*dzdy+1)/Lz; let sh=Math.max(0,Math.min(1,raw));
    /* pita: bayangan dua arah (lereng menghadap cahaya lebih terang, membelakangi lebih gelap), dasar datar tetap warna aslinya */
    const hs=Math.max(0,Math.min(1.35,raw));
    const base=v<0?(pita?ktBandColor(-v):ktSeaColor(-v)):(pita?[247,236,160]:[237,226,200]), k=pita?(v<0?(.72+.28*hs):(.8+.25*sh)):(v<0?(.5+.62*sh):(.62+.45*sh));
    data[o]=Math.min(255,base[0]*k); data[o+1]=Math.min(255,base[1]*k); data[o+2]=Math.min(255,base[2]*k); data[o+3]=255;
  }
  return {W,H,data};
}
function ktLineColor(d){ return d<=30?'#0E6B6B':d<=200?'#1D5A8A':d<=1000?'#22407A':'#1A2B5C'; }

if(typeof module!=='undefined') module.exports={ktBandColor,ktLevelsDense,KT_BANDS,ktParseAsc,ktParseJson,ktStats,ktSample,ktLevels,ktIsolines,ktSmooth,ktLenKm,ktProfile,ktRender,ktSeaColor,KT_MAJOR};

/* ---------- Grid lokal (offline), mis. data/batimetri-jatim.bin ----------
   Format: gzip( uint32 panjang header | header JSON | int16 LE ny*nx, v2 = selisih per baris ) */
async function ktLocalDecode(gzBytes){
  if(typeof DecompressionStream==='undefined') throw new Error('peramban tidak mendukung dekompresi');
  const ds=new DecompressionStream('gzip'), buf=await new Response(new Blob([gzBytes]).stream().pipeThrough(ds)).arrayBuffer();
  const dv=new DataView(buf), hl=dv.getUint32(0,true), h=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,4,hl)));
  const n=h.ny*h.nx, z=new Int16Array(n), src=new DataView(buf,4+hl);
  if(src.byteLength<n*2) throw new Error('grid lokal terpotong');
  for(let i=0;i<h.ny;i++){ let acc=0; for(let j=0;j<h.nx;j++){ const k=i*h.nx+j, v=src.getInt16(k*2,true); acc=h.v===2?(j?acc+v:v):v; z[k]=acc; } }
  return {...h,z,lat1:h.lat0+(h.ny-1)*h.step,lon1:h.lon0+(h.nx-1)*h.step};
}
function ktLocalHas(L,la,lo){ return !!L&&la>=L.lat0&&la<=L.lat1&&lo>=L.lon0&&lo<=L.lon1; }
/* Potong grid lokal ke kotak s..n, w..e dengan langkah st sel */
function ktLocalSub(L,s,n,w,e,st){
  const i0=Math.max(0,Math.ceil((s-L.lat0)/L.step)), i1=Math.min(L.ny-1,Math.floor((n-L.lat0)/L.step));
  const j0=Math.max(0,Math.ceil((w-L.lon0)/L.step)), j1=Math.min(L.nx-1,Math.floor((e-L.lon0)/L.step));
  if(i1-i0<st*2||j1-j0<st*2) return null;
  const lat=[],lon=[]; for(let i=i0;i<=i1;i+=st) lat.push(L.lat0+i*L.step); for(let j=j0;j<=j1;j+=st) lon.push(L.lon0+j*L.step);
  const ny=lat.length,nx=lon.length,z=new Float32Array(ny*nx);
  for(let a=0;a<ny;a++){ const i=i0+a*st; for(let b=0;b<nx;b++) z[a*nx+b]=L.z[i*L.nx+j0+b*st]; }
  return {ny,nx,lat,lon,z,local:true,step:L.step*st,bLon:L.batnasLonMax,src:L.src};
}
if(typeof module!=='undefined') Object.assign(module.exports,{ktLocalDecode,ktLocalHas,ktLocalSub});
