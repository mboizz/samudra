/* ===== Navigasi: tuju titik dari posisi GPS, cek rute, titik tersimpan, pulang, kompas, rekam jejak, titik singgah =====
   Bantu arah, bukan alat navigasi resmi. Semua perhitungan di perangkat, jalan tanpa sinyal internet (GPS tetap bekerja). */
const NV_DECL={lat:[-11,-2,7],lon:[95,111,127,142],v:[[-1.79,0.82,1.38,4.47],[-0.78,0.47,0.15,2.97],[-0.61,-0.49,-1.40,1.16]]};   /* WMM-2025 (NOAA), derajat, + = timur */
function nvDecl(la,lo){
  const L=NV_DECL, cl=(x,a,b)=>Math.max(a,Math.min(b,x)); la=cl(la,L.lat[0],L.lat[2]); lo=cl(lo,L.lon[0],L.lon[3]);
  let i=la<=L.lat[1]?0:1, j=lo<=L.lon[1]?0:lo<=L.lon[2]?1:2;
  const ty=(la-L.lat[i])/(L.lat[i+1]-L.lat[i]), tx=(lo-L.lon[j])/(L.lon[j+1]-L.lon[j]), v=L.v;
  return v[i][j]*(1-ty)*(1-tx)+v[i][j+1]*(1-ty)*tx+v[i+1][j]*ty*(1-tx)+v[i+1][j+1]*ty*tx;
}
const nvBear=(a1,o1,a2,o2)=>{ const p1=a1*RAD,p2=a2*RAD,dl=(o2-o1)*RAD; return (Math.atan2(Math.sin(dl)*Math.cos(p2),Math.cos(p1)*Math.sin(p2)-Math.sin(p1)*Math.cos(p2)*Math.cos(dl))*180/Math.PI+360)%360; };
/* Penyimpangan dari garis A→B (m): + = di kanan garis, - = di kiri */
function nvXte(A,B,P){ const R=6371000, d13=haversineKm(A.lat,A.lon,P.lat,P.lon)*1000/R, t13=nvBear(A.lat,A.lon,P.lat,P.lon)*RAD, t12=nvBear(A.lat,A.lon,B.lat,B.lon)*RAD; return Math.asin(Math.sin(d13)*Math.sin(t13-t12))*R; }
const nvMid=(A,B,f)=>({lat:A.lat+(B.lat-A.lat)*f,lon:A.lon+(B.lon-A.lon)*f});
const MATA=['U','TL','T','TG','S','BD','B','BL'], MATA_P=['Utara','Timur Laut','Timur','Tenggara','Selatan','Barat Daya','Barat','Barat Laut'];
const nvMata=d=>MATA[Math.round(((d%360)+360)%360/45)%8], nvMataP=d=>MATA_P[Math.round(((d%360)+360)%360/45)%8];
const kmTxt=k=>k<1?Math.round(k*1000)+' m':k<10?fx1(k,2)+' km':fx1(k,1)+' km';
const nvSet=()=>Object.assign({speed:15,radius:100,suara:true},store.get('navSet')||{});

const nv={mini:false,route:[],i:0,legStart:null,pos:null,prev:null,watch:null,layer:null,saveLayer:null,follow:true,arrived:false,hazard:null,check:null,
  compass:false,devHead:null,track:null,wake:null,spd:[],msg:''};

/* ---------- GPS ---------- */
function nvWatch(on){
  if(on&&nv.watch==null){
    if(!navigator.geolocation){ nv.msgT=Date.now(); nv.msg='Perangkat ini tidak punya GPS atau izin lokasi tidak tersedia.'; nvHud(); return false; }
    nv.watch=navigator.geolocation.watchPosition(nvFix,e=>{ nv.msg=e.code===1?'Izin lokasi ditolak. Aktifkan izin lokasi untuk Samudra di pengaturan browser.':'Sinyal GPS belum didapat. Pastikan GPS menyala dan langit terbuka.'; nvHud(); },{enableHighAccuracy:true,maximumAge:2000,timeout:30000});
  }
  if(!on&&nv.watch!=null&&!nv.route.length&&!nv.jk&&!nv.jkTunggu&&!(nv.track&&nv.track.on)){ navigator.geolocation.clearWatch(nv.watch); nv.watch=null; }
  return true;
}
function nvFix(p){
  const c=p.coords, P={lat:c.latitude,lon:c.longitude,acc:c.accuracy,t:p.timestamp||Date.now(),spd:c.speed!=null&&c.speed>=0?c.speed*3.6:null,hd:c.heading!=null&&!isNaN(c.heading)?c.heading:null};
  let jump=false;
  if(nv.pos){ const dk=haversineKm(nv.pos.lat,nv.pos.lon,P.lat,P.lon), dt=(P.t-nv.pos.t)/3600000;
    jump=dk>5||(dt>0&&dk/dt>120);                       /* lompatan GPS / posisi awal basi: bukan gerak perahu */
    if(!jump){ if(P.spd==null&&dt>0&&dk*1000>Math.max(5,P.acc*0.5)) P.spd=dk/dt;
      if(P.hd==null&&dk*1000>Math.max(8,P.acc*0.5)) P.hd=nvBear(nv.pos.lat,nv.pos.lon,P.lat,P.lon); } }
  if(P.spd!=null&&P.spd>120) P.spd=null;
  nv.prev=nv.pos; nv.pos=P; nv.msg='';
  if(P.spd!=null){ nv.spd.push([P.t,P.spd]); nv.spd=nv.spd.filter(x=>P.t-x[0]<30000); }
  st.gps={lat:P.lat,lon:P.lon,acc:P.acc,t:P.t}; jkFix(P);
  if(nv.route.length&&(!nv.legStart||jump)) nv.legStart={lat:P.lat,lon:P.lon};
  if(jump){ nv.spd=[]; if(nv.track&&nv.track.on&&nv.track.pts.length) nv.track.gap=1; }
  if(nv.route.length&&(!nv.check||!nv.checkPos||haversineKm(nv.checkPos.lat,nv.checkPos.lon,P.lat,P.lon)>0.5)) nvCheck();
  if(!jump) nvTrackAdd(P); nvArrive(); nvDraw(); nvHud(); nvCompass();
}
const nvSpeed=()=>{ if(!nv.spd.length) return null; const v=nv.spd.reduce((a,x)=>a+x[1],0)/nv.spd.length; return v; };
const nvMoving=()=>{ const v=nvSpeed(); return v!=null&&v>=3; };

