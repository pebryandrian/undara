# ARAH — Undara

## Masalah & pengguna
Pasangan yang akan menikah butuh undangan digital yang bisa dibuat sendiri: pilih templat, isi
data acara, pratinjau, bayar, lalu bagikan satu tautan ke tamu. Tamu membuka tautan tanpa akun untuk
melihat acara dan mengirim RSVP; admin mengelola templat dan pesanan.

## Masuk v1
1. Akun pelanggan: daftar, masuk, keluar; setiap pelanggan hanya bisa membuka undangan, pesanan,
   dan pembayarannya sendiri.
2. Katalog 3 templat (tiga tema dari mesin Undangan Kawung) + 2 paket harga (Reguler, Premium).
3. Editor undangan dengan data acara dan pratinjau langsung di sampingnya.
4. Checkout dan pembayaran online (simulasi sandbox ber-webhook); setelah lunas, tautan undangan
   aktif di `/u/<slug>?to=Nama`.
5. Halaman tamu: undangan + formulir RSVP tanpa akun; admin mengelola templat, paket, pesanan, dan
   melihat rekap RSVP.

## TIDAK masuk v1
- Gateway pembayaran nyata (Midtrans/Xendit), unggah foto, domain/kustom slug, login tamu, kirim
  undangan via WhatsApp/email, ganti templat, kode kupon, multi-bahasa, notifikasi.

## Stack
- **Vite + JavaScript + CSS biasa** — sudah dipakai repo; mesin undangan yang ada dipakai ulang.
- **Node.js (http bawaan) + `node:sqlite`** — tanpa dependensi server baru; Node 26 sudah mendukung.
- **Tes `node:test` bawaan** — tanpa pustaka tes tambahan.

## Kriteria selesai (bisa diuji)
- `npm test` lulus untuk: registrasi/login, isolasi data antar pelanggan (403/404), alur checkout
  sampai undangan aktif, RSVP tanpa akun, admin mengubah templat/paket, validasi input.
- `npm run build` menghasilkan halaman jualan, galeri, editor, checkout, dashboard, admin, dan
  undangan tamu; `npm start` melayani semuanya.
- Pelanggan A tidak bisa membaca/mengubah undangan, pesanan, atau pembayaran pelanggan B (diuji).
- Tamu bisa membuka `/u/<slug>?to=Nama` dan mengirim RSVP tanpa login.
- Lebar 375 px dan 1440 px tanpa scroll horizontal; fokus terlihat; kontras teks ≥ 4.5:1.

## Risiko terbesar & uji paling awal
Kebocoran data antar pelanggan. Diuji paling awal: tes otomatis percobaan akses lintas pelanggan
pada semua endpoint pelanggan, sebelum UI dibangun. Risiko kedua: pembayaran sandbox palsu
mengaktifkan undangan — diuji dengan tanda tangan webhook salah dan nominal tidak cocok.
