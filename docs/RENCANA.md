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
  lewat API pelanggan (tautan tamu tetap). Sejak batch 4 admin dapat mengganti templat undangan
  (termasuk yang aktif) lewat `PUT /app/api/admin/undangan/:id/templat`; `slug`, status, dan
  `data.tampilan` pilihan pelanggan dipertahankan.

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

## Iterasi unggah foto & bagikan tautan
- Permintaan: "apalagi yg kurang?" → "gasss". Dikerjakan dua butir teratas dari daftar kekurangan:
  unggah foto galeri dan pratinjau/bagikan tautan (Open Graph + WhatsApp + tautan tamu).
- Server: `server/layanan/unggahan.js` (deteksi jenis dari bita pertama JPG/PNG/WebP, simpan nama
  acak 32 hex di `data/unggahan/`, sajikan `/unggahan/<nama>` dengan cache immutable + nosniff),
  `server/rute/unggahan.js` (`POST /app/api/unggahan`, wajib masuk, 80/jam/akun, maks 5 MB),
  `server/app.js` (Content-Type gambar untuk rute unggahan, baca badan mentah, layani `/unggahan/`),
  `server/layanan/undangan.js` (galeri menerima `/unggahan/<hex>.jpg|png|webp` selain `https://`).
- Server: `server/statis.js` menyisipkan meta Open Graph/Twitter ke HTML `/u/<slug>` untuk undangan
  aktif (judul, deskripsi, URL absolut dari Host + X-Forwarded-Proto/`UNDARA_AMAN`, gambar dari foto
  galeri pertama).
- Frontend: `src/platform/api.js` (`unggahFoto`), `editor.js` (tombol Unggah foto per baris galeri +
  cuplikan + status + pembaruan alamat), `kerja.css` (gaya unggah & panel bagikan), `dashboard.js`
  (panel "Bagikan ke tamu": nama tamu → `?to=`, Salin, Kirim via WhatsApp; tombol Bagikan di kartu
  aktif), `src/js/bagian/penutup.js` (tombol Bagikan undangan via Web Share API/WhatsApp), `tamu.css`.
- Vite dev/preview mem-proxy `/unggahan` bersama `/app/api`.
- Tes: `tests/unggahan.test.js` (5 kasus) + `tests/bantu.js` (folder unggahan sementara) + `e2e.test.js`
  (og:title/og:image/og:url + draf tanpa og) → **83 tes**. `skrip/uji-browser.mjs` +7 cek (unggah foto
  di editor, foto unggahan di pratinjau & halaman tamu, Open Graph, tombol bagikan tamu, tautan
  `?to=` & WhatsApp di dashboard) → **65/65 lulus**; admin 8/8.
- Batasan yang tetap ada: berkas yatim saat foto diganti belum dibersihkan otomatis; gateway
  pembayaran masih sandbox; lupa kata sandi/email belum ada.

## Iterasi ekspor CSV, pencarian admin & CI
- Permintaan: "apalagi yg kurang" → "gass" (batch 1: ekspor CSV RSVP + pencarian/paginasi admin + CI).
- Server: `server/layanan/csv.js` (BOM UTF-8, CRLF, escaping kutip/baris baru, penjaga formula untuk sel
  berawalan `= + - @`), `semuaRsvp` di `server/layanan/rsvp.js`,
  `GET /app/api/undangan/:id/rsvp.csv` (pemilik; pelanggan lain 404) dan
  `GET /app/api/admin/undangan/:id/rsvp.csv` (admin) dengan `Content-Disposition: attachment`.
  `server/app.js` tidak lagi memanggil `kirimJson` bila handler sudah menulis ke `res`/mengembalikan
  `null`.
