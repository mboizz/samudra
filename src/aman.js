/* ===== Keselamatan: tombol darurat (SOS), alarm jangkar, dan pemasangan ke layar utama ===== */
/* ---------- SOS: siapkan pesan berisi posisi. Tidak pernah terkirim sendiri; pengguna yang menekan kirim di WhatsApp/SMS ---------- */
const sos={watch:null,pos:null,err:'',tik:null};
const sosSet=()=>Object.assign({perahu:'',orang:'',kontak:[{n:'',no:''},{n:'',no:''}]},store.get('darurat')||{});
/* 0812.. / 62812.. / +62812.. -> 62812..; kosong bila bukan nomor telepon */
function noWa(s){ let d=String(s||'').replace(/\D/g,''); if(d.startsWith('0')) d='62'+d.slice(1); else if(d.startsWith('8')) d='62'+d; return d.length>=9&&d.length<=15?d:''; }
function dm(v,p,n){ const a=Math.abs(v); let d=Math.floor(a), m=(a-d)*60; if(+m.toFixed(3)>=60){ d++; m=0; } return d+'°'+pad(Math.floor(m))+','+String(Math.round((m%1)*1000)%1000).padStart(3,'0')+'\' '+(v<0?n:p); }
function sosPos(){
  const now=Date.now(), c=[sos.pos,nv.pos,st.gps&&isFinite(st.gps.lat)?st.gps:null].filter(Boolean).sort((a,b)=>(b.t||0)-(a.t||0))[0]; if(!c) return null;
  return {lat:c.lat,lon:c.lon,acc:c.acc,t:c.t||null,umur:c.t?Math.max(0,now-c.t):null};
}
function sosTeks(P){
  const S=sosSet(), L0=['DARURAT DI LAUT. Saya butuh pertolongan.'];
  if(P){ const w=P.t?new Date(P.t):null, basi=P.umur==null||P.umur>180000;
    L0.push((basi?'POSISI TERAKHIR (bukan posisi saat ini): ':'Posisi: ')+P.lat.toFixed(5)+', '+P.lon.toFixed(5));
    L0.push(dm(P.lat,'LU','LS')+' '+dm(P.lon,'BT','BB')+(P.acc?' (akurasi ±'+Math.round(P.acc)+' m)':''));
    L0.push(w?'Pukul '+pad(w.getHours())+'.'+pad(w.getMinutes())+', '+w.getDate()+' '+BLN[w.getMonth()]+' '+w.getFullYear():'Waktu posisi tidak diketahui');
    L0.push('Peta: https://maps.google.com/?q='+P.lat.toFixed(6)+','+P.lon.toFixed(6)); }
  else L0.push('Posisi GPS belum didapat.');
  if(S.perahu) L0.push('Perahu: '+S.perahu); if(S.orang) L0.push('Jumlah orang: '+S.orang);
  L0.push('Tolong hubungi Basarnas 115.'); return L0.join('\n');
}
function sosEl(){ let d=$('#sos-dlg'); if(!d){ d=document.createElement('dialog'); d.id='sos-dlg'; d.className='sos-dlg'; d.setAttribute('aria-labelledby','sos-h'); document.body.appendChild(d); d.addEventListener('close',sosTutup); } return d; }
function sosRender(){
  const d=sosEl(), P=sosPos(), S=sosSet(), T=encodeURIComponent(sosTeks(P)), basi=P&&(P.umur==null||P.umur>180000), K=S.kontak.map(k=>({n:k.n||k.no,no:noWa(k.no)})).filter(k=>k.no);
  const pos=P?'<p class="sos-pos num">'+P.lat.toFixed(5)+', '+P.lon.toFixed(5)+'</p><p class="num">'+dm(P.lat,'LU','LS')+' · '+dm(P.lon,'BT','BB')+'</p><p class="xs '+(basi?'warn-t b':'muted')+'">'+(basi?'Ini posisi terakhir'+(P.umur!=null?', '+Math.round(P.umur/60000)+' menit lalu':' yang tersimpan, waktunya tidak diketahui')+'. GPS masih mencari posisi baru.':'Posisi GPS terkini'+(P.acc?', akurasi ±'+Math.round(P.acc)+' m':'')+'.')+'</p>'
    :'<p class="sm">'+esc(sos.err||'Mencari posisi GPS…')+'</p>';
  $('#sos-pos').innerHTML=pos+(P&&sos.err&&basi?'<p class="xs warn-t">'+esc(sos.err)+'</p>':'');
  $('#sos-kirim').innerHTML=(K.length?K.map(k=>'<div class="sos-k"><b>'+esc(k.n)+'</b><a class="btn" target="_blank" rel="noopener" href="https://wa.me/'+k.no+'?text='+T+'">WhatsApp</a><a class="btn" href="sms:+'+k.no+'?body='+T+'">SMS</a><a class="btn" href="tel:+'+k.no+'">Telepon</a></div>').join(''):'')
    +'<div class="actions"><a class="btn" target="_blank" rel="noopener" href="https://wa.me/?text='+T+'">WhatsApp ke kontak lain</a><a class="btn" href="sms:?body='+T+'">SMS ke nomor lain</a><button type="button" data-act="sos-salin">Salin pesan</button></div>'
    +(K.length?'':'<p class="xs muted">Isi kontak darurat di Pengaturan supaya tombol kirim langsung ke orang yang tepat.</p>');
  return d;
}
function sosBuka(){
  const d=sosEl(); sos.err='';
  d.innerHTML='<div class="card-top"><h2 id="sos-h">Darurat</h2><button type="button" class="ico" data-act="sos-tutup" aria-label="Tutup">✕</button></div>'
    +'<a class="btn sos-115" href="tel:115">Telepon Basarnas 115</a><div id="sos-pos" class="sos-box" role="status" aria-live="polite"></div>'
    +'<p class="sm b">Kirim posisi</p><div id="sos-kirim"></div>'
    +'<p class="xs muted" style="margin-top:10px">Pesan baru terkirim setelah Anda menekan kirim di WhatsApp atau SMS, dan perlu sinyal seluler. SMS sering tetap terkirim saat internet lemah. <b>Tanpa sinyal, tombol ini tidak bisa memanggil bantuan</b>: pakai radio VHF kanal 16, suar, atau peluit dan cermin.</p>';
  if(navigator.geolocation&&sos.watch==null) sos.watch=navigator.geolocation.watchPosition(p=>{ sos.pos={lat:p.coords.latitude,lon:p.coords.longitude,acc:p.coords.accuracy,t:p.timestamp||Date.now()}; st.gps={lat:sos.pos.lat,lon:sos.pos.lon,acc:sos.pos.acc,t:sos.pos.t}; store.set('gps',st.gps); sos.err=''; sosRender(); },
    e=>{ sos.err=e.code===1?'Izin lokasi ditolak. Aktifkan izin lokasi untuk Samudra di pengaturan browser.':'Sinyal GPS belum didapat. Cari tempat dengan langit terbuka.'; sosRender(); },{enableHighAccuracy:true,maximumAge:0,timeout:20000});
  else if(!navigator.geolocation) sos.err='Perangkat ini tidak punya GPS.';
  sosRender(); if(!d.open){ if(d.showModal) d.showModal(); else d.setAttribute('open',''); }
  clearInterval(sos.tik); sos.tik=setInterval(()=>{ const a=document.activeElement; if(!(a&&a.closest&&a.closest('#sos-kirim'))) sosRender(); },15000);
}
function sosTutup(){ if(sos.watch!=null){ navigator.geolocation.clearWatch(sos.watch); sos.watch=null; } clearInterval(sos.tik); sos.tik=null; }
async function sosSalin(b){ const t=sosTeks(sosPos()); try{ await navigator.clipboard.writeText(t); b.textContent='Tersalin'; }
  catch(_){ const a=document.createElement('textarea'); a.value=t; a.readOnly=true; a.rows=7; a.className='sos-ta'; b.closest('.actions').after(a); a.select(); b.textContent='Salin manual di bawah'; } }
