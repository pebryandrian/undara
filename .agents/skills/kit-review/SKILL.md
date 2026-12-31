---
name: kit-review
description: "Gunakan untuk memeriksa perubahan kode sebelum commit, merge, atau saat diminta review."
---

# Review

Periksa diff terhadap tujuan, dengan urutan:
1. Benar: kasus kosong, batas, error, konkurensi.
2. Aman: input, izin, rahasia (lihat `kit-aman`).
3. Sederhana: kode mati, duplikasi, abstraksi berlebih.
4. Terbaca dan teruji.

Laporkan tiap temuan sebagai `[WAJIB|SARAN] file:baris - masalah - dampak - perbaikan`.
Hanya laporkan yang sudah diperiksa di kode. Jika tidak ada masalah, katakan begitu. Jangan mengubah kode kecuali diminta.
