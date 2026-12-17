/* ---------- Tab Pasang surut (30 hari) ---------- */
const ps={key:null,loading:false,error:null,model:null,fit:null,day:null,chart:null,off:25200000};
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
  ps.key=key; ps.off=(d.utc_offset_seconds||0)*1000;
  const t=d.hourly.time.map(s=>parseLocal(s)-ps.off), v=d.hourly.sea_level_height_msl;
  const fit=tideFit(t,v);
  /* Koreksi muka air rata-rata (non-pasut): rata-rata bergerak 25 jam dari selisih data model dengan harmonik */
  const res=v.map((y,i)=>y==null?null:y-tidePredict(fit,t[i])), rm=[];
  for(let i=0;i<res.length;i++){ let s=0,n=0; for(let k=Math.max(0,i-12);k<=Math.min(res.length-1,i+12);k++) if(res[k]!=null){s+=res[k];n++;} rm.push(n?s/n:null); }
  const idx=[]; for(let i=0;i<t.length;i++) if(rm[i]!=null&&v[i]!=null) idx.push(i);
  const lastIdx=idx.slice(-72); const tailOff=lastIdx.reduce((a,i)=>a+res[i],0)/Math.max(1,lastIdx.length);
  ps.fit=fit; ps.tObs=idx.map(i=>t[i]); ps.rm=idx.map(i=>rm[i]); ps.tailOff=tailOff; ps.lastObs=idx.length?t[idx[idx.length-1]]:0;
  ps.loading=false;
  const today=new Date(Date.now()+ps.off).toISOString().slice(0,10);
  if(!ps.day||ps.day<today) ps.day=today;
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
function renderPasut(){
  const box=$('#pasut'); if(!box) return;
  if(ps.chart){ ps.chart.destroy(); ps.chart=null; }
  if(!st.spot){ box.innerHTML='<div class="card empty"><p>Pilih titik mancing di menu Pengaturan.</p><div class="actions" style="justify-content:center"><button data-go="seting">Buka Pengaturan</button></div></div>'; return; }
  let h='';
  if(ps.error) h+='<div class="card alert" role="alert"><p class="sm">'+esc(ps.error)+'</p><button data-act="ps-retry">Coba lagi</button></div>';
  if(!ps.fit||ps.key!=='pasut:'+st.spot.id){ box.innerHTML=h+(ps.loading?'<div class="card empty" role="status"><p>Menghitung pasang surut 30 hari…</p></div>':''); return; }
  const now=Date.now(), today=new Date(now+ps.off).toISOString().slice(0,10), d0=Date.parse(today+'T00:00:00Z');
  ps.today=today; ps.d0=d0;
  h+='<nav class="dstrip" aria-label="Pilih tanggal">'+[...Array(PS_DAYS)].map((_,i)=>{ const dd=new Date(d0+i*DAY), key=dd.toISOString().slice(0,10);
     return '<button data-psday="'+key+'" aria-pressed="false"><span class="dn num">'+dd.getUTCDate()+'</span><span class="dw">'+(i===0?'HARI INI':HARI[dd.getUTCDay()].slice(0,3).toUpperCase())+'</span></button>'; }).join('')+'</nav>';
  h+='<section class="card tide-card"><p class="tide-loc"><span aria-hidden="true">📍</span> '+esc(st.spot.n)+'</p>'
    +'<div class="tide-nav"><button class="nav-btn" data-psstep="-1" aria-label="Hari sebelumnya">‹</button><p class="sm tide-date" aria-live="polite"></p><button class="nav-btn" data-psstep="1" aria-label="Hari berikutnya">›</button></div>'
    +'<div class="cv tide-cv"><canvas id="ps-chart" role="img" aria-label="Grafik tinggi muka air 30 hari, geser ke kiri atau kanan"></canvas></div>'
    +'<p class="xs tide-legend"><span class="sw-act" aria-hidden="true"></span> Jam ikan aktif <span class="sw-hi" aria-hidden="true"></span> Pasang <span class="sw-lo" aria-hidden="true"></span> Surut</p>'
    +'<div id="ps-info"></div></section>';
  /* Ringkasan 30 hari */
  const act=psActiveByDay();
  h+='<section class="card"><h2>30 hari</h2><div class="tbl-wrap" style="max-height:none"><table class="ps-tbl"><thead><tr><th scope="col" class="c-dt">Tanggal</th><th scope="col">Surut</th><th scope="col">Pasang</th><th scope="col">Rentang</th><th scope="col">Ikan aktif</th></tr></thead><tbody>'
    +[...Array(PS_DAYS)].map((_,i)=>{ const key=new Date(d0+i*DAY).toISOString().slice(0,10), X=psDay(key), hs=X.pts.map(p=>p.h);
        const f=a=>a.map(x=>'<span class="num">'+hm(x.t)+' <span class="muted">'+m2(x.h)+'</span></span>').join('<br>')||'–';
        const A=act[key];
        return '<tr class="day-row" data-psday="'+key+'" tabindex="0" role="button" aria-label="Tampilkan '+esc(tglPanjang(key))+'"><th scope="row" class="c-dt"><span class="d">'+HARI[new Date(key+'T00:00:00Z').getUTCDay()]+'</span><span class="h">'+esc(tglPendek(key).slice(4))+'</span></th>'
          +'<td>'+f(X.turns.filter(x=>x.type==='surut'))+'</td><td>'+f(X.turns.filter(x=>x.type==='pasang'))+'</td><td class="num">'+m2(Math.max(...hs)-Math.min(...hs))+' m</td>'
          +'<td class="num">'+(A?(A.win.length?A.win.map(w=>jam(w.start)+'–'+jam(w.end)).join('<br>'):'<span class="muted">tidak ada</span>'):'<span class="muted">–</span>')+'</td></tr>'; }).join('')+'</tbody></table></div></section>';
  h+='<div class="actions"><button data-act="ps-retry">Perbarui</button></div>';
  box.innerHTML=h;
  psDrawChart();
  psGoDay(ps.day||today,false);
}
/* Jam aktif dari tab Aktivitas (tersedia 7 hari) */
function psActiveRows(){ return (st.all&&st.spot&&st.rowsSpot===st.spot.id)?st.all:[]; }
function psActiveByDay(){ const o={}; (st.daily&&st.rowsSpot===st.spot.id?st.daily:[]).forEach(d=>o[d.day]=d); return o; }
function psDrawChart(){
  if(typeof Chart==='undefined') return; const el=$('#ps-chart'); if(!el) return;
  const d0=ps.d0, N=PS_DAYS*24, H=x=>psH(d0-ps.off+x*3600000);
  const pts=[]; for(let x=0;x<=N;x+=1/6) pts.push({x,y:H(x)});
  const turns=tideTurns(pts.map(p=>d0-ps.off+p.x*3600000),pts.map(p=>p.y)).map(t=>({x:(t.t-(d0-ps.off))/3600000,y:t.h,type:t.type}));
  const act=psActiveRows().map(r=>({x:(r.t-d0)/3600000,score:r.score,aktif:r.aktif,sangat:r.sangat})).filter(r=>r.x>=0&&r.x<N);
  ps.act=act;
  const now=Date.now(), nowX=(now+ps.off-d0)/3600000;
  const bands={id:'bands',beforeDatasetsDraw(ch){ const a=ch.chartArea,x=ch.scales.x,c=ch.ctx; c.save(); c.beginPath(); c.rect(a.left,a.top,a.right-a.left,a.bottom-a.top); c.clip();
      act.forEach(r=>{ if(!r.aktif) return; const x0=x.getPixelForValue(r.x), x1=x.getPixelForValue(r.x+1); c.fillStyle=r.sangat?'rgba(31,92,61,.30)':'rgba(95,181,135,.26)'; c.fillRect(x0,a.top,x1-x0,a.bottom-a.top);
        c.fillStyle='#1F5C3D'; c.fillRect(x0,a.top,x1-x0,4); if(r.sangat&&x1-x0>10){ c.font='600 11px system-ui'; c.textAlign='center'; c.fillText('★',(x0+x1)/2,a.top+16); } });
      for(let d=1;d<PS_DAYS;d++){ const px=x.getPixelForValue(d*24); if(px>a.left&&px<a.right){ c.strokeStyle='rgba(24,65,45,.45)'; c.lineWidth=1; c.beginPath(); c.moveTo(px,a.top); c.lineTo(px,a.bottom); c.stroke(); } }
      c.restore(); },
    afterDatasetsDraw(ch){ if(nowX<0||nowX>N) return; const x=ch.scales.x, y=ch.scales.y, a=ch.chartArea, px=x.getPixelForValue(nowX); if(px<a.left||px>a.right) return; const c=ch.ctx, py=y.getPixelForValue(H(nowX));
      c.save(); c.strokeStyle='rgba(24,65,45,.4)'; c.setLineDash([3,3]); c.beginPath(); c.moveTo(px,a.top); c.lineTo(px,a.bottom); c.stroke(); c.setLineDash([]);
      c.fillStyle='#F7F1E2'; c.strokeStyle='#18412D'; c.lineWidth=3; c.beginPath(); c.arc(px,py,7,0,2*Math.PI); c.fill(); c.stroke(); c.restore(); }};
  const hs=pts.map(p=>p.y), ymin=Math.floor((Math.min(...hs)-0.1)*5)/5, ymax=Math.ceil((Math.max(...hs)+0.1)*5)/5;
  ps.chart=new Chart(el,{type:'line',data:{datasets:[
      {data:pts,parsing:false,borderColor:'#2F7D8C',borderWidth:2.5,pointRadius:0,tension:0,fill:{target:'origin',above:'rgba(47,125,140,.14)',below:'rgba(47,125,140,.08)'}},
      {data:turns,parsing:false,showLine:false,pointRadius:4,pointHoverRadius:5,pointBackgroundColor:turns.map(t=>t.type==='pasang'?'#18412D':'#B8860B'),pointBorderWidth:0}]},
    options:{responsive:true,maintainAspectRatio:false,animation:false,normalized:true,
      plugins:{legend:{display:false},decimation:{enabled:false},tooltip:{callbacks:{
        title:it=>{ if(!it.length) return ''; const x=it[0].parsed.x, dk=new Date(d0+Math.floor(x/24)*DAY).toISOString().slice(0,10); return tglPendek(dk)+' '+hm(d0-ps.off+x*3600000); },
        label:it=>{ if(it.datasetIndex===1){ const t=turns[it.dataIndex]; return (t&&t.type==='pasang'?'Pasang ':'Surut ')+m2(it.parsed.y)+' m'; } const x=it.parsed.x, r=act.find(a=>x>=a.x&&x<a.x+1); return [m2(it.parsed.y)+' m'].concat(r?['Skor '+n1(r.score)+(r.aktif?' · Aktif':'')]:[]); }}}},
      interaction:{mode:'nearest',axis:'x',intersect:false},
      scales:{x:{type:'linear',min:0,max:24,afterBuildTicks:ax=>{ const t=[]; for(let v=Math.ceil(ax.min/3)*3;v<=ax.max+1e-9;v+=3) t.push({value:v}); ax.ticks=t; },ticks:{autoSkip:false,maxRotation:0,callback:v=>{ if(v%24===0){ return tglPendek(new Date(d0+(v/24)*DAY).toISOString().slice(0,10)); } return v%6===0?pad(v%24)+'.00':''; }},grid:{color:'rgba(24,65,45,.10)'},border:{dash:[4,4]}},
              y:{min:ymin,max:ymax,ticks:{callback:v=>(Math.round(v*10)/10).toFixed(1).replace('.',',').replace('-','−')+' m'},grid:{color:c=>c.tick&&Math.abs(c.tick.value)<1e-9?'rgba(24,65,45,.35)':'rgba(24,65,45,.08)'}}}},
    plugins:[bands]});
  psAttachPan(el);
}
function psSetWindow(min){
  const N=PS_DAYS*24; min=Math.max(0,Math.min(N-24,min)); const ch=ps.chart; if(!ch) return;
  ch.options.scales.x.min=min; ch.options.scales.x.max=min+24; ch.update('none');
  const di=Math.max(0,Math.min(PS_DAYS-1,Math.floor((min+12)/24))), key=new Date(ps.d0+di*DAY).toISOString().slice(0,10);
  if(key!==ps.day){ ps.day=key; psDayInfo(); }
}
function psGoDay(day,smooth){
  const di=Math.round((Date.parse(day+'T00:00:00Z')-ps.d0)/DAY); ps.day=day;
  psSetWindow(di*24); psDayInfo();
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
  const box=$('#ps-info'); if(!box) return;
  const day=ps.day, now=Date.now(), isToday=day===ps.today, D=psDay(day);
  document.querySelectorAll('#pasut .dstrip button').forEach(b=>{ const on=b.dataset.psday===day; b.setAttribute('aria-pressed',on); if(on){ b.setAttribute('aria-current','date'); const s=b.parentNode; s.scrollLeft=b.offsetLeft-s.clientWidth/2+b.clientWidth/2; } else b.removeAttribute('aria-current'); });
  document.querySelectorAll('#pasut tr[data-psday]').forEach(r=>r.classList.toggle('is-on',r.dataset.psday===day));
  const dl=$('#pasut .tide-date'); if(dl) dl.textContent=tglPanjang(day);
  let h='';
  if(isToday){
    const hn=psH(now), r=(psH(now+30*60000)-psH(now-30*60000))*100;
    const a=[],b=[]; for(let m=now-10*60000;m<=now+DAY;m+=10*60000){a.push(m);b.push(psH(m));}
    const nxt=tideTurns(a,b).find(x=>x.t>now), dt=nxt?nxt.t-now:0, j=Math.floor(dt/3600000), mn=Math.round((dt%3600000)/60000);
    h+='<div class="tide-stats"><div><p class="lbl">'+(nxt&&nxt.type==='pasang'?'Pasang berikutnya':'Surut berikutnya')+'</p><p class="val">'+(nxt?j+' j '+mn+' mnt':'–')+'</p></div>'
      +'<div class="mid"><p class="lbl">Tinggi air sekarang</p><p class="big num">'+m2(hn)+' m</p><p class="dir '+(r>=0?'up':'down')+'"><span aria-hidden="true">'+(r>=0?'↑':'↓')+'</span> '+(r>=0?'Naik':'Turun')+'</p></div>'
      +'<div><p class="lbl">Arus pasut</p><p class="val num">'+Math.abs(Math.round(r))+' cm/jam</p></div></div>';
  }else{
    const hs=D.pts.map(p=>p.h), mx=Math.max(...hs), mi=Math.min(...hs);
    h+='<div class="tide-stats"><div><p class="lbl">Tertinggi</p><p class="val num">'+m2(mx)+' m</p></div><div class="mid"><p class="lbl">Rentang</p><p class="big num">'+m2(mx-mi)+' m</p></div><div><p class="lbl">Terendah</p><p class="val num">'+m2(mi)+' m</p></div></div>';
  }
  const lows=D.turns.filter(x=>x.type==='surut'), highs=D.turns.filter(x=>x.type==='pasang'), A=psActiveByDay()[day];
  h+='<div class="tide-list"><div><p class="lbl">Surut</p>'+(lows.length?lows.map(x=>'<p class="row"><b class="num">'+hm(x.t)+'</b> <span class="num">'+m2(x.h)+' m</span></p>').join(''):'<p class="row muted">–</p>')+'</div>'
    +'<div><p class="lbl">Pasang</p>'+(highs.length?highs.map(x=>'<p class="row"><b class="num">'+hm(x.t)+'</b> <span class="num">'+m2(x.h)+' m</span></p>').join(''):'<p class="row muted">–</p>')+'</div></div>';
  if(A) h+='<div class="tide-act"><p class="lbl">Jam ikan aktif</p><p class="row num">'+(A.win.length?A.win.map(w=>jam(w.start)+'–'+jam(w.end)+(w.best>=8?' ★':'')).join(' · '):'tidak ada')+'</p></div>';
  box.innerHTML=h;
}
