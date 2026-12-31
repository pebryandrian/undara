---
name: kit-api
description: "Gunakan saat merancang atau mengubah endpoint API."
---

# Desain API

- Ikuti konvensi penamaan dan format respons yang sudah ada.
- Tentukan kontrak dulu: method, path, input, output, kode status, contoh.
- Format error seragam dan tidak membocorkan detail internal.
- Daftar data wajib punya paginasi dengan batas maksimum.
- Operasi yang bisa terulang (pembayaran, pesanan) harus idempoten.
- Perubahan yang merusak klien lama butuh versi baru atau persetujuan.
