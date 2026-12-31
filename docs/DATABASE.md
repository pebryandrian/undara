# DATABASE — Undara

Mesin: SQLite (`node:sqlite`, bawaan Node 22.5+), berkas `data/undara.db` (diabaikan git).
Migrasi: berkas `server/migrasi/NNN_nama.sql`, dijalankan berurutan dan dicatat di tabel
`migrasi`. Setiap migrasi punya pasangan `NNN_nama.down.sql` untuk rollback manual. Daftar saat ini:
`001_awal`, `002_publik`, `003_tampilan`, `004_reset_sandi`, `005_moderasi_ucapan`,
`006_riwayat_templat`, `007_audit_admin`, `008_verifikasi_email`, `009_pengingat_kedaluwarsa`.

## Konvensi
- **Uang**: integer rupiah (tanpa sen, tanpa float). `999999` = Rp999.999.
- **Waktu**: teks ISO-8601 UTC (`2026-12-27T10:00:00.000Z`).
- **Id**: teks acak 128-bit (hex) untuk entitas yang muncul di URL; angka autoincrement untuk
  tabel internal.
- **Penghapusan**: baris yang dirujuk data keuangan tidak dihapus keras; pakai status. Undangan
  boleh dihapus pelanggan hanya bila belum pernah dibayar (tanpa pesanan `dibayar`/`dikembalikan`
  atau pembayaran `berhasil`); RSVP (`ON DELETE CASCADE`) dan pesanan/pembayaran belum lunas ikut
  dihapus dalam satu transaksi.
- **Aturan ditegakkan di database**: PK, FK (`PRAGMA foreign_keys = ON`), UNIQUE, NOT NULL, CHECK.

## ERD (ringkas)

```
pengguna 1───* undangan 1───1 pesanan 1───* pembayaran
   │               │  │           │
   │               │  └──* rsvp    └── paket (kode, nama, harga disalin)
   │               └── templat (kode, nama)
   └──* sesi        admin 1───* audit_admin
pengguna *───* paket (lewat pesanan)
```

## Tabel

### `pengguna`
| Kolom | Tipe | Aturan |
|---|---|---|
| id | TEXT | PK |
| peran | TEXT | NOT NULL, CHECK (`pelanggan`, `admin`) |
| nama | TEXT | NOT NULL |
| email | TEXT | NOT NULL, UNIQUE (disimpan huruf kecil) |
| telepon | TEXT | NULL |
| sandi_hash | TEXT | NOT NULL (scrypt + salt, format `scrypt$N$r$p$salt$hash`) |
| email_terverifikasi_pada | TEXT | NULL — waktu email diverifikasi (migrasi `008_verifikasi_email.sql`; NULL = belum) |
| dibuat_pada | TEXT | NOT NULL |

### `sesi`
| Kolom | Tipe | Aturan |
|---|---|---|
| id | TEXT | PK (hash SHA-256 dari token cookie; token asli tidak disimpan) |
| pengguna_id | TEXT | NOT NULL, FK `pengguna(id)` ON DELETE CASCADE |
| kedaluwarsa_pada | TEXT | NOT NULL |
| dibuat_pada | TEXT | NOT NULL |

Cookie `undara_sesi`: `HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure` bila HTTPS. Masa berlaku 14 hari.
Indeks: `sesi(pengguna_id)`, `sesi(kedaluwarsa_pada)`. Saat kata sandi direset/diganti, sesi lama
dihapus (kecuali sesi saat ini untuk ganti sandi).

### `reset_sandi`
| Kolom | Tipe | Aturan |
|---|---|---|
| id | TEXT | PK (hash SHA-256 dari token tautan reset; token asli tidak disimpan) |
| pengguna_id | TEXT | NOT NULL, FK `pengguna(id)` ON DELETE CASCADE |
| kedaluwarsa_pada | TEXT | NOT NULL (dibuat + 60 menit) |
| dipakai_pada | TEXT | NULL — diisi saat token dipakai/dibatalkan |
| dibuat_pada | TEXT | NOT NULL |

Indeks: `reset_sandi(pengguna_id)`, `reset_sandi(kedaluwarsa_pada)`. Satu pengguna hanya punya satu
token aktif (permintaan baru menghapus token lama); token sekali pakai.

