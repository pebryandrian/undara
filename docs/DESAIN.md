# DESAIN — Undara

- **Produk dan pengguna:** platform undangan pernikahan digital; pelanggan (pasangan) membuat dan
  membayar undangan, tamu membuka tautan dan RSVP, admin mengurus katalog dan pesanan.
- **Tiga kata suasana:** kertas cetak, khidmat, berani (tipografi besar, ruang lega).
- **Referensi yang disukai (dan alasannya):** buku undangan cetak warisan Nusantara — kertas gading
  berbutir, tinta hitam pekat, marun kawung, emas; motif kawung sebagai tekstur, bukan ornamen
  tempelan; tata letak editorial dengan tipografi Bodoni yang besar dan garis tipis.
- **Font judul / isi:** Bodoni Moda (judul, italic untuk aksen) / Jost (isi). Dua keluarga saja.
- **Warna:** latar `#f4ecdc`, permukaan `#fcf8ef`, teks `#1c1112`, teks redup `#67574f`, aksen
  `#6e1622` (marun kawung), bahaya `#a32119`, sukses `#1c6240`. Area gelap (tinta): latar `#12080a`,
  teks `#f4ecdc`, teks redup `#cbbcab`, emas `#c9a45c` / `#f0dca8`. Semua pasangan teks lulus
  kontras 4.5:1 (diuji di `tests/kontras.test.js`).
- **Skala spasi:** 4 8 12 16 24 32 48 64 96. **Radius:** 2–4 px (tegas seperti cetakan); pil hanya
  untuk lencana dan tombol saringan.
- **Satu ciri khas:** kawung — belah ketupat sebagai penanda label/langkah, dan motif kawung SVG
  sebagai latar bertekstur di area tinta, kartu templat, dan panel. Pratinjau undangan berbentuk
  bingkai ponsel (hidup di hero beranda, galeri, dan editor).

## Bahasa visual
- **Tekstur, bukan gradien:** kertas berbutir (`--butir-kertas`) dan motif kawung (`--kawung-emas`,
  `--kawung-tinta`) sebagai latar SVG, bukan gradien ungu-pink.
- **Tombol:** isian tinta menyapu dari kiri saat hover (`::before` scaleX), panah bergeser 4 px;
  tombol magnetik (`data-magnetik`) di titik aksi utama.
- **Judul:** per baris terangkat (`baris-judul`), tanpa kata berputar — judul hero dua baris tetap dengan satu kata miring berwarna emas.
- **Angka:** di Bodoni Moda, angka memakai `lining-nums` agar "1" tidak terbaca sebagai "I"; angka
  ringkasan (dashboard/editor/admin/langkah) memakai Jost dengan `tabular-nums` karena bentuk angka
  Bodoni di ukuran display tetap mudah tertukar.
- **Ukuran optik Bodoni:** `font-optical-sizing: none` di judul — pada opsz besar huruf "U" Bodoni
  Moda menipis hingga nyaris hilang ("Kelola Undara" terbaca "Kelola  ndara").
- **Kartu templat:** poster dengan pintu kawung, segel emas, motif tema, dan nomor urut; miring
  halus mengikuti kursor (`data-tilt`) di perangkat berpenunjuk. Di beranda kartu memakai versi
  **ringkas** (nama, lencana gaya, dua tombol) tanpa deskripsi panjang — di ≤620 px menjadi kartu
  mendatar (poster 40% di kiri, nama & tombol di kanan).
- **Harga:** dua kartu paket (`kartu-paket`) — Reguler kertas terang, Premium kartu tinta bermotif
  kawung dengan tombol emas; harga besar memakai `data-hitung` (naik dari 0 saat terlihat).
- **Halaman kerja** (editor, checkout, bayar, dashboard, admin): kertas berbutir, kepala bertinta
  dengan garis ganda, angka ringkasan besar, accordion bergaya daftar isi.

## Tema, gaya & bagian (CMS undangan)

