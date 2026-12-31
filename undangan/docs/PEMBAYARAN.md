# PEMBAYARAN (Midtrans Snap)

Rujukan: https://docs.midtrans.com/docs/https-notification-webhooks
Cek ulang dokumentasi resmi saat implementasi.

## Alur
1. Server membuat `order_id` unik dan mengambil harga dari database.
2. Server meminta token Snap; browser membuka halaman bayar.
3. Midtrans mengirim notifikasi ke `/api/webhooks/midtrans`.

## Memproses notifikasi
1. Verifikasi `signature_key` = SHA512(order_id + status_code + gross_amount + ServerKey). Gagal: tolak.
2. Cari `order_id`, cocokkan `gross_amount` dengan jumlah di database.
3. Konfirmasi status lewat GET Status API.
4. Sukses hanya jika `status_code` 200, `transaction_status` `settlement` (atau `capture` untuk kartu), dan `fraud_status` `accept` bila ada.
5. Dalam satu transaksi database: catat event, ubah pesanan ke `paid`, aktifkan undangan.
6. Event yang sudah diproses: balas 200 tanpa mengubah apa pun.

Jangan mengaktifkan undangan dari callback di browser.

## Skenario uji
- [ ] Bayar berhasil
- [ ] Pending, lalu berhasil
- [ ] Gagal dan kedaluwarsa
- [ ] Notifikasi terkirim dua kali
- [ ] Signature salah
- [ ] Jumlah tidak cocok
- [ ] Notifikasi lama datang setelah `paid` (status tidak boleh mundur)

Server Key hanya di server, tidak pernah di browser atau Git.
