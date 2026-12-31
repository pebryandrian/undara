---
name: kit-database
description: "Gunakan saat membuat skema, migrasi, atau query database."
---

# Database

- Tegakkan aturan di database: primary key, foreign key, unique, not null.
- Uang disimpan sebagai integer atau decimal, bukan float.
- Waktu disimpan dalam UTC.
- Tambah indeks untuk filter dan join yang benar-benar dipakai; periksa dengan EXPLAIN.
- Hindari query N+1; gunakan transaksi untuk perubahan yang harus utuh.
- Migrasi harus bisa di-rollback. Minta persetujuan sebelum menghapus kolom, tabel, atau data.
