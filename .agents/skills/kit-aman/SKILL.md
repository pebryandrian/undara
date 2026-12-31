---
name: kit-aman
description: "Gunakan saat kode menyentuh login, izin, input pengguna, upload, pembayaran, rahasia, atau data pribadi, dan sebelum rilis."
---

# Aman

- Validasi di server; query berparameter; escape output.
- Cek izin per objek di server, bukan hanya menyembunyikan tombol.
- Rahasia di environment variable; `.env` masuk `.gitignore`. Jika pernah ter-commit, ganti kuncinya.
- Password memakai pustaka auth yang mapan; jangan membuat kripto sendiri.
- Rate limit pada login, OTP, dan endpoint mahal.
- Upload: batasi tipe dan ukuran, ganti nama file.
- Log tidak memuat password, token, atau data pribadi.
- Jalankan audit dependensi bawaan (mis. `npm audit`, `pip-audit`).

Laporkan yang diperiksa dan yang belum. Ini bukan pengganti audit keamanan profesional.
