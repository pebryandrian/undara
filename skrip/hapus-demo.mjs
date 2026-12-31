#!/usr/bin/env node
/* Menghapus akun demo Undara (admin.demo@undara.id & demo@undara.id) beserta undangan, pesanan,
   pembayaran, dan RSVP-nya. Akun lain tidak disentuh. Jalankan: npm run demo:hapus -- --ya */
import fs from 'node:fs';
import path from 'node:path';
import { AKAR, bukaDb, migrasi } from '../server/db.js';
import { AKUN_DEMO, hapusAkunDemo } from './akun-demo.mjs';

if (!process.argv.includes('--ya')) {
  console.error('Perintah ini menghapus akun demo beserta undangan, pesanan, pembayaran, dan RSVP-nya.');
  console.error('Akun lain tidak disentuh. Jalankan ulang dengan konfirmasi:');
  console.error('  npm run demo:hapus -- --ya');
  process.exit(1);
}

const lokasi = process.env.UNDARA_DB || path.join(AKAR, 'data', 'undara.db');
if (!fs.existsSync(lokasi)) {
  console.error(`Database tidak ditemukan di ${lokasi}.`);
  process.exit(1);
}
const db = bukaDb(lokasi);
try {
  migrasi(db);
  const hasil = hapusAkunDemo(db);
  console.log(`Database: ${lokasi}`);
  console.log(`  Pengguna dihapus : ${hasil.pengguna} (${AKUN_DEMO.admin.email}, ${AKUN_DEMO.pelanggan.email})`);
  console.log(`  Undangan         : ${hasil.undangan}`);
  console.log(`  Pesanan          : ${hasil.pesanan} · Pembayaran: ${hasil.pembayaran} · RSVP: ${hasil.rsvp}`);
  if (!hasil.pengguna) console.log('  (Akun demo memang sudah tidak ada.)');
  console.log('');
  console.log('Sisa foto unggahan yang tidak terpakai bisa dibersihkan dengan: npm run bersih:unggahan');
} finally {
  db.close();
}
