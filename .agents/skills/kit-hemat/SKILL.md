---
name: kit-hemat
description: "Gunakan sebelum menambah kode, file, abstraksi, atau dependensi baru."
---

# Hemat: kode paling sedikit yang benar

Pahami alur yang diubah, lalu berhenti di jawaban pertama yang cukup:
1. Perlu ada? Jika tidak, jangan dibuat.
2. Sudah ada di repo? Pakai ulang.
3. Bisa dengan pustaka standar atau fitur bawaan platform?
4. Bisa dengan dependensi yang sudah terpasang?
5. Jika tidak, tulis versi terkecil yang jelas.

Jangan membuat abstraksi untuk satu pemakai atau opsi "untuk nanti".
Jangan pernah memangkas validasi input, penanganan error, keamanan, aksesibilitas, atau hal yang diminta eksplisit.