function sosSetUI(){ const S=sosSet(), v={'dr-perahu':S.perahu,'dr-orang':S.orang,'dr-n0':S.kontak[0].n,'dr-t0':S.kontak[0].no,'dr-n1':S.kontak[1].n,'dr-t1':S.kontak[1].no}; for(const k in v){ const e=document.getElementById(k); if(e) e.value=v[k]||''; } }
document.addEventListener('change',e=>{ if(!/^dr-/.test(e.target.id||'')) return; const g=i=>(document.getElementById(i)||{value:''}).value.trim(), S={perahu:g('dr-perahu').slice(0,60),orang:g('dr-orang').slice(0,3),kontak:[0,1].map(i=>({n:g('dr-n'+i).slice(0,40),no:g('dr-t'+i).slice(0,20)}))};
  const ok=store.set('darurat',S), salah=S.kontak.filter(k=>k.no&&!noWa(k.no)), m=$('#dr-st'); m.className=salah.length||!ok?'nv-bad':'nv-ok'; m.textContent=!ok?PENUH:salah.length?'Nomor '+salah.map(k=>k.no).join(', ')+' tampaknya salah. Contoh: 081234567890.':'Tersimpan di HP ini.'; });

/* ---------- Alarm jangkar ---------- */
const JK_HILANG=90000;
function jkPasang(r){
  const P=nv.pos; r=Math.max(20,Math.min(500,Math.round(+r)||50)); jkSuara();
  if(!P||Date.now()-P.t>60000){ nv.jkTunggu=r; nvWatch(true); nvCard(); jkBar(); return; }
  if((P.acc||999)>Math.max(30,r)){ nv.jkTunggu=r; nvCard(); jkBar(); return; }
  nv.jkTunggu=null; nv.jk={lat:P.lat,lon:P.lon,r,t0:Date.now(),d:0,maks:0,luar:0,alarm:null,diam:0}; const S=nvSet(); S.jangkar=r; store.set('navSet',S);
  store.set('jangkar',nv.jk); nvWatch(true); nvWake(true); nvDraw(); nvCard(); jkBar();
}
function jkAngkat(){ nv.jk=null; nv.jkTunggu=null; store.set('jangkar',null); nvWatch(false); if(!nv.route.length&&!(nv.track&&nv.track.on)) nvWake(false); nvDraw(); nvCard(); jkBar(); }
/* Dipanggil tiap posisi GPS baru */
function jkFix(P){
  if(nv.jkTunggu&&(P.acc||999)<=Math.max(30,nv.jkTunggu)){ jkPasang(nv.jkTunggu); return; }
  const J=nv.jk; if(!J) return; const baru=!(P.t<=J.tPos); if(baru) J.tFix=Date.now(); J.tPos=P.t; J.acc=P.acc||0; J.d=haversineKm(J.lat,J.lon,P.lat,P.lon)*1000; 
  if(J.alarm==='gps'&&baru) J.alarm=null;
  /* dua posisi berturut-turut di luar radius, supaya satu loncatan GPS tidak membunyikan alarm */
  if(J.d>J.r&&J.acc<=Math.max(50,J.r)){ J.luar++; J.maks=Math.max(J.maks,J.d); if(J.luar>=2&&J.alarm!=='geser'){ J.alarm='geser'; J.diam=0; } } else if(J.d<=J.r){ J.luar=0; J.maks=Math.max(J.maks,J.d); if(J.alarm==='geser'){ J.alarm=null; J.diam=0; } }
  jkBar();
}
function jkSuara(){ try{ const A=window.AudioContext||window.webkitAudioContext; if(A){ nv.ac=nv.ac||new A(); if(nv.ac.state==='suspended') nv.ac.resume(); } }catch(_){} }
function jkSirene(){
  try{ if(navigator.vibrate) navigator.vibrate([500,150,500,150,500]); }catch(_){}
  try{ const ac=nv.ac; if(!ac||ac.state!=='running') return; const o=ac.createOscillator(), g=ac.createGain(), t=ac.currentTime; o.type='square'; for(let k=0;k<4;k++) o.frequency.setValueAtTime(k%2?1320:880,t+k*0.35); g.gain.setValueAtTime(0.35,t); g.gain.setValueAtTime(0.0001,t+1.4); o.connect(g).connect(ac.destination); o.start(t); o.stop(t+1.45); nv.jkBunyi=(nv.jkBunyi||0)+1; }catch(_){}
}
function jkTik(){
  const J=nv.jk; if(!J) return; const now=Date.now();
  if(nv.jkLalu&&now-nv.jkLalu>60000) J.jeda=Math.round((now-nv.jkLalu)/60000); nv.jkLalu=now;
  /* sebagian HP tidak mengirim posisi baru saat perahu diam: minta langsung sebelum menyimpulkan GPS hilang */
  if(now-(J.tFix||J.t0)>30000&&!nv.jkMinta&&navigator.geolocation){ nv.jkMinta=true; setTimeout(()=>{ nv.jkMinta=false; },15000); if(nv.watch!=null){ navigator.geolocation.clearWatch(nv.watch); nv.watch=null; } nvWatch(true); }
  if(!J.alarm&&now-(J.tFix||J.t0)>JK_HILANG){ J.alarm='gps'; J.diam=0; }
  if(J.alarm&&now>(J.diam||0)) jkSirene(); jkBar();
}
setInterval(jkTik,3000);
function jkBar(){
  let el=$('#jk-bar'); const J=nv.jk, w=nv.jkTunggu; if(!J&&!w){ if(el) el.remove(); document.body.classList.remove('ada-jk'); return; }
  const induk=(typeof fsNative==='function'&&fsNative())||document.body;
  if(!el){ el=document.createElement('div'); el.id='jk-bar'; el.className='jk-bar'; } if(el.parentNode!==induk) induk.appendChild(el); document.body.classList.add('ada-jk');
  const kelas='jk-bar'+(J&&J.alarm?' jk-alarm':''); if(el.className!==kelas){ el.className=kelas; el.setAttribute('role',J&&J.alarm?'alert':'status'); }
  const bisu=nv.ac&&nv.ac.state==='running'?'':' <button type="button" data-act="jk-suara">Aktifkan bunyi</button>', diam=J&&J.alarm&&Date.now()<=(J.diam||0);
  const t=!J?'<b>Alarm jangkar</b> menunggu GPS yang cukup akurat…':J.alarm==='geser'?'<b>⚠ Perahu bergeser '+Math.round(J.d)+' m</b> dari jangkar (batas '+J.r+' m)':J.alarm==='gps'?'<b>⚠ GPS hilang.</b> Posisi perahu tidak terpantau':'<b>Jangkar</b> · geser '+Math.round(J.d)+' m dari batas '+J.r+' m <span class="xs">GPS ±'+Math.round(J.acc||0)+' m</span>';
  const h='<p>'+t+(J&&J.jeda?'<br><span class="xs">Alarm sempat tidak memantau ±'+J.jeda+' menit karena layar mati atau aplikasi ditutup.</span>':'')+'</p><div class="jk-b">'+bisu+(J&&J.alarm?'<button type="button" data-act="jk-diam"'+(diam?' disabled':'')+'>'+(diam?'Didiamkan':'Diamkan 5 menit')+'</button>':'')+'<button type="button" data-act="jk-angkat">'+(J?'Angkat jangkar':'Batal')+'</button></div>';
  if(el.dataset.h!==h){ el.dataset.h=h; el.innerHTML=h; }
}
function jkKartu(){
  const J=nv.jk; if(J||nv.jkTunggu) return '<div class="up-sub">Alarm jangkar</div><p class="sm">'+(J?'Aktif sejak '+pad(new Date(J.t0).getHours())+'.'+pad(new Date(J.t0).getMinutes())+', radius '+J.r+' m. Biarkan layar menyala dan Samudra tetap terbuka.':'Menunggu GPS yang cukup akurat…')+'</p><div class="actions"><button type="button" data-act="jk-angkat">'+(J?'Angkat jangkar':'Batal')+'</button></div>';
  return '<div class="up-sub">Alarm jangkar</div><p class="sm">Berbunyi bila perahu bergeser melewati radius dari tempat jangkar diturunkan. Tekan saat jangkar sudah mencengkeram.</p><div class="jk-set"><label>Radius (m) <input type="number" id="jk-r" min="20" max="500" step="5" value="'+(nvSet().jangkar||50)+'" inputmode="numeric"></label><button type="button" data-act="jk-pasang">Pasang alarm</button></div><p class="xs muted">Radius sebaiknya sedikit lebih besar dari panjang tali jangkar. Alarm berhenti memantau bila layar mati atau Anda pindah aplikasi, jadi tetap harus ada yang berjaga. Isi daya HP.</p>';
}
document.addEventListener('visibilitychange',()=>{ if(document.visibilityState==='visible'&&nv.jk){ nvWake(true); jkTik(); } });
document.addEventListener('fullscreenchange',jkBar);
document.addEventListener('pointerdown',()=>{ if(nv.jk&&nv.ac&&nv.ac.state==='suspended') jkSuara(); },true);

