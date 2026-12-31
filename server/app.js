/* Merakit aplikasi HTTP: pengurai sesi, keamanan dasar, rute API, dan berkas statis. */
import fs from 'node:fs';
import path from 'node:path';
import { buatRouter, HttpError, bacaMentah, parseJson, parseCookie, kirimJson, kirimTeks } from './http.js';
import { penggunaDariToken } from './layanan/auth.js';
import { tandaTanganWebhook, cookieHapus } from './keamanan.js';
import { AKAR } from './db.js';
import { daftarkanRute as ruteAuth } from './rute/auth.js';
import { daftarkanRute as rutePublik } from './rute/publik.js';
import { daftarkanRute as rutePelanggan } from './rute/pelanggan.js';
import { daftarkanRute as ruteAdmin } from './rute/admin.js';
import { daftarkanRute as rutePembayaran } from './rute/pembayaran.js';
import { buatPelayanStatis } from './statis.js';

const KEPALA_KEAMANAN = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
};

export function muatTema() {
  const folder = path.join(AKAR, 'tema');
  const hasil = {};
  if (!fs.existsSync(folder)) return hasil;
  for (const nama of fs.readdirSync(folder)) {
    if (!nama.endsWith('.json') || nama.startsWith('_')) continue;
    try {
      const isi = JSON.parse(fs.readFileSync(path.join(folder, nama), 'utf8'));
      const kunci = nama.slice(0, -5);
      const w = (isi && isi.warna) || {};
      const hu = (isi && isi.huruf) || {};
      hasil[kunci] = { nama: String(isi.nama || kunci), warna: { ...w }, huruf: { ...hu } };
    } catch { /* tema rusak dilewati */ }
  }
  return hasil;
}

export function buatAplikasi({
  db,
  rahasia = 'rahasia-pengembangan-undara',
  rahasiaWebhook = 'rahasia-webhook-pengembangan',
  aman = false,
  folderStatis = path.join(AKAR, 'dist'),
  tema = muatTema(),
} = {}) {
  const router = buatRouter();
  const konteks = {
    rahasia,
    rahasiaWebhook,
    aman,
    tema,
    tandaTangan: (isi) => tandaTanganWebhook(isi, rahasiaWebhook),
  };
  ruteAuth(router, { db, konteks });
  rutePublik(router, { db, konteks });
  rutePelanggan(router, { db, konteks });
  ruteAdmin(router, { db, konteks });
  rutePembayaran(router, { db, konteks });
  const statis = buatPelayanStatis(folderStatis);

  async function tangani(req, res) {
    for (const [k, v] of Object.entries(KEPALA_KEAMANAN)) res.setHeader(k, v);
    let url;
    try { url = new URL(req.url, 'http://lokal'); } catch { kirimTeks(res, 400, 'Permintaan tidak valid.'); return; }
    const { pathname } = url;

    // Berkas statis & halaman (bukan API).
    if (!pathname.startsWith('/app/api/') && !pathname.startsWith('/api/')) {
      if (req.method === 'GET' || req.method === 'HEAD') {
        if (await statis(req, res, url)) return;
      }
      kirimTeks(res, 404, 'Halaman tidak ditemukan.');
      return;
    }

    try {
      if (req.method === 'GET' || req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH' || req.method === 'DELETE') {
        // Tolak permintaan pengubah dari asal lain (lapisan tambahan di atas SameSite=Lax).
        if (req.method !== 'GET') {
          const asal = req.headers.origin;
          const host = req.headers.host;
          if (asal && host) {
            let hostAsal = '';
            try { hostAsal = new URL(asal).host; } catch { hostAsal = ''; }
            if (hostAsal !== host) throw new HttpError(403, 'Permintaan ditolak karena berasal dari situs lain.');
          }
        }
        if (pathname.startsWith('/app/api/') && req.method !== 'GET') {
          const tipe = String(req.headers['content-type'] || '').toLowerCase();
          if (!tipe.startsWith('application/json')) throw new HttpError(415, 'Gunakan Content-Type application/json.');
        }
        const cocok = router.cari(req.method, pathname);
        if (!cocok) throw new HttpError(404, 'Alamat API tidak ditemukan.');
        const mentah = req.method === 'GET' ? Buffer.alloc(0) : await bacaMentah(req);
        const body = req.method === 'GET' ? {} : parseJson(mentah);
        const cookie = parseCookie(req.headers.cookie);
        const tokenSesi = cookie.undara_sesi || '';
        const pengguna = penggunaDariToken(db, tokenSesi);
        if (tokenSesi && !pengguna && !res.headersSent) res.setHeader('Set-Cookie', cookieHapus({ aman }));
        const ctx = { params: cocok.params, query: url.searchParams, body, pengguna, tokenSesi: pengguna ? tokenSesi : '', req, res, mentah };
        const hasil = await cocok.handler(req, res, ctx);
        const [status, isi] = Array.isArray(hasil) ? hasil : [200, hasil];
        kirimJson(res, status, isi);
        return;
      }
      kirimTeks(res, 405, 'Metode tidak didukung.');
    } catch (e) {
      if (e instanceof HttpError) {
        kirimJson(res, e.status, { galat: e.message, ...(e.detail || {}) });
        return;
      }
      console.error('[undara] galat tak terduga:', e && e.message);
      if (!res.headersSent) kirimJson(res, 500, { galat: 'Terjadi kesalahan di server. Coba beberapa saat lagi.' });
      else try { res.end(); } catch { /* abaikan */ }
    }
  }

  return { tangani, router, konteks };
}