- **Enam tema** (`tema/*.json`) — palet 10 warna + 3 huruf + URL Google Fonts:

  | Kode | Nama | Latar | Emas | Huruf judul / nama |
  |---|---|---|---|---|
  | `kawung-marun` | Kawung Marun Klasik | `#22090f` | `#c9a45c` | Bodoni Moda / Pinyon Script |
  | `senja-ungu` | Senja Ungu Romantis | `#1d1633` | `#dcb873` | Cormorant Garamond / Great Vibes |
  | `daun-sage` | Daun Sage Alami | `#10201a` | `#d8b878` | Playfair Display / Allura |
  | `biru-laut` | Biru Laut Tenang | `#0e1f2f` | `#e0be84` | Marcellus / Parisienne |
  | `terakota` | Terakota Hangat | `#2b1610` | `#e6b97c` | Fraunces / Sacramento |
  | `malam-emas` | Malam Emas | `#0d0c0f` | `#dcb56a` | Libre Baskerville / Italianno |

  Semua tema diuji kontras 4.5:1 (gading/redup/emas di latar & kartu, latar di atas emas) lewat
  `tests/kontras.test.js`.

- **Tiga gaya sampul** lewat `data-gaya` di `<html>` (`src/css/gaya.css`):
  - `kawung` — lengkung kawung, segel bulat bergradasi, pintu bermotif elips, untaian melati, pemisah
    belah ketupat (tampilan asli mesin Undangan Kawung).
  - `polos` — minimalis: papan & lengkung bersudut tegas, garis tunggal, tanpa melati, pemisah garis
    pendek, `h2` tegak (tidak miring), segel kotak.
  - `bingkai` — bingkai ganda bersudut siku (outline masuk 8 px), tanpa melati, pemisah garis lurus
    memudar, pintu bermotif garis vertikal.
- **Bagian Tampilan di editor** (`#bagian-tampilan`):
  - *Tema warna & huruf*: kisi kartu 6 tema. Tiap kartu menampilkan contoh "Aa" (huruf judul) dan
    "R & D" (huruf nama) di atas gradasi latar→kartu tema. Huruf tiap tema dimuat saat bagian
    Tampilan dibuka (bukan saat halaman dimuat) agar editor tetap ringan. Aktif = `aria-pressed`.
  - *Gaya sampul*: 3 tombol (Kawung/Polos/Bingkai) dengan ikon sampul mini.
  - *Urutan & bagian undangan*: daftar bernomor bagian yang bisa diatur (Mempelai, Kisah kami,
    Hitung mundur, Acara, Galeri foto, RSVP & ucapan, Amplop digital). Tombol panah naik/turun
    (40 px, `aria-label` "Naikkan/Turunkan <nama>") dan centang "Tampil". Fokus dipulihkan ke tombol
    setara setelah urutan berubah. Bagian tersembunyi diredupkan dan diberi catatan.
  - Perubahan memakai `tandaiKotor()` → pratinjau hidup & simpan otomatis, jadi sama seperti isian
    lain. Tema, gaya, dan bagian tetap bisa diubah setelah undangan aktif; alamat `/u/<slug>` tetap
    terkunci.
- **Kartu templat & poster**: poster kartu memakai `data-gaya` templat (kawung melengkung, polos
  kotak, bingkai berbingkai ganda) dan sampul contoh per tema (6 nama contoh di `kartu.js`).
- **Admin**: form templat punya pilihan "Gaya sampul" (`kawung/polos/bingkai`); tabel menampilkan
  kolom Gaya.

## Beranda "panggung" (animasi penuh, teks seminimal mungkin)

Redesign beranda `index.html` (gaya khusus di `src/platform/tampilan-baru.css`) — permintaan:
"tampilan awal masih terlalu ai slop, terlalu banyak huruf, buat full animasi".

- **Hero gelap** (`.hero-baru`, latar tinta) alih-alih hero kertas: motif kawung berparalaks gulir
  (`data-paralaks-bg`), dua sinar radial bernapas, kilau diagonal menyapu, satu judul dua baris
  (kata "hidup" miring emas), satu kalimat pendek, dua tombol, dan tiga angka ringkas.