/* ---------- Memulai, rute, titik singgah ---------- */
function nvGo(lat,lon,n,keep){
  lat=+lat; lon=+lon; if(!isFinite(lat)||!isFinite(lon)) return;
  if(typeof showTab==='function'&&st.tab!=='peta') showTab('peta');
  const T={lat,lon,n:n||('Titik '+lat.toFixed(3)+', '+lon.toFixed(3))};
  if(keep&&nv.route.length) nv.route.push(T); else { nv.route=[T]; nv.i=0; nv.legStart=nv.pos?{lat:nv.pos.lat,lon:nv.pos.lon}:null; }
  nv.arrived=false; nv.follow=true; nv.check=null; nv.hazard=null;
  if(pm.map) pm.map.closePopup();
  nvWatch(true); nvWake(true);
  if(nv.pos) nvCheck();
  nvDraw(true); nvHud(); nvCard();
}
function nvStop(){
  nv.route=[]; nv.i=0; nv.legStart=null; nv.arrived=false; nv.check=null; nv.hazard=null; nv.compass=false;
  nvWatch(false); if(!nv.jk&&!(nv.track&&nv.track.on)) nvWake(false);
  nvDraw(); nvHud(); nvCard(); nvCompass();
}
function nvLeg(){ return nv.route[nv.i]||null; }
function nvArrive(){
  const T=nvLeg(), P=nv.pos; if(!T||!P||nv.arrived) return;
  const d=haversineKm(P.lat,P.lon,T.lat,T.lon)*1000;
  if(d<=nvSet().radius){
    nvAlarm();
    if(nv.i<nv.route.length-1){ nv.msgT=Date.now(); nv.msg='Tiba di '+T.n+'. Lanjut ke titik berikutnya.'; nv.i++; nv.legStart={lat:P.lat,lon:P.lon}; nv.check=null; nvCheck(); }
    else { nv.arrived=true; nv.msgT=Date.now(); nv.msg='Sudah tiba di '+T.n+'.'; }
    nvCard();
  }
}
function nvAlarm(){
  try{ if(navigator.vibrate) navigator.vibrate([300,150,300,150,600]); }catch(_){}
  if(!nvSet().suara) return;
  try{ const A=window.AudioContext||window.webkitAudioContext; if(!A) return; const ac=nv.ac||(nv.ac=new A());
    [0,0.35,0.7].forEach((t,k)=>{ const o=ac.createOscillator(), g=ac.createGain(); o.frequency.value=k===2?1175:880; g.gain.setValueAtTime(0.0001,ac.currentTime+t); g.gain.exponentialRampToValueAtTime(0.3,ac.currentTime+t+0.02); g.gain.exponentialRampToValueAtTime(0.0001,ac.currentTime+t+0.28); o.connect(g).connect(ac.destination); o.start(ac.currentTime+t); o.stop(ac.currentTime+t+0.3); });
  }catch(_){}
}
async function nvWake(on){
  try{
    if(on&&!nv.wake&&navigator.wakeLock){ nv.wake=await navigator.wakeLock.request('screen'); nv.wake.addEventListener('release',()=>{ nv.wake=null; }); }
    if(!on&&nv.wake){ await nv.wake.release(); nv.wake=null; }
  }catch(_){ nv.wake=null; }
}
document.addEventListener('visibilitychange',()=>{ if(document.visibilityState==='visible'&&(nv.route.length||(nv.track&&nv.track.on))) nvWake(true); });

