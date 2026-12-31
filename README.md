# Undara — platform undangan pernikahan digital

Undara adalah platform untuk membuat, membayar, dan membagikan undangan pernikahan digital.
Pelanggan mendaftar, memilih satu dari enam templat, mengisi data acara sambil melihat pratinjau
langsung, mengatur sendiri tema warna, gaya sampul, serta urutan/bagian undangan lewat bagian
**Tampilan** (seperti CMS), memilih paket, membayar, lalu membagikan satu tautan `/u/<slug>` kepada
tamu. Tamu membuka undangan dan mengirim RSVP tanpa akun. Admin mengelola templat (termasuk tema &
gaya bawaan), paket, pesanan, refund, mencari/menyaring daftar pesanan & undangan, mengganti templat
undangan (termasuk yang sudah aktif), memoderasi ucapan tamu (sembunyikan/hapus), menelusuri jejak
audit tindakan admin, serta melihat dan mengunduh rekap RSVP (CSV).

Versi ini: **6 templat, 6 tema, 3 gaya sampul** (`kawung`, `polos`, `bingkai`), 2 paket, pembayaran
**simulasi sandbox**, unggah foto galeri (JPG/PNG/WebP, maks 5 MB, metadata dibuang) atau tempel
tautan `https://`, pratinjau tautan WhatsApp (Open Graph + gambar bawaan `og-undara.jpg`), generator
tautan tamu `?to=Nama`, ekspor CSV RSVP, pencarian & paginasi admin, lupa/ganti kata sandi + hapus
undangan, verifikasi email pelanggan, email transaksional (API HTTP / outbox) + notifikasi undangan
aktif/refund + pengingat kedaluwarsa, moderasi & paginasi ucapan tamu, ganti templat undangan oleh
admin, audit log admin, halaman kebijakan privasi & syarat layanan, healthcheck pemantauan, audit
aksesibilitas (axe + perangkap fokus), backup database + unggahan, serta CI GitHub Actions (termasuk
Playwright).

- Arah produk & batasan v1: [`docs/ARAH.md`](docs/ARAH.md)
- Desain visual: [`docs/DESAIN.md`](docs/DESAIN.md)
- Rencana & status langkah: [`docs/RENCANA.md`](docs/RENCANA.md)
- Skema database: [`docs/DATABASE.md`](docs/DATABASE.md)
- Deploy & operasional (HTTPS, email, backup): [`docs/DEPLOY.md`](docs/DEPLOY.md)

## Teknologi

- **Frontend**: Vite + HTML, CSS, JavaScript biasa. Mesin undangan tamu (`src/js/`) adalah mesin
  Undangan Kawung yang sudah ada di repo ini, ditambah RSVP tersimpan.
- **Backend**: Node.js (`http` bawaan) + `node:sqlite` (bawaan Node 22.5+, tanpa dependensi server).
- **Tes**: `node:test` bawaan; uji browser dan audit aksesibilitas memakai `playwright` + `axe-core`
  (devDependencies, tidak masuk bundel). Backend tanpa dependensi server.

Butuh **Node.js 22.5 atau lebih baru** (diuji di Node 26).

## Menjalankan di komputer

```bash
npm install                       # sekali saja (Vite)
npm run db:siap -- admin@undara.id sandi-admin-minimal-12 "Nama Admin"
npm run build                     # menghasilkan dist/ (halaman + aset)
npm start                         # http://localhost:3000
```

`db:siap` menjalankan migrasi, mengisi katalog awal (6 templat, 2 paket), dan membuat akun admin
bila email + sandi diberikan. Tanpa admin pun situs tetap jalan; tambahkan admin kapan saja:

```bash
npm run admin:baru -- admin@undara.id sandi-minimal-12-karakter "Nama Admin"
```

### Akun demo

```bash
npm run demo:akun
```

Perintah ini (idempoten — aman dijalankan ulang) membuat/menyiapkan di database (`data/undara.db`):

| Peran | Email | Kata sandi | Untuk |
| --- | --- | --- | --- |
| Admin demo | `admin.demo@undara.id` | `admin-demo-undara-2026` | `/admin` |
| Pelanggan demo | `demo@undara.id` | `demo-pelanggan-2026` | `/dashboard`, `/editor` |

Pelanggan demo langsung punya satu undangan **aktif** contoh `/u/demo-rina-dimas?to=Nama%20Tamu`
(templat Kawung Marun, paket Premium) lengkap dengan 2 RSVP tamu, sehingga dashboard, editor, dan
halaman tamu bisa langsung dicoba. Undangan demo yang sudah aktif bisa diubah tema/gaya/bagiannya di
editor; untuk checkout ulang, buat undangan baru dari galeri. Ganti kata sandi akun demo sebelum
dipakai di lingkungan publik, atau hapus seluruh akun demo sebelum produksi dengan
`npm run demo:hapus -- --ya` (akun lain tidak disentuh; lihat [`docs/DEPLOY.md`](docs/DEPLOY.md)).

### Variabel lingkungan

| Variabel | Guna | Bawaan |
| --- | --- | --- |
| `PORT` | Port server | `3000` |
| `UNDARA_DB` | Lokasi berkas SQLite | `data/undara.db` |
| `UNDARA_RAHASIA` | Kunci hash IP untuk rate limit | nilai pengembangan (ganti di produksi) |
| `UNDARA_RAHASIA_WEBHOOK` | Kunci HMAC tanda tangan webhook | nilai pengembangan (ganti di produksi) |
| `UNDARA_ADMIN_EMAIL`, `UNDARA_ADMIN_SANDI` | Admin awal saat `db:siap`/server pertama kali jalan | kosong |
| `UNDARA_AMAN` | `1` = tambahkan atribut `Secure` pada cookie sesi (wajib di belakang HTTPS) | kosong |
| `UNDARA_UNGGAHAN` | Folder penyimpanan foto unggahan pelanggan (disajikan di `/unggahan/<nama>`) | `data/unggahan` |
| `UNDARA_OUTBOX` | Folder email keluar tahap awal saat tidak ada API email (pengganti SMTP, berkas `.txt`) | `data/outbox` |
| `UNDARA_EMAIL_API_KEY` | Kunci API penyedia email HTTP kompatibel Resend; bila diisi, email dikirim lewat API (bukan outbox) | kosong |
| `UNDARA_EMAIL_DARI` | Alamat pengirim email (mis. `Undara <no-reply@domainmu.id>`) | `Undara <no-reply@undara.id>` |
| `UNDARA_EMAIL_API_URL` | URL endpoint kirim email penyedia | `https://api.resend.com/emails` |
| `UNDARA_BACKUP` | Folder tujuan `npm run backup` | `data/backup` |
| `UNDARA_BACKUP_SIMPAN` | Jumlah backup terbaru yang disimpan (rotasi) | `7` |
| `UNDARA_MODE_DEV` | `1` = mode pengembangan: respons lupa sandi menyertakan tautan reset (jangan dipakai di produksi) | kosong (`npm run dev` menyetel `1`) |
| `UNDARA_URL_PUBLIK` | Alamat asal publik untuk tautan email & Open Graph (mis. `https://undara.id`); bila kosong dari header `Host` | kosong |
| `UNDARA_URL` | Alamat server untuk skrip pemantauan/uji browser (`npm run kesehatan`, `skrip/uji-*.mjs`) | kosong (skrip punya bawaan sendiri) |

