# RENCANA — Undara v1

Status: ☐ belum · ◐ dikerjakan · ☑ selesai. Perbarui tanda saat langkah selesai.

| # | Langkah | File disentuh | Verifikasi | Depends | Status |
|---|---|---|---|---|---|
| 1 | Skema + migrasi + seed (3 templat, 2 paket, admin) | `server/db.js`, `server/migrasi/*.sql`, `server/seed.js`, `docs/DATABASE.md`, `tema/senja-ungu.json`, `tema/daun-sage.json` | `npm run db:siap`, `npm run migrasi:status`, tes skema lewat `inti.test.js` | — | ☑ |
| 2 | Inti server: http, sesi cookie, hash sandi scrypt, validasi, error, statis, CSP | `server/http.js`, `server/keamanan.js`, `server/validasi.js`, `server/app.js`, `server/statis.js`, `server/index.js` | tes registrasi/sesi, `statis.test.js` | 1 | ☑ |
| 3 | Isolasi data pelanggan (risiko terbesar, dikerjakan lebih awal) | `server/rute/pelanggan.js`, `server/layanan/undangan.js` | `inti.test.js` › isolasi data: 401 tanpa login, 404 lintas pelanggan, `pengguna_id` dari body diabaikan | 2 | ☑ |
| 4 | Katalog + checkout + pembayaran sandbox + webhook + aktivasi | `server/rute/publik.js`, `server/rute/pembayaran.js`, `server/layanan/pesanan.js`, `server/layanan/pembayaran.js`, `tests/bantu.js`, `tests/inti.test.js`, `tests/e2e.test.js` | tes: tanda tangan salah 401, nominal tidak cocok, idempoten, telat bayar, batas waktu, harga terkunci | 1,2 | ☑ |
| 5 | RSVP tamu tanpa akun + undangan aktif | `server/layanan/rsvp.js`, `server/rute/publik.js`, `src/js/bagian/rsvpApi.js`, `src/js/tamu/mulai.js`, `u.html` | `lanjutan.test.js` › RSVP: tersimpan, validasi, rate limit, undangan draf/kedaluwarsa ditolak | 4 | ☑ |
| 6 | Admin: templat, paket, pesanan, refund, rekap RSVP, admin baru | `server/rute/admin.js`, `tests/lanjutan.test.js` | tes: non-admin 403, validasi harga bulat, minimal 1 templat/paket aktif, refund sekali | 1,2 | ☑ |
| 7 | Halaman publik: jualan, galeri + pratinjau hidup, masuk/daftar | `index.html`, `galeri.html`, `masuk.html`, `src/platform/{ui.css,ui.js,api.js,tata.js,jualan.css,jualan-lanjut.css,pratinjau.css,beranda.js,galeri.js,masuk.js,kartu.js}` | build, `uji-browser.mjs` (beranda, galeri, daftar), cek 375/1440 | 4 | ☑ |
| 8 | Editor + pratinjau langsung, checkout, pembayaran sandbox, dashboard | `editor.html`, `checkout.html`, `bayar.html`, `dashboard.html`, `src/platform/{kerja.css,editor.js,checkout.js,bayar.js,dashboard.js}` | `uji-browser.mjs` alur pelanggan ujung ke ujung | 3,4 | ☑ |
| 9 | Admin UI + polish aksesibilitas/kontras/copy + README | `admin.html`, `src/platform/admin.js`, `skrip/uji-browser-admin.mjs`, `tests/{kontras.test.js,kode.test.js}`, `README.md` | `uji-browser-admin.mjs`, `npm test`, `npm run build` | 5,6 | ☑ |
| 10 | Audit dependensi & pembersihan | `package.json`, `.gitignore`, `docs/RENCANA.md` | `npm audit`, `git status` bersih dari artefak | semua | ☑ |

## Keputusan yang sulit dibatalkan
- **Skema database & nilai uang integer rupiah** — `docs/DATABASE.md`. Mengubah nama tabel/kolom
  setelah ada data pelanggan butuh migrasi baru, bukan sunting migrasi lama.
- **Kontrak URL**: `/u/<slug>` untuk undangan tamu, `/app/api/...` untuk API. Tautan yang sudah
  dibagikan ke tamu bergantung pada `/u/<slug>`.