/* ---------- Cek rute: daratan dan perairan dangkal sepanjang garis ---------- */
function nvDepthAt(la,lo){
  try{ const L=pm.local; if(ktLocalHas(L,la,lo)){ const i=Math.round((la-L.lat0)/L.step), j=Math.round((lo-L.lon0)/L.step), z=L.z[i*L.nx+j]; if(isFinite(z)) return z; } }catch(_){}
  const g=pm.grid; if(g&&la>=g.lat[0]&&la<=g.lat[g.ny-1]&&lo>=g.lon[0]&&lo<=g.lon[g.nx-1]){ const z=ktSample(g,la,lo); if(z!=null) return z; }
  return null;
}
function nvScan(A,B){
  const km=haversineKm(A.lat,A.lon,B.lat,B.lon), n=Math.max(2,Math.min(600,Math.ceil(km*10)));
  const out={km,n,land:0,shoal:0,unk:0,unkMid:0,min:null,runs:[]}; let cur=null;
  for(let k=0;k<=n;k++){ const f=k/n, P=nvMid(A,B,f), z=nvDepthAt(P.lat,P.lon);
    let t=null; if(z==null) out.unk++; else if(z>=0){ t='darat'; out.land++; } else if(-z<5){ t='dangkal'; out.shoal++; }
    if(z!=null&&z<0) out.min=out.min==null?-z:Math.min(out.min,-z);
    /* abaikan ujung rute (dermaga/pantai) sejauh 300 m */
    const edge=f*km<0.3||(1-f)*km<0.3; if(edge) t=null; else if(z==null) out.unkMid++;
    if(t&&cur&&cur.t===t) cur.b=P; else { if(cur) out.runs.push(cur); cur=t?{t,a:P,b:P}:null; } }
  if(cur) out.runs.push(cur);
  out.landKm=out.land*km/n; out.shoalKm=out.shoal*km/n; out.unkFrac=out.unk/(n+1); out.unkKm=out.unkMid*km/n;
  return out;
}
/* Bagian tanpa data kedalaman lebih dari 200 m: rute tidak boleh disebut aman */
const nvUnk=c=>c.unkKm>0.2;
function nvCheck(){
  if(!nv.route.length) return;
  const start=nv.pos?{lat:nv.pos.lat,lon:nv.pos.lon}:nv.legStart; if(!start){ nv.check=null; return; }
  nv.checkPos=start;
  const pts=[start].concat(nv.route.slice(nv.i)), legs=[];
  for(let k=0;k<pts.length-1;k++) legs.push(nvScan(pts[k],pts[k+1]));
  nv.check={legs,land:legs.some(l=>l.landKm>0.1),shoal:legs.some(l=>l.shoalKm>0.05),km:legs.reduce((a,l)=>a+l.km,0),unkKm:legs.reduce((a,l)=>a+l.unkKm,0),min:legs.map(l=>l.min).filter(x=>x!=null).reduce((a,b)=>Math.min(a,b),Infinity)};
  nv.hazard=legs.flatMap(l=>l.runs);
  nvDraw(); nvCard();
}
/* Cari titik belok: jalur terpendek lewat air (kedalaman >= 5 m) di grid kedalaman (A*), lalu disederhanakan jadi beberapa titik belok */
function nvPath(A,B){
  const pad=0.12, s0=Math.min(A.lat,B.lat)-pad, n0=Math.max(A.lat,B.lat)+pad, w0=Math.min(A.lon,B.lon)-pad, e0=Math.max(A.lon,B.lon)+pad;
  const cell=Math.max(0.0018,Math.max(n0-s0,e0-w0)/220), ny=Math.ceil((n0-s0)/cell)+1, nx=Math.ceil((e0-w0)/cell)+1, N=ny*nx;
  const cost=new Float32Array(N); let known=0;
  for(let i=0;i<ny;i++) for(let j=0;j<nx;j++){ const z=nvDepthAt(s0+i*cell,w0+j*cell); cost[i*nx+j]=z==null?2:z>=0||-z<5?Infinity:1; if(z!=null) known++; }
  if(known<N*0.3) return null;
  const id=(la,lo)=>[Math.max(0,Math.min(ny-1,Math.round((la-s0)/cell))),Math.max(0,Math.min(nx-1,Math.round((lo-w0)/cell)))];
  const [ai,aj]=id(A.lat,A.lon), [bi,bj]=id(B.lat,B.lon);
  /* ujung (dermaga/pantai) boleh di air dangkal atau tepi darat */
  const rr=Math.max(1,Math.round(0.0036/cell));   /* ±400 m: dermaga/alur sempit tidak terekam di grid ±185 m */
  for(const [ci,cj] of [[ai,aj],[bi,bj]]) for(let di=-rr;di<=rr;di++) for(let dj=-rr;dj<=rr;dj++){ const i=ci+di,j=cj+dj; if(i>=0&&j>=0&&i<ny&&j<nx&&cost[i*nx+j]===Infinity) cost[i*nx+j]=3; }
  const g=new Float32Array(N).fill(Infinity), from=new Int32Array(N).fill(-1), done=new Uint8Array(N), start=ai*nx+aj, goal=bi*nx+bj;
  const hq=[], push=(k,f)=>{ hq.push([f,k]); let c=hq.length-1; while(c>0){ const p=(c-1)>>1; if(hq[p][0]<=hq[c][0]) break; [hq[p],hq[c]]=[hq[c],hq[p]]; c=p; } };
  const pop=()=>{ const top=hq[0], last=hq.pop(); if(hq.length){ hq[0]=last; let c=0; for(;;){ const l=2*c+1,r=l+1; let m=c; if(l<hq.length&&hq[l][0]<hq[m][0]) m=l; if(r<hq.length&&hq[r][0]<hq[m][0]) m=r; if(m===c) break; [hq[m],hq[c]]=[hq[c],hq[m]]; c=m; } } return top; };
  const hh=k=>Math.hypot((k/nx|0)-bi,(k%nx)-bj);
  g[start]=0; cost[start]=Math.min(cost[start],3); cost[goal]=Math.min(cost[goal],3); push(start,hh(start));
  const D=[[1,0,1],[-1,0,1],[0,1,1],[0,-1,1],[1,1,1.414],[1,-1,1.414],[-1,1,1.414],[-1,-1,1.414]];
  let it=0;
  while(hq.length&&it++<400000){ const [,k]=pop(); if(done[k]) continue; done[k]=1; if(k===goal) break;
    const i=k/nx|0, j=k%nx;
    for(const [di,dj,w] of D){ const ii=i+di, jj=j+dj; if(ii<0||jj<0||ii>=ny||jj>=nx) continue; const q=ii*nx+jj, c=cost[q]; if(c===Infinity||done[q]) continue;
      if(di&&dj&&(cost[i*nx+jj]===Infinity||cost[ii*nx+j]===Infinity)) continue;      /* jangan memotong sudut daratan */
      const ng=g[k]+w*c; if(ng<g[q]){ g[q]=ng; from[q]=k; push(q,ng+hh(q)); } } }
  if(from[goal]<0&&goal!==start) return null;
  const path=[]; for(let k=goal;k>=0;k=from[k]){ path.push({lat:s0+(k/nx|0)*cell,lon:w0+(k%nx)*cell}); if(k===start) break; }
  path.reverse(); path[0]={lat:A.lat,lon:A.lon}; path[path.length-1]={lat:B.lat,lon:B.lon};
  /* sederhanakan: dari tiap titik, loncat ke titik terjauh yang garisnya masih aman */
  const ok=(P,Q)=>{ const sc=nvScan(P,Q); return sc.landKm<=0.02&&sc.shoalKm<=0.1; }, W=[]; let cur=0;
  while(cur<path.length-1){ let nxt=cur+1; for(let k=path.length-1;k>cur+1;k--){ if(ok(path[cur],path[k])){ nxt=k; break; } } if(nxt<path.length-1) W.push(path[nxt]); cur=nxt; }
  return W;
}
function nvDetour(){
  const c=nv.check; if(!c) return false;
  const start=nv.pos?{lat:nv.pos.lat,lon:nv.pos.lon}:nv.legStart, pts=[start].concat(nv.route.slice(nv.i));
  const k=c.legs.findIndex(l=>l.landKm>0.1||l.shoalKm>0.2); if(k<0) return false;
  const W=nvPath(pts[k],pts[k+1]);
  if(!W){ nv.msgT=Date.now(); nv.msg='Jalur aman otomatis tidak ditemukan (data kedalaman kurang atau tujuan terkurung daratan). Tambah titik singgah sendiri dengan mengetuk peta.'; nvCard(); return false; }
  if(!W.length){ nv.msgT=Date.now(); nv.check=null; nvCheck(); nv.msg=nv.check&&nvUnk(nv.check)?'Tidak ditemukan daratan di bagian yang ada datanya, tetapi sebagian rute belum bisa dicek.':'Garis lurus sudah aman setelah dicek ulang.'; nvCard(); return true; }
  nv.route.splice(nv.i+k,0,...W.map((w,n)=>({lat:w.lat,lon:w.lon,n:'Titik belok '+(n+1),auto:1})));
  nv.msgT=Date.now(); nv.msg='Ditambahkan '+W.length+' titik belok memutari daratan/perairan dangkal.';
  nv.check=null; nvCheck(); nvDraw(true); nvHud(); return true;
}