- Server: `/app/api/admin/pesanan` dan `/app/api/admin/undangan` menerima `q`, `halaman`, `batas`
  (1–100; bawaan 10 saat paginasi), plus `status` untuk pesanan (saringan server-side termasuk status
  pembayaran); wildcard LIKE (`%`, `_`) di-escape; respons berisi `total`, `halaman`, `batas`,
  `halaman_total`. Tanpa parameter tetap perilaku lama (500 baris terbaru).
- Frontend: `src/platform/admin.js` — kotak cari (debounce 350 ms + Enter), saringan status
  server-side, pager Sebelumnya/Berikutnya + info `N data · Hal X dari Y`, dialog Rekap RSVP dengan
  tautan **Unduh CSV**, cache pesanan per halaman untuk dialog refund; `src/platform/dashboard.js` —
  tombol **Unduh CSV** di panel RSVP; `src/platform/kerja.css` — gaya `.admin-cari`, `.pager`,
  `.panel-kepala-kanan`.
- CI: `.github/workflows/ci.yml` — GitHub Actions `ubuntu-latest`, Node 24, `npm ci` → `npm run build`
  → `npm test` (push `main`/`master`, pull request, manual).
- Tes: `tests/ekspor.test.js` (11 kasus: CSV BOM/CRLF/escaping/formula/isolasi/izin + pencarian,
  paginasi, saringan status, escape wildcard) → **94 tes**. `skrip/uji-browser.mjs` +8 cek (CSV
  dashboard, cari pesanan/undangan menyaring & menemukan, pager, saringan status, CSV admin) →
  **73/73 lulus**; admin 8/8.
- Belum dikerjakan: uji browser Playwright belum masuk CI; lupa kata sandi/email, gateway pembayaran
  nyata, gambar fallback Open Graph, dan pembersih berkas unggahan yatim belum ada.

## Iterasi akun, reset kata sandi & hapus undangan (batch 2)
- Permintaan: "apalagi yang kurang" → "yaa push lalu gas". Commit batch 1 (`9c4b407`) di-push ke
  `origin/main`, lalu dikerjakan batch 2: lupa kata sandi (outbox), ganti kata sandi, hapus undangan.
- DB: migrasi `004_reset_sandi.sql` (tabel `reset_sandi`: id = hash token, pengguna_id,
  kedaluwarsa_pada, dipakai_pada, dibuat_pada + indeks; `.down.sql` tersedia).
- Server: `server/layanan/email.js` (outbox `.txt` di `UNDARA_OUTBOX`, bawaan `data/outbox`),
  `server/http.js` (`asalPublik` dipakai juga oleh `server/statis.js` + env `UNDARA_URL_PUBLIK`),
  `server/layanan/auth.js` (`buatTokenReset`, `resetSandi`, `gantiSandi`,
  `bersihkanResetKedaluwarsa`; token 60 menit, sekali pakai, permintaan baru membatalkan yang lama,
  reset/ganti sandi mencabut sesi lama & token reset lain), `server/rute/auth.js`
  (`POST /app/api/auth/lupa-sandi`, `/reset-sandi`, `/ganti-sandi`; jawaban lupa sandi anti-enumerasi;
  `UNDARA_MODE_DEV=1` mengembalikan pratinjau tautan; rate limit 5/jam per email, 20/jam per IP,
  30/15 menit reset, 5 salah/15 menit ganti sandi), `server/layanan/pesanan.js`
  (`hapusUndanganMilik`; tolak undangan aktif/berbayar, hapus RSVP + pesanan/pembayaran belum lunas),
  `server/rute/pelanggan.js` (`DELETE /app/api/undangan/:id`), `server/app.js` (konteks
  `folderOutbox`, `modeDev`, `urlPublik`), `skrip/dev.mjs` (menyetel `UNDARA_MODE_DEV=1`).
