# Samudra

Aplikasi web satu berkas untuk memancing di laut Indonesia: kalender waktu yang layak dicoba, pasang surut 30 hari, dan peta kontur bawah laut. Lokasi dipilih otomatis dari GPS ke titik mancing terdekat (dari Malang Raya: Pantai Sendang Biru), atau dipilih lewat nama titik di kepala halaman.

Situs: https://samudra-laut.pages.dev (Cloudflare Pages, terpasang otomatis dari branch `main`)

## Menu

| Menu | Isi |
|---|---|
| Kalender | Waktu yang layak dicoba pada tanggal terpilih (fajar dan senja, dipersempit ke jam arus pasang surut kuat), peringatan keamanan bila gelombang atau angin melewati batas, kalender fase bulan sebulan (minggu mulai Senin), bintang 1–3 dari skor aktivitas ikan harian, dan musim tuna sirip kuning untuk titik di selatan Jawa. |
| Pasang surut | Satu kalimat keadaan air, grafik 30 hari yang bisa digeser dengan jam arus kuat serta fajar/senja, dan daftar jam pasang dan surut. Koreksi waktu per titik dari stasiun pasut IOC. |
| Peta | Kontur kedalaman (isobath) dan relief dasar laut, ketuk titik laut untuk kedalaman dan kondisi air (Open-Meteo + Copernicus: klorofil, suhu per kedalaman, arus, gelombang, kedalaman umpan, cek silang gelombang antarsumber). Lapisan data laut Copernicus dengan penggeser tanggal (prakiraan 10 hari untuk arus, suhu, gelombang). Zona potensi ikan: gabungan front suhu, front dan kadar klorofil, tepi paparan/tubir, dan arus, dengan tanda Z1–Z3. Profil kedalaman A→B. Tombol layar penuh dengan panel bawah berisi pilihan data laut, gaya, legenda, dan kondisi air. Navigasi: tuju titik dari posisi GPS (arah, kompas magnetik WMM-2025, jarak km, perkiraan tiba, penyimpangan, alarm tiba, layar tetap menyala), cek daratan/perairan dangkal sepanjang rute dengan titik belok otomatis (A* di grid BATNAS), titik tersimpan, pulang ke dermaga, titik singgah, mode kompas, rekam jejak + GPX. |

Di atas ketiga menu selalu ada nama titik, tombol SOS, dan satu baris status BMKG (hijau hanya bila status BMKG segar dan kondisi jam ini aman). Baris itu membuka halaman **BMKG dan cuaca**. Ikon pengaturan membuka titik mancing, **Catatan dan rencana** (catatan tangkapan, jam berangkat, bandingkan titik), "Siapkan untuk melaut", kontak darurat, dan cadangan data.

### Cara waktu ditentukan

Fajar: 45 menit sebelum sampai 60 menit sesudah matahari terbit. Senja: 60 menit sebelum sampai 30 menit sesudah terbenam. Bila arus pasang surut kuat (laju naik-turun air minimal 45% dari yang terkuat dalam 30 hari) berlangsung minimal 30 menit di dalamnya, jendela dipersempit ke bagian itu. Skor harian 0–100 (bintang di kalender): laju air saat fajar 35, saat senja 35, sepanjang hari 20, dekat bulan baru/purnama 10; dua bintang mulai 45, tiga bintang mulai 70. Skor membandingkan hari di satu titik, bobotnya ditetapkan sendiri. Skor lama 0–10, jam solunar, dan tekanan udara dihapus karena bukti penelitiannya lemah. Aturan ini belum diuji untuk memancing di titik mana pun.

## Keselamatan dan rencana

- **SOS** (tombol merah di atas dan di kartu Navigasi): posisi GPS terkini, telepon Basarnas 115, dan pesan siap kirim ke WhatsApp/SMS. Tidak terkirim otomatis dan perlu sinyal seluler. Posisi lebih dari 3 menit ditandai "posisi terakhir".
- **Alarm jangkar** (menu Peta): sirene bila perahu bergeser melewati radius pada dua posisi berturut-turut, atau GPS hilang 90 detik. Hanya memantau selama layar menyala dan Samudra terbuka.
- **Jam berangkat terbaik** dan **Bandingkan titik mancing** (halaman Catatan dan rencana): pilihan yang melewati jam Bahaya atau tanpa data dibuang; jam berpetir ditaruh di bawah.
- **Statistik umpan & jenis ikan** (Catatan tangkapan): hanya menghitung hasil yang dicatat, bukan tingkat keberhasilan.

## Peta offline Jawa Timur

`data/batimetri-jatim.bin` (gzip, ±4,3 MB) berisi grid kedalaman perairan Jawa Timur (lintang −9,6 s.d. −5,5; bujur 110,8 s.d. 116,5) dengan sel 6" (≈ 180 m):