Jangan menaruh nilai rahasia di berkas yang ikut ter-commit. `.env` dan `data/` sudah masuk
`.gitignore`.

### Mode pengembangan

```bash
npm run dev        # API (:3001) + Vite (:5173) sekaligus; buka http://localhost:5173
```

`npm run dev` menjalankan `skrip/dev.mjs`: server API di port **3001** (tidak bentrok dengan app
lain yang memakai :3000) dan Vite dev server di :5173 yang meneruskan `/app/api` ke :3001. Bila
ingin terpisah, jalankan `npm run dev:api` (:3001, dengan `--watch`) dan `npm run dev:vite` di dua
terminal — arah proxy bisa diubah lewat env `UNDARA_API`. Perubahan `src/` dan `*.html` langsung
terlihat tanpa build ulang. `npm run dev` juga menyetel `UNDARA_MODE_DEV=1` pada API: formulir
**Lupa kata sandi** akan menampilkan tautan reset langsung (email keluar tersimpan di `data/outbox/`).

Untuk menjalankan hasil build (`dist/`) gunakan `npm start` atau `npm run preview` (keduanya
`node server/index.js`, port 3000). Catatan: di mode Vite, tautan undangan tamu `/u/<slug>` hanya
berfungsi lewat server Node (`npm start`); di Vite buka `/u.html?pratinjau=1` untuk pratinjau atau
`/rina-dimas/` untuk undangan statis lama.

> **Jangan memakai `vite preview` atau server statis untuk menjalankan situs ini.** Keduanya hanya
> menyajikan `dist/` tanpa rute `/app/api`, sehingga katalog gagal dimuat (galeri menampilkan
> "Ada yang tersendat — 404"). `npm run preview` sudah diarahkan ke `node server/index.js`, sama
> seperti `npm start`, agar API dan halaman dilayani bersama.

## Halaman

| Alamat | Isi |
| --- | --- |
| `/` | Halaman jualan: hero gelap beranimasi dengan pratinjau hidup, pita warna tema, 6 templat ringkas, cara kerja, 2 kartu paket, panggung demo tema & gaya, FAQ |
| `/galeri` | Galeri templat dengan saringan suasana dan pratinjau hidup di bingkai ponsel |
| `/masuk` | Masuk & daftar akun (`?mode=daftar`), lupa kata sandi (`?mode=lupa`), info setelah reset (`?reset=1`) |
| `/reset-sandi?token=<token>` | Halaman membuat kata sandi baru dari tautan reset yang dikirim ke email |
| `/verifikasi-email?token=<token>` | Halaman verifikasi email dari tautan yang dikirim saat daftar/kirim ulang |
| `/privasi` | Halaman kebijakan privasi (rancangan operasional; tinjau sebelum produksi) |
| `/syarat` | Halaman syarat layanan (rancangan operasional; tinjau sebelum produksi) |
| `/editor?templat=<kode>` | Membuat undangan draf dari templat lalu membuka editor |
| `/editor?undangan=<id>` | Editor data acara + bagian Tampilan (tema, gaya, urutan/bagian) + pratinjau langsung; simpan otomatis |
| `/checkout?undangan=<id>` | Pilih paket, ringkasan pesanan |
| `/bayar?pesanan=<id>` | Tagihan & simulasi pembayaran sandbox (berhasil/gagal/kedaluwarsa), tautan aktif |
| `/dashboard` | Undangan milik pengguna, banner verifikasi email (kirim ulang), status pesanan, hapus undangan yang belum dibayar, `?undangan=<id>` membuka rekap RSVP + moderasi ucapan (Sembunyikan/Tampilkan, Hapus) + **Unduh CSV**, panel **Keamanan akun** (ganti kata sandi) |
| `/admin` | Ringkasan + panel **Keamanan akun**, templat, paket & harga, pesanan & pembayaran (cari, saring status, paginasi, refund), undangan & RSVP (cari, paginasi, ganti templat undangan, moderasi ucapan, unduh CSV), **Audit** (jejak tindakan admin, cari & paginasi) |
| `/u/<slug>?to=Nama` | Undangan tamu (tanpa akun) + formulir RSVP + 5 ucapan terbaru dengan tombol **Tampilkan lebih banyak** + tombol bagikan; HTML-nya disisipi meta Open Graph sesuai data undangan |
| `/unggahan/<nama>` | Foto galeri hasil unggahan pelanggan (disajikan server dari `data/unggahan/`) |

Undangan statis lama (`/rina-dimas/`) tetap dilayani.

Beranda (`index.html` + `src/platform/beranda.js` + `src/platform/tampilan-baru.css`) memakai gaya
"panggung": hero gelap dengan motif kawung berparalaks, sinar & kilau bergerak, ponsel apung berisi
iframe pratinjau hidup (`#pratinjau-hero`), dan tombol pilih suasana (`#pilih-suasana`, pilihan
diingat di `localStorage`). Di bagian `#tampilan` ada panggung demo tema & gaya (`#pratinjau-tema`,
`#pilih-tema-demo`, `#pilih-gaya-demo`) yang iframe-nya dimuat malas dan memutar 6 tema otomatis
sampai pengguna memilih sendiri. Semua animasi mati pada `prefers-reduced-motion: reduce`; detail
di [`docs/DESAIN.md`](docs/DESAIN.md).

## Tampilan & tema (CMS undangan)

Pelanggan bisa mengatur tampilan undangannya sendiri tanpa menghubungi admin. Semua pengaturan ada
di bagian **Tampilan** pada editor dan langsung terlihat di pratinjau:

- **Tema warna & huruf** — 6 tema di folder `tema/`: `kawung-marun`, `senja-ungu`, `daun-sage`,
  `biru-laut`, `terakota`, `malam-emas`. Tema hanya mengganti palet & pasangan huruf, jadi bisa
  dipadukan dengan templat mana pun. Tema pilihan bisa diubah kapan saja (termasuk setelah aktif).
- **Gaya sampul** — `kawung` (lengkung kawung klasik), `polos` (minimalis bergaris tunggal), dan
  `bingkai` (bingkai ganda bersudut siku). Gaya diatur lewat `data-gaya` di `<html>` dan CSS
  `src/css/gaya.css`.
- **Urutan & bagian** — pelanggan dapat menaikkan/menurunkan urutan bagian undangan dan
  menyembunyikan bagian yang tidak diinginkan (mis. amplop digital). Lengkung pembuka dan penutup
  selalu tampil.

Templat di katalog tetap menjadi **titik awal** (nama, deskripsi, suasana, tema bawaan, gaya
bawaan). Pilihan pelanggan disimpan di `undangan.data.tampilan` (lihat `docs/DATABASE.md`) dan
dimenangkan atas bawaan templat saat halaman tamu dibaca; nilai yang tidak dikenal kembali ke
bawaan templat. Alamat `/u/<slug>` tetap dikunci setelah undangan aktif, tetapi tema, gaya, dan
bagian tetap bebas diubah.

**Menambah tema baru:** salin `tema/_contoh-tema-baru.json` menjadi `tema/<kode-baru>.json`, isi
`nama`, `warna` (10 kunci) dan `huruf` (termasuk `google` untuk Google Fonts), lalu tambahkan
templat lewat admin dengan memilih tema tersebut. `tests/kontras.test.js` memeriksa semua berkas
`tema/*.json` memenuhi kontras teks 4.5:1, dan `src/js/inti/tema.js` memvalidasi warna/huruf sebelum
memasangnya sebagai variabel CSS.

## Unggah foto & bagikan tautan

- **Unggah foto galeri** — di editor bagian *Galeri foto*, tiap baris punya tombol **Unggah foto**
  (input berkas). `POST /app/api/unggahan` menerima badan berkas mentah (`Content-Type:
  image/jpeg|image/png|image/webp`, maks 5 MB, wajib masuk, batas 80 unggahan/jam per akun). Jenis
  berkas dikenali dari bita pertama (SVG ditolak), disimpan dengan nama acak 32 hex di
  header disimpan dengan nama acak 32 hex setelah **metadata EXIF/XMP/IPTC/teks/komentar dibuang**
  (tanpa dependensi luar; struktur gambar penting dipertahankan), di `data/unggahan/` (env
  `UNDARA_UNGGAHAN`), lalu disajikan di `/unggahan/<nama>` dengan `Cache-Control: immutable` dan
  `X-Content-Type-Options: nosniff`. `galeri[].src` kini menerima `/unggahan/<nama>` atau tautan
  `https://`. Array dev server sudah mem-proxy `/unggahan` ke API. Berkas yatim (tidak dirujuk
  undangan mana pun, umur > 24 jam) dibersihkan lewat `npm run bersih:unggahan`.
- **Bagikan ke tamu** — dashboard undangan aktif punya panel **Bagikan ke tamu**: isi nama tamu
  (opsional) → tautan `/u/<slug>?to=Nama` + tombol **Salin tautan** dan **Kirim via WhatsApp**
  (`wa.me/?text=…`). Halaman tamu juga punya tombol **Bagikan undangan** (Web Share API, jatuh ke
  WhatsApp).
- **Pratinjau tautan (Open Graph)** — server menyisipkan `<title>`, `meta description`,
  `og:title`, `og:description`, `og:url`, `og:image` (foto galeri pertama, termasuk hasil unggahan),
  `og:image:alt`, `twitter:card`, dan `twitter:image` ke HTML `/u/<slug>` untuk undangan yang
  **aktif**; slug draf/tidak dikenal memakai HTML generik. Undangan tanpa foto memakai gambar bawaan
  1200×630 **`/og-undara.jpg`** (kartu merek Undara di `public/`) agar pratinjau tautan tetap
  bergambar. Alamat absolut dibangun dari `UNDARA_URL_PUBLIK` atau header `Host` +
  `X-Forwarded-Proto` (atau `UNDARA_AMAN=1`).

## Ekspor CSV & pencarian admin

- **CSV RSVP** — `GET /app/api/undangan/:id/rsvp.csv` (hanya pemilik undangan; pelanggan lain `404`)
  dan `GET /app/api/admin/undangan/:id/rsvp.csv` (admin) mengembalikan `text/csv; charset=utf-8`
  dengan `Content-Disposition: attachment; filename="rsvp-<slug>.csv"`. Isi: BOM UTF-8 + CRLF agar
  rapi di Excel/Google Sheets; kolom `No,Nama,Kehadiran,Jumlah Tamu,Ucapan,Dikirim`; kutip ganda
  di-escape; sel berawalan `=`, `+`, `-`, `@` (atau tab/CR) diberi awalan `'` untuk mencegah formula
  injection. Tersedia tombol **Unduh CSV** di panel RSVP dashboard dan dialog *Rekap RSVP* admin.
- **Cari & paginasi admin** — `GET /app/api/admin/pesanan` dan `/app/api/admin/undangan` menerima
  parameter opsional `q` (cari nomor, nama, email, slug, judul, templat), `halaman`, `batas`
  (1–100, bawaan 10 bila paginasi), dan `status` (khusus pesanan: `menunggu_bayar`, `dibayar`,
  `kedaluwarsa`, `dikembalikan`, `dibatalkan`, atau `semua`). Respons berisi `total`, `halaman`,
  `batas`, `halaman_total`; wildcard LIKE (`%`, `_`) di-escape. Tanpa parameter, perilaku lama tetap:
  hingga 500 baris terbaru. Tab *Pesanan & pembayaran* dan *Undangan & RSVP* di admin punya kotak cari
  (otomatis setelah berhenti mengetik / Enter), saringan status server-side, serta tombol
  Sebelumnya/Berikutnya dengan info `N data · Hal X dari Y`.
