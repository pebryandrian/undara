#!/usr/bin/env node
/* Kirim pengingat email untuk undangan aktif yang akan berakhir dalam N hari (bawaan 3 hari).
   Jalankan: npm run pengingat:kedaluwarsa [-- --hari 3] [--kering] [--json]
   Env: UNDARA_DB, UNDARA_UNGGAHAN tidak dipakai, UNDARA_OUTBOX, UNDARA_EMAIL_API_KEY, UNDARA_EMAIL_DARI,
        UNDARA_EMAIL_API_URL, UNDARA_URL_PUBLIK, UNDARA_AMAN. */
import fs from 'node:fs';
import path from 'node:path';
import { AKAR, bukaDb, migrasi } from '../server/db.js';
import { kirimPengingatKedaluwarsa } from '../server/layanan/notifikasi.js';

const args = process.argv.slice(2);
const kering = args.includes('--kering');
const json = args.includes('--json');
const iHari = args.indexOf('--hari');
const hari = iHari >= 0 ? Number(args[iHari + 1]) : 3;
if (!Number.isFinite(hari) || hari < 0 || hari > 365) {
  console.error('Nilai --hari harus berupa angka 0–365.');
  process.exit(1);
}

const lokasiDb = process.env.UNDARA_DB || path.join(AKAR, 'data', 'undara.db');
if (!fs.existsSync(lokasiDb)) {
  console.error(`Database tidak ditemukan di ${lokasiDb}. Jalankan npm run db:siap terlebih dahulu.`);
  process.exit(1);
}

const db = bukaDb(lokasiDb);
let hasil;
try {
  migrasi(db);
  const konteks = {
    aman: process.env.UNDARA_AMAN === '1',
    urlPublik: process.env.UNDARA_URL_PUBLIK || '',
    folderOutbox: process.env.UNDARA_OUTBOX || path.join(AKAR, 'data', 'outbox'),
    email: {
      apiKey: process.env.UNDARA_EMAIL_API_KEY || '',
      dari: process.env.UNDARA_EMAIL_DARI || 'Undara <no-reply@undara.id>',
      apiUrl: process.env.UNDARA_EMAIL_API_URL || 'https://api.resend.com/emails',
    },
  };
  hasil = await kirimPengingatKedaluwarsa(db, konteks, { hari, kering });
} finally {
  db.close();
}
if (json) console.log(JSON.stringify(hasil));
else {
  console.log(`Pengingat kedaluwarsa (${hari} hari)${kering ? ' — mode kering' : ''}`);
  console.log(`Diperiksa: ${hasil.diperiksa} undangan · terkirim: ${hasil.terkirim}`);
  for (const item of hasil.daftar) {
    console.log(`  - /u/${item.slug} (${item.email}) sampai ${item.aktif_sampai}: ${item.terkirim ? 'terkirim' : item.cara}`);
  }
}
process.exit(0);
