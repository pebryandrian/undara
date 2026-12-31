/* Titik masuk server Undara. Jalankan: npm start (setelah npm run build). */
import http from 'node:http';
import path from 'node:path';
import { bukaDb, migrasi, AKAR } from './db.js';
import { seed } from './seed.js';
import { buatAplikasi } from './app.js';
import { sekarang } from './db.js';

export function siapkan({ lokasiDb = process.env.UNDARA_DB, adminEmail, adminSandi } = {}) {
  const db = bukaDb(lokasiDb);
  migrasi(db);
  seed(db, { adminEmail, adminSandi });
  return db;
}

export function buatServer({ db, ...opsi } = {}) {
  const aplikasi = buatAplikasi({ db, ...opsi });
  const server = http.createServer((req, res) => {
    aplikasi.tangani(req, res).catch((e) => {
      console.error('[undara] galat tak tertangani:', e && e.message);
      if (!res.headersSent) { res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Terjadi kesalahan di server.'); }
      else try { res.end(); } catch { /* abaikan */ }
    });
  });
  return { server, aplikasi };
}

const langsung = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
if (langsung) {
  // `npm run dev:api` (dipakai bersama `npm run dev`) memakai 3001 agar tidak bentrok dengan app lain di :3000.
  const portBawaan = process.env.npm_lifecycle_event === 'dev:api' ? 3001 : 3000;
  const port = Number(process.env.PORT || portBawaan);
  const db = siapkan({ adminEmail: process.env.UNDARA_ADMIN_EMAIL, adminSandi: process.env.UNDARA_ADMIN_SANDI });
  const rahasia = process.env.UNDARA_RAHASIA || 'rahasia-pengembangan-undara-ganti-di-produksi';
  const rahasiaWebhook = process.env.UNDARA_RAHASIA_WEBHOOK || 'rahasia-webhook-pengembangan-ganti-di-produksi';
  const { server } = buatServer({ db, rahasia, rahasiaWebhook, aman: process.env.UNDARA_AMAN === '1' });
  const adminAda = db.prepare("SELECT COUNT(*) AS n FROM pengguna WHERE peran = 'admin'").get().n;
  server.on('error', (e) => {
    if (e && e.code === 'EADDRINUSE') {
      console.error(`Port ${port} sudah dipakai aplikasi lain. Set PORT=... (mis. PORT=3010 npm start) atau tutup aplikasi tersebut.`);
    } else {
      console.error('Server gagal dijalankan:', e && e.message);
    }
    process.exit(1);
  });
  server.listen(port, () => {
    console.log(`Undara berjalan di http://localhost:${port} (${sekarang()})`);
    if (!adminAda) {
      console.log('Belum ada akun admin. Buat dengan: npm run admin:baru -- email@anda.com sandi-panjang-minimal-12');
    }
  });
}
