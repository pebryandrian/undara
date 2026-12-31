/* Rute autentikasi: daftar, masuk, keluar, sesi saat ini, lupa/reset sandi, ganti sandi. */
import { HttpError, asalPublik } from '../http.js';
import {
  daftar, masuk, buatSesi, hapusSesi, bersihkanSesiKedaluwarsa,
  buatTokenReset, resetSandi, gantiSandi, bersihkanResetKedaluwarsa, UMUR_RESET_DETIK,
  buatTokenVerifikasi, verifikasiEmail, bersihkanVerifikasiKedaluwarsa, UMUR_VERIFIKASI_EMAIL_DETIK,
} from '../layanan/auth.js';
import { kirimEmail } from '../layanan/email.js';
import { periksaBatas, catatPercobaan, hapusPercobaan } from '../layanan/batas.js';
import { alamatIp, hashIp, cookieSesi, cookieHapus, sha256Hex } from '../keamanan.js';
import { email as emailValid } from '../validasi.js';

async function kirimEmailVerifikasi(db, konteks, req, pengguna) {
  bersihkanVerifikasiKedaluwarsa(db);
  const token = buatTokenVerifikasi(db, pengguna.id);
  const asal = asalPublik(req, { aman: konteks.aman, urlPublik: konteks.urlPublik });
  const tautan = `${asal}/verifikasi-email?token=${encodeURIComponent(token)}`;
  const jam = Math.round(UMUR_VERIFIKASI_EMAIL_DETIK / 3600);
  await kirimEmail(konteks, {
    ke: pengguna.email,
    subjek: 'Verifikasi email akun Undara',
    teks: `Halo ${pengguna.nama},\n\nTerima kasih sudah mendaftar di Undara. Konfirmasi alamat email ${pengguna.email} dengan membuka tautan berikut (berlaku ${jam} jam):\n\n${tautan}\n\nBila kamu tidak membuat akun ini, abaikan email ini.\n`,
  });
  return { tautan };
}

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
    const { tautan } = await kirimEmailVerifikasi(db, konteks, req, pengguna);
    return [201, { pengguna, ...(konteks.modeDev ? { pratinjau: { tautan } } : {}) }];
  });

  router.tambah('POST', '/app/api/auth/kirim-verifikasi', async (req, res, ctx) => {
    if (!ctx.pengguna) throw new HttpError(401, 'Silakan masuk terlebih dahulu.');
    if (ctx.pengguna.email_terverifikasi) {
      return [200, { ok: true, sudah: true, pesan: 'Email kamu sudah terverifikasi.' }];
    }
    const kunci = `verifikasi:${ctx.pengguna.id}`;
    periksaBatas(db, kunci, { batas: 5, jendelaDetik: 3600, pesan: 'Terlalu banyak permintaan kirim ulang verifikasi. Coba lagi nanti.' });
    catatPercobaan(db, kunci, { jendelaDetik: 3600 });
    const { tautan } = await kirimEmailVerifikasi(db, konteks, req, ctx.pengguna);
    return [200, {
      ok: true,
      pesan: 'Email verifikasi sudah dikirim. Periksa kotak masuk atau folder spam.',
      ...(konteks.modeDev ? { pratinjau: { tautan } } : {}),
    }];
  });

  router.tambah('POST', '/app/api/auth/verifikasi-email', async (req, res, ctx) => {
    const ip = hashIp(alamatIp(req), konteks.rahasia);
    const kunci = `verifikasi-ip:${ip}`;
    periksaBatas(db, kunci, { batas: 30, jendelaDetik: 900, pesan: 'Terlalu banyak percobaan verifikasi. Coba lagi beberapa saat lagi.' });
    catatPercobaan(db, kunci, { jendelaDetik: 900 });
    const pengguna = verifikasiEmail(db, ctx.body);
    return [200, { ok: true, pengguna, pesan: 'Email berhasil diverifikasi.' }];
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

  /* Lupa kata sandi: selalu menjawab sama untuk email terdaftar maupun tidak (anti-enumerasi).
     Di mode pengembangan jawaban menyertakan tautan reset agar bisa dicoba tanpa SMTP. */
  router.tambah('POST', '/app/api/auth/lupa-sandi', async (req, res, ctx) => {
    const ip = hashIp(alamatIp(req), konteks.rahasia);
    const kunciIp = `lupa-ip:${ip}`;
    periksaBatas(db, kunciIp, { batas: 20, jendelaDetik: 3600, pesan: 'Terlalu banyak permintaan reset kata sandi. Coba lagi nanti.' });
    catatPercobaan(db, kunciIp, { jendelaDetik: 3600 });
    let email;
    try {
      email = emailValid(ctx.body.email);
    } catch (e) {
      if (e instanceof HttpError) throw new HttpError(e.status, e.message, { kolom: 'email' });
      throw e;
    }
    const kunciEmail = `lupa-email:${sha256Hex(email)}`;
    periksaBatas(db, kunciEmail, { batas: 5, jendelaDetik: 3600, pesan: 'Terlalu banyak permintaan reset untuk email ini. Coba lagi nanti.' });
    catatPercobaan(db, kunciEmail, { jendelaDetik: 3600 });
    bersihkanResetKedaluwarsa(db);

    const pesan = 'Jika email terdaftar, tautan reset kata sandi sudah dikirim. Periksa kotak masuk atau folder spam.';
    let pratinjau = null;
    const pengguna = db.prepare('SELECT id, nama, email FROM pengguna WHERE email = ?').get(email);
    if (pengguna) {
      const token = buatTokenReset(db, pengguna.id);
      const asal = asalPublik(req, { aman: konteks.aman, urlPublik: konteks.urlPublik });
      const tautan = `${asal}/reset-sandi?token=${encodeURIComponent(token)}`;
      const menit = Math.round(UMUR_RESET_DETIK / 60);
      await kirimEmail(konteks, {
        ke: pengguna.email,
        subjek: 'Atur ulang kata sandi Undara',
        teks: `Halo ${pengguna.nama},\n\nKami menerima permintaan untuk mengatur ulang kata sandi akun Undara (${pengguna.email}).\nBuka tautan berikut dalam ${menit} menit untuk membuat kata sandi baru:\n\n${tautan}\n\nBila kamu tidak meminta ini, abaikan email ini; kata sandimu tidak berubah.\n`,
      });
      if (konteks.modeDev) pratinjau = { tautan };
    }
    return [200, { ok: true, pesan, ...(pratinjau ? { pratinjau } : {}) }];
  });

  router.tambah('POST', '/app/api/auth/reset-sandi', async (req, res, ctx) => {
    const ip = hashIp(alamatIp(req), konteks.rahasia);
    const kunci = `reset-ip:${ip}`;
    periksaBatas(db, kunci, { batas: 30, jendelaDetik: 900, pesan: 'Terlalu banyak percobaan reset kata sandi. Coba lagi beberapa saat lagi.' });
    catatPercobaan(db, kunci, { jendelaDetik: 900 });
    resetSandi(db, ctx.body);
    return [200, { ok: true, pesan: 'Kata sandi berhasil diganti. Silakan masuk dengan kata sandi baru.' }];
  });

  router.tambah('POST', '/app/api/auth/ganti-sandi', async (req, res, ctx) => {
    if (!ctx.pengguna) throw new HttpError(401, 'Silakan masuk terlebih dahulu.');
    const kunci = `ganti-sandi:${ctx.pengguna.id}`;
    periksaBatas(db, kunci, { batas: 5, jendelaDetik: 900, pesan: 'Terlalu banyak percobaan kata sandi saat ini. Tunggu 15 menit lalu coba lagi.' });
    try {
      gantiSandi(db, ctx.pengguna.id, ctx.body, ctx.tokenSesi);
    } catch (e) {
      if (e instanceof HttpError && e.detail && e.detail.kolom === 'sandi_lama' && /tidak cocok/i.test(e.message)) {
        catatPercobaan(db, kunci, { jendelaDetik: 900 });
      }
      throw e;
    }
    hapusPercobaan(db, kunci);
    return [200, { ok: true, pesan: 'Kata sandi berhasil diganti. Semua sesi di perangkat lain sudah dikeluarkan.' }];
  });
}
