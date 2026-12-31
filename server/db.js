import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

export const AKAR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const FOLDER_MIGRASI = path.join(AKAR, 'server', 'migrasi');

export function bukaDb(lokasi = process.env.UNDARA_DB || path.join(AKAR, 'data', 'undara.db')) {
  if (lokasi !== ':memory:') fs.mkdirSync(path.dirname(lokasi), { recursive: true });
  const db = new DatabaseSync(lokasi);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA busy_timeout = 5000;');
  if (lokasi !== ':memory:') db.exec('PRAGMA journal_mode = WAL;');
  return db;
}

/* Menjalankan berkas migrasi yang belum tercatat, berurutan. Setiap migrasi utuh dalam satu transaksi. */
export function migrasi(db, folder = FOLDER_MIGRASI) {
  db.exec('CREATE TABLE IF NOT EXISTS migrasi (nomor TEXT PRIMARY KEY, diterapkan_pada TEXT NOT NULL);');
  const sudah = new Set(db.prepare('SELECT nomor FROM migrasi').all().map((r) => r.nomor));
  const berkas = fs.readdirSync(folder)
    .filter((n) => /^\d+_.*\.sql$/.test(n) && !n.endsWith('.down.sql'))
    .sort();
  const baru = [];
  for (const nama of berkas) {
    if (sudah.has(nama)) continue;
    const sql = fs.readFileSync(path.join(folder, nama), 'utf8');
    transaksi(db, () => {
      db.exec(sql);
      db.prepare('INSERT INTO migrasi (nomor, diterapkan_pada) VALUES (?, ?)').run(nama, sekarang());
    });
    baru.push(nama);
  }
  return baru;
}

export function transaksi(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const hasil = fn();
    db.exec('COMMIT');
    return hasil;
  } catch (e) {
    try { db.exec('ROLLBACK'); } catch { /* transaksi mungkin sudah batal */ }
    throw e;
  }
}

export const sekarang = () => new Date().toISOString();
export const idBaru = (awalan = '') => awalan + crypto.randomBytes(16).toString('hex');
export const acakHex = (byte = 8) => crypto.randomBytes(byte).toString('hex');
export const tambahDetik = (iso, detik) => new Date(Date.parse(iso) + detik * 1000).toISOString();
export const tambahHari = (iso, hari) => tambahDetik(iso, hari * 86400);