/* ---------- Gambar di peta ---------- */
function nvDraw(fit){
  const map=pm.map; if(!map) return;
  if(!nv.layer) nv.layer=L.layerGroup().addTo(map); nv.layer.clearLayers();
  const P=nv.pos, T=nvLeg();
  if(nv.track&&nv.track.pts.length>1) L.polyline(nv.track.pts.map(x=>[x[0],x[1]]),{color:'#EE4129',weight:3,opacity:.8,interactive:false}).addTo(nv.layer);
  if(nv.showTrack&&nv.showTrack.length>1) L.polyline(nv.showTrack,{color:'#B5651D',weight:3,dashArray:'2 6',interactive:false}).addTo(nv.layer);
  if(nv.jk){ L.circle([nv.jk.lat,nv.jk.lon],{radius:nv.jk.r,color:'#EE4129',weight:2,dashArray:'4 4',fillOpacity:.06,interactive:false}).addTo(nv.layer); }
  if(nv.route.length){
    const rest=nv.route.slice(nv.i), head=P?[P.lat,P.lon]:nv.legStart?[nv.legStart.lat,nv.legStart.lon]:null;
    if(head) L.polyline([head,[T.lat,T.lon]],{color:'#18412D',weight:4,opacity:.95,interactive:false}).addTo(nv.layer);
    if(rest.length>1) L.polyline(rest.map(w=>[w.lat,w.lon]),{color:'#18412D',weight:3,dashArray:'8 8',opacity:.8,interactive:false}).addTo(nv.layer);
    (nv.hazard||[]).forEach(h=>L.polyline([[h.a.lat,h.a.lon],[h.b.lat,h.b.lon]],{color:h.t==='darat'?'#EE4129':'#D9A13B',weight:7,opacity:.85,interactive:false}).addTo(nv.layer));
    nv.route.forEach((w,k)=>{ if(k<nv.i) return; L.marker([w.lat,w.lon],{keyboard:false,interactive:false,icon:L.divIcon({className:'nv-wp'+(k===nv.route.length-1?' nv-end':''),iconSize:[26,26],iconAnchor:[13,13],html:'<span>'+(k===nv.route.length-1?'⚑':(k+1))+'</span>'})}).addTo(nv.layer); });
  }
  if(P){ L.circle([P.lat,P.lon],{radius:Math.min(P.acc||0,500),color:'#2F6FB2',weight:1,fillOpacity:.08,interactive:false}).addTo(nv.layer);
    const hd=P.hd!=null?P.hd:null;
    L.marker([P.lat,P.lon],{keyboard:false,interactive:false,zIndexOffset:1000,icon:L.divIcon({className:'nv-me',iconSize:[30,30],iconAnchor:[15,15],html:hd!=null?'<svg viewBox="0 0 30 30" width="30" height="30" style="transform:rotate('+Math.round(hd)+'deg)" aria-hidden="true"><path d="M15 2 L24 26 L15 20 L6 26 Z" fill="#2F6FB2" stroke="#fff" stroke-width="2"/></svg>':'<span class="nv-dot"></span>'})}).addTo(nv.layer);
    if(nv.route.length&&nv.follow&&!fit){ const b=map.getBounds().pad(-0.15); if(!b.contains([P.lat,P.lon])) map.panTo([P.lat,P.lon],{animate:true}); } }
  if(fit&&nv.route.length){ const pts=nv.route.slice(nv.i).map(w=>[w.lat,w.lon]); if(P) pts.push([P.lat,P.lon]); if(pts.length>1) map.fitBounds(pts,{padding:[50,50],maxZoom:13}); else map.setView(pts[0],Math.max(map.getZoom(),12)); }
}
function nvSavedDraw(){
  const map=pm.map; if(!map) return;
  if(!nv.saveLayer) nv.saveLayer=L.layerGroup().addTo(map); nv.saveLayer.clearLayers();
  const dm=nvDermaga();
  nvSaved().forEach(s=>L.marker([s.lat,s.lon],{title:s.n,icon:L.divIcon({className:'nv-sv',iconSize:[24,24],iconAnchor:[12,12],html:'<span>★</span>'})}).bindPopup(nvPopActs(s.lat,s.lon,s.n,s.id),{maxWidth:240}).addTo(nv.saveLayer));
  if(dm) L.marker([dm.lat,dm.lon],{title:dm.n,icon:L.divIcon({className:'nv-sv nv-dm',iconSize:[24,24],iconAnchor:[12,12],html:'<span>⚓</span>'})}).bindPopup(nvPopActs(dm.lat,dm.lon,dm.n,null,true),{maxWidth:240}).addTo(nv.saveLayer);
}
/* Tombol di popup (Leaflet menahan klik di popup, jadi ditangkap di fase capture) */
function nvPopActs(lat,lon,n,id,isDm){
  const a=(act,t,extra)=>'<button type="button" data-act="'+act+'" data-lat="'+(+lat).toFixed(6)+'" data-lon="'+(+lon).toFixed(6)+'" data-n="'+esc(n||'')+'"'+(extra||'')+'>'+t+'</button>';
  return '<div class="pop">'+(n?'<b>'+esc(n)+'</b>':'')+'<div class="pop-act">'+a('nv-go','➤ Tuju titik ini')+(nv.route.length?a('nv-via','+ Tambah ke rute'):'')+(id?a('nv-del','Hapus',' data-id="'+id+'"'):isDm?'':a('nv-save','★ Simpan'))+(!isDm?a('nv-dm','⚓ Jadikan dermaga'):'')+'</div></div>';
}
function nvTapActs(lat,lon,n){ const L0={'nv-go':'➤ Tuju titik ini','nv-via':'+ Tambah ke rute','nv-save':'★ Simpan','nv-dm':'⚓ Jadikan dermaga'};
  return '<div class="pop-act">'+Object.keys(L0).filter(x=>x!=='nv-via'||nv.route.length).map(act=>'<button type="button" data-act="'+act+'" data-lat="'+(+lat).toFixed(6)+'" data-lon="'+(+lon).toFixed(6)+'"'+(n?' data-n="'+esc(n)+'"':'')+'>'+L0[act]+'</button>').join('')+'</div>'; }