- Frontend: `src/platform/masuk.js` (mode `lupa`, tautan `Lupa kata sandi?`, info `?reset=1`),
  `reset-sandi.html` + `src/platform/reset.js` (halaman reset baru; input Vite ditambah),
  `src/platform/akun.js` (panel Keamanan akun), `dashboard.js` (tombol Hapus + dialog konfirmasi +
  panel Keamanan akun), `admin.js` (panel Keamanan akun di Ringkasan), `kerja.css` (`.form-akun`).
- Tes: `tests/akun.test.js` (16 kasus) + `tests/bantu.js` (folder outbox sementara & opsi `modeDev`)
  → **110 tes**. `skrip/uji-browser.mjs` +14 cek (ganti sandi salah/berhasil, reset token tidak sah,
  lupa sandi + tautan outbox/mode dev, reset sukses + info masuk + login sandi baru, hapus draf +
  dialog, login sandi baru, panel keamanan admin; 4xx validasi tidak lagi dihitung galat konsol) →
  **87/87 lulus**; admin 8/8.
- Batasan yang tetap ada: email baru ke folder outbox (belum SMTP), belum ada verifikasi email,
  hapus akun/profil, 2FA, audit log; undangan berbayar tidak bisa dihapus pelanggan.

## Iterasi kesiapan produksi (batch 3)
- Permintaan: "lanjut apalagi?" → "gasss" (batch 3: email nyata + notifikasi, backup, gambar OG
  bawaan, pembersih metadata & berkas yatim, hapus akun demo, panduan deploy).
- Email: `server/layanan/email.js` kini async — bila `UNDARA_EMAIL_API_KEY` diisi kirim lewat HTTP API
  kompatibel Resend (`UNDARA_EMAIL_API_URL`, `UNDARA_EMAIL_DARI`, fallback outbox `.txt` bila kunci
  kosong; kegagalan dicatat ke log tanpa menggagalkan alur). `server/layanan/notifikasi.js`
  (`kirimNotifikasiUndanganAktif`) dipanggil dari `server/rute/pembayaran.js` (webhook asli) dan
  `server/rute/pelanggan.js` (simulasi sandbox) hanya saat pembayaran benar-benar mengaktifkan
  undangan, bukan duplikat. `server/rute/auth.js` menunggu pengiriman email reset.
- Server: `server/statis.js` memakai gambar bawaan `/og-undara.jpg` + `twitter:card
  summary_large_image` untuk undangan aktif tanpa foto; `server/layanan/unggahan.js` membuang metadata
  EXIF/XMP/IPTC/komentar (JPEG), eXIf/teks/waktu (PNG), EXIF/XMP + flag VP8X (WebP) tanpa dependensi
  luar, serta menambah `namaUnggahanTerpakai` & `bersihkanUnggahanYatim` (batas umur 24 jam, mode
  kering).
- Skrip: `skrip/backup.mjs` (`npm run backup` — `VACUUM INTO` + salinan unggahan + `info.json` +
  rotasi 7 terbaru), `skrip/bersih-unggahan.mjs` (`npm run bersih:unggahan`), `skrip/hapus-demo.mjs`
  (`npm run demo:hapus -- --ya`, fungsi `hapusAkunDemo` di `skrip/akun-demo.mjs`), dan panduan
  `docs/DEPLOY.md` (systemd, reverse proxy HTTPS, email, backup/restore, cron, checklist go-live).
- Tes: `tests/produksi.test.js` (6 kasus: adapter email HTTP + kegagalan penyedia, notifikasi
  aktif sekali saja via simulasi & webhook, backup + rotasi, hapus akun demo), `tests/unggahan.test.js`
  +3 (metadata JPEG/PNG/WebP, unggahan bersih, pembersih yatim), `tests/e2e.test.js` +1 (OG bawaan
  untuk undangan tanpa foto) → **120 tes**. `skrip/uji-browser.mjs` **87/87 lulus**; admin 8/8.
- Batasan yang tetap ada: belum ada verifikasi email/pengingat kedaluwarsa, pemindaian malware foto,
  payment gateway nyata, audit log/2FA, halaman kebijakan privasi; backup perlu dijadwalkan operator.

