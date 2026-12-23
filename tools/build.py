# Jalankan dari akar repo: python3 tools/build.py  ->  samudra.html (satu berkas)
t=open('src/template.html',encoding='utf-8').read()
t=t.replace('/*LEAFLET*/',open('vendor/leaflet.js',encoding='utf-8').read())
t=t.replace('/*LEAFLETCSS*/',open('vendor/leaflet.css',encoding='utf-8').read())
t=t.replace('/*CHARTJS*/',open('vendor/chart.umd.js',encoding='utf-8').read())
t=t.replace('/*SPOTS*/','const SPOTS='+open('src/spots.json',encoding='utf-8').read()+';')
t=t.replace('/*LOGIC*/',open('src/logic.js',encoding='utf-8').read()+'\n'+open('src/tides.js',encoding='utf-8').read()+'\n'+open('src/kontur.js',encoding='utf-8').read()+'\n'+open('src/met.js',encoding='utf-8').read())
t=t.replace('/*APP*/',open('src/app.js',encoding='utf-8').read().replace('/*CUACA*/',open('src/cuaca.js',encoding='utf-8').read()).replace('/*PASUT*/',open('src/pasut.js',encoding='utf-8').read()).replace('/*PETA*/',open('src/peta.js',encoding='utf-8').read()).replace('/*LAUT*/',open('src/laut.js',encoding='utf-8').read()).replace('/*NAVI*/',open('src/navi.js',encoding='utf-8').read()).replace('/*AMAN*/',open('src/aman.js',encoding='utf-8').read()).replace('/*RENCANA*/',open('src/rencana.js',encoding='utf-8').read()).replace('/*KALENDER*/',open('src/kalender.js',encoding='utf-8').read()))
open('samudra.html','w',encoding='utf-8').write(t); print('samudra.html',len(t))
# Versi offline: grid Jawa Timur ditanam sebagai blok data (tidak dieksekusi)
import base64
blk='<script type="application/octet-stream" id="kt-local">'+base64.b64encode(open('data/batimetri-jatim.bin','rb').read()).decode()+'</script>\n'
o=t.replace('</body>',blk+'</body>',1); assert o!=t
open('samudra-offline-jatim.html','w',encoding='utf-8').write(o); print('samudra-offline-jatim.html',len(o))
