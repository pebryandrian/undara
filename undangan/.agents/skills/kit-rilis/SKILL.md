---
name: kit-rilis
description: "Gunakan saat menyiapkan deploy, rilis, atau serah terima proyek."
---

# Rilis

1. Build bersih dari nol, semua tes lulus.
2. `.env.example` lengkap tanpa nilai rahasia.
3. Migrasi database sudah dicoba; ada backup dan cara rollback.
4. README: cara menjalankan, deploy, dan variabel yang dibutuhkan.
5. Setelah deploy, uji alur utama di produksi dan periksa log.

Minta konfirmasi eksplisit sebelum deploy, migrasi produksi, atau menghapus data.