## Iterasi pengalaman tamu & moderasi (batch 4)
- Permintaan: "gass" (batch 4: moderasi ucapan sembunyikan/hapus oleh pelanggan & admin, paginasi /
  "Lihat semua" ucapan di halaman tamu, admin boleh ganti templat undangan aktif dengan konfirmasi &
  riwayat, Playwright masuk CI + audit aksesibilitas axe & focus trap).
- DB: `server/migrasi/005_moderasi_ucapan.sql` + `.down.sql` menambah
  `rsvp.disembunyikan INTEGER NOT NULL DEFAULT 0 CHECK (disembunyikan IN (0, 1))`;
  `server/migrasi/006_riwayat_templat.sql` + `.down.sql` menambah tabel `riwayat_templat`
  (undangan, templat lama/baru, admin, waktu).
- Server: `server/layanan/rsvp.js` (`ringkasRsvp` menyertakan `disembunyikan`, `daftarRsvp`/`semuaRsvp`
  membaca kolom & boolean, `daftarUcapanPublik`, `ambilRsvp`, `aturSembunyiRsvp`, `hapusRsvp`);
  `server/rute/publik.js` (`/publik` mengembalikan 5 ucapan terbaru + `ucapan_total`/`ucapan_batas`,
  `GET /app/api/undangan/:slug/ucapan?halaman=&batas=`); `server/rute/pelanggan.js` &
  `server/rute/admin.js` (endpoint `.../rsvp/:rsvpId/sembunyikan` & `DELETE .../rsvp/:rsvpId`,
  `PUT /app/api/admin/undangan/:id/templat`, `GET /app/api/admin/undangan/:id/templat/riwayat`,
  daftar undangan admin + `templat_kode`). Ucapan tersembunyi hilang dari publik tetapi tetap di
  daftar pemilik/admin, rekap kehadiran, dan CSV; `ringkasan.disembunyikan` menghitungnya. Ganti
  templat hanya mengubah `templat_id`/`diubah_pada`, mempertahankan `slug`, status, dan
  `data.tampilan` pelanggan; perubahan dicatat di `riwayat_templat` (templat sama tidak menambah
  riwayat).
- Frontend: `perangkapFokus(kotak)` bersama di `src/platform/ui.js` (Tab/Shift+Tab berputar, Escape
  menutup & fokus kembali ke pemicu) dipakai dialog admin dan `bukaKonfirmasi` umum di dashboard;
  panel RSVP dashboard punya kolom **Aksi** (Sembunyikan/Tampilkan, Hapus) dan ringkasan
  `N disembunyikan`; dialog Rekap RSVP admin punya moderasi + konfirmasi hapus; tab Undangan & RSVP
  admin punya dialog **Ganti templat** dengan daftar riwayat perubahan; halaman tamu menampilkan 5
  ucapan + tombol `#muat-ucapan` ("Tampilkan lebih banyak (N lagi)") yang memuat berhalaman dan
  menggabungkan item berdasarkan `id`; CSS `.tombol-ucapan-lagi` (tamu) dan `.baris-tersembunyi`
  (dashboard/admin).
- Tes & CI: `tests/moderasi.test.js` (9 kasus: paginasi `/publik` & `/ucapan`, sembunyi/tampil/hapus
  pemilik, isolasi pelanggan lain, moderasi admin, ganti templat + validasi/non-admin, riwayat
  perubahan + akses admin, tema/gaya pelanggan dipertahankan) → total **129 tes / 21 suite**.
  `skrip/uji-browser.mjs` **93/93** (+ paginasi ucapan tamu & moderasi pemilik),
  `skrip/uji-browser-admin.mjs` **19/19** (+ moderasi admin, konfirmasi hapus, ganti templat,
  riwayat, fokus kembali). Skrip baru `skrip/uji-aksesibilitas.mjs`: axe-core WCAG 2.1 A/AA pada 13
  halaman/dialog + uji perangkap fokus 3 dialog → **24/24**. DevDependencies baru `playwright@1.65.2`
  dan `axe-core@4.14.1`; skrip browser memprioritaskan `node_modules/playwright-core`.
  `.github/workflows/ci.yml` memasang Chromium (`npx playwright install --with-deps chromium`) dan
  menjalankan uji browser + aksesibilitas terhadap server sementara (DB/unggahan/outbox di folder
  temp, `UNDARA_MODE_DEV=1`).
