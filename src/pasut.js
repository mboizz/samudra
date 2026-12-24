/* ---------- Tab Pasang surut (30 hari) ---------- */
const ps={versi:0,ambang:0,key:null,loading:false,error:null,model:null,fit:null,day:null,chart:null,off:25200000};
const PS_DAYS=30;
async function loadPasut(force){
  const sp=st.spot; if(!sp){ renderPasut(); return; }
  const la=sp.sla!=null?sp.sla:sp.la, lo=sp.slo!=null?sp.slo:sp.lo;
  const key='pasut:'+sp.id, cached=store.get(key);
  if(cached&&!force&&Date.now()-cached.t<6*3600000){ setPasut(cached.d,key); return; }
  ps.loading=true; ps.error=null; renderPasut();
  try{
    const url=(a,o)=>'https://marine-api.open-meteo.com/v1/marine?latitude='+a.toFixed(4)+'&longitude='+o.toFixed(4)+'&timezone=auto&past_days=92&forecast_days=16&hourly=sea_level_height_msl';
    let d=await getJson(url(la,lo));
    if(!(d.hourly&&(d.hourly.sea_level_height_msl||[]).some(v=>v!=null))){ const s=await nearestSea(la,lo).catch(()=>null); if(s) d=await getJson(url(s.la,s.lo)); }
    if(!(d.hourly&&(d.hourly.sea_level_height_msl||[]).some(v=>v!=null))) throw new Error('data tinggi muka air tidak tersedia untuk titik ini');
    store.set(key,{t:Date.now(),d}); if(!st.spot||'pasut:'+st.spot.id!==key) return; setPasut(d,key);
  }catch(e){
    ps.error=navigator.onLine===false?'Tidak ada sambungan internet.':'Gagal mengambil data pasang surut ('+(e.name==='AbortError'?'waktu habis':e.message)+').';
    if(!st.spot||'pasut:'+st.spot.id!==key) return;
    if(cached) setPasut(cached.d,key);
  }
  ps.loading=false; renderPasut();
}
function setPasut(d,key){
  ps.t=Date.now(); ps.key=key; ps.off=(d.utc_offset_seconds||0)*1000;
  const t=d.hourly.time.map(s=>parseLocal(s)-ps.off), v=d.hourly.sea_level_height_msl;
  const fit=tideFit(t,v);
  /* Koreksi muka air rata-rata (non-pasut): rata-rata bergerak 25 jam dari selisih data model dengan harmonik */
  const res=v.map((y,i)=>y==null?null:y-tidePredict(fit,t[i])), rm=[];
  for(let i=0;i<res.length;i++){ let s=0,n=0; for(let k=Math.max(0,i-12);k<=Math.min(res.length-1,i+12);k++) if(res[k]!=null){s+=res[k];n++;} rm.push(n?s/n:null); }
  const idx=[]; for(let i=0;i<t.length;i++) if(rm[i]!=null&&v[i]!=null) idx.push(i);
  const lastIdx=idx.slice(-72); const tailOff=lastIdx.reduce((a,i)=>a+res[i],0)/Math.max(1,lastIdx.length);
  ps.fit=fit; ps.versi++; ps.ambang=0; ps.tObs=idx.map(i=>t[i]); ps.rm=idx.map(i=>rm[i]); ps.tailOff=tailOff; ps.lastObs=idx.length?t[idx[idx.length-1]]:0;
  ps.loading=false;
  const today=new Date(Date.now()+ps.off).toISOString().slice(0,10);
  if(!st.sel) st.sel=today;
  const ks=kalDiff(st.sel,today); ps.day=ks>=0&&ks<PS_DAYS?st.sel:(!ps.day||ps.day<today?today:ps.day);
  renderPasut();
}
function psOffset(ms){
  const T=ps.tObs; if(!T||!T.length) return 0;
  if(ms>=ps.lastObs) return ps.tailOff;
  if(ms<=T[0]) return ps.rm[0];
  let lo=0,hi=T.length-1; while(hi-lo>1){ const m=(lo+hi)>>1; if(T[m]<=ms) lo=m; else hi=m; }
  const f=(ms-T[lo])/(T[hi]-T[lo]); return ps.rm[lo]+(ps.rm[hi]-ps.rm[lo])*f;
}
const psLag=()=>((st.spot&&st.spot.tc)||0)*60000;
const psH=ms=>{ const t=ms-psLag(); return tidePredict(ps.fit,t)+psOffset(t); };
function psDay(day){
  const t0=Date.parse(day+'T00:00:00Z')-ps.off, pts=[];
  for(let m=t0-60*60000;m<=t0+25*3600000;m+=10*60000) pts.push({t:m,h:psH(m)});
  const turns=tideTurns(pts.map(p=>p.t),pts.map(p=>p.h)).filter(x=>x.t>=t0&&x.t<t0+DAY);
  return {t0,pts:pts.filter(p=>p.t>=t0&&p.t<=t0+DAY),turns};
}
const hm=ms=>{const d=new Date(ms+ps.off);return pad(d.getUTCHours())+'.'+pad(d.getUTCMinutes());};
const m2=v=>(Math.round(v*100)/100).toFixed(2).replace('.',',').replace('-','−');
/* Arus pasang surut diperkirakan dari laju naik-turun air. "Kuat" = minimal 45% dari laju terkuat dalam 30 hari ke depan di titik ini,
   supaya hari berarus lemah (dekat bulan setengah) memang terlihat lemah. */