- **Status pesanan & pembayaran** menjadi acuan aktivasi undangan dan refund.
- **Kunci templat/tema setelah aktif**: `templat_id` dan `slug` undangan aktif tidak bisa diganti
  lewat API pelanggan (tautan tamu tetap). Belum ada endpoint admin untuk mengganti templat
  undangan yang sudah aktif; bila dibutuhkan, tambahkan sebagai keputusan terpisah.

## Iterasi desain (setelah tinjauan visual)
- Arah visual diganti dari "artikel blog krem" ke kertas cetak warisan Nusantara: latar berbutir,
  motif kawung SVG di area tinta dan kartu, tipografi Bodoni besar, tombol dengan isian menyapu.
- Beranda dirakit ulang: hero dengan pratinjau undangan hidup di bingkai ponsel (tiga suasana bisa
  dicoba), judul per baris + kata berputar, pita berjalan, tumpukan kartu langkah kerja (sticky),
  tabel harga editorial (bertumpuk di seluler), diagram "tautan untuk tamu" (menggantikan kutipan
  yang terasa seperti testimoni karangan), FAQ bernomor, ajakan dengan cincin berputar.
- Halaman kerja diberi kepala bertinta & angka ringkasan besar; "1" tidak lagi mirip "I".
- `src/platform/gerak.js`: gulir muncul, paralaks, magnetik, tilt, hitung angka, pengamat ulang;
  semuanya mati saat `prefers-reduced-motion: reduce` dan hanya menganimasikan transform/opacity.
- Perbaikan dari pemeriksaan tangkapan layar: judul langkah putih di atas kartu putih (kontras),
  sel harga "Semua templat" menampilkan `true`, tabel harga memicu gulir samping 375 px (kini
  bertumpuk), kartu melayang menutupi sampul di ponsel (kini turun ke bawah ponsel), tombol
  Dashboard ganda di editor, posisi iframe hero yang menutupi judul, dan iframe pratinjau yang
  bisa tertinggal di keadaan "memuat" bila pesan "siap" terlewat (kini ada ping ulang).
- Temuan putaran akhir: huruf "U" Bodoni Moda menipis sampai nyaris hilang pada `opsz` besar
  ("Kelola Undara" terbaca "Kelola  ndara") → `font-optical-sizing: none` di judul; angka besar
  ringkasan dipindah ke Jost `tabular-nums`; paragraf `.bab` di atas latar tinta kini memakai
  `--gading-redup` (sebelumnya warna teks redup untuk latar terang sehingga nyaris tak terbaca).

## Iterasi CMS tampilan (tema, gaya, bagian)
- Permintaan: "buat seperti CMS, jadi client bisa mengubahnya sendiri dan sediakan beberapa template
  dan tema juga". Interpretasi: pelanggan (client) mengatur sendiri tampilan undangannya lewat
  editor; katalog diperluas dengan templat & tema baru.
- Tema dan templat dipisahkan: dulu templat = tema (3 pasang tetap). Kini `templat` punya kolom
  `gaya` (kawung/polos/bingkai) + tema bawaan, dan pelanggan bisa memilih tema (6), gaya (3), serta
  urutan/bagian undangan (7 bagian bisa diurutkan & disembunyikan). Pilihan disimpan di
  `undangan.data.tampilan`; server merapikan (`rapikanTampilan`) dan saat halaman tamu dibaca pilihan
  pelanggan menang, nilai tak dikenal kembali ke bawaan templat.
- Tambahan katalog: 3 tema baru (`biru-laut`, `terakota`, `malam-emas`, masing-masing dengan pasangan
  huruf Google Fonts baru) dan 3 templat baru (`samudra-biru` gaya polos, `terakota-pagi` gaya
  bingkai, `malam-emas` gaya kawung) → total 6 templat & 6 tema. Seed berjalan idempoten; DB lama
  mendapat 3 templat baru lewat `npm start`/`db:siap` (diuji pada salinan `data/undara.db`: migrasi
  003 diterapkan, 6 templat ada, admin tetap 1).
- Migrasi `003_tampilan.sql`: `ALTER TABLE templat ADD COLUMN gaya TEXT NOT NULL DEFAULT 'kawung'`.
- Editor: bagian `Tampilan` (kisi tema dengan contoh huruf asli yang dimuat malas saat dibuka, gaya
  sampul dengan ikon mini, daftar urutan/bagian dengan tombol panah & centang Tampil). Pratinjau
  langsung mengikuti pilihan; simpan otomatis tetap berjalan. Huruf tema di kartu pilihan dimuat saat
  detail dibuka agar halaman editor tidak berat.
