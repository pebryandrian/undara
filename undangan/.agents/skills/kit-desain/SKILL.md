---
name: kit-desain
description: "Gunakan saat membuat atau merombak tampilan: halaman, komponen, dashboard, landing page, atau layar aplikasi."
---

# Desain yang punya karakter

## Sebelum membuat UI
Jika `docs/DESAIN.md` belum ada, buat dari [templat](templat-desain.md). Tentukan satu arah visual yang cocok dengan produk dan penggunanya, lalu pakai konsisten. Jika proyek sudah punya gaya atau design system, ikuti itu.

## Aturan
- Hierarki: satu aksi utama per layar.
- Spasi kelipatan 4 px; maksimal 2 keluarga font; 1 warna aksen.
- Semua warna, radius, dan spasi lewat token, bukan angka acak.
- Hindari tampilan generik: gradien ungu-pink tanpa alasan, semua dijadikan kartu, emoji sebagai ikon.
- Setiap layar punya keadaan loading, kosong, error, dan sukses.

## Cek sebelum selesai
- Lebar 375 px dan 1440 px tanpa scroll horizontal.
- Bisa dipakai dengan keyboard; fokus terlihat; input punya label.
- Kontras teks minimal 4.5:1. Jalankan `python3 scripts/kontras.py "#1f2937" "#ffffff"` (path relatif terhadap folder skill ini).
- Animasi menghormati `prefers-reduced-motion`.