- **CI** — `.github/workflows/ci.yml` (GitHub Actions, `ubuntu-latest`, Node 24): `npm ci`,
  `npm run build`, `npm test`, lalu memasang Chromium (`npx playwright install --with-deps chromium`)
  dan menjalankan server sementara (database, unggahan, outbox di folder temp; `UNDARA_MODE_DEV=1`)
  untuk `skrip/uji-browser.mjs`, `skrip/uji-browser-admin.mjs`, dan `skrip/uji-aksesibilitas.mjs`
  (axe-core WCAG 2.1 A/AA + uji perangkap fokus dialog).

## Moderasi ucapan, paginasi & ganti templat

- **Paginasi ucapan tamu** — `GET /app/api/undangan/:slug/publik` mengembalikan **5 ucapan terbaru**
  yang tampil (`ucapan`) ditambah `ucapan_total` dan `ucapan_batas`. Halaman tamu menampilkan tombol
  **Tampilkan lebih banyak (N lagi)** (`#muat-ucapan`) yang memuat halaman berikutnya dari
  `GET /app/api/undangan/:slug/ucapan?halaman=2&batas=5` (batas bawaan 5, maks 50; halaman di luar
  jangkauan dijepit ke halaman terakhir; ucapan yang disembunyikan tidak pernah ikut). Ucapan baru
  dari formulir RSVP langsung masuk daftar dan dihitung; item digabung berdasarkan `id` agar tidak
  ganda.
- **Sembunyikan vs hapus** — migrasi `005_moderasi_ucapan.sql` menambah kolom `rsvp.disembunyikan`
  (0/1). Menyembunyikan bersifat sementara dan bisa dibatalkan: ucapan hilang dari `/publik`,
  `/ucapan`, dan halaman tamu, tetapi tetap ada di daftar pemilik/admin (ditandai `disembunyikan`)
  dan di ekspor CSV. Rekap kehadiran (`ringkasan.total`, `hadir`, `tidak_hadir`, `total_tamu`) tetap
  menghitung semua RSVP; `ringkasan.disembunyikan` menunjukkan jumlah yang disembunyikan. Menghapus
  RSVP bersifat permanen dan mengurangi rekap.
- **Endpoint moderasi** (semua wajib login; isolasi pemilik tetap berlaku — pelanggan lain `404`,
  non-admin `403`):
  - Pemilik: `POST /app/api/undangan/:id/rsvp/:rsvpId/sembunyikan` dengan `{ sembunyikan: true|false }`
    dan `DELETE /app/api/undangan/:id/rsvp/:rsvpId`.
  - Admin: `POST /app/api/admin/undangan/:id/rsvp/:rsvpId/sembunyikan` dan
    `DELETE /app/api/admin/undangan/:id/rsvp/:rsvpId`.
  - UI: panel *RSVP & ucapan tamu* di dashboard punya kolom **Aksi** (Sembunyikan/Tampilkan, Hapus
    dengan dialog konfirmasi); dialog *Rekap RSVP* admin punya aksi yang sama. Semua dialog memakai
    perangkap fokus bersama (`perangkapFokus` di `src/platform/ui.js`): Tab/Shift+Tab berputar di
    dalam dialog dan fokus kembali ke tombol pemicu saat ditutup/Escape.
- **Ganti templat undangan oleh admin** — `PUT /app/api/admin/undangan/:id/templat` dengan
  `{ templat_kode }` (kode harus valid dan dikenal; selain itu `422` pada kolom `templat_kode`).
  Hanya mengubah `templat_id` dan `diubah_pada`: `slug`, status, pesanan, dan data undangan tidak
  berubah. Tema/gaya pilihan pelanggan di `undangan.data.tampilan` tetap dihormati; undangan yang
  belum memilih tema/gaya mengikuti bawaan templat baru. Tombol **Ganti templat** di tab *Undangan &
  RSVP* admin membuka dialog pilihan templat sebagai konfirmasi; daftar admin kini menyertakan
  `templat_kode`. Setiap perubahan dicatat di tabel `riwayat_templat` (templat lama, templat baru,
  admin yang mengubah, waktu) dan ditampilkan di bagian **Riwayat perubahan templat** pada dialog;
  `GET /app/api/admin/undangan/:id/templat/riwayat` mengembalikan riwayat terbaru (maks 20) untuk
  admin. Menyimpan templat yang sama tidak menambah riwayat.

## Audit admin, verifikasi email & operasional

- **Audit log admin** — migrasi `007_audit_admin.sql` menambah tabel `audit_admin` (admin, aksi,
  target, detail JSON, waktu). Tindakan yang dicatat: tambah/ubah templat & paket, refund dan tandai
  kedaluwarsa pesanan, sembunyikan/tampilkan/hapus RSVP, ganti templat undangan, serta tambah admin.
  `GET /app/api/admin/audit?halaman=&batas=&q=` (khusus admin) mengembalikan daftar berhalaman
  terbaru di atas dengan filter pencarian pada aksi/admin/target/detail. Tab **Audit** di `/admin`
  menampilkan waktu, admin, aksi, target, dan ringkasan detail dengan pencarian serta pager.
- **Verifikasi email pelanggan** — migrasi `008_verifikasi_email.sql` menambah
  `pengguna.email_terverifikasi_pada` dan tabel `verifikasi_email` (hash SHA-256 token, berlaku 24
  jam, sekali pakai). Saat mendaftar, server mengirim tautan `/verifikasi-email?token=…`; respons
  pengguna menyertakan `email_terverifikasi` (boolean). Endpoint:
  - `POST /app/api/auth/verifikasi-email` dengan `{ token }` → menandai email terverifikasi.
  - `POST /app/api/auth/kirim-verifikasi` (wajib login; 5 permintaan/jam per pengguna) → membuat token
    baru (membatalkan token lama) dan mengirim ulang email; bila sudah terverifikasi menjawab
    `{ sudah: true }` tanpa mengirim email.
  - Dashboard pelanggan menampilkan banner `#verifikasi-email` + tombol **Kirim ulang email
    verifikasi** selama email belum terverifikasi; di mode pengembangan tautan verifikasi juga
    ditampilkan (`#tautan-verifikasi-dev`). Verifikasi bersifat **lunak**: tidak memblokir checkout,
    pembayaran, atau pemakaian undangan, tetapi statusnya terlihat di dashboard/admin.