- Batasan: belum ada antrean moderasi ucapan terpusat atau riwayat siapa menyembunyikan/menghapus
  ucapan; ucapan tersembunyi tetap ikut ekspor CSV (kolom CSV tidak berubah); audit axe otomatis
  bukan pengganti uji manual pembaca layar; riwayat ganti templat hanya terlihat oleh admin (tidak
  ditampilkan ke pelanggan).

## Iterasi kesiapan produksi & operasional (batch 5)
- Permintaan: "yaa gass" (batch 5 rekomendasi: audit log admin, verifikasi email + notifikasi refund
  & pengingat kedaluwarsa, halaman kebijakan privasi & syarat layanan, healthcheck/pemantauan +
  panduan cron, serta keputusan folder lama & akun demo).
- DB: `007_audit_admin.sql` (tabel `audit_admin`: admin, aksi, target, detail JSON, waktu),
  `008_verifikasi_email.sql` (`pengguna.email_terverifikasi_pada` + tabel `verifikasi_email` token
  hash SHA-256 berlaku 24 jam sekali pakai), `009_pengingat_kedaluwarsa.sql`
  (`undangan.pengingat_kedaluwarsa_pada` & `pengingat_kedaluwarsa_untuk`). Semua punya `.down.sql`.
- Server: `server/layanan/audit.js` (`catatAudit`, `daftarAudit` dengan paginasi/pencarian);
  `server/rute/admin.js` mencatat audit untuk tambah/ubah templat & paket, refund, tandai
  kedaluwarsa, sembunyikan/tampilkan/hapus RSVP, ganti templat undangan, tambah admin, plus
  `GET /app/api/admin/audit`; `server/layanan/auth.js` + `server/rute/auth.js` menambah verifikasi
  email (kirim saat daftar, `POST /app/api/auth/kirim-verifikasi`, `POST /app/api/auth/verifikasi-email`,
  respons pengguna `email_terverifikasi`); `server/layanan/notifikasi.js` menambah
  `kirimNotifikasiRefund` (dipanggil setelah refund admin) dan `kirimPengingatKedaluwarsa`;
  `server/rute/publik.js` memperluas `/app/api/kesehatan` (cek basis data & folder).
- Skrip: `skrip/pengingat-kedaluwarsa.mjs` (`npm run pengingat:kedaluwarsa`, opsi `--hari`, `--kering`,
  `--json`), `skrip/cek-kesehatan.mjs` (`npm run kesehatan -- <url>`, `--json`, `--timeout`).
- Frontend: dashboard menampilkan banner `#verifikasi-email` + tombol kirim ulang + tautan pratinjau
  mode dev; halaman `/verifikasi-email` (`verifikasi-email.html`, `src/platform/verifikasi.js`);
  halaman `/privasi` & `/syarat` (`privasi.html`, `syarat.html`, CSS `.halaman-dokumen`) dengan tautan
  di kaki situs (`tata.js`) dan halaman auth; tab **Audit** di admin (`tabAudit`, `#cari-audit`,
  ringkasan aksi Indonesia, pager).