/* ---------- Pasang ke layar utama ---------- */
const psg={ev:null};
const psgSudah=()=>(window.matchMedia&&matchMedia('(display-mode: standalone)').matches)||navigator.standalone===true;
function psgUI(msg){
  const c=$('#pasang'); if(!c) return; c.hidden=IS_FILE; if(IS_FILE) return;
  const ios=/iPhone|iPad|iPod/.test(navigator.userAgent);
  $('#pasang-isi').innerHTML=msg?'<p class="sm">'+msg+'</p>':psgSudah()?'<p class="nv-ok">✓ Samudra sudah dibuka sebagai aplikasi.</p>':psg.ev?'<p class="sm muted">Samudra muncul sebagai ikon dan terbuka penuh tanpa bilah alamat.</p><div class="actions"><button type="button" class="primary" data-act="pasang">Pasang di layar utama</button></div>'
    :'<p class="sm">'+(ios?'Di Safari, ketuk tombol Bagikan lalu pilih <b>Tambah ke Layar Utama</b>.':'Di Chrome, ketuk menu <b>⋮</b> lalu pilih <b>Tambahkan ke layar utama</b> atau <b>Instal aplikasi</b>.')+'</p>';
}
window.addEventListener('beforeinstallprompt',e=>{ e.preventDefault(); psg.ev=e; psgUI(); });
window.addEventListener('appinstalled',()=>{ psg.ev=null; psgUI('✓ Samudra terpasang di layar utama.'); });
async function psgPasang(){ const e=psg.ev; if(!e) return; e.prompt(); try{ await e.userChoice; }catch(_){} psg.ev=null; psgUI(); }

document.addEventListener('click',e=>{ const b=e.target.closest('[data-act]'); if(!b) return; const a=b.dataset.act;
  if(a==='sos') sosBuka(); else if(a==='sos-tutup') sosEl().close(); else if(a==='sos-salin') sosSalin(b);
  else if(a==='jk-pasang') jkPasang(($('#jk-r')||{}).value); else if(a==='jk-angkat') jkAngkat(); else if(a==='jk-suara'){ jkSuara(); setTimeout(jkBar,200); }
  else if(a==='jk-diam'&&nv.jk){ nv.jk.diam=Date.now()+300000; try{ navigator.vibrate&&navigator.vibrate(0); }catch(_){} jkBar(); }
  else if(a==='pasang') psgPasang(); });
sosSetUI(); psgUI();
/* lanjutkan alarm bila halaman termuat ulang; bunyi baru aktif setelah layar disentuh */
{ const J=store.get('jangkar'); if(J&&isFinite(J.lat)&&Date.now()-J.t0<86400000){ nv.jk=Object.assign(J,{alarm:null,luar:0,diam:0,tFix:Date.now()}); jkSuara(); nvWatch(true); nvWake(true); jkBar(); } }
