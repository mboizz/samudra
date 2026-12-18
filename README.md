# Samudra

Aplikasi web satu berkas untuk memancing di laut Indonesia: pasang surut 30 hari, perkiraan aktivitas ikan per jam, cuaca, dan peta kontur bawah laut. Lokasi dipilih otomatis dari GPS ke titik mancing terdekat (dari Malang Raya: Pantai Sendang Biru), atau dipilih di menu Pengaturan.

Situs: https://samudra-laut.netlify.app

## Menu

| Menu | Isi |
|---|---|
| Pasang surut | Grafik 30 hari yang bisa digeser, jam pasang dan surut, penanda jam ikan aktif. Analisis harmonik 92 hari dari Open-Meteo, dengan koreksi waktu per titik dari stasiun pasut IOC. |
| Aktivitas | Skor 0–10 per jam dan per hari dari arus pasut, solunar, fase bulan, fajar/senja, tekanan udara, suhu air, angin/ombak, dan hujan. Baris "Kondisi" menjelaskan alasannya (✓ pendukung, ✗ penghambat); grafik faktor diberi tanda ★ ☆ ✕. Kolom keamanan mengikuti ambang BMKG. |
| Cuaca | Kondisi sekarang, 24 jam, 16 hari, kualitas udara. |
| Peta | Kontur kedalaman (isobath) dan relief dasar laut dari ETOPO 2022, ketuk untuk kedalaman, profil kedalaman A→B untuk mencari tubir. Peta dasar GEBCO. |
| Pengaturan | Pilih titik mancing atau pakai GPS. |

## Peta offline Jawa Timur

Grid kedalaman ETOPO 2022 untuk perairan Jawa Timur (lintang −9,6 s.d. −5,5; bujur 110,8 s.d. 116,5; sel 15" ≈ 450 m) ada di `data/etopo-jatim.bin` (gzip, ±0,9 MB).

- **Situs:** berkas ini disimpan service worker saat pertama dibuka, jadi kontur di menu Peta tetap tampil tanpa sinyal selama peta berada di Jawa Timur.
- **`samudra-offline-jatim.html`:** versi satu berkas dengan grid tertanam (±1,7 MB). Bisa disimpan di HP dan dibuka tanpa internet.
- **MBTiles untuk Locus Map dan aplikasi peta lain:** `python3 tools/mbtiles_jatim.py data/etopo-jatim.bin batimetri-jatim.mbtiles 6 11` (perlu numpy, scipy, scikit-image, cairocffi, Pillow).

Menu Pasang surut, Aktivitas, dan Cuaca tetap memerlukan internet untuk data prakiraan.

## Struktur

```
src/        kode sumber (template.html, app.js, logic.js, tides.js, kontur.js, ...)
            src/*.edge.js = Netlify Edge Functions (/api/kontur, /api/kedalaman)
vendor/     Chart.js dan Leaflet (diinline saat build)
assets/     ikon aplikasi
tools/      build.py, build_site.py
tests/      uji logika (node) dan uji ujung-ke-ujung (Playwright), data uji di tests/fixtures
samudra.html  hasil build satu berkas (bisa dibuka langsung di browser)
site/       hasil build siap deploy Netlify
```

## Build

```
python3 tools/build.py        # -> samudra.html
python3 tools/build_site.py   # -> site/ (index.html, sw.js, _headers dengan CSP, edge functions)
```

Uji, dijalankan dari akar repo:

```
node tests/tide_test.js
node tests/kt_test.js
node tests/e2e_all.js            # perlu Playwright
node tests/e2e_kontur.js file://$PWD/samudra.html
```

## Sumber data

- Open-Meteo (cuaca, laut, kualitas udara), CC BY 4.0
- NOAA NCEI ETOPO 2022 15" lewat ERDDAP CoastWatch (kontur)
- GEBCO Compilation Group, GEBCO Grid (peta dasar batimetri)
- Open Topo Data, GEBCO 2020 (kedalaman cadangan)
- IOC Sea Level Station Monitoring Facility (validasi koreksi waktu pasut)
- OpenStreetMap contributors (peta jalan)

Peta dan kontur menggambarkan bentuk umum dasar laut (sel sekitar 450 m) dan **tidak untuk navigasi**. Skor aktivitas ikan adalah perkiraan.

Samudra dibangun ulang dari nol (clean-room). Tidak memakai kode, nama, logo, atau aset aplikasi lain.

## Kontribusi

Lihat [CONTRIBUTING.md](CONTRIBUTING.md), [Kode Etik](CODE_OF_CONDUCT.md), dan [Kebijakan keamanan](SECURITY.md).

## Lisensi

Kode Samudra berlisensi [MIT](LICENSE): bebas dipakai, diubah, dan dibagikan, termasuk untuk keperluan komersial, asalkan pemberitahuan hak cipta dan lisensi tetap disertakan.

Pustaka pihak ketiga di `vendor/` memakai lisensinya sendiri: Chart.js (MIT) dan Leaflet (BSD 2-Clause, lihat `vendor/LEAFLET-LICENSE`). Data dari Open-Meteo, NOAA, GEBCO, Open Topo Data, IOC, dan OpenStreetMap tunduk pada ketentuan masing-masing penyedia.