- 110,8–115 BT: **BATNAS v1.5** (Batimetri Nasional, Badan Informasi Geospasial), petak `BATNAS_110E-115E_10S-05S_MSL_v1.5`, datum MSL.
- 115–116,5 BT: **ETOPO 2022** (NOAA NCEI, 15") diinterpolasi ke sel 6", dengan peralihan halus di 114,95–115 BT.

Pemakaian:

- **Situs:** berkas disimpan service worker saat pertama dibuka, jadi kontur di menu Peta tetap tampil tanpa sinyal selama peta berada di Jawa Timur.
- **`samudra-offline-jatim.html`:** versi satu berkas dengan grid tertanam. Bisa disimpan di HP dan dibuka tanpa internet.
- **MBTiles untuk Locus Map dan aplikasi peta lain:** `python3 tools/mbtiles_jatim.py data/batimetri-jatim.bin batimetri-jatim.mbtiles 6 12` (perlu numpy, scipy, scikit-image, cairocffi, Pillow).

Pasang surut, BMKG, dan cuaca tetap memerlukan internet untuk data prakiraan. Semua data kedalaman bukan untuk navigasi.

## Struktur

```
src/        kode sumber (template.html, app.js, logic.js, tides.js, kontur.js, kalender.js, ...)
            src/*.edge.js = Netlify Edge Functions (/api/kontur, /api/kedalaman, /api/cmems, /api/bmkg, /api/zona, /api/cuaca)
vendor/     Chart.js dan Leaflet (diinline saat build)
assets/     ikon aplikasi
tools/      build.py, build_site.py
tests/      uji logika (node) dan uji ujung-ke-ujung (Playwright), data uji di tests/fixtures
samudra.html  hasil build satu berkas (bisa dibuka langsung di browser)
site/       hasil build siap deploy (Netlify atau Cloudflare Pages)
functions/  pembungkus fungsi /api untuk Cloudflare Pages (memakai src/*.edge.js yang sama)
```

## Build

```
python3 tools/build.py        # -> samudra.html
python3 tools/build_site.py   # -> site/ (index.html, sw.js, _headers dengan CSP, edge functions)
```

## Pasang di Cloudflare Pages

Hubungkan repo ini lewat Workers & Pages > Create application > Pages > Import an existing Git repository, lalu isi:

| Pengaturan | Nilai |
|---|---|
| Production branch | `main` |
| Framework preset | None |
| Build command | kosongkan |
| Build output directory | `site` |
| Root directory | kosongkan (akar repo, supaya folder `functions/` terbaca) |

Folder `site/` ikut di-commit, jadi jalankan `tools/build.py` dan `tools/build_site.py` sebelum push. Coba di komputer: `npx wrangler pages dev site`.

Uji, dijalankan dari akar repo:

```
node tests/tide_test.js
node tests/kt_test.js
node tests/functions_test.mjs    # fungsi /api versi Cloudflare Pages
node -r ./tests/geser.js tests/e2e_tiga.js http://localhost:8777/   # perlu Playwright; geser.js menggeser tanggal data uji ke hari ini
node -r ./tests/geser.js tests/e2e_audit.js http://localhost:8777/   # temuan audit: BMKG, rute tanpa data, penyimpanan penuh, cadangan (situs lokal)
node tests/e2e_kontur.js file://$PWD/samudra.html
node tests/e2e_laut.js http://localhost:8777/   # BMKG, klorofil, umpan, zona, catatan tangkapan (situs lokal)
node tests/e2e_siap.js http://localhost:8777/   # simpan ubin offline lewat service worker
node tests/e2e_fs.js file://$PWD/samudra.html  # tombol layar penuh (Fullscreen API dan cadangan CSS)
node tests/e2e_nav.js file://$PWD/samudra-offline-jatim.html  # navigasi dengan GPS tiruan bergerak
```

## Sumber data

- Open-Meteo (cuaca, laut, kualitas udara), CC BY 4.0
- MET Norway Locationforecast 2.0 (cadangan cuaca saat Open-Meteo tidak menjawab), CC BY 4.0
- BMKG Maritim, API data terbuka FISP (prakiraan perairan dan peringatan gelombang tinggi)
- Copernicus Marine Service (klorofil OC L4, suhu OSTIA, model fisika dan gelombang global), lewat WMTS publik
- NOAA/JPL MUR SST lewat ERDDAP CoastWatch (zona potensi ikan)
- Klorofil: Copernicus Marine harian 4 km, nilai dibaca dari ubin berpalet abu-abu (titik mancing dan zona potensi ikan); NOAA VIIRS NOAA-20 hanya cadangan zona
- BIG, Batimetri Nasional (BATNAS) v1.5 (kontur offline Jawa Timur)
- NOAA NCEI ETOPO 2022 15" lewat ERDDAP CoastWatch (kontur), cadangan NOAA NCEI DEM Global Mosaic
- NOAA Coral Reef Watch CoralTemp 5 km lewat ERDDAP PacIOOS (cadangan suhu untuk zona potensi ikan)
- GEBCO Compilation Group, GEBCO Grid (peta dasar batimetri)
- Open Topo Data, GEBCO 2020 (kedalaman cadangan)
- IOC Sea Level Station Monitoring Facility (validasi koreksi waktu pasut)
- OpenStreetMap contributors (peta jalan)

Peta dan kontur menggambarkan bentuk umum dasar laut (sel sekitar 450 m) dan **tidak untuk navigasi**. Waktu yang layak dicoba, zona potensi ikan, dan saran kedalaman umpan adalah perkiraan. Untuk keselamatan, peringatan resmi BMKG yang menjadi acuan. Navigasi adalah bantu arah, bukan alat navigasi resmi.

Samudra dibangun ulang dari nol (clean-room). Tidak memakai kode, nama, logo, atau aset aplikasi lain.

## Kontribusi

Lihat [CONTRIBUTING.md](CONTRIBUTING.md), [Kode Etik](CODE_OF_CONDUCT.md), dan [Kebijakan keamanan](SECURITY.md).

## Lisensi

Kode Samudra berlisensi [MIT](LICENSE): bebas dipakai, diubah, dan dibagikan, termasuk untuk keperluan komersial, asalkan pemberitahuan hak cipta dan lisensi tetap disertakan.

Pustaka pihak ketiga di `vendor/` memakai lisensinya sendiri: Chart.js (MIT) dan Leaflet (BSD 2-Clause, lihat `vendor/LEAFLET-LICENSE`). Data dari Open-Meteo, NOAA, GEBCO, Open Topo Data, IOC, dan OpenStreetMap tunduk pada ketentuan masing-masing penyedia.