/* ---------- Panel arah (HUD) di atas peta, tetap terlihat saat layar penuh ---------- */
function nvHudEl(){
  let el=document.getElementById('nv-hud');
  if(!el&&pm.map){ const C=L.Control.extend({options:{position:'topright'},onAdd(){ const d=L.DomUtil.create('div','nv-hud'); d.id='nv-hud'; d.setAttribute('role','status'); d.setAttribute('aria-live','polite'); L.DomEvent.disableClickPropagation(d); L.DomEvent.disableScrollPropagation(d); return d; }}); new C().addTo(pm.map); el=document.getElementById('nv-hud'); }
  return el;
}
function nvHud(){
  const el=nvHudEl(); if(!el) return;
  const T=nvLeg(), P=nv.pos, rec=nv.track&&nv.track.on; { const x=$('#peta-box'); if(x&&x.classList.contains('nav-on')!==!!T){ x.classList.toggle('nav-on',!!T); if(pm.map) pm.map.invalidateSize(); } }
  if(!T&&!rec){ el.hidden=true; el.innerHTML=''; return; }
  el.hidden=false; let h='';
  if(T){
    const ib=(act,ic,lb,pr)=>'<button type="button" class="nv-x" data-act="'+act+'" aria-label="'+lb+'" title="'+lb+'"'+(pr!=null?' aria-pressed="'+pr+'"':'')+'>'+ic+'</button>';
    h+='<div class="nv-top"><span class="nv-to">➤ '+esc(T.n)+(nv.route.length>1?' <small>('+(nv.i+1)+'/'+nv.route.length+')</small>':'')+'</span>'+ib('nv-kompas','🧭','Mode kompas',nv.compass)+ib('nv-pulang','⚓','Pulang ke dermaga')+ib('nv-ikut','◎','Peta mengikuti posisi',nv.follow)+ib('nv-mini',nv.mini?'▾':'▴',nv.mini?'Buka panel arah':'Lipat panel arah')+ib('nv-stop','✕','Hentikan navigasi')+'</div>';
    if(nv.mini&&P){ const km=haversineKm(P.lat,P.lon,T.lat,T.lon), br=nvBear(P.lat,P.lon,T.lat,T.lon); h+='<p class="nv-line"><b>'+Math.round(br)+'° '+nvMata(br)+' · '+kmTxt(km)+'</b>'+(nv.arrived?' · tiba':'')+'</p>'; el.innerHTML=h; return; }
    if(!P) h+='<p class="nv-wait">'+esc(nv.msg||'Menunggu sinyal GPS…')+'</p>';
    else{
      const km=haversineKm(P.lat,P.lon,T.lat,T.lon), br=nvBear(P.lat,P.lon,T.lat,T.lon), mag=(br-nvDecl(P.lat,P.lon)+360)%360;
      let totKm=km; for(let k=nv.i;k<nv.route.length-1;k++) totKm+=haversineKm(nv.route[k].lat,nv.route[k].lon,nv.route[k+1].lat,nv.route[k+1].lon);
      const v=nvMoving()?nvSpeed():nvSet().speed, min=Math.round(totKm/v*60), eta=new Date(Date.now()+min*60000);
      h+='<div class="nv-big"><div><b>'+Math.round(br)+'°</b><small>'+nvMata(br)+' · kompas '+Math.round(mag)+'°</small></div><div><b>'+kmTxt(km)+'</b><small>'+(nv.route.length-nv.i>1?'total '+kmTxt(totKm):'jarak')+'</small></div><div><b>'+(nv.arrived?'tiba':min<60?min+' mnt':Math.floor(min/60)+' j '+(min%60)+' m')+'</b><small>'+(nv.arrived?'':'tiba '+pad(eta.getHours())+'.'+pad(eta.getMinutes())+(nvMoving()?'':' · '+nvSet().speed+' km/j'))+'</small></div></div>';
      const sp=nvSpeed(); let line=[];
      line.push(sp!=null?'Laju '+fx1(sp,0)+' km/j':'Diam');
      if(P.hd!=null&&nvMoving()){ const turn=((br-P.hd+540)%360)-180; line.push('Arah gerak '+Math.round(P.hd)+'°'); line.push(Math.abs(turn)<10?'<b>lurus</b>':'<b>belok '+(turn>0?'kanan':'kiri')+' '+Math.round(Math.abs(turn))+'°</b>'); }
      if(nv.legStart){ const x=nvXte(nv.legStart,T,P); if(Math.abs(x)>=30) line.push('<span class="nv-xte">melenceng '+kmTxt(Math.abs(x)/1000)+' ke '+(x>0?'kanan':'kiri')+'</span>'); }
      if((P.acc||0)>30) line.push('<span class="nv-xte">GPS ±'+Math.round(P.acc)+' m</span>');
      h+='<p class="nv-line">'+line.join(' · ')+'</p>';
      if(nv.msg&&Date.now()-(nv.msgT||0)<8000) h+='<p class="nv-msg">'+esc(nv.msg)+'</p>';
      if(nv.check&&nv.check.land) h+='<p class="nv-warn">⚠ Melewati daratan: lihat kartu Navigasi</p>'; else if(nv.check&&nv.check.shoal) h+='<p class="nv-warn">⚠ Melewati perairan dangkal (&lt;5 m)</p>'; else if(nv.check&&nvUnk(nv.check)) h+='<p class="nv-warn">⚠ Rute belum bisa dicek: data kedalaman tidak ada</p>';
    }
  }
  if(rec){ const t=nv.track; h+='<p class="nv-rec"><span class="nv-recdot" aria-hidden="true"></span>Merekam jejak · '+kmTxt(t.km)+' · '+Math.round((Date.now()-t.t0)/60000)+' mnt'+(T?'':' <button type="button" data-act="nv-rec">Berhenti</button>')+'</p>'; }
  el.innerHTML=h;
}

/* ---------- Mode kompas ---------- */
function nvCompassEl(){
  let el=document.getElementById('nv-kompas'); const box=$('#peta-box');
  if(!el&&box){ el=document.createElement('div'); el.id='nv-kompas'; el.className='nv-kompas'; el.hidden=true; el.setAttribute('role','dialog'); el.setAttribute('aria-label','Kompas navigasi'); box.appendChild(el); }
  return el;
}
function nvHeading(){ const P=nv.pos; if(P&&P.hd!=null&&nvMoving()) return {h:P.hd,src:'arah gerak GPS'}; if(nv.devHead!=null) return {h:nv.devHead,src:'sensor kompas HP'}; return null; }
function nvCompass(){
  const el=nvCompassEl(); if(!el) return;
  if(!nv.compass||!nvLeg()){ el.hidden=true; return; }
  el.hidden=false; const T=nvLeg(), P=nv.pos;
  if(!P){ el.innerHTML='<button type="button" class="nv-kx" data-act="nv-kompas" aria-label="Tutup kompas">✕</button><p class="nv-kmsg">Menunggu sinyal GPS…</p>'; return; }
  const br=nvBear(P.lat,P.lon,T.lat,T.lon), H=nvHeading(), km=haversineKm(P.lat,P.lon,T.lat,T.lon);
  const rot=H?((br-H.h+540)%360)-180:br, turn=H?rot:null;
  el.innerHTML='<button type="button" class="nv-kx" data-act="nv-kompas" aria-label="Tutup kompas">✕</button>'
    +'<div class="nv-dial'+(H?'':' nv-north')+'"><svg viewBox="0 0 200 200" width="240" height="240" aria-hidden="true"><circle cx="100" cy="100" r="92" fill="#F6F0E1" stroke="#18412D" stroke-width="3"/>'
    +(H?'':'<text x="100" y="26" text-anchor="middle" font-size="18" font-weight="700" fill="#EE4129">U</text>')
    +'<g style="transform:rotate('+Math.round(rot)+'deg);transform-origin:100px 100px;transition:transform .4s"><path d="M100 22 L128 120 L100 104 L72 120 Z" fill="#18412D"/><circle cx="100" cy="100" r="8" fill="#EE4129"/></g></svg></div>'
    +'<p class="nv-kbig">'+kmTxt(km)+' · '+Math.round(br)+'° '+nvMataP(br)+'</p>'
    +'<p class="nv-kturn">'+(turn==null?'Arah belum diketahui: panah menunjuk tujuan dengan <b>utara di atas</b>. Bergeraklah agar arah gerak GPS terbaca.':Math.abs(turn)<10?'<b>Lurus</b> ke depan':'Belok <b>'+(turn>0?'kanan':'kiri')+' '+Math.round(Math.abs(turn))+'°</b>')+'</p>'
    +'<p class="nv-ksrc">'+(H?'Acuan arah: '+H.src+(H.src.includes('sensor')?' (bisa meleset karena guncangan dan logam perahu)':''):'')+'</p>';
}
async function nvCompassToggle(){
  nv.compass=!nv.compass;
  if(nv.compass&&!nv.oriOn){
    try{ if(window.DeviceOrientationEvent&&typeof DeviceOrientationEvent.requestPermission==='function') await DeviceOrientationEvent.requestPermission(); }catch(_){}
    const on=e=>{ let h=null; if(e.webkitCompassHeading!=null) h=e.webkitCompassHeading; else if(e.absolute&&e.alpha!=null) h=360-e.alpha; if(h==null) return; const ang=(screen.orientation&&screen.orientation.angle)||window.orientation||0; nv.devHead=(h+ang+360)%360; if(nv.compass) nvCompass(); };
    window.addEventListener('deviceorientationabsolute',on); window.addEventListener('deviceorientation',on); nv.oriOn=true;
  }
  nvCompass(); nvHud();
}