### `templat`
| Kolom | Tipe | Aturan |
|---|---|---|
| id | TEXT | PK |
| kode | TEXT | NOT NULL, UNIQUE (mis. `kawung-marun`) |
| nama | TEXT | NOT NULL |
| deskripsi | TEXT | NOT NULL |
| suasana | TEXT | NOT NULL (mis. `Mewah klasik`) |
| tema | TEXT | NOT NULL — merujuk berkas `tema/<tema>.json` |
| gaya | TEXT | NOT NULL, default `kawung` — `kawung`, `polos`, atau `bingkai` (divalidasi aplikasi) |
| pratinjau | TEXT | NULL — nama gambar pratinjau |
| aktif | INTEGER | NOT NULL, CHECK (0/1), default 1 |
| urutan | INTEGER | NOT NULL, default 0 |
| dibuat_pada | TEXT | NOT NULL |
| diubah_pada | TEXT | NOT NULL |

Templat dinonaktifkan (bukan dihapus) agar undangan lama tetap valid.

### `paket`
| Kolom | Tipe | Aturan |
|---|---|---|
| kode | TEXT | PK (`reguler`, `premium`) |
| nama | TEXT | NOT NULL |
| harga | INTEGER | NOT NULL, CHECK (harga >= 0) |
| masa_aktif_hari | INTEGER | NOT NULL, CHECK (> 0) — lama undangan aktif sejak pembayaran berhasil |
| batas_foto | INTEGER | NOT NULL, CHECK (0–4) — jumlah foto galeri berisi yang boleh dipakai |
| fitur | TEXT | NOT NULL (JSON array string) |
| aktif | INTEGER | NOT NULL, CHECK (0/1) |
| urutan | INTEGER | NOT NULL |
| diubah_pada | TEXT | NOT NULL |

Nilai v1: `reguler` Rp99.000 (aktif 180 hari, batas 2 foto), `premium` Rp199.000 (aktif 365 hari,
batas 4 foto). Harga, masa aktif, dan batas foto disalin ke `pesanan` saat checkout, jadi mengubah
paket tidak mengubah pesanan lama.

### `undangan`
| Kolom | Tipe | Aturan |
|---|---|---|
| id | TEXT | PK |
| pengguna_id | TEXT | NOT NULL, FK `pengguna(id)` ON DELETE RESTRICT |
| templat_id | TEXT | NOT NULL, FK `templat(id)` |
| slug | TEXT | NOT NULL, UNIQUE |
| status | TEXT | NOT NULL, CHECK (`draf`, `menunggu_bayar`, `aktif`, `kedaluwarsa`, `nonaktif`) |
| data | TEXT | NOT NULL — JSON data acara (lihat di bawah), CHECK `json_valid(data)` |
| judul | TEXT | NOT NULL — judul tampil, dari `data.judul` atau nama panggilan |
| aktif_sampai | TEXT | NULL |
| pengingat_kedaluwarsa_pada | TEXT | NULL — waktu pengingat kedaluwarsa terakhir terkirim (migrasi 009) |
| pengingat_kedaluwarsa_untuk | TEXT | NULL — nilai `aktif_sampai` yang diingatkan; pengingat dikirim lagi bila nilainya berubah |
| dibuat_pada | TEXT | NOT NULL |
| diubah_pada | TEXT | NOT NULL |

Indeks: `undangan(pengguna_id)`, `undangan(templat_id)`, `undangan(status)`. Slug mengikuti
`^[a-z0-9]+(?:-[a-z0-9]+)*$` (3–60 karakter, tanpa `--`, tidak memakai kata cadangan seperti `admin`).

Bentuk `data` (sama dengan berkas `pelanggan/*.json` yang dipahami mesin undangan, ditambah
`catatan`): `judul`, `deskripsi`, `mempelai.{wanita,pria}.{nama,panggilan,ortu}`,
`acara.{tanggal,waktu,akad{label,jam},resepsi{label,jam},lokasi}`, `kalender[]`,
`cerita[]`, `galeri[]` (maks 4, alamat `https://` atau `/unggahan/<32 hex>.jpg|png|webp`),
`amplop.{bank,rekening,pemilik}`,
`kontak.nomorWA`, dan `tampilan` (pilihan CMS pelanggan):

- `tampilan.tema` — kode tema pilihan (`''` = ikut tema templat). Kode tak dikenal di server jatuh
  ke tema templat saat dibaca.
