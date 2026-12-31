# Deploy & operasional — Undara

Panduan singkat menjalankan Undara di server produksi (satu proses Node + SQLite + folder unggahan).
Pembayaran masih **sandbox**; jangan terima uang sungguhan sebelum adapter gateway nyata dipasang.

## 1. Persiapan berkas & proses

```bash
npm ci
npm run build
PORT=3000 \
UNDARA_DB=/var/lib/undara/undara.db \
UNDARA_UNGGAHAN=/var/lib/undara/unggahan \
UNDARA_OUTBOX=/var/lib/undara/outbox \
UNDARA_BACKUP=/var/lib/undara/backup \
UNDARA_AMAN=1 \
UNDARA_URL_PUBLIK=https://undara.example.id \
UNDARA_RAHASIA="<acak-panjang>" \
UNDARA_RAHASIA_WEBHOOK="<acak-panjang>" \
node server/index.js
```

Catatan:

- `npm start` sama dengan `node server/index.js`; ia melayani halaman `dist/`, API `/app/api`, `/u/<slug>`,
  dan `/unggahan/<nama>` sekaligus. Jangan memakai server statis atau `vite preview` saja.
- **Jangan** menyetel `UNDARA_MODE_DEV=1` di produksi (mode itu menampilkan tautan reset sandi di respons).
- `UNDARA_AMAN=1` menambahkan atribut `Secure` pada cookie sesi (wajib di belakang HTTPS) dan membuat
  tautan email/Open Graph memakai `https://`.
- `UNDARA_URL_PUBLIK` mengunci alamat asal tautan email & `og:url` (disarankan di produksi).
- Isi `UNDARA_RAHASIA` dan `UNDARA_RAHASIA_WEBHOOK` dengan nilai acak panjang, mis.
  `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. Jangan commit nilainya.
- Folder data (`undara.db`, `unggahan`, `outbox`, `backup`) harus bisa ditulis proses Node dan **tidak**
  disajikan sebagai berkas statis (hanya `/unggahan/<32 hex>.<ext>` yang dilayani).
- `node server/index.js` menjalankan migrasi database otomatis saat mulai.

Contoh unit systemd (`/etc/systemd/system/undara.service`):

```ini
[Unit]
Description=Undara
After=network.target

[Service]
WorkingDirectory=/opt/undara
EnvironmentFile=/etc/undara.env
ExecStart=/usr/bin/node server/index.js
Restart=always
User=undara

[Install]
WantedBy=multi-user.target
```

## 2. HTTPS reverse proxy

Contoh Nginx (Caddy/Cloudflare juga bisa):

```nginx
server {
  listen 443 ssl http2;
  server_name undara.example.id;
  # ssl_certificate ...; ssl_certificate_key ...;

  client_max_body_size 6m;   # unggahan foto maks 5 MB + overhead

  location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
  }
}
```

Header `X-Forwarded-Proto: https` dihormati untuk tautan email & Open Graph; `UNDARA_AMAN=1` tetap
disarankan agar cookie bertanda `Secure`. Cek kesehatan: `GET /app/api/kesehatan`.

## 3. Email

- Tanpa `UNDARA_EMAIL_API_KEY`: email ditulis ke folder outbox (`data/outbox`) — hanya untuk
  pengembangan/pengujian, bukan produksi.
- Dengan `UNDARA_EMAIL_API_KEY` (dan opsional `UNDARA_EMAIL_DARI`, `UNDARA_EMAIL_API_URL`): Undara
  mengirim lewat API HTTP kompatibel Resend (`POST /emails` dengan `Authorization: Bearer <kunci>`,
  badan `{ from, to, subject, text }`). Bawaan URL `https://api.resend.com/emails`, pengirim
  `Undara <no-reply@undara.id>` — sesuaikan dengan domain yang sudah diverifikasi di penyedia.
- Email yang dikirim saat ini: tautan reset kata sandi dan pemberitahuan undangan aktif setelah
  pembayaran berhasil. Kegagalan penyedia dicatat ke log dan tidak menggagalkan alur pengguna.
- Uji dulu pengiriman nyata sebelum publik (isi `UNDARA_EMAIL_API_KEY`, lalu coba **Lupa kata sandi**
  dengan email sendiri).

## 4. Backup & restore

```bash
npm run backup                 # snapshot DB (VACUUM INTO) + salinan unggahan, simpan 7 terbaru
npm run backup -- --simpan 14  # ubah jumlah backup yang disimpan
```

