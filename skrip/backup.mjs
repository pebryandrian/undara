#!/usr/bin/env node
/* Backup Undara: snapshot konsisten database (VACUUM INTO) + salinan folder unggahan.
   Hasil: <tujuan>/backup-YYYYMMDD-HHmmss-SSS/{undara.db, unggahan/, info.json}
   Jalankan: npm run backup            (env UNDARA_DB, UNDARA_UNGGAHAN, UNDARA_BACKUP)
   Opsi: --simpan <jumlah> (bawaan 7; backup lama di atas batas dihapus dari folder tujuan). */
import fs from 'node:fs';
import path from 'node:path';
import { AKAR, bukaDb, sekarang } from '../server/db.js';

function stempelWaktu(waktu) {
  const d = waktu instanceof Date ? waktu : new Date(waktu);
  const p = (n, l = 2) => String(n).padStart(l, '0');
  return `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}-${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}-${p(d.getUTCMilliseconds(), 3)}`;
}

function ukuranFolder(folder) {
  let berkas = 0;
  let bita = 0;
  if (!fs.existsSync(folder)) return { berkas, bita };
  for (const nama of fs.readdirSync(folder)) {
    const penuh = path.join(folder, nama);
    let info;
    try { info = fs.statSync(penuh); } catch { continue; }
    if (info.isFile()) { berkas += 1; bita += info.size; }
  }
  return { berkas, bita };
}

export function buatBackup({
  dbFile = process.env.UNDARA_DB || path.join(AKAR, 'data', 'undara.db'),
  folderUnggahan = process.env.UNDARA_UNGGAHAN || path.join(AKAR, 'data', 'unggahan'),
  folderTujuan = process.env.UNDARA_BACKUP || path.join(AKAR, 'data', 'backup'),
  simpan = Number(process.env.UNDARA_BACKUP_SIMPAN || 7),
  waktu = new Date(),
} = {}) {
  if (!fs.existsSync(dbFile)) throw new Error(`Database tidak ditemukan di ${dbFile}.`);
  const batasSimpan = Number.isFinite(Number(simpan)) && Number(simpan) >= 1 ? Math.floor(Number(simpan)) : 7;
  fs.mkdirSync(folderTujuan, { recursive: true });

  const stempel = stempelWaktu(waktu);
  let namaFolder = `backup-${stempel}`;
  let nomor = 1;
  while (fs.existsSync(path.join(folderTujuan, namaFolder))) {
    nomor += 1;
    namaFolder = `backup-${stempel}-${nomor}`;
  }
  const tujuan = path.join(folderTujuan, namaFolder);
  fs.mkdirSync(tujuan, { recursive: true });
  const targetDb = path.join(tujuan, 'undara.db');

  // VACUUM INTO menghasilkan salinan konsisten walau server sedang berjalan (mode WAL).
  const db = bukaDb(dbFile);
  try {
    if (!fs.existsSync(dbFile)) throw new Error(`Database tidak ditemukan di ${dbFile}.`);
    db.exec(`VACUUM INTO '${targetDb.replace(/'/g, "''")}'`);
  } finally {
    db.close();
  }

  const targetUnggahan = path.join(tujuan, 'unggahan');
  let unggahan = { berkas: 0, bita: 0 };
  if (fs.existsSync(folderUnggahan) && fs.statSync(folderUnggahan).isDirectory()) {
    fs.cpSync(folderUnggahan, targetUnggahan, { recursive: true });
    unggahan = ukuranFolder(targetUnggahan);
  } else {
    fs.mkdirSync(targetUnggahan, { recursive: true });
  }
  const infoDb = fs.statSync(targetDb);
  const info = {
    versi: 1,
    dibuat_pada: (waktu instanceof Date ? waktu : new Date(waktu)).toISOString(),
    database: path.basename(dbFile),
    ukuran_db: infoDb.size,
    berkas_unggahan: unggahan.berkas,
    ukuran_unggahan: unggahan.bita,
  };
  fs.writeFileSync(path.join(tujuan, 'info.json'), JSON.stringify(info, null, 2) + '\n');

  // Rotasi: simpan hanya N backup terbaru (nama folder berawalan stempel waktu).
  const semua = fs.readdirSync(folderTujuan)
    .filter((nama) => /^backup-/.test(nama) && fs.statSync(path.join(folderTujuan, nama)).isDirectory())
    .sort();
  const dihapus = [];
  while (semua.length > batasSimpan) {
    const lama = semua.shift();
    fs.rmSync(path.join(folderTujuan, lama), { recursive: true, force: true });
    dihapus.push(lama);
  }
  return { folder: tujuan, nama: namaFolder, info, dihapus, total_backup: semua.length };
}

const langsung = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
if (langsung) {
  const argumen = process.argv.slice(2);
  const indeksSimpan = argumen.indexOf('--simpan');
  const simpan = indeksSimpan >= 0 ? Number(argumen[indeksSimpan + 1]) : 7;
  if (!Number.isFinite(simpan) || simpan < 1) {
    console.error('Nilai --simpan harus berupa angka >= 1.');
    process.exit(1);
  }
  try {
    const hasil = buatBackup({ simpan });
    const info = hasil.info;
    console.log(`Backup dibuat: ${hasil.folder}`);
    console.log(`  Database  : ${(info.ukuran_db / 1024).toFixed(1)} KB`);
    console.log(`  Unggahan  : ${info.berkas_unggahan} berkas (${(info.ukuran_unggahan / 1024).toFixed(1)} KB)`);
    if (hasil.dihapus.length) console.log(`  Rotasi    : ${hasil.dihapus.length} backup lama dihapus (${hasil.dihapus.join(', ')})`);
    console.log(`  Total     : ${hasil.total_backup} backup tersimpan (${sekarang()})`);
  } catch (e) {
    console.error('Backup gagal:', e.message);
    process.exit(1);
  }
}