- `tampilan.gaya` — `''` (ikut gaya templat), `kawung`, `polos`, atau `bingkai`.
- `tampilan.bagian[]` — urutan bagian yang bisa diatur: `mempelai`, `cerita`, `hitung`, `acara`,
  `galeri`, `rsvp`, `amplop`; tiap item `{ id, tampil }`. Array kosong = urutan bawaan, semua
  tampil. Bagian yang tidak ada di data lama otomatis tampil di urutan terakhir (lengkung pembuka
  dan penutup selalu tampil).

Kolom baru `templat.gaya` ditambahkan oleh migrasi `003_tampilan.sql` (default `kawung` untuk baris
lama). Tema & bagian disimpan di JSON `data`, jadi tidak perlu kolom tambahan.

### `pesanan`
| Kolom | Tipe | Aturan |
|---|---|---|
| id | TEXT | PK |
| nomor | TEXT | NOT NULL, UNIQUE (mis. `UND-20261227-XXXX`) |
| pengguna_id | TEXT | NOT NULL, FK `pengguna(id)` ON DELETE RESTRICT |
| undangan_id | TEXT | NOT NULL, FK `undangan(id)` ON DELETE RESTRICT |
| paket_kode | TEXT | NOT NULL |
| paket_nama | TEXT | NOT NULL |
| harga | INTEGER | NOT NULL, CHECK (harga > 0) |
| masa_aktif_hari | INTEGER | NOT NULL, CHECK (> 0) — disalin dari paket saat checkout |
| batas_foto | INTEGER | NOT NULL, CHECK (0–4) — disalin dari paket saat checkout |
| status | TEXT | NOT NULL, CHECK (`menunggu_bayar`, `dibayar`, `dibatalkan`, `kedaluwarsa`, `dikembalikan`) |
| kedaluwarsa_pada | TEXT | NOT NULL — batas bayar (24 jam) |
| dibayar_pada | TEXT | NULL |
| catatan | TEXT | NULL — alasan refund / catatan admin |
| dibuat_pada | TEXT | NOT NULL |
| diubah_pada | TEXT | NOT NULL |

Indeks: `pesanan(pengguna_id)`, `pesanan(status)`, `pesanan(undangan_id)`.
Aturan: paling banyak satu pesanan berstatus `menunggu_bayar` per undangan (dijaga di layanan +
partial unique index `pesanan(undangan_id) WHERE status = 'menunggu_bayar'`).

### `pembayaran`
| Kolom | Tipe | Aturan |
|---|---|---|
| id | TEXT | PK |
| pesanan_id | TEXT | NOT NULL, FK `pesanan(id)` ON DELETE RESTRICT |
| penyedia | TEXT | NOT NULL (`sandbox`) |
| referensi | TEXT | NOT NULL, UNIQUE — id transaksi di penyedia (`sbx_...`) |
| jumlah | INTEGER | NOT NULL, CHECK (jumlah >= 0) |
| status | TEXT | NOT NULL, CHECK (`menunggu`, `berhasil`, `gagal`, `kedaluwarsa`, `dibatalkan`, `dikembalikan`) |
| alasan_gagal | TEXT | NULL |
| dibuat_pada | TEXT | NOT NULL |
| diubah_pada | TEXT | NOT NULL |

Indeks: `pembayaran(pesanan_id)`. Satu pesanan bisa punya beberapa percobaan bayar.
`referensi` unik mencegah webhook ganda memproses dua kali.

### `webhook_masuk`
| Kolom | Tipe | Aturan |
|---|---|---|
| id | TEXT | PK |
| penyedia | TEXT | NOT NULL |
| referensi | TEXT | NOT NULL |
| tipe | TEXT | NOT NULL |
| muatan | TEXT | NOT NULL |
| diterima_pada | TEXT | NOT NULL |
| UNIQUE (penyedia, referensi, tipe, muatan) | | deduplikasi |