- Engine tamu: `normalisasiBagian()` + `susunKonten()` menyusun bagian sesuai urutan/tampil;
  `data-gaya` dipasang di `<html>`; CSS variasi ada di `src/css/gaya.css` dan dipakai juga oleh
  poster kartu templat di beranda/galeri.
- Admin: pilihan gaya pada form templat (validasi `GAYA_TEMPLAT`, default `kawung`), kolom Gaya di
  tabel.

## Iterasi beranda "panggung" (animasi penuh)
- Permintaan: "tampilan awal masih terlalu ai slop. terlalu banyak huruf. dan juga buat menjadi full
  animasi agar lebih menarik client". Interpretasi: hero gelap beranimasi (kawung berparalaks, sinar,
  kilau, ponsel apung dengan cincin berputar & kaca bersapuan), teks dipangkas, templat jadi kartu
  ringkas, harga jadi dua kartu paket, dan demo tema/gaya yang berputar otomatis.
- Berkas: `index.html` (ditulis ulang), `src/platform/tampilan-baru.css` (baru),
  `src/platform/beranda.js` (ditulis ulang: `dataHero`, `#pilih-suasana`, lencana hero, paket kartu,
  panggung demo tema/gaya malas dengan putar otomatis), `src/platform/kartu.js` (opsi `ringkas`),
  `src/platform/jualan.css` (gaya hero lama `.hero/.panggung/.melayang/.kata-putar` dihapus; hover
  kartu memakai `--angkat` agar tidak menimpa transform tilt), `src/platform/gerak.js` (bilah gulir,
  sorot, tilt variabel, paralaks latar, `data-tepi`, `data-hitung` dengan `data-akhiran`),
  `src/platform/ui.css` (aturan `[data-tilt]`, `[data-sorot]`, `[data-tepi]`, `.bilah-gulir`,
  `.judul-baris`, reset reduced-motion).
- `skrip/uji-browser.mjs`: selector paket `.kartu-paket .nama-paket`, cek hero `.hero-baru`, plus 4
  cek baru (lencana hero, 6 tema demo, demo ganti tema, demo ganti gaya) → 58 cek.
- `tests/kontras.test.js`: `tampilan-baru.css` masuk daftar berkas yang keyframes-nya diperiksa.

## Catatan verifikasi akhir
- `npm test`: 78 lulus, 0 gagal (server, isolasi, pembayaran, RSVP, admin, tampilan/CMS, statis,
  E2E, kontras UI + semua berkas tema, kode).
- `node skrip/uji-browser.mjs`: 58/58 lulus; `node skrip/uji-browser-admin.mjs`: 8/8 lulus
  (termasuk: 6 templat + 3 gaya di beranda, ganti tema/gaya & sembunyikan/pindah bagian di editor
  langsung terlihat di pratinjau, halaman tamu memakai tema/gaya/urutan pilihan pelanggan, lencana
  hero mengikuti suasana, panggung demo mengganti tema & gaya).
- Tangkapan layar 1440 px & 375 px diperiksa untuk hero baru, kartu templat ringkas, langkah kerja,
  paket harga, panggung demo tema/gaya, FAQ, ajakan, editor (bagian Tampilan), galeri, dan undangan
  tamu dengan tiga kombinasi tema/gaya. Tanpa scroll horizontal di 1440/1280/375 px; reduced-motion
  mematikan `gerak_html` dan semua `[data-reveal]` tampil (opacity 1).
- `npm run build` sukses. `npm audit`: 0 kerentanan.

## Temuan yang diperbaiki selama verifikasi
- `PUT /undangan/:id` tanpa `data` menimpa isi undangan dengan data kosong → kini `data` opsional.
- Pratinjau iframe diblokir `frame-ancestors 'none'` → `u.html` memakai `frame-ancestors 'self'`.
- Listener `message` dipasang di elemen iframe, padahal event tiba di `window` induk.
- Galeri `#pilih-templat` kehilangan `id` saat ditulis ulang; posisi tombol bayar checkout;
  halaman bayar tanpa transaksi `menunggu` (setelah gagal) kini menawarkan "Coba bayar lagi";
  pemilih `h()` dengan nilai `null/undefined` (mis. tombol admin untuk pelanggan) dan
  `replaceChildren(undefined)` di beberapa halaman.
- Scroll horizontal 375 px di beranda dari lingkaran dekoratif hero.
