/* Rute autentikasi: daftar, masuk, keluar, sesi saat ini. */
import { HttpError, parseJson, bacaMentah } from '../http.js';
import { daftar, masuk, buatSesi, hapusSesi, bersihkanSesiKedaluwarsa } from '../layanan/auth.js';
import { periksaBatas, catatPercobaan, hapusPercobaan } from '../layanan/batas.js';
import { alamatIp, hashIp, cookieSesi, cookieHapus } from '../keamanan.js';

export function daftarkanRute(router, { db, konteks }) {
  const aman = konteks.aman;

  router.tambah('GET', '/app/api/auth/saya', async (req, res, ctx) => {
    return [200, { pengguna: ctx.pengguna }];
  });

  router.tambah('POST', '/app/api/auth/daftar', async (req, res, ctx) => {
    const ip = hashIp(alamatIp(req), konteks.rahasia);
    periksaBatas(db, `daftar:${ip}`, { batas: 20, jendelaDetik: 3600, pesan: 'Terlalu banyak pendaftaran dari jaringan ini. Coba lagi nanti.' });
    catatPercobaan(db, `daftar:${ip}`, { jendelaDetik: 3600 });
    const pengguna = daftar(db, ctx.body);
    const token = buatSesi(db, pengguna.id);
    res.setHeader('Set-Cookie', cookieSesi(token, { aman }));
    return [201, { pengguna }];
  });

  router.tambah('POST', '/app/api/auth/masuk', async (req, res, ctx) => {
    const ip = hashIp(alamatIp(req), konteks.rahasia);
    const email = String(ctx.body.email || '').trim().toLowerCase().slice(0, 254);
    const kunci = `masuk:${ip}:${email}`;
    const kunciIp = `masuk-ip:${ip}`;
    const pesan = 'Terlalu banyak percobaan masuk. Tunggu 15 menit lalu coba lagi.';
    periksaBatas(db, kunci, { batas: 8, jendelaDetik: 900, pesan });
    periksaBatas(db, kunciIp, { batas: 30, jendelaDetik: 900, pesan });
    let pengguna;
    try {
      pengguna = masuk(db, ctx.body);
    } catch (e) {
      if (e instanceof HttpError && e.status === 401) {
        catatPercobaan(db, kunci, { jendelaDetik: 900 });
        catatPercobaan(db, kunciIp, { jendelaDetik: 900 });
      }
      throw e;
    }
    hapusPercobaan(db, kunci);
    bersihkanSesiKedaluwarsa(db);
    const token = buatSesi(db, pengguna.id);
    res.setHeader('Set-Cookie', cookieSesi(token, { aman }));
    return [200, { pengguna }];
  });

  router.tambah('POST', '/app/api/auth/keluar', async (req, res, ctx) => {
    if (ctx.tokenSesi) hapusSesi(db, ctx.tokenSesi);
    res.setHeader('Set-Cookie', cookieHapus({ aman }));
    return [200, { ok: true }];
  });
}
