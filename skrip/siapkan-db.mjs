#!/usr/bin/env node
/* Menyiapkan database: migrasi, katalog awal (3 templat, 2 paket), dan admin opsional.
   Contoh: npm run db:siap -- admin@undara.id sandi-panjang-minimal-12 "Nama Admin" */
import { bukaDb, migrasi } from '../server/db.js';
import { seed } from '../server/seed.js';

const [email, sandi, nama] = process.argv.slice(2);
const db = bukaDb();
const baru = migrasi(db);
seed(db, { adminEmail: email || process.env.UNDARA_ADMIN_EMAIL, adminSandi: sandi || process.env.UNDARA_ADMIN_SANDI, adminNama: nama || 'Admin Undara' });
const hitung = (t) => db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get().n;
console.log(`Migrasi baru: ${baru.length ? baru.join(', ') : 'tidak ada'}`);
console.log(`Templat: ${hitung('templat')} · Paket: ${hitung('paket')} · Admin: ${db.prepare("SELECT COUNT(*) AS n FROM pengguna WHERE peran = 'admin'").get().n}`);
db.close();