- Tes & CI: `tests/batch5.test.js` (7 kasus: audit semua aksi + paginasi/pencarian/isolasi/refund
  ganda, verifikasi email token hash/sekali pakai/kirim ulang/rate limit/mode dev, pengingat
  kedaluwarsa sekali per masa aktif/mode kering/kirim ulang setelah masa aktif berubah, healthcheck)
  → total **137 tes / 24 suite**. `tests/statis.test.js` memeriksa halaman legal & verifikasi.
  `skrip/uji-browser.mjs` **102/102** (+ tautan privasi/syarat, banner & verifikasi email, halaman
  legal/verifikasi di 375 px, tab Audit); `skrip/uji-browser-admin.mjs` **20/20** (+ audit admin);
  `skrip/uji-aksesibilitas.mjs` **28/28** (17 audit axe + perangkap fokus 3 dialog + persiapan).
- Dokumen & operasional: `docs/DEPLOY.md` memuat daftar email terbaru, cron backup/pengingat/pembersih,
  pemantauan `npm run kesehatan`, checklist go-live 137 tes & migrasi 005–009; `docs/DATABASE.md`
  mencatat tabel/kolom baru.
- Belum dieksekusi (butuh persetujuan eksplisit): penghapusan folder lama (`undangan/`, `arsip/`,
  `pelanggan/`, `rina-dimas/` tetap dipertahankan) dan penghapusan akun demo di `data/undara.db` asli
  (skrip `npm run demo:hapus -- --ya` tetap tersedia untuk dijalankan operator sebelum produksi).
- Batasan: verifikasi email lunak (tidak memblokir checkout/pembayaran); pengingat kedaluwarsa butuh
  cron operator; halaman legal masih rancangan; audit belum punya retensi/ekspor khusus (tersimpan di
  SQLite & ikut backup); notifikasi email bergantung penyedia/outbox.

## Catatan verifikasi akhir
- `npm test`: 137 lulus, 0 gagal, 24 suite (server, isolasi, pembayaran, RSVP, admin, tampilan/CMS,
  unggahan foto + metadata/yatim, ekspor CSV & pencarian/paginasi, akun/reset/ganti sandi/hapus
  undangan, email HTTP/notifikasi/backup/hapus demo, moderasi ucapan & ganti templat + riwayat, audit
  admin/verifikasi email/refund/pengingat/healthcheck, statis + halaman legal, E2E + Open Graph +
  gambar bawaan, kontras UI + semua berkas tema, kode).
- `node skrip/uji-browser.mjs`: 102/102 lulus; `node skrip/uji-browser-admin.mjs`: 20/20 lulus;
  `node skrip/uji-aksesibilitas.mjs`: 28/28 lulus (termasuk: 6 templat + 3 gaya di beranda, tautan
  kebijakan privasi & syarat, banner & halaman verifikasi email, ganti tema/gaya & sembunyikan/pindah
  bagian di editor langsung terlihat di pratinjau, halaman tamu memakai tema/gaya/urutan pilihan
  pelanggan, paginasi ucapan & tombol Tampilkan lebih banyak, moderasi ucapan pemilik & admin, ganti
  templat oleh admin + riwayat perubahan, tab Audit admin, lencana hero mengikuti suasana, panggung
  demo mengganti tema & gaya, unggah foto galeri, Open Graph, tautan bagikan tamu, Unduh CSV RSVP,
  cari/pager/saringan admin, ganti sandi, lupa/reset sandi, hapus undangan draf, axe WCAG 2.1 A/AA
  pada 17 halaman/dialog termasuk halaman legal & verifikasi + perangkap fokus dialog).
- Uji manual skrip CLI: `npm run backup` (snapshot + unggahan), `npm run bersih:unggahan -- --kering
  --umur 0`, `npm run demo:hapus` (tanpa `--ya` keluar 1; dengan `--ya` berjalan) pada database
  sementara; `node skrip/cek-kesehatan.mjs` sehat (0) & gagal (1); `node skrip/pengingat-kedaluwarsa.mjs
  --kering` menemukan undangan dalam jendela yang diminta dan tidak menandai/mengirim.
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