/* ---------- Titik tersimpan dan dermaga ---------- */
const nvPenuh=()=>{ nv.msgT=Date.now(); nv.msg=PENUH; };
const nvSaved=()=>store.get('titik')||[];
function nvSave(lat,lon,n){ const L0=nvSaved(); const k=L0.length+1; L0.push({id:Date.now().toString(36),n:n||('Titik '+k),lat:+lat,lon:+lon,t:Date.now()}); if(!store.set('titik',L0)) nvPenuh(); nvSavedDraw(); nvCard(); }
function nvDel(id){ store.set('titik',nvSaved().filter(x=>x.id!==id)); nvSavedDraw(); nvCard(); if(pm.map) pm.map.closePopup(); }
function nvRename(id,n){ const L0=nvSaved(); const s=L0.find(x=>x.id===id); if(s&&n.trim()){ s.n=n.trim().slice(0,40); if(!store.set('titik',L0)){ nvPenuh(); nvCard(); } nvSavedDraw(); } }
function nvDermaga(){ const d=store.get('dermaga'); if(d) return d; const sp=st.spot; return sp?{lat:sp.la,lon:sp.lo,n:'Dermaga '+sp.n,def:1}:null; }
function nvSetDermaga(lat,lon,n){ if(!store.set('dermaga',{lat:+lat,lon:+lon,n:n&&!/^Titik /.test(n)?n:'Dermaga saya'})) nvPenuh(); nvSavedDraw(); nvCard(); if(pm.map) pm.map.closePopup(); }

/* ---------- Rekam jejak ---------- */
function nvTrackToggle(){
  if(nv.track&&nv.track.on){ nvTrackStop(); return; }
  nv.track={on:true,t0:Date.now(),pts:[],km:0}; nvWatch(true); nvWake(true); nvHud(); nvCard();
}
function nvTrackAdd(P){
  const t=nv.track; if(!t||!t.on||(P.acc&&P.acc>50)) return;
  const last=t.pts[t.pts.length-1];
  if(last){ const d=haversineKm(last[0],last[1],P.lat,P.lon); if(d*1000<15) return; t.km+=d; }
  t.pts.push([+P.lat.toFixed(6),+P.lon.toFixed(6),P.t]); if(t.pts.length%5===0) store.set('jejakAktif',t);
}
function nvTrackStop(){
  const t=nv.track; if(!t) return; t.on=false; store.set('jejakAktif',null);
  if(t.pts.length>=2){ const L0=store.get('jejak')||[]; const d=new Date(t.t0);
    /* ringkas sampai paling banyak 2.000 titik tanpa memotong ujung jejak */
    let tol=0.00002, pts=nvSimplify(t.pts,tol); while(pts.length>2000){ tol*=1.6; pts=nvSimplify(t.pts,tol); }
    const J={id:Date.now().toString(36),n:'Jejak '+d.getDate()+' '+BLN[d.getMonth()]+' '+pad(d.getHours())+'.'+pad(d.getMinutes()),t0:t.t0,t1:Date.now(),km:t.km,pts};
    if(!store.set('jejak',[J].concat(L0).slice(0,30))){ nvGpxUnduh(J); nv.msgT=Date.now(); nv.msg='Penyimpanan penuh: jejak ini tidak masuk daftar, tetapi diunduh sebagai berkas GPX. Hapus jejak lama untuk memberi ruang.'; } }
  nv.track=null; nvWatch(false); if(!nv.route.length&&!nv.jk) nvWake(false); nvDraw(); nvHud(); nvCard();
}
/* Douglas-Peucker sederhana (toleransi dalam derajat) */
function nvSimplify(P,tol){
  if(P.length<3) return P.slice(); const keep=new Uint8Array(P.length); keep[0]=keep[P.length-1]=1; const st0=[[0,P.length-1]];
  while(st0.length){ const [a,b]=st0.pop(); let md=0,mi=-1; const ax=P[a][1],ay=P[a][0],bx=P[b][1],by=P[b][0],dx=bx-ax,dy=by-ay,L2=dx*dx+dy*dy||1e-12;
    for(let i=a+1;i<b;i++){ const t=Math.max(0,Math.min(1,((P[i][1]-ax)*dx+(P[i][0]-ay)*dy)/L2)), d=Math.hypot(P[i][1]-(ax+t*dx),P[i][0]-(ay+t*dy)); if(d>md){ md=d; mi=i; } }
    if(md>tol){ keep[mi]=1; st0.push([a,mi],[mi,b]); } }
  return P.filter((_,i)=>keep[i]);
}
function nvTrackRoute(id,rev){
  const J=(store.get('jejak')||[]).find(x=>x.id===id); if(!J) return;
  let pts=J.pts.slice(); if(rev) pts.reverse();
  let tol=0.0002, s=nvSimplify(pts,tol); while(s.length>15&&tol<0.05){ tol*=1.8; s=nvSimplify(pts,tol); }
  const W=s.slice(1).map((p,k,a)=>({lat:p[0],lon:p[1],n:k===a.length-1?(rev?'Awal '+J.n:'Akhir '+J.n):'Singgah '+(k+1)}));
  nv.showTrack=pts.map(p=>[p[0],p[1]]);
  nv.route=W; nv.i=0; nv.legStart=nv.pos?{lat:nv.pos.lat,lon:nv.pos.lon}:null; nv.arrived=false; nv.check=null;
  nvWatch(true); nvWake(true); if(nv.pos) nvCheck(); nvDraw(true); nvHud(); nvCard();
}
function nvGpx(id){ const J=(store.get('jejak')||[]).find(x=>x.id===id); if(J) nvGpxUnduh(J); }
function nvGpxUnduh(J){
  const x='<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Samudra" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>'+esc(J.n)+'</name><trkseg>'
    +J.pts.map(p=>'<trkpt lat="'+p[0]+'" lon="'+p[1]+'">'+(p[2]?'<time>'+new Date(p[2]).toISOString()+'</time>':'')+'</trkpt>').join('')+'</trkseg></trk></gpx>';
  const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([x],{type:'application/gpx+xml'})); a.download=J.n.replace(/[^\w\- ]+/g,'').replace(/\s+/g,'-')+'.gpx'; document.body.appendChild(a); a.click(); a.remove();
}