Hasil: `<UNDARA_BACKUP>/backup-YYYYMMDD-HHmmss-SSS/{undara.db, unggahan/, info.json}` (bawaan
`data/backup/`, diabaikan git). Aman dijalankan saat server hidup (mode WAL, snapshot konsisten).

Contoh cron harian pukul 02.00:

```cron
0 2 * * * cd /opt/undara && UNDARA_DB=/var/lib/undara/undara.db UNDARA_UNGGAHAN=/var/lib/undara/unggahan UNDARA_BACKUP=/var/lib/undara/backup /usr/bin/npm run backup >> /var/log/undara-backup.log 2>&1
```

Restore:

1. Hentikan server (`systemctl stop undara`).
2. Salin `undara.db` dari folder backup ke `UNDARA_DB` (hapus `undara.db-wal`/`-shm` lama bila ada).
3. Salin folder `unggahan/` dari backup ke `UNDARA_UNGGAHAN`.
4. Jalankan server dan cek `/app/api/kesehatan`, login admin, dan beberapa undangan.
5. Uji restore secara berkala di direktori terpisah — backup yang belum pernah diuji restore belum
   bisa diandalkan.

## 5. Pemeliharaan berkala

```bash
npm run bersih:unggahan -- --kering   # lihat calon berkas yatim (tanpa menghapus)
npm run bersih:unggahan               # hapus berkas yatim > 24 jam (opsional --umur N)
npm run migrasi:status
```

- `bersih:unggahan` menghapus foto `/unggahan/<nama>` yang tidak lagi dirujuk galeri undangan mana pun
  dan umurnya lebih dari 24 jam (berkas baru dipertahankan agar unggahan editor tidak terhapus).
  Jalankan berkala lewat cron (mis. mingguan) setelah menghapus undangan/mengganti foto.
- Folder `outbox` hanya dipakai saat tidak ada API email; bila pernah dipakai, berkas bisa berisi
  tautan reset — hapus berkas lama secara berkala dan jangan dicadangkan ke publik.
- Log server saat ini ke stdout/journal (`console.error` untuk galat tak terduga & email gagal);
  pantau lewat `journalctl -u undara -f` atau kumpulan log host.

## 6. Keamanan sebelum publik

- Jalankan `npm run demo:hapus -- --ya` untuk menghapus akun demo (`admin.demo@undara.id`,
  `demo@undara.id`) beserta undangan/pesanan/RSVP-nya dari database produksi. Akun admin asli tidak
  disentuh. Jangan menjalankan `npm run demo:akun` di database produksi.
- Ganti kata sandi admin (panel **Keamanan akun** di tab Ringkasan admin) bila pernah memakai sandi
  contoh.
- Pastikan HTTPS aktif, `UNDARA_AMAN=1`, rahasia acak, dan cookie `Secure`.
- Undangan berbayar tidak bisa dihapus pelanggan; refund dilakukan admin lewat tab Pesanan.
- Sebelum menerima uang nyata: pasang adapter gateway pembayaran (masih sandbox) dan uji webhook
  publik HTTPS + rekonsiliasi.

## Checklist go-live

- [ ] `npm ci && npm run build` sukses; `npm test` hijau (129 tes).
- [ ] CI hijau: build, 129 tes, uji browser Playwright, dan audit aksesibilitas axe (`uji-aksesibilitas.mjs`).
- [ ] Migrasi `005_moderasi_ucapan.sql` dan `006_riwayat_templat.sql` diterapkan otomatis saat server mulai (cek `npm run migrasi:status`).
- [ ] Variabel produksi terisi (DB, unggahan, outbox, backup, `UNDARA_AMAN=1`, `UNDARA_URL_PUBLIK`, rahasia acak).
- [ ] `UNDARA_MODE_DEV` kosong.
- [ ] HTTPS + reverse proxy aktif; `/app/api/kesehatan` 200; unggahan 5 MB berhasil.
- [ ] Email API nyata diuji (reset sandi & notifikasi pembayaran).
- [ ] `npm run backup` berhasil dan pernah diuji restore.
- [ ] `npm run demo:hapus -- --ya` sudah dijalankan; akun demo tidak ada.
- [ ] Halaman kebijakan privasi & syarat layanan tersedia (belum disediakan aplikasi).
