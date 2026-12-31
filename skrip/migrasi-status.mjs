/* Menampilkan nomor migrasi dan berapa lama penerapannya (berguna saat rilis). */
import { bukaDb } from '../server/db.js';
const db = bukaDb(process.argv[2] || undefined);
const baris = db.prepare('SELECT nomor, diterapkan_pada FROM migrasi ORDER BY nomor').all();
if (!baris.length) console.log('Belum ada migrasi yang diterapkan.');
for (const b of baris) console.log(`${b.nomor}  ${b.diterapkan_pada}`);
db.close();
