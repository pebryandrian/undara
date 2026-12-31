---
name: kit-debug
description: "Gunakan saat ada bug, error, tes gagal, atau perilaku yang tidak sesuai harapan."
---

# Debug: cari sebab, bukan gejala

1. Reproduksi, dan catat langkah serta pesan error persisnya.
2. Persempit: perubahan terakhir, log, titik data mulai salah.
3. Tulis satu hipotesis, uji dengan percobaan terkecil. Salah? Batalkan perubahannya.
4. Buat tes yang gagal karena bug itu, perbaiki akar masalah, pastikan tes lulus.
5. Cari pola yang sama di tempat lain.

Setelah 3 hipotesis gagal, berhenti dan laporkan apa yang sudah disingkirkan.
Dilarang: menelan error, menghapus tes, atau menambah jeda waktu agar "lulus".
