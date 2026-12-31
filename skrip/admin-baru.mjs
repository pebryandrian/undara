#!/usr/bin/env node
/* Membuat akun admin baru. Contoh: npm run admin:baru -- admin@undara.id sandi-panjang-minimal-12 "Nama Admin" */
import { bukaDb, migrasi, sekarang, idBaru } from '../server/db.js';
import { hashSandi } from '../server/keamanan.js';
import { POLA_EMAIL } from '../server/validasi.js';

const [emailMentah, sandi, nama = 'Admin Undara'] = process.argv.slice(2);
const email = String(emailMentah || '').trim().toLowerCase();
if (!POLA_EMAIL.test(email) || !sandi || String(sandi).length < 12) {
  console.error('Pemakaian: npm run admin:baru -- email@anda.com sandi-minimal-12-karakter "Nama Admin"');
  process.exit(1);
}
const db = bukaDb();
migrasi(db);
if (db.prepare('SELECT 1 FROM pengguna WHERE email = ?').get(email)) {
  console.error('Email itu sudah terdaftar.');
  process.exit(1);
}
db.prepare(`INSERT INTO pengguna (id, peran, nama, email, telepon, sandi_hash, dibuat_pada)
  VALUES (?, 'admin', ?, ?, NULL, ?, ?)`).run(idBaru('usr_'), String(nama).slice(0, 80), email, hashSandi(String(sandi)), sekarang());
console.log(`Admin ${email} dibuat.`);
db.close();