const PS_KUAT=0.45;
const psSiap=()=>!!(ps.fit&&st.spot&&ps.key==='pasut:'+st.spot.id);
const psLaju=ms=>psH(ms+1800000)-psH(ms-1800000);
function psAmbang(){
  if(!ps.ambang){ const t0=Date.parse(kalToday()+'T00:00:00Z')-ps.off; let mx=0; for(let t=t0;t<=t0+PS_DAYS*DAY;t+=1200000) mx=Math.max(mx,Math.abs(psLaju(t))); ps.ambang=PS_KUAT*mx; }
  return ps.ambang;
}
function psKuat(day){ const t0=Date.parse(day+'T00:00:00Z')-ps.off; return rentangKuat(psLaju,psAmbang(),t0,t0+DAY,600000); }
const rentang=x=>hm(bulat5(x.a))+'–'+(bulat5(x.b)>=Date.parse(ps.day+'T00:00:00Z')-ps.off+DAY?'24.00':hm(bulat5(x.b)));
function renderPasut(){
  const box=$('#pasut'); if(!box) return;
  renderKalender(); if(st.tab!=='pasut') return;   /* grafik hanya digambar saat menunya terbuka */
  if(ps.chart){ ps.chart.destroy(); ps.chart=null; }
  if(!st.spot){ box.innerHTML='<div class="card empty"><p>Pilih titik mancing dulu.</p><div class="actions tengah"><button data-go="seting">Pilih titik</button></div></div>'; return; }
  let h='';
  if(ps.error) h+='<div class="card alert" role="alert"><p class="sm">'+esc(ps.error)+'</p><button data-act="ps-retry">Coba lagi</button></div>';
  if(!psSiap()){ box.innerHTML=h+(ps.loading?'<div class="card empty" role="status"><p>Menghitung pasang surut 30 hari…</p></div>':''); return; }
  const today=kalToday(), d0=Date.parse(today+'T00:00:00Z'); ps.today=today; ps.d0=d0;
  if(!ps.day||ps.day<today||kalDiff(ps.day,today)>=PS_DAYS) ps.day=today;
  h+='<div class="ps-hari" role="group" aria-label="Pilih tanggal">'+Array.from({length:PS_DAYS},(_,i)=>{ const k=kalAdd(today,i), t=tglPendek(k).split(' '); return '<button type="button" data-psday="'+k+'" aria-label="'+esc(tglPanjang(k))+'"><span>'+(i?t[0]:'Ini')+'</span><b>'+t[1]+'</b></button>'; }).join('')+'</div>'
    +'<div id="ps-judul" aria-live="polite"></div>'
    +'<div class="cv tide-cv"><canvas id="ps-chart" role="img" aria-label="Grafik tinggi muka air 30 hari, geser ke kiri atau kanan"></canvas></div>'
    +'<p class="ps-leg"><span><i class="sw-arus"></i>Arus kuat</span><span><i class="sw-fs"></i>Fajar dan senja</span></p><div id="ps-info"></div>'
    +(st.seaNote?'<p class="xs muted" style="margin-top:10px">'+esc(st.seaNote)+'</p>':'');
  box.innerHTML=h;
  psDrawChart();
  psGoDay(ps.day,false,true);
}
function psDrawChart(){
  if(typeof Chart==='undefined') return; const el=$('#ps-chart'); if(!el) return;
  const d0=ps.d0, N=PS_DAYS*24, H=x=>psH(d0-ps.off+x*3600000);
  const pts=[]; for(let x=0;x<=N;x+=1/6) pts.push({x,y:H(x)});
  const turns=tideTurns(pts.map(p=>d0-ps.off+p.x*3600000),pts.map(p=>p.y)).map(t=>({x:(t.t-(d0-ps.off))/3600000,y:t.h,type:t.type}));
  const lk=pts.map((p,i)=>i&&i<pts.length-1?(pts[i+1].y-pts[i-1].y)*3:0), amb=psAmbang(), kuat=[]; { let c=null; pts.forEach((p,i)=>{ const g=Math.abs(lk[i])>=amb?Math.sign(lk[i]):0; if(g&&c&&c.g===g) c.b=p.x; else if(g){ c={a:p.x,b:p.x,g}; kuat.push(c); } else c=null; }); }
  const sp=st.spot, surya=Array.from({length:PS_DAYS},(_,i)=>{ const S=sunTimes(kalAdd(ps.today,i),sp.la,sp.lo,ps.off); return S?[(S.rise+ps.off-d0)/3600000,(S.set+ps.off-d0)/3600000]:[]; }).flat();
  const now=Date.now(), nowX=(now+ps.off-d0)/3600000;
  const bands={id:'bands',beforeDatasetsDraw(ch){ const a=ch.chartArea,x=ch.scales.x,c=ch.ctx; c.save(); c.beginPath(); c.rect(a.left,a.top,a.right-a.left,a.bottom-a.top); c.clip();
      c.fillStyle='#DCC992'; kuat.forEach(k=>{ if(k.b-k.a<0.5) return; const x0=x.getPixelForValue(k.a), x1=x.getPixelForValue(k.b); if(x1>a.left&&x0<a.right) c.fillRect(x0,a.top,x1-x0,a.bottom-a.top); });
      for(let d=1;d<PS_DAYS;d++){ const px=x.getPixelForValue(d*24); if(px>a.left&&px<a.right){ c.strokeStyle='rgba(24,65,45,.45)'; c.lineWidth=1; c.beginPath(); c.moveTo(px,a.top); c.lineTo(px,a.bottom); c.stroke(); } }
      c.restore(); },
    afterDatasetsDraw(ch){ const x=ch.scales.x, y=ch.scales.y, a=ch.chartArea; ch.ctx.fillStyle='#EE4129'; surya.forEach(v=>{ const q=x.getPixelForValue(v); if(q>a.left&&q<a.right) ch.ctx.fillRect(q-13,a.bottom-6,26,6); });
      if(nowX<0||nowX>N) return; const px=x.getPixelForValue(nowX); if(px<a.left||px>a.right) return; const c=ch.ctx, py=y.getPixelForValue(H(nowX));
      c.save(); c.strokeStyle='rgba(24,65,45,.4)'; c.setLineDash([3,3]); c.beginPath(); c.moveTo(px,a.top); c.lineTo(px,a.bottom); c.stroke(); c.setLineDash([]);
      c.fillStyle='#F7F1E2'; c.strokeStyle='#18412D'; c.lineWidth=3; c.beginPath(); c.arc(px,py,7,0,2*Math.PI); c.fill(); c.stroke(); c.restore(); }};
  const hs=pts.map(p=>p.y), ymin=Math.floor((Math.min(...hs)-0.1)*5)/5, ymax=Math.ceil((Math.max(...hs)+0.1)*5)/5;
  ps.chart=new Chart(el,{type:'line',data:{datasets:[
      {data:pts,parsing:false,borderColor:'#18412D',borderWidth:3,pointRadius:0,tension:0,fill:{target:'start',above:'rgba(24,65,45,.15)',below:'rgba(24,65,45,.15)'}},
      {data:turns,parsing:false,showLine:false,pointRadius:4,pointHoverRadius:5,pointBackgroundColor:'#18412D',pointBorderWidth:0}]},
    options:{responsive:true,maintainAspectRatio:false,animation:false,normalized:true,
      plugins:{legend:{display:false},decimation:{enabled:false},tooltip:{callbacks:{
        title:it=>{ if(!it.length) return ''; const x=it[0].parsed.x, dk=new Date(d0+Math.floor(x/24)*DAY).toISOString().slice(0,10); return tglPendek(dk)+' '+hm(d0-ps.off+x*3600000); },
        label:it=>{ if(it.datasetIndex===1){ const t=turns[it.dataIndex]; return (t&&t.type==='pasang'?'Pasang ':'Surut ')+m2(it.parsed.y)+' m'; } const x=it.parsed.x; return [m2(it.parsed.y)+' m'].concat(kuat.some(k=>x>=k.a&&x<=k.b&&k.b-k.a>=0.5)?['Arus kuat']:[]); }}}},
      interaction:{mode:'nearest',axis:'x',intersect:false},
      scales:{x:{type:'linear',min:0,max:24,afterBuildTicks:ax=>{ const t=[]; for(let v=Math.ceil(ax.min/3)*3;v<=ax.max+1e-9;v+=3) t.push({value:v}); ax.ticks=t; },ticks:{autoSkip:false,maxRotation:0,callback:v=>{ if(v%24===0){ return tglPendek(new Date(d0+(v/24)*DAY).toISOString().slice(0,10)); } return v%6===0?pad(v%24)+'.00':''; }},grid:{color:'rgba(24,65,45,.06)'}},
              y:{min:ymin,max:ymax,ticks:{callback:v=>(Math.round(v*10)/10).toFixed(1).replace('.',',').replace('-','−')+' m'},grid:{color:c=>c.tick&&Math.abs(c.tick.value)<1e-9?'rgba(24,65,45,.35)':'rgba(24,65,45,.08)'}}}},
    plugins:[bands]});
  psAttachPan(el);
}
function psSetWindow(min){
  const N=PS_DAYS*24; min=Math.max(0,Math.min(N-24,min)); const ch=ps.chart; if(!ch) return;
  ch.options.scales.x.min=min; ch.options.scales.x.max=min+24; ch.update('none');
  const di=Math.max(0,Math.min(PS_DAYS-1,Math.floor((min+12)/24))), key=new Date(ps.d0+di*DAY).toISOString().slice(0,10);
  if(key!==ps.day){ ps.day=key; psDayInfo(); kalFromPs(key); }
}
function psGoDay(day,smooth,silent){
  const di=Math.round((Date.parse(day+'T00:00:00Z')-ps.d0)/DAY); if(di<0||di>=PS_DAYS) return; ps.day=day;
  psSetWindow(di*24); psDayInfo(); if(!silent) kalFromPs(day);
}
function psAttachPan(el){
  let sx=0,sy=0,smin=0,drag=false,down=false,id=null;
  el.style.touchAction='pan-y';
  el.addEventListener('pointerdown',e=>{ down=true; drag=false; sx=e.clientX; sy=e.clientY; smin=ps.chart.options.scales.x.min; id=e.pointerId; });
  el.addEventListener('pointermove',e=>{ if(!down||e.pointerId!==id) return; const dx=e.clientX-sx, dy=e.clientY-sy;
    if(!drag){ if(Math.abs(dx)>6&&Math.abs(dx)>Math.abs(dy)){ drag=true; try{el.setPointerCapture(id);}catch(_){} el.classList.add('dragging'); try{ ps.chart.tooltip.setActiveElements([],{x:0,y:0}); }catch(_){} ps.chart.options.plugins.tooltip.enabled=false; } else return; }
    const a=ps.chart.chartArea, perPx=24/(a.right-a.left); psSetWindow(smin-dx*perPx); e.preventDefault(); });
  const end=()=>{ down=false; if(drag){ drag=false; el.classList.remove('dragging'); ps.chart.options.plugins.tooltip.enabled=true; } };
  el.addEventListener('pointerup',end); el.addEventListener('pointercancel',end); el.addEventListener('pointerleave',e=>{ if(!drag) down=false; });
  el.addEventListener('wheel',e=>{ if(Math.abs(e.deltaX)>Math.abs(e.deltaY)){ e.preventDefault(); const a=ps.chart.chartArea; psSetWindow(ps.chart.options.scales.x.min+e.deltaX*24/(a.right-a.left)); } },{passive:false});
}
function psDayInfo(){
  const box=$('#ps-info'), jd=$('#ps-judul'); if(!box||!jd) return;
  const day=ps.day, now=Date.now(), isToday=day===ps.today, D=psDay(day), K=psKuat(day);
  document.querySelectorAll('[data-psday]').forEach(b=>{ const on=b.dataset.psday===day; if((b.getAttribute('aria-pressed')==='true')===on&&b.hasAttribute('aria-pressed')) return; b.setAttribute('aria-pressed',on); if(on){ const p=b.parentNode; p.scrollLeft=b.offsetLeft-p.offsetLeft-(p.clientWidth-b.offsetWidth)/2; } });
  let j1,j2;
  if(isToday){
    const a=[],b=[]; for(let m=now-2*600000;m<=now+DAY;m+=600000){a.push(m);b.push(psH(m));}
    const T=tideTurns(a,b), x=T.find(t=>t.t>now), y=x&&T.find(t=>t.t>x.t), dekat=x&&x.t-now<1200000, kini=K.find(k=>now>=k.a&&now<=k.b), lagi=K.find(k=>k.a>now);
    j1=!x?'Tinggi air '+m2(psH(now))+' m':x.type==='pasang'?(dekat?'Air penuh pukul ':'Air naik sampai ')+hm(x.t):(dekat?'Air surut pukul ':'Air turun sampai ')+hm(x.t);
    j2=(kini?'Arus kuat sekarang, sampai '+hm(bulat5(kini.b))+'.':lagi?'Arus kuat lagi '+hm(bulat5(lagi.a))+'.':'Tidak ada arus kuat lagi hari ini.')+(y?' Lalu air '+(y.type==='pasang'?'naik':'turun')+' sampai '+hm(y.t)+'.':'');
  }else{ j1=K.length?'Arus kuat '+rentang(K[0]):'Arus lemah seharian'; j2=K.length>1?'Lalu '+K.slice(1).map(rentang).join(', ')+'.':K.length?'Selebihnya arus lemah.':'Beda pasang dan surut kecil.'; }
  jd.innerHTML='<h1>'+j1+'</h1><p>'+esc(isToday?'':tglPanjang(day)+'. ')+j2+'</p>';
  box.innerHTML='<h2 class="sr">Jam pasang dan surut</h2><ul class="ps-l">'+(D.turns.length?D.turns.map(x=>'<li class="'+x.type+'"><span>'+(x.type==='pasang'?'Pasang':'Surut')+'</span><b class="num">'+hm(x.t)+'</b><span class="num">'+m2(x.h)+' m</span></li>').join(''):'<li><span>Tidak ada puncak pasang atau surut</span></li>')+'</ul>';
}
