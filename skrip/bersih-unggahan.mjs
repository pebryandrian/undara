#!/usr/bin/env node
/* Membersihkan foto unggahan yatim: berkas /unggahan/<nama> yang tidak lagi dirujuk galeri undangan
   mana pun dan umurnya melebihi batas (bawaan 24 jam). Jalankan: npm run bersih:unggahan
   Opsi: --kering (hanya tampilkan, tidak menghapus), --umur <jam> (bawaan 24). */
import fs from 'node:fs';
import path from 'node:path';
import { AKAR, bukaDb } from '../server/db.js';
import { bersihkanUnggahanYatim } from '../server/layanan/unggahan.js';

const argumen = process.argv.slice(2);
const kering = argumen.includes('--kering');
const indeksUmur = argumen.indexOf('--umur');
const umurJam = indeksUmur >= 0 ? Number(argumen[indeksUmur + 1]) : 24;
if (!Number.isFinite(umurJam) || umurJam < 0) {
  console.error('Nilai --umur harus berupa angka >= 0 (jam).');
  process.exit(1);
}

const lokasiDb = process.env.UNDARA_DB || path.join(AKAR, 'data', 'undara.db');
const folder = process.env.UNDARA_UNGGAHAN || path.join(AKAR, 'data', 'unggahan');
if (!fs.existsSync(lokasiDb)) {
  console.error(`Database tidak ditemukan di ${lokasiDb}. Jalankan npm run db:siap terlebih dahulu.`);
  process.exit(1);
}

const db = bukaDb(lokasiDb);
try {
  const hasil = bersihkanUnggahanYatim(db, folder, { umurJam, kering });
  const mb = (hasil.total_bita / (1024 * 1024)).toFixed(2);
  console.log(`Folder : ${folder}`);
  console.log(`Diperiksa: ${hasil.diperiksa} berkas · dipertahankan: ${hasil.dipertahankan}`);
  console.log(`${kering ? 'Akan dihapus (mode kering)' : 'Dihapus'}: ${hasil.dihapus.length} berkas (${mb} MB)`);
  for (const item of hasil.dihapus) console.log(`  - ${item.nama} (${item.ukuran} bita)`);
} finally {
  db.close();
}