/* ---------- Kartu Navigasi di bawah peta (pindah ke panel bawah saat layar penuh) ---------- */
function nvCard(){
  const el=document.getElementById('nav-card'); if(!el) return;
  const T=nvLeg(), c=nv.check, S=nvSaved(), J=store.get('jejak')||[], dm=nvDermaga(), X=typeof xtNow==='function'?xtNow():null;
  let h='<div class="bm-h"><h2>Navigasi</h2><span class="xs muted">bantu arah, bukan alat navigasi resmi</span></div>';
  if(!T) h+='<p class="sm">Ketuk titik di peta lalu pilih <b>➤ Tuju titik ini</b>. Arah, jarak, dan perkiraan waktu tiba dihitung dari posisi GPS Anda.</p>';
  /* rute */
  if(nv.route.length){
    h+='<div class="up-sub">Rute</div><ol class="nv-rl">'+nv.route.map((w,k)=>'<li class="'+(k<nv.i?'nv-done':k===nv.i?'nv-cur':'')+'"><span>'+esc(w.n)+(k<nv.i?' ✓':'')+'</span><span class="nv-rb">'+(k>nv.i?'<button type="button" data-act="nv-up" data-k="'+k+'" aria-label="Naikkan '+esc(w.n)+'">▲</button>':'')+(nv.route.length>1&&k>=nv.i?'<button type="button" data-act="nv-rm" data-k="'+k+'" aria-label="Hapus '+esc(w.n)+' dari rute">✕</button>':'')+'</span></li>').join('')+'</ol>';
    if(c){ const legs=c.legs;
      if(c.land) h+='<p class="nv-bad">⚠ Rute melewati <b>daratan</b> sepanjang ±'+kmTxt(legs.reduce((a,l)=>a+l.landKm,0))+' (garis merah di peta).</p><div class="actions"><button type="button" data-act="nv-belok">Cari titik belok otomatis</button></div>';
      if(c.shoal) h+='<p class="nv-warn2">⚠ Melewati perairan <b>dangkal (&lt;5 m)</b> sepanjang ±'+kmTxt(legs.reduce((a,l)=>a+l.shoalKm,0))+' (garis kuning). Waspadai karang dan ombak pecah.</p>'+(c.land?'':'<div class="actions"><button type="button" data-act="nv-belok">Cari jalur lebih dalam</button></div>');
      const unk=nvUnk(c);
      if(unk) h+='<p class="nv-warn2"><b>⚠ '+(c.unkKm>=c.km*0.95||c.km-c.unkKm<0.7?'Rute ini belum bisa dicek':'Sebagian rute belum bisa dicek')+'.</b> Tidak ada data kedalaman untuk ±'+kmTxt(c.unkKm)+' dari '+kmTxt(c.km)+'. Bisa ada daratan atau karang di bagian itu. Geser peta ke sepanjang rute, lalu tekan Cek ulang rute.</p>';
      if(!unk&&!c.land&&!c.shoal) h+='<p class="nv-ok">✓ Garis rute aman dari daratan dan perairan dangkal'+(isFinite(c.min)?'; kedalaman terdangkal ±'+Math.round(c.min).toLocaleString('id-ID')+' m':'')+'.</p>';
      h+='<p class="xs muted">Cek tiap ±100 m dengan data kedalaman BATNAS/ETOPO (sel ±180–450 m). Karang kecil dan bagan bisa tidak terlihat.'+(pm.grid&&pm.grid.src?' <b>Saat ini memakai data cadangan NCEI: tepi pantai bisa terbaca lebih dalam dari sebenarnya.</b>':'')+'</p>';
    } else h+='<p class="xs muted">Cek rute dijalankan setelah posisi GPS didapat.</p>';
    if(X&&X.bm&&X.bm.warn&&Date.now()<X.bm.warn.to) h+='<p class="nv-warn2">⚠ Peringatan BMKG: gelombang '+esc(X.bm.warn.label.toLowerCase())+' ('+X.bm.warn.range+') di '+esc(X.bm.p?X.bm.p.name:'perairan ini')+'. Cek menu Cuaca.</p>';
    h+='<div class="actions"><button type="button" data-act="nv-cek">Cek ulang rute</button><button type="button" data-act="nv-stop">Hentikan navigasi</button></div>';
  }
  if(nv.msg) h+='<p class="nv-msg">'+esc(nv.msg)+'</p>';
  /* pulang & jejak */
  h+='<div class="actions"><button type="button" data-act="nv-pulang">⚓ Pulang ke '+esc(dm?dm.n:'dermaga')+'</button><button type="button" data-act="nv-rec">'+(nv.track&&nv.track.on?'■ Berhenti merekam':'● Rekam jejak')+'</button><button type="button" data-act="nv-savepos">★ Simpan posisi saya</button><button type="button" class="sos-b" data-act="sos">SOS</button></div>';
  if(dm&&dm.def) h+='<p class="xs muted">Dermaga diambil dari titik terpilih. Ketuk titik di peta atau tanda bintang lalu pilih “Jadikan dermaga” untuk menggantinya.</p>';
  h+=jkKartu();
  /* titik tersimpan */
  if(S.length) h+='<div class="up-sub">Titik tersimpan ('+S.length+')</div><ul class="nv-list">'+S.map(s=>'<li><input class="nv-name" data-id="'+s.id+'" value="'+esc(s.n)+'" maxlength="40" aria-label="Nama titik"><span class="xs muted">'+(nv.pos?kmTxt(haversineKm(nv.pos.lat,nv.pos.lon,s.lat,s.lon)):s.lat.toFixed(3)+', '+s.lon.toFixed(3))+'</span><span class="nv-rb"><button type="button" data-act="nv-go" data-lat="'+s.lat+'" data-lon="'+s.lon+'" data-n="'+esc(s.n)+'" aria-label="Tuju '+esc(s.n)+'">➤</button>'+(nv.route.length?'<button type="button" data-act="nv-via" data-lat="'+s.lat+'" data-lon="'+s.lon+'" data-n="'+esc(s.n)+'" aria-label="Tambah '+esc(s.n)+' ke rute">+</button>':'')+'<button type="button" data-act="nv-del" data-id="'+s.id+'" aria-label="Hapus '+esc(s.n)+'">✕</button></span></li>').join('')+'</ul>';
  /* jejak tersimpan */
  if(J.length) h+='<div class="up-sub">Jejak tersimpan ('+J.length+')</div><ul class="nv-list">'+J.slice(0,10).map(j=>'<li><span><b>'+esc(j.n)+'</b><br><span class="xs muted">'+kmTxt(j.km)+' · '+Math.round((j.t1-j.t0)/60000)+' mnt</span></span><span class="nv-rb"><button type="button" data-act="nv-jlihat" data-id="'+j.id+'">Lihat</button><button type="button" data-act="nv-julang" data-id="'+j.id+'">Ulangi</button><button type="button" data-act="nv-jbalik" data-id="'+j.id+'" title="Ikuti jejak dari ujung ke awal">Balik</button><button type="button" data-act="nv-jgpx" data-id="'+j.id+'">GPX</button><button type="button" data-act="nv-jdel" data-id="'+j.id+'" aria-label="Hapus '+esc(j.n)+'">✕</button></span></li>').join('')+'</ul>';
  el.innerHTML=h;
}