- **Panggung ponsel**: tiga cincin berputar (dashed + titik kawung), kilau radial berdenyut, ponsel
  terangkat-apung (`ponsel-apung` dengan `translate` di keyframes) + kaca dengan sapuan cahaya,
  iframe pratinjau hidup `#pratinjau-hero`, tilt 3D & sorot kursor (`data-tilt`, `data-sorot`), dan
  dua lencana melayang (nama templat/gaya di kiri, "RSVP masuk" di kanan) berparalaks.
- **Pilih suasana**: 6 tombol pil warna di dasar hero (diingat di `localStorage`), mengganti isi
  iframe + lencana. Tidak ada lagi `#kata-putar` maupun `.melayang` lama.
- **Pita warna tema** (`.pita-warna`): pita berjalan berisi 6 blok gradasi tema (tanpa teks).
- **Bagian** memakai judul ringkas `.judul-baris`; templat = 6 kartu ringkas; langkah kerja = 4 kartu
  sticky dengan garis atas tergambar (`data-tepi`) dan sorot kursor; harga = 2 kartu paket.
- **Panggung demo tema & gaya** (`#tampilan`): iframe `#pratinjau-tema` dimuat malas saat dekat
  layar, 6 tombol tema + 3 tombol gaya; tema berputar otomatis tiap 5,2 dtk dan berhenti saat
  kursor/fokus di panggung atau pengguna memilih sendiri. Cahaya latar mengikuti warna emas tema.
- **Teks dipangkas**: FAQ 5 butir ringkas, microcopy langkah & paket dipendekkan.
- **Gerak**: `gerak.js` menambah bilah gulir kepala (`.bilah-gulir`), sorot, tilt berbasis variabel
  CSS (`--tilt-x/--tilt-y/--tilt-aktif/--angkat`), paralaks latar, `data-tepi`, dan `data-hitung`
  dengan akhiran. Semuanya mati pada `prefers-reduced-motion: reduce`; keyframes hanya
  transform/opacity/filter (diuji `tests/kontras.test.js`, kini termasuk `tampilan-baru.css`).
- Hero & panggung demo hanya memakai 1 iframe aktif pada satu waktu (hero eager, demo lazy).

## Unggah foto & bagikan tautan (iterasi Januari 2027)

- **Editor — Galeri foto**: tiap baris foto punya tombol **Unggah foto** (label membungkus `<input
  type="file" accept="image/jpeg,image/png,image/webp">` yang tersembunyi secara visual tetapi tetap
  bisa dijangkau Tab; fokus tampil lewat `.tombol-unggah:focus-within`), cuplikan 76 px, status
  `aria-live` ("Mengunggah foto…" → "Foto terunggah dan akan tersimpan otomatis" / pesan galat), dan
  kolom "Alamat foto" yang terisi otomatis (masih bisa ditempel URL `https://`). Validasi di klien
  (tipe MIME & 5 MB) hanya untuk umpan balik cepat; server tetap memeriksa isi berkas.
- **Tombol "Kosongkan"** mengosongkan alamat, menyembunyikan cuplikan, dan membersihkan status.
- **Dashboard — panel "Bagikan ke tamu"** (`#bagikan`, muncul untuk undangan aktif): input nama tamu
  → tautan `/u/<slug>?to=…` (readonly) + **Kirim via WhatsApp** (`wa.me/?text=…`) + **Salin tautan**;
  kartu undangan aktif mendapat tombol **Bagikan** yang menuju panel ini.
- **Halaman tamu** — penutup mendapat tombol **Bagikan undangan** (Web Share API; jatuh ke WhatsApp)
  dan menjadi `<section class="penutup">` agar pemisah antarbagian konsisten.
