# DATABASE

Uang dalam integer rupiah. Waktu dalam UTC, zona waktu acara disimpan terpisah.

| Tabel | Kolom penting | Aturan |
|---|---|---|
| users | id, nama, email, password_hash, role | email unik; role: customer atau admin |
| templates | id, slug, nama, tier, aktif | slug unik; tier: dasar atau premium |
| packages | id, kode, harga, masa_aktif_bulan, maks_foto | kode unik |
| invitations | id, user_id, template_id, slug, data_acara (json), zona_waktu, status, aktif_sampai | slug unik; status: draft, aktif, kedaluwarsa, nonaktif |
| photos | id, invitation_id, path, urutan | |
| orders | id, order_id, user_id, invitation_id, package_id, jumlah, status | order_id unik; status: pending, paid, failed, expired, refunded |
| payment_events | id, order_id, transaction_status, payload, diterima_pada | unik (order_id, transaction_status) |
| rsvps | id, invitation_id, nama, hadir, jumlah_orang, ucapan, tersembunyi, dibuat_pada | indeks invitation_id |

## Aturan akses
Semua query milik pelanggan wajib difilter `user_id` dari sesi, bukan dari input.
`jumlah` pesanan disalin dari `packages.harga` di server.
