# API

Format error: `{ "error": { "code": "KODE", "message": "pesan untuk pengguna" } }`

| Method | Path | Akses | Fungsi |
|---|---|---|---|
| POST | /api/auth/register, /login, /logout | publik | akun |
| GET | /api/templates | publik | templat aktif |
| GET, POST | /api/invitations | pelanggan | daftar dan buat draft |
| GET, PATCH | /api/invitations/:id | pemilik | lihat dan ubah |
| POST | /api/invitations/:id/photos | pemilik | upload (JPG, PNG, WebP; maks 5 MB) |
| GET | /api/invitations/:id/rsvps?page= | pemilik | maks 50 per halaman |
| POST | /api/orders | pemilik | body: invitationId, packageId; balas token Snap |
| GET | /api/orders/:id | pemilik | status pesanan |
| POST | /api/webhooks/midtrans | Midtrans | lihat PEMBAYARAN.md |
| GET | /u/:slug?to=Nama | publik | halaman undangan |
| POST | /api/u/:slug/rsvp | publik | rate limit |
| GET | /api/admin/orders | admin | semua pesanan |
| PATCH | /api/admin/templates/:id, /api/admin/invitations/:id | admin | aktif/nonaktif |

Parameter `to` hanya untuk sapaan, bukan bukti identitas. Tampilkan sebagai teks biasa.