- **Notifikasi refund & pengingat kedaluwarsa** — `server/layanan/notifikasi.js` menambah
  `kirimNotifikasiRefund` (dipanggil otomatis setelah admin berhasil refund; gagal kirim tidak
  menggagalkan refund) dan `kirimPengingatKedaluwarsa`. Skrip `npm run pengingat:kedaluwarsa` mengirim
  email ke pemilik undangan aktif yang masa aktifnya berakhir dalam N hari (bawaan 3; `--hari N`,
  `--kering`, `--json`); migrasi `009_pengingat_kedaluwarsa.sql` menyimpan penanda agar pengingat
  tidak dikirim berulang untuk masa aktif yang sama, dan pengingat dikirim lagi bila masa aktif
  berubah. Email gagal tidak ditandai sehingga bisa dicoba pada jalan berikutnya.
- **Healthcheck & pemantauan** — `GET /app/api/kesehatan` memeriksa koneksi basis data dan menambah
  `basis_data`, `folder_unggahan`, `folder_outbox`. `npm run kesehatan -- <url>` (`skrip/cek-kesehatan.mjs`)
  memantau endpoint untuk cron/monitoring (keluar 0 bila sehat, 1 bila gagal; `--json`, `--timeout`).
  Contoh penjadwalan cron/systemd dan pemantauan ada di [`docs/DEPLOY.md`](docs/DEPLOY.md).
- **Halaman legal** — `/privasi` dan `/syarat` tersedia publik, ditautkan dari kaki situs dan halaman
  masuk/reset/verifikasi. Isinya adalah rancangan operasional; tinjau dengan penasihat hukum dan
  ganti alamat kontak sebelum produksi.

## Akun & keamanan

- **Lupa kata sandi** — `POST /app/api/auth/lupa-sandi` dengan `{ email }`. Jawaban selalu sama
  (`Jika email terdaftar, tautan reset kata sandi sudah dikirim…`) baik email terdaftar maupun tidak
  (anti-enumerasi). Untuk email terdaftar, server membuat token acak 256-bit, menyimpan **hash
  SHA-256**-nya di tabel `reset_sandi` (berlaku 60 menit, sekali pakai; permintaan baru membatalkan
  tautan lama), lalu mengirim email berisi tautan `/reset-sandi?token=…`.
  - **Pengiriman email** — `server/layanan/email.js`: bila `UNDARA_EMAIL_API_KEY` diisi, email dikirim
    lewat API HTTP kompatibel Resend (`POST $UNDARA_EMAIL_API_URL` dengan `Authorization: Bearer`,
    `from` = `UNDARA_EMAIL_DARI`, badan `{ from, to, subject, text }`, timeout 8 detik). Bila kunci
    kosong (pengembangan/pengujian), email disimpan sebagai berkas `.txt` (`.outbox`, bawaan
    `data/outbox`); **jangan andalkan outbox di produksi**. Kegagalan penyedia dicatat ke log dan tidak
    menggagalkan permintaan pengguna.
  - **Notifikasi email** — setelah pembayaran benar-benar mengaktifkan undangan (webhook asli
    maupun simulasi sandbox, bukan event duplikat), pelanggan menerima email "Undangan … sudah aktif"
    berisi tautan `/u/<slug>`, tanggal aktif sampai, dan tautan dashboard. Email verifikasi dikirim
    saat daftar/kirim ulang; email refund dikirim saat admin memproses refund. Pengingat masa aktif
    dikirim lewat `npm run pengingat:kedaluwarsa`.
  - Di mode pengembangan (`npm run dev` menyetel `UNDARA_MODE_DEV=1`) respons menyertakan
    `pratinjau.tautan` dan halaman menampilkan tautan **Buka tautan reset** agar bisa dicoba tanpa
    SMTP. Di produksi (`npm start`) tautan tidak pernah dikembalikan lewat API.
  - Rate limit: 5 permintaan/jam per email + 20/jam per IP. Halaman `/masuk?mode=lupa` dan
    `/reset-sandi` menangani formulir, validasi, tautan kedaluwarsa/tidak sah ("Minta tautan baru"),
    dan sukses (mengarahkan ke `/masuk?reset=1`).
- **Reset kata sandi** — `POST /app/api/auth/reset-sandi` dengan `{ token, sandi }`. Token tidak
  valid/kedaluwarsa/terpakai dijawab `422` dengan pesan yang sama. Saat berhasil: kata sandi di-hash
  ulang (`scrypt`), semua token reset pengguna dibatalkan, dan **semua sesi lama dikeluarkan**;
  pengguna masuk lagi dengan kata sandi baru.
- **Ganti kata sandi saat masuk** — `POST /app/api/auth/ganti-sandi` dengan
  `{ sandi_lama, sandi_baru }` (wajib login; sandi baru minimal 8 karakter dan berbeda dari yang
  lama; 5 percobaan salah/15 menit). Sesi saat ini dipertahankan, sesi di perangkat lain dikeluarkan,
  dan token reset yang belum dipakai dibatalkan. Formulir tersedia di panel **Keamanan akun** pada
  dashboard pelanggan dan tab Ringkasan admin (termasuk untuk akun admin demo).
- **Hapus undangan** — `DELETE /app/api/undangan/:id` (hanya pemilik; pelanggan lain `404`). Hanya
  undangan yang **belum pernah dibayar** (bukan `aktif`, tanpa pesanan `dibayar`/`dikembalikan` atau
  pembayaran `berhasil`) yang bisa dihapus; undangan aktif/berbayar ditolak `409` agar catatan
  keuangan tetap utuh. Penghapusan ikut membersihkan RSVP, pesanan, dan pembayaran yang belum lunas
  dalam satu transaksi. Tombol **Hapus** + dialog konfirmasi ada di kartu undangan dashboard untuk
  status `draf`, `menunggu_bayar`, dan `kedaluwarsa`.

## Backup, pembersih unggahan & kesiapan produksi

- **Backup** — `npm run backup` (`skrip/backup.mjs`) membuat folder
  `<UNDARA_BACKUP>/backup-YYYYMMDD-HHmmss-SSS/` berisi `undara.db` (snapshot konsisten lewat
  `VACUUM INTO`, aman saat server berjalan mode WAL), salinan `unggahan/`, dan `info.json`. Backup
  lama dirotasi (bawaan simpan 7 terbaru; `--simpan N` atau env `UNDARA_BACKUP_SIMPAN`). Restore dan
  contoh cron ada di [`docs/DEPLOY.md`](docs/DEPLOY.md).
- **Pembersih unggahan yatim** — `npm run bersih:unggahan` menghapus `/unggahan/<nama>` yang tidak
  lagi dirujuk galeri undangan mana pun dan lebih tua dari 24 jam (`--kering` untuk melihat daftar
  tanpa menghapus, `--umur <jam>` untuk batas umur).
