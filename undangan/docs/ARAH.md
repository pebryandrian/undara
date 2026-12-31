# ARAH: Platform Jual Undangan Digital

> Tanda **[usulan]** berarti belum Anda putuskan. Ubah sesuai kebutuhan.

## Masalah dan pengguna
Orang yang punya acara ingin undangan digital yang bagus tanpa harus menyewa desainer.
Pengguna: **pelanggan** (pembuat undangan), **tamu**, dan **admin** (Anda).

## Masuk v1
1. Daftar dan login pelanggan
2. Pilih templat (3), isi data acara, pratinjau
3. Bayar online, lalu undangan aktif
4. Halaman undangan dengan nama tamu, peta, galeri, RSVP, dan ucapan
5. Admin: daftar pesanan, aktif/nonaktifkan templat dan undangan

## TIDAK masuk v1
Editor seret-lepas, aplikasi mobile, kirim WhatsApp massal, domain kustom, reseller, kupon.

## Paket [usulan]
| Paket | Harga | Masa aktif | Foto | Templat |
|---|---|---|---|---|
| Dasar | Rp49.000 | 3 bulan | 5 | 1 templat dasar |
| Premium | Rp99.000 | 12 bulan | 20 | semua |

Masa aktif dihitung sejak pembayaran berhasil.

## Stack [usulan]
Next.js (TypeScript), PostgreSQL, Prisma, Tailwind, Midtrans Snap. Alasan: `keputusan/001-stack.md`.

## Selesai jika
- Pelanggan baru bisa daftar sampai undangan aktif tanpa bantuan admin (uji di sandbox).
- Undangan nyaman dibuka di layar 375 px.
- Pelanggan A tidak bisa melihat atau mengubah data pelanggan B.
- Notifikasi pembayaran ganda atau palsu tidak mengubah data.

## Risiko terbesar
| Risiko | Diuji dengan |
|---|---|
| Alur pembayaran salah | Uji sandbox di tahap awal |
| Tidak ada yang mau beli | Tawarkan contoh undangan ke 5 calon pelanggan sebelum membangun penuh |