/* ---------- Penanganan klik (fase capture agar tombol di popup Leaflet juga tertangkap) ---------- */
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-act^="nv-"]'); if(!b) return;
  e.preventDefault(); e.stopPropagation();
  const d=b.dataset, act=d.act;
  if(act==='nv-go') nvGo(d.lat,d.lon,d.n);
  else if(act==='nv-via'){ nvGo(d.lat,d.lon,d.n,true); }
  else if(act==='nv-save'){ nvSave(d.lat,d.lon,d.n||null); if(pm.map) pm.map.closePopup(); const s=$('#tp-st'); if(s&&b.id==='tp-save') s.textContent='Titik tersimpan. Lihat daftarnya di kartu Navigasi di bawah.'; }
  else if(act==='nv-del') nvDel(d.id);
  else if(act==='nv-dm') nvSetDermaga(d.lat,d.lon,d.n);
  else if(act==='nv-stop') nvStop();
  else if(act==='nv-mini'){ nv.mini=!nv.mini; nvHud(); }
  else if(act==='nv-pulang'){ const dm=nvDermaga(); if(dm) nvGo(dm.lat,dm.lon,dm.n); else { nv.msgT=Date.now(); nv.msg='Pilih titik mancing dulu atau tetapkan dermaga.'; nvCard(); } }
  else if(act==='nv-kompas') nvCompassToggle();
  else if(act==='nv-ikut'){ nv.follow=!nv.follow; if(nv.follow&&nv.pos&&pm.map) pm.map.panTo([nv.pos.lat,nv.pos.lon]); nvHud(); }
  else if(act==='nv-cek'){ nv.check=null; nvCheck(); }
  else if(act==='nv-belok') nvDetour();
  else if(act==='nv-up'){ const k=+d.k; if(k>nv.i){ const t=nv.route[k]; nv.route[k]=nv.route[k-1]; nv.route[k-1]=t; nv.check=null; nvCheck(); nvDraw(); nvHud(); nvCard(); } }
  else if(act==='nv-rm'){ const k=+d.k; nv.route.splice(k,1); if(!nv.route.length) nvStop(); else { if(nv.i>=nv.route.length) nv.i=nv.route.length-1; nv.check=null; nvCheck(); nvDraw(); nvHud(); nvCard(); } }
  else if(act==='nv-rec') nvTrackToggle();
  else if(act==='nv-savepos'){ if(nv.pos) nvSave(nv.pos.lat,nv.pos.lon,'Posisi '+pad(new Date().getHours())+'.'+pad(new Date().getMinutes()));
    else if(navigator.geolocation) navigator.geolocation.getCurrentPosition(p=>nvSave(p.coords.latitude,p.coords.longitude,'Posisi '+pad(new Date().getHours())+'.'+pad(new Date().getMinutes())),()=>{ nv.msgT=Date.now(); nv.msg='Posisi GPS belum didapat.'; nvCard(); },{enableHighAccuracy:true,timeout:20000}); }
  else if(act==='nv-jlihat'){ const J=(store.get('jejak')||[]).find(x=>x.id===d.id); if(J&&pm.map){ nv.showTrack=J.pts.map(p=>[p[0],p[1]]); nvDraw(); pm.map.fitBounds(nv.showTrack,{padding:[30,30]}); } }
  else if(act==='nv-julang') nvTrackRoute(d.id,false);
  else if(act==='nv-jbalik') nvTrackRoute(d.id,true);
  else if(act==='nv-jgpx') nvGpx(d.id);
  else if(act==='nv-jdel'){ store.set('jejak',(store.get('jejak')||[]).filter(x=>x.id!==d.id)); nv.showTrack=null; nvDraw(); nvCard(); }
},true);
document.addEventListener('change',e=>{ if(e.target.classList&&e.target.classList.contains('nv-name')) nvRename(e.target.dataset.id,e.target.value); });
setInterval(()=>{ if(nv.track&&nv.track.on) nvHud(); },30000);
function nvSetUI(){ const S=nvSet(), a=$('#nav-speed'), b=$('#nav-radius'), c=$('#nav-suara'); if(a) a.value=S.speed; if(b) b.value=S.radius; if(c) c.checked=!!S.suara; }
document.addEventListener('change',e=>{ const id=e.target.id; if(id!=='nav-speed'&&id!=='nav-radius'&&id!=='nav-suara') return; const S=nvSet();
  if(id==='nav-speed'){ const v=+e.target.value; if(v>=2&&v<=120) S.speed=v; } if(id==='nav-radius'){ const v=+e.target.value; if(v>=20&&v<=2000) S.radius=v; } if(id==='nav-suara') S.suara=e.target.checked;
  store.set('navSet',S); nvSetUI(); nvHud(); });
nvSetUI();
function nvInit(){ nvHudEl();
  if(location.hash==='#uji') window.__nv=nv;
  /* popup jangan tertutup panel arah: geser peta bila bertumpuk */
  if(pm.map&&!nv.popHook){ nv.popHook=1; pm.map.on('popupopen',e=>{ const h=document.getElementById('nv-hud'), pp=e.popup; if(!pp||!pp.options) return;
    const top=h&&!h.hidden?Math.max(12,h.getBoundingClientRect().bottom-pm.map.getContainer().getBoundingClientRect().top+8):12;
    pp.options.autoPan=true; pp.options.autoPanPaddingTopLeft=L.point(12,top); pp.options.autoPanPaddingBottomRight=L.point(12,12); if(top>12) pp.update(); }); } nvSavedDraw(); nvCard(); nvHud(); const t=store.get('jejakAktif'); if(t&&t.on&&!nv.track){ nv.track=t; nvWatch(true); } }