- **Akun demo** — `npm run demo:hapus -- --ya` menghapus `admin.demo@undara.id` dan
  `demo@undara.id` beserta undangan, pesanan, pembayaran, RSVP, sesi, dan token resetnya tanpa
  menyentuh akun lain. Jalankan sebelum publik; panduan lengkap di
  [`docs/DEPLOY.md`](docs/DEPLOY.md).

## Alur pembayaran sandbox

1. Checkout membuat pesanan `menunggu_bayar` (batas 24 jam) dan transaksi `sandbox` berstatus
   `menunggu`. Harga, masa aktif, dan batas foto paket **disalin** ke pesanan.
2. Halaman bayar memanggil `POST /app/api/pembayaran/:referensi/simulasi`. Server membuat event
   webhook bertanda tangan HMAC lalu memprosesnya lewat jalur yang sama dengan
   `POST /app/api/pembayaran/webhook` (`X-Undara-Signature`).
3. Webhook memeriksa tanda tangan, nominal, status pesanan, dan batas waktu. Bila cocok, pembayaran
   menjadi `berhasil`, pesanan `dibayar`, undangan `aktif` dengan `aktif_sampai = waktu bayar + masa
   aktif paket`. Event identik yang dikirim ulang tidak diproses dua kali.
4. Pembayaran yang masuk setelah batas waktu **tidak** mengaktifkan undangan; pesanan tetap
   `kedaluwarsa` dengan catatan untuk ditindaklanjuti admin (refund).
5. Untuk mengganti ke gateway nyata: buat adapter yang menggantikan `buatPembayaranSandbox` dan
   mengirim event bertanda tangan ke webhook dengan kontrak yang sama.

Yang belum ada di sandbox: halaman simulasi hanya muncul untuk pemilik pesanan; gateway nyata,
pengembalian dana otomatis ke rekening, dan rekonsiliasi settlement tidak termasuk v1.

## Keamanan & isolasi data

- Sesi memakai cookie `undara_sesi` (`HttpOnly`, `SameSite=Lax`, `Path=/`; `Secure` bila
  `UNDARA_AMAN=1`). Yang disimpan di tabel `sesi` hanya hash SHA-256 token.
- Kata sandi di-hash dengan `scrypt` (`server/keamanan.js`), bukan kripto buatan sendiri.
- Semua rute pelanggan mengambil `pengguna_id` dari sesi, tidak pernah dari body/query. Query
  memakai parameter terikat dan selalu menyaring `pengguna_id = ?`; data milik orang lain dijawab
  `404` (tidak membocorkan keberadaannya).
- Rute admin mewajibkan peran `admin` (tanpa login `401`, pelanggan `403`). Peran tidak bisa diisi
  lewat pendaftaran.
- Rate limit: masuk (8 gagal per email+IP / 30 per IP per 15 menit), pendaftaran (20/jam per IP),
  RSVP (12 per 10 menit per IP per undangan), unggah foto (80/jam per akun), lupa sandi
  (5/jam per email + 20/jam per IP), reset sandi (30/15 menit per IP), ganti sandi (5 salah/15 menit
  per pengguna).
- Token reset kata sandi disimpan sebagai hash SHA-256, berlaku 60 menit, sekali pakai; reset/ganti
  sandi mengeluarkan sesi lama dan membatalkan token reset lain. Jawaban lupa sandi sama untuk email
  terdaftar/tidak dikenal.
- Permintaan pengubah dari asal lain ditolak (`Origin` tidak cocok) dan wajib `Content-Type:
  application/json`.
- Header keamanan: `Content-Security-Policy` (tanpa skrip inline; `frame-ancestors 'none'`, kecuali
  halaman tamu `u.html` yang boleh dibingkai halaman Undara sendiri untuk pratinjau),
  `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`.
- Input divalidasi di server: panjang teks, email, slug, angka bulat, alamat foto (`https://` atau
  hasil unggahan `/unggahan/<32 hex>.jpg|png|webp`), nomor WhatsApp 8–15 angka, kehadiran RSVP,
  jumlah tamu 0–10 (0 bila tidak hadir). Unggahan foto: maks 5 MB, jenis gambar dicek dari isi
  berkas (JPG/PNG/WebP; SVG dan berkas lain ditolak), metadata EXIF/XMP/IPTC/teks/komentar dibuang
  sebelum disimpan, nama berkas acak, wajib masuk, 80/jam/akun.
- Kunci email (`UNDARA_EMAIL_API_KEY`) dan rahasia sesi/webhook hanya berasal dari env; log tidak
  pernah mencetak isi email/tautan reset. Akun demo dengan sandi contoh harus dihapus
  (`npm run demo:hapus -- --ya`) sebelum produksi.
- Output di frontend dibuat lewat node teks (`h()`), tanpa `innerHTML` untuk data pengguna.
- Ekspor CSV menetralkan sel berawalan karakter formula (`= + - @`) dan meng-escape kutip/baris baru;
  pencarian admin memakai parameter terikat dengan wildcard LIKE yang di-escape.

- **Belum termasuk v1 / belum diuji:** HTTPS/TLS (gunakan reverse proxy; panduan di
  [`docs/DEPLOY.md`](docs/DEPLOY.md)), verifikasi email, 2FA admin, pemindaian malware/virus pada foto
  unggahan (hanya validasi jenis dari bita pertama + pembuangan metadata EXIF/XMP), uji penetrasi,
  backup terjadwal otomatis (skrip backup tersedia, jadwal cron diserahkan ke operator). Laporan ini
  bukan pengganti audit keamanan profesional.

## Batas & data

- 1 akun memuat hingga 20 undangan; 4 baris galeri per undangan (foto berisi dibatasi paket:
  Reguler 2, Premium 4); 10 kisah & 10 agenda kalender.
- Undangan yang sudah pernah dibayar tidak bisa dihapus pelanggan (termasuk yang sudah kedaluwarsa
  atau nonaktif karena refund); hubungi admin untuk refund/nonaktif. Undangan belum dibayar bisa
  dihapus beserta pesanan/pembayaran belum lunasnya; berkas foto unggahan yang terkait tidak ikut
  dihapus otomatis.