- **Open Graph** — server menyisipkan `<title>`, `meta description`, `og:title`,
  `og:description`, `og:url`, `og:image` (foto galeri pertama: `/unggahan/...` atau `https://`),
  `og:image:alt`, dan `twitter:card` ke HTML `/u/<slug>` hanya untuk undangan aktif. Tanpa foto,
  dipakai kartu bawaan 1200×630 `/og-undara.jpg` (marun & emas, teks "Satu tautan untuk hari yang
  paling ditunggu.").

## Pencarian, paginasi & ekspor CSV (iterasi Januari 2027)

- **Admin — tab Pesanan & pembayaran / Undangan & RSVP**: di atas tabel ada formulir cari
  (`#cari-pesanan`, `#cari-undangan`; tombol **Cari**, Enter, atau otomatis 350 ms setelah berhenti
  mengetik) dengan satu kolom input gaya `.bidang input` (tinggi 38 px, fokus `outline` aksen).
  Saringan status pesanan (`.saring`) kini dikirim ke server bersama `q` & halaman. Di bawah tabel
  ada pager `.pager`: info `N data · Hal X dari Y` (`aria-live="polite"`) di kiri dan tombol
  **‹ Sebelumnya** / **Berikutnya ›** di kanan (nonaktif di ujung halaman), membungkus rapi di 375 px.
- **Dialog Rekap RSVP admin** mendapat tombol **Unduh CSV** (tautan unduhan biasa, bukan aksi JS).
- **Dashboard pelanggan — panel RSVP**: header `.panel-kepala` kini memuat ringkasan di
  `.panel-kepala-kanan` bersama tombol **Unduh CSV** (`#unduh-rsvp`) yang sejajar di desktop dan
  membungkus di layar sempit.
- Tidak ada animasi baru; komponen memakai token warna/garis/aksen yang sudah ada.

## Akun, keamanan & hapus undangan (iterasi Januari 2027)

- **Masuk / lupa kata sandi** (`masuk.js`): tautan `#tautan-lupa-sandi` di bawah kolom kata sandi;
  mode `?mode=lupa` menampilkan formulir email (`#form-lupa-sandi`) dengan pesan info generik setelah
  terkirim. Di mode pengembangan tautan **Buka tautan reset kata sandi** (`#tautan-reset-dev`)
  muncul di blok info. Info setelah reset (`?reset=1`) tampil sebagai `.bidang-info`.
- **Halaman `/reset-sandi?token=…`** (`reset-sandi.html` + `src/platform/reset.js`): memakai kerangka
  auth dua kolom yang sama dengan `/masuk`; formulir kata sandi baru + ulangi; keadaan sukses
  (`#ke-masuk-baru` menuju `/masuk?reset=1`), keadaan tautan tidak sah/kedaluwarsa
  (`#minta-tautan-baru` menuju `/masuk?mode=lupa`), dan validasi token dari server.
- **Dashboard pelanggan**: tombol **Hapus** (`.tombol-bahaya.tombol-kecil`) pada kartu undangan
  berstatus `draf`/`menunggu_bayar`/`kedaluwarsa`, membuka dialog konfirmasi
  `.dialog-cadangan`/`.dialog-kotak` (`role="alertdialog"`, fokus awal di **Batal**, Escape/klik latar
  menutup, galat server tampil di dalam dialog). Setelah sukses dashboard dimuat ulang.
- **Panel Keamanan akun** (`src/platform/akun.js`, `#keamanan`, `.form-akun` maks 520 px): tiga kolom
  kata sandi (saat ini, baru, ulangi) + tombol **Ganti kata sandi**; pesan sukses `.bidang-info`.
  Dipakai di dashboard pelanggan dan tab Ringkasan admin.
- Tanpa animasi baru; input dan tombol memakai gaya `.bidang`/`.tombol` yang sudah ada dan tetap
  membungkus rapi di 375 px.

## Kesiapan produksi (iterasi Januari 2027)

- **Gambar Open Graph bawaan** — `public/og-undara.jpg` (1200×630, marun `#3d0c15`, motif kawung emas,
  judul italic "Satu tautan untuk hari yang paling ditunggu.") dipakai untuk undangan aktif tanpa
  foto: `og:image` & `twitter:image` menunjuk `origin + /og-undara.jpg`, alt "Undara — undangan
  pernikahan digital", `twitter:card` selalu `summary_large_image`. Undangan berfoto tetap memakai
  foto galeri pertama. `og:url`/tautan email mengikuti `UNDARA_URL_PUBLIK` bila diisi.
- **Email** — isi email berupa teks biasa (tanpa HTML) agar ringan dan terbaca semua klien; adapter
  HTTP kompatibel Resend dikonfigurasi lewat env, outbox `.txt` hanya untuk pengembangan.
- **Skrip CLI** — keluaran `npm run backup`, `npm run bersih:unggahan`, `npm run pengingat:kedaluwarsa`,
  `npm run kesehatan`, dan `npm run demo:hapus` berupa teks polos di terminal (opsi `--json` untuk
  pengingat/kesehatan). Metadata foto dibuang di server sebelum disimpan; tidak ada perubahan tampilan
  editor/undangan.

## Moderasi ucapan, paginasi & ganti templat (batch 4)

- **Halaman tamu — ucapan berhalaman**: bagian *Ucapan & Doa* menampilkan 5 ucapan terbaru. Bila ada
  lebih banyak, muncul tombol `.tombol-ucapan-lagi` (`#muat-ucapan`) selebar kolom dengan garis emas
  tipis dan latar transparan, berlabel `Tampilkan lebih banyak (N lagi)`; saat memuat menjadi
  `Memuat ucapan…` dan nonaktif (`aria-busy`). Setelah semua termuat tombol disembunyikan. Galat
  memuat tampil di `.galat-tamu` tepat di bawah daftar.
- **Dashboard pelanggan — panel RSVP**: tabel mendapat kolom **Aksi** berisi tombol kecil
  `Sembunyikan`/`Tampilkan` (`.tombol-garis.tombol-kecil`) dan `Hapus` (`.tombol-bahaya.tombol-kecil`)
  dengan `aria-label` menyebut nama tamu. Baris tersembunyi memakai `.baris-tersembunyi` (latar &
  teks lebih redup) plus lencana `Disembunyikan`; ringkasan panel menampilkan `N disembunyikan`.
  Menghapus membuka dialog konfirmasi umum `bukaKonfirmasi` (`role="alertdialog"`, fokus awal di
  **Batal**, galat server di dalam dialog) dan menyegarkan panel tanpa memuat ulang halaman.
- **Admin — dialog Rekap RSVP & ganti templat**: setiap baris RSVP punya tombol moderasi yang sama
  (tanpa memuat ulang halaman); hapus selalu lewat dialog konfirmasi lalu kembali ke Rekap RSVP.
  Tab *Undangan & RSVP* menambah tombol **Ganti templat** yang membuka dialog berisi `<select>`
  templat (termasuk nonaktif), penjelasan bahwa tema/gaya pelanggan tidak diubah, dan daftar
  **Riwayat perubahan templat** (`#riwayat-templat`, terbaru di atas: templat lama → baru, tanggal,
  admin). Dialog memakai `perangkapFokus` bersama (`src/platform/ui.js`): Tab/Shift+Tab berputar di
  dalam `.dialog-kotak`, Escape/klik latar menutup, dan fokus kembali ke tombol pemicu.
- Tidak ada animasi baru; warna/lencana memakai token yang sudah ada.

## Akun, verifikasi email & audit (batch 5)

- **Dashboard pelanggan — banner verifikasi email**: selama email belum terverifikasi, di bawah
  kepala dashboard tampil panel `#verifikasi-email` (`.panel`, `aria-labelledby`) berisi penjelasan
  singkat + tombol `.tombol-garis.tombol-kecil` **Kirim ulang email verifikasi** (`#kirim-verifikasi`).
  Status pengiriman muncul di `#info-verifikasi` (`role="status"`); di mode pengembangan tautan
  verifikasi tampil di `#pratinjau-verifikasi` (`#tautan-verifikasi-dev`). Setelah terverifikasi
  banner tidak dirender lagi.
- **Halaman `/verifikasi-email`** — memakai kerangka auth dua kolom yang sama dengan `/reset-sandi`:
  panel tinta di kiri, `#kotak-verifikasi` di kanan; status memuat, sukses (`#ke-dashboard`), dan
  tautan tidak berlaku (`#ke-dashboard-lagi`). Token dibaca dari `?token=`.
- **Halaman legal `/privasi` & `/syarat`** — halaman dokumen statis `.halaman-dokumen` (maks 840 px,
  judul display, subjudul, paragraf/daftar `--teks-redup` yang nyaman dibaca, tautan aksen), dengan
  kepala situs statis dan tautan silang. Kaki situs (`kaki-nav`) dan halaman masuk/reset/verifikasi
  menautkan kedua halaman.
- **Admin — tab Audit**: tabel `.tabel` berisi Waktu, Admin, Aksi, Target, Detail; pencarian
  `#cari-audit` dan pager `.pager` seperti tab lain. Aksi ditampilkan dengan label Indonesia
  (`LABEL_AUDIT`), detail diringkas sesuai jenis aksi; keadaan kosong memakai `keadaanKosong`.
- Tidak ada animasi baru; halaman legal dan banner memakai token tipografi/warna yang sudah ada.

## Gerak (semua hormat `prefers-reduced-motion`)
- `src/platform/gerak.js`: gulir muncul (`data-reveal` = naik / `kiri` / `kanan` / `skala`),
  kepala situs `.tergulir`, paralaks ringan (`data-paralaks`), magnetik, tilt, angka naik
  (`data-hitung`), pengamat ulang untuk konten hasil fetch (`segarkanGerak`).
- CSS: pita berjalan 46 detik (berhenti saat hover), kata berputar, kelopak & animasi undangan
  tamu, cincin berputar lambat di hero/ajakan, kartu melayang, `baris-judul`, `garis-gambar`.
- Hanya menganimasikan `transform`, `opacity`, `filter`, `clip-path` (diuji di
  `tests/kontras.test.js`). Saat `prefers-reduced-motion: reduce`, kelas `gerak_html` tidak
  dipasang, semua konten langsung `opacity: 1`, dan durasi animasi dipersingkat.
- Di ≤900 px, arah `kiri`/`kanan` diganti naik-turun agar tidak memicu gulir samping.

## Aksesibilitas & responsif
- Semua teks lulus 4.5:1; fokus terlihat di semua kendali; tautan "Lewati ke isi"; target sentuh
  ≥44 px; label eksplisit untuk input; pesan galat dekat kolom; `aria-pressed` pada saringan.
- Angka & centang di tabel harga punya `aria-label`; kartu melayang di hero `aria-hidden`.
- Diuji tanpa scroll horizontal di 375, 390, 768, 1280, 1440 px (beranda, galeri, masuk,
  dashboard, editor, undangan tamu).
- **Audit otomatis** — `node skrip/uji-aksesibilitas.mjs` menjalankan `axe-core` (tag `wcag2a`,
  `wcag2aa`, `wcag21a`, `wcag21aa`) pada beranda, galeri, masuk, lupa kata sandi, verifikasi email,
  kebijakan privasi, syarat layanan, halaman tamu (sampul tertutup & terbuka), dashboard (termasuk
  banner verifikasi & panel RSVP), editor, admin (ringkasan, tab undangan, tab audit), serta dialog
  RSVP dan ganti templat admin. Skrip yang sama menguji perangkap fokus dialog (fokus awal di dalam,
  Tab & Shift+Tab berputar, 12x Tab tidak keluar, Escape mengembalikan fokus ke tombol pemicu) pada
  dialog hapus undangan dashboard, dialog RSVP admin, dan dialog ganti templat admin. Audit ini ikut
  berjalan di CI bersama uji browser Playwright.

## Aturan copy
- Bahasa pengguna ("kamu"), tombol memakai kata kerja ("Buat undangan", "Lanjut ke pembayaran",
  "Pilih paket & bayar"), pesan galat menyebut apa yang terjadi dan cara memperbaikinya.
- Tidak mengarang testimoni, jumlah pelanggan, atau klaim.