### `rsvp`
| Kolom | Tipe | Aturan |
|---|---|---|
| id | TEXT | PK |
| undangan_id | TEXT | NOT NULL, FK `undangan(id)` ON DELETE CASCADE |
| nama | TEXT | NOT NULL, CHECK (length 1–80) |
| kehadiran | TEXT | NOT NULL, CHECK (`hadir`, `tidak_hadir`) |
| jumlah_tamu | INTEGER | NOT NULL, CHECK (0–10); 0 bila tidak hadir |
| ucapan | TEXT | NULL (maks 500) |
| alamat_ip_hash | TEXT | NOT NULL — hash untuk rate limit, bukan IP mentah |
| disembunyikan | INTEGER | NOT NULL, DEFAULT 0, CHECK (`0`, `1`) — 1 = ucapan/RSVP disembunyikan dari halaman tamu (migrasi `005_moderasi_ucapan.sql`) |
| dibuat_pada | TEXT | NOT NULL |

Indeks: `rsvp(undangan_id, dibuat_pada)`. Ucapan publik & berhalaman hanya membaca baris
`disembunyikan = 0`; daftar pemilik/admin membaca semua baris dengan penanda `disembunyikan`.

### `riwayat_templat`
Dicatat oleh admin saat mengganti templat undangan (migrasi `006_riwayat_templat.sql`).
| Kolom | Tipe | Aturan |
|---|---|---|
| id | TEXT | PK |
| undangan_id | TEXT | NOT NULL, FK `undangan(id)` ON DELETE CASCADE |
| templat_lama_id | TEXT | NULL, FK `templat(id)` |
| templat_baru_id | TEXT | NOT NULL, FK `templat(id)` |
| diubah_oleh | TEXT | NULL, FK `pengguna(id)` (admin yang mengubah) |
| dibuat_pada | TEXT | NOT NULL |

Indeks: `riwayat_templat(undangan_id, dibuat_pada)`. Riwayat ikut terhapus bila undangan dihapus;
mengganti ke templat yang sama tidak menambah baris.

### `verifikasi_email`
Token verifikasi email pelanggan (migrasi `008_verifikasi_email.sql`); token asli hanya dikirim ke
email, database menyimpan hash SHA-256.
| Kolom | Tipe | Aturan |
|---|---|---|
| id | TEXT | PK (hash SHA-256 token) |
| pengguna_id | TEXT | NOT NULL, FK `pengguna(id)` ON DELETE CASCADE |
| kedaluwarsa_pada | TEXT | NOT NULL (24 jam) |
| dipakai_pada | TEXT | NULL — diisi saat token ditukar; sekali pakai |
| dibuat_pada | TEXT | NOT NULL |

Token lama milik pengguna yang sama dihapus saat token baru dibuat (`kirim-verifikasi`).

### `audit_admin`
Jejak audit tindakan admin (migrasi `007_audit_admin.sql`).
| Kolom | Tipe | Aturan |
|---|---|---|
| id | TEXT | PK |
| admin_id | TEXT | NULL, FK `pengguna(id)` ON DELETE SET NULL |
| aksi | TEXT | NOT NULL — mis. `templat.buat`, `paket.ubah`, `pesanan.refund`, `rsvp.sembunyikan`, `undangan.ganti_templat`, `admin.buat` |
| target_jenis | TEXT | NULL — `templat`, `paket`, `pesanan`, `rsvp`, `undangan`, `pengguna` |
| target_id | TEXT | NULL |
| detail | TEXT | NULL — JSON ringkasan (disimpan sebagai teks, di-parse saat dibaca) |
| dibuat_pada | TEXT | NOT NULL |

Indeks: `audit_admin(dibuat_pada)`, `audit_admin(admin_id)`. Audit tidak dihapus saat admin dihapus;
`admin_id` menjadi NULL dan nama admin lama tidak lagi terhubung.

### `percobaan` (rate limit)
| Kolom | Tipe | Aturan |
|---|---|---|
| kunci | TEXT | PK — mis. `masuk:<hash ip>` |
| jumlah | INTEGER | NOT NULL |
| reset_pada | TEXT | NOT NULL |

### `migrasi`
| Kolom | Tipe | Aturan |
|---|---|---|
| nomor | TEXT | PK |
| diterapkan_pada | TEXT | NOT NULL |

## Aturan akses (isolasi pelanggan)
Tidak ada RLS di SQLite; isolasi ditegakkan di lapisan layanan dengan **query berparameter yang
selalu menyaring `pengguna_id = ?`** dari sesi, bukan dari input. Rute pelanggan tidak menerima
`pengguna_id` dari body/query. Detail dan tes: `docs/RENCANA.md` langkah 3.