- Foto galeri: unggahan sendiri (JPG/PNG/WebP, maks 5 MB, nama acak di `data/unggahan/`, metadata
  EXIF/XMP/IPTC/teks dibuang saat disimpan) atau URL `https://`. Berkas unggahan tidak dihapus
  otomatis saat foto diganti/dikosongkan; jalankan `npm run bersih:unggahan` berkala (berkas baru
  < 24 jam dipertahankan). SVG/HTML dari pihak ketiga di URL foto dimuat sebagai gambar biasa oleh
  peramban.
- Templat dan paket tidak dihapus keras; nonaktifkan agar undangan dan pesanan lama tetap valid.
- Urutan/bagian undangan: 7 bagian yang bisa diatur (`mempelai`, `cerita`, `hitung`, `acara`,
  `galeri`, `rsvp`, `amplop`); `lengkung` dan `penutup` selalu tampil. Tema & gaya divalidasi
  server (`GAYA_TEMPLAT` di `server/layanan/undangan.js`).
- Undangan yang masa aktifnya lewat ditandai `kedaluwarsa` saat diakses dan bisa diperpanjang dengan
  pesanan baru.
- Data uji/pengembangan memakai `data/undara.db`; jangan jalankan pengujian pada data produksi.

## Perintah

| Perintah | Guna |
| --- | --- |
| `npm run dev` | API (:3001) + Vite (:5173) untuk pengembangan (`skrip/dev.mjs`) |
| `npm run dev:api` / `npm run dev:vite` | Jalankan API (:3001) atau Vite (:5173) terpisah |
| `npm run demo:akun` | Buat akun & undangan demo (admin, pelanggan, `/u/demo-rina-dimas`) di database |
| `npm run demo:hapus -- --ya` | Hapus akun demo beserta undangan, pesanan, pembayaran, dan RSVP-nya (sebelum produksi) |
| `npm run backup` | Backup database (`VACUUM INTO`) + folder unggahan ke `data/backup/` (rotasi 7 terbaru) |
| `npm run bersih:unggahan` | Hapus berkas unggahan yatim (> 24 jam, tidak dirujuk undangan); opsi `--kering`, `--umur N` |
| `npm run pengingat:kedaluwarsa` | Kirim email pengingat undangan aktif yang akan berakhir (bawaan 3 hari); `--hari N`, `--kering`, `--json` |
| `npm run kesehatan -- <url>` | Cek `/app/api/kesehatan` untuk pemantauan/cron; `--json`, `--timeout <ms>` |
| `npm start` / `npm run preview` | Jalankan server API + halaman hasil build (butuh `dist/` dari `npm run build`) |
| `npm run build` | Bangun halaman platform + undangan ke `dist/` |
| `npm test` | Tes server, isolasi data, pembayaran, RSVP, admin, moderasi ucapan & ganti templat, audit admin, verifikasi email, notifikasi/refund/pengingat, ekspor CSV & pencarian/paginasi, kontras, kode, statis, E2E HTTP |
| `npm run db:siap` | Migrasi + katalog awal + admin opsional |
| `npm run admin:baru` | Tambah akun admin |
| `npm run migrasi:status` | Lihat migrasi yang sudah diterapkan |
| `node skrip/uji-browser.mjs` | Uji browser alur pelanggan & tamu (butuh `npm install`, Chromium Playwright, dan server berjalan) |
| `node skrip/uji-browser-admin.mjs` | Uji browser alur admin (butuh server berjalan dengan akun admin uji dan data hasil `uji-browser`) |
| `node skrip/uji-aksesibilitas.mjs` | Audit aksesibilitas axe-core WCAG 2.1 A/AA + uji perangkap fokus dialog (butuh server berjalan + akun admin uji) |
| `node skrip/tangkap-layar.mjs` | Tangkapan layar beranda, galeri, masuk (1440 & 375 px) ke `%TEMP%/undara-shots` |
| `node skrip/tangkap-kerja.mjs` | Tangkapan layar editor, checkout, bayar, dashboard, admin, tamu (butuh akun admin uji) |

Tes otomatis (`tests/`):

- `inti.test.js` — registrasi/sesi, isolasi data pelanggan, checkout, pembayaran sandbox & webhook.
- `lanjutan.test.js` — RSVP tamu, undangan publik, admin (templat, paket, refund, rekap RSVP).
- `moderasi.test.js` — paginasi ucapan publik, sembunyikan/tampilkan/hapus RSVP oleh pemilik & admin
  (isolasi data), serta ganti templat undangan oleh admin termasuk riwayat perubahan dan
  mempertahankan tema/gaya pilihan pelanggan.
- `tampilan.test.js` — tema, gaya sampul, dan urutan/bagian pilihan pelanggan; gaya templat admin.
- `unggahan.test.js` — unggah foto (izin, jenis dari isi berkas, batas 5 MB, penyajian `/unggahan/`,
  path traversal, penerimaan alamat unggahan di galeri, pembuangan metadata EXIF/XMP/IPTC/teks pada
  JPEG/PNG/WebP, pembersih berkas yatim termasuk mode kering).
- `ekspor.test.js` — CSV RSVP (BOM, CRLF, escaping, penjaga formula, isolasi pemilik/admin) dan
  pencarian/paginasi/saringan status daftar admin.
- `produksi.test.js` — adapter email HTTP (Authorization/from/to/tautan, kegagalan penyedia tidak
  menggagalkan alur), notifikasi undangan aktif sekali saja (simulasi + webhook + duplikat), backup
  `VACUUM INTO` + unggahan + rotasi, dan penghapusan akun demo.
- `batch5.test.js` — audit admin (semua aksi penting, paginasi, pencarian, isolasi, refund ganda),
  verifikasi email (token hash, sekali pakai, kirim ulang membatalkan token lama, rate limit, mode
  pengembangan), notifikasi refund, pengingat kedaluwarsa (sekali per masa aktif, mode kering, kirim
  ulang setelah masa aktif berubah), dan healthcheck.
- `akun.test.js` — lupa/reset kata sandi (anti-enumerasi, token hash, kedaluwarsa, sekali pakai,
  sesi dicabut, outbox, mode pengembangan, rate limit), ganti kata sandi, serta hapus undangan
  (draf/belum dibayar vs aktif/berbayar, isolasi pemilik).
- `statis.test.js` — server melayani halaman & aset hasil build, path traversal, header.
- `e2e.test.js` — alur pelanggan ujung ke ujung lewat HTTP terhadap hasil build (termasuk meta Open
  Graph halaman tamu dan gambar bawaan `og-undara.jpg` untuk undangan tanpa foto).
- `kontras.test.js`, `kode.test.js` — kontras warna UI & semua berkas tema (WCAG AA), impor rusak,
  `innerHTML`/`eval`.

