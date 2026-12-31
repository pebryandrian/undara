import fs from 'node:fs';
import path from 'node:path';
import { AKAR } from '../server/db.js';

const daftar = [
  'server/db.js',
  'server/http.js',
  'server/keamanan.js',
  'server/validasi.js',
  'server/app.js',
  'server/index.js',
  'server/layanan/undangan.js',
  'server/layanan/pesanan.js',
  'server/layanan/pembayaran.js',
  'server/layanan/rsvp.js',
  'server/layanan/auth.js',
  'server/layanan/batas.js',
  'server/rute/auth.js',
  'server/rute/publik.js',
  'server/rute/pelanggan.js',
  'server/rute/admin.js',
];
let gagal = 0;
for (const rel of daftar) {
  const ok = fs.existsSync(path.join(AKAR, rel));
  if (!ok) gagal++;
  console.log(`${ok ? 'OK   ' : 'HILANG'} ${rel}`);
}
process.exit(gagal ? 1 : 0);