Catatan: `statis.test.js` dan `e2e.test.js` memakai `dist/`, jadi jalankan `npm run build` sebelum
`npm test` agar keduanya aktif. Migrasi rollback ada di `server/migrasi/*.down.sql` (menghapus data;
hanya untuk pengembangan). CI (`.github/workflows/ci.yml`) menjalankan `npm ci`, `npm run build`,
`npm test`, lalu uji browser Playwright dan audit aksesibilitas axe terhadap server sementara di Node
24 untuk setiap push ke `main`/`master` dan pull request.

## Struktur folder

```
Undara/
├── *.html                  Halaman platform (index, galeri, masuk, reset-sandi, verifikasi-email, privasi, syarat, editor, checkout, bayar, dashboard, admin, u)
├── src/
│   ├── platform/           Gaya & logika halaman platform (ui.css, editor.js, admin.js, ...)
│   ├── css/                Gaya mesin undangan tamu (dipakai ulang dari Undangan Kawung) + tamu.css + gaya.css
│   └── js/
│       ├── inti/           Mesin undangan (tema, elemen, tamu, ...)
│       ├── bagian/         Bagian undangan + rsvpApi.js (RSVP tersimpan)
│       └── tamu/mulai.js   Titik mulai undangan tamu & mode pratinjau
├── server/
│   ├── index.js, app.js    Server & perakitan rute
│   ├── db.js, seed.js      SQLite, migrasi, katalog awal
│   ├── keamanan.js, validasi.js, http.js, statis.js
│   ├── layanan/            auth, audit, email, notifikasi, undangan, pesanan, pembayaran, rsvp, csv, batas, unggahan
│   ├── rute/               auth, publik, pelanggan, admin, pembayaran (webhook), unggahan
│   └── migrasi/            001_awal.sql, 002_publik.sql, 003_tampilan.sql, 004_reset_sandi.sql, 005_moderasi_ucapan.sql, 006_riwayat_templat.sql, 007_audit_admin.sql, 008_verifikasi_email.sql, 009_pengingat_kedaluwarsa.sql (+ .down.sql)
├── data/                   undara.db + unggahan/ + outbox/ + backup/ (diabaikan git)
├── public/                 Aset statis (favicon, gambar, musik, og-undara.jpg untuk pratinjau tautan)
├── tema/                   6 tema: kawung-marun, senja-ungu, daun-sage, biru-laut, terakota, malam-emas (+ _contoh)
├── tests/                  Tes node:test
├── skrip/                  siapkan-db, admin-baru, migrasi-status, akun-demo, hapus-demo, backup, bersih-unggahan, pengingat-kedaluwarsa, cek-kesehatan, uji-browser, uji-browser-admin, uji-aksesibilitas
├── docs/                   ARAH, DESAIN, RENCANA, DATABASE, DEPLOY
├── pelanggan/, rina-dimas/, templat/, public/   Undangan statis lama (tetap berfungsi)
└── vite.config.js, package.json
```

## Masalah yang sering muncul

- **Halaman admin/dashboard kosong atau diarahkan ke `/masuk`** — sesi belum ada atau kedaluwarsa
  (14 hari). Masuk kembali.
- **`/u/<slug>` menjawab "Undangan belum bisa dibuka"** — undangan belum dibayar/aktif, masa aktif
  habis, atau slug salah.
- **Pratinjau di editor tidak muncul** — pastikan server terbaru berjalan (`u.html` boleh dibingkai
  oleh halaman Undara sendiri) dan `npm run build` sudah dijalankan setelah perubahan.
- **Foto tidak tampil** — alamat harus lengkap `https://...`, dapat dibuka publik, dan jumlah foto
  berisi tidak melebihi batas paket.
- **Email verifikasi/refund/pengingat tidak masuk** — di pengembangan email ditulis ke `data/outbox/`
  (`UNDARA_OUTBOX`), bukan dikirim sungguhan; periksa folder itu atau isi `UNDARA_EMAIL_API_KEY`.
  Di produksi periksa log server untuk kegagalan penyedia email.
- **Tes browser gagal menemukan Playwright/Chromium** — `playwright` dan `axe-core` sudah menjadi
  devDependency (jalankan `npm install` lalu `npx playwright install chromium`, atau setel
  `CHROMIUM_PATH`). Skrip uji browser mencari `node_modules/playwright-core` lebih dulu, lalu cache
  Playwright lokal; tes `npm test` tidak memerlukannya.

## Catatan tentang folder `undangan/`

Di dalam repo ada folder `undangan/` berisi dokumen perencanaan lama (usulan stack Next.js +
PostgreSQL + Midtrans, paket Dasar Rp49.000 / Premium Rp99.000) tanpa kode. Folder itu **tidak
diubah** dan tidak dipakai oleh implementasi ini. Implementasi di akar repo mengikuti keputusan
yang dipilih di sesi ini: Node.js + SQLite, pembayaran sandbox, dan mesin Undangan Kawung (kini
dengan 6 tema dan 3 gaya sampul). Folder lama lain (`arsip/`, `pelanggan/`, `rina-dimas/`, `templat/`)
juga dipertahankan karena masih dipakai atau menjadi arsip; **tidak dihapus otomatis**. Bila tidak
dipakai lagi, lakukan pembersihan terpisah dengan persetujuan pemilik repo. Akun demo di database
lokal juga tidak dihapus otomatis; jalankan `npm run demo:hapus -- --ya` sebelum produksi.

## Pekerjaan lanjutan yang disarankan

- Gateway pembayaran nyata (Midtrans/Xendit) + webhook publik HTTPS + rekonsiliasi.
- Unggah foto dengan penyimpanan objek dan pemrosesan gambar (re-encode/resize).
- 2FA admin, halaman profil (ubah nama/email/hapus akun), dan penandaan sesi perangkat.
- Antrean moderasi ucapan terpusat, riwayat siapa menyembunyikan/menghapus ucapan di UI (sudah
  tercatat di audit admin), serta uji aksesibilitas manual dengan pembaca layar.
- Verifikasi email yang menegakkan kebijakan keras (mis. blokir checkout sebelum terverifikasi) bila
  bisnis membutuhkannya; saat ini verifikasi bersifat lunak.
- Penjadwalan cron/systemd nyata di server produksi (contoh sudah ada di `docs/DEPLOY.md`) dan
  pengiriman log galat ke layanan pemantauan terpusat.
