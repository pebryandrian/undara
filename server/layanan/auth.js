/* Layanan autentikasi: hash sandi, sesi cookie, pendaftaran, masuk, keluar, reset & ganti sandi. */
import { sekarang, idBaru, tambahDetik, transaksi } from '../db.js';
import { HttpError } from '../http.js';
import { hashSandi, cekSandi, tokenAcak, sha256Hex } from '../keamanan.js';
import { email as emailValid, sandi as sandiValid, teks } from '../validasi.js';

export const UMUR_SESI_DETIK = 14 * 24 * 3600;
export const UMUR_RESET_DETIK = 3600;
export const UMUR_VERIFIKASI_EMAIL_DETIK = 24 * 3600;

function bentukPengguna(baris) {
  if (!baris) return null;
  return {
    id: baris.id,
    peran: baris.peran,
    nama: baris.nama,
    email: baris.email,
    telepon: baris.telepon || '',
    email_terverifikasi: !!baris.email_terverifikasi_pada,
    email_terverifikasi_pada: baris.email_terverifikasi_pada || null,
  };
}

export function buatSesi(db, penggunaId) {
  const token = tokenAcak(32);
  const waktu = sekarang();
  db.prepare('INSERT INTO sesi (id, pengguna_id, kedaluwarsa_pada, dibuat_pada) VALUES (?, ?, ?, ?)')
    .run(sha256Hex(token), penggunaId, tambahDetik(waktu, UMUR_SESI_DETIK), waktu);
  return token;
}

export function hapusSesi(db, token) {
  if (!token) return;
  db.prepare('DELETE FROM sesi WHERE id = ?').run(sha256Hex(token));
}

export function penggunaDariToken(db, token) {
  if (!token || typeof token !== 'string' || token.length > 200) return null;
  const baris = db.prepare(`SELECT p.id, p.peran, p.nama, p.email, p.telepon, p.email_terverifikasi_pada, s.kedaluwarsa_pada
    FROM sesi s JOIN pengguna p ON p.id = s.pengguna_id WHERE s.id = ?`).get(sha256Hex(token));
  if (!baris) return null;
  if (Date.parse(baris.kedaluwarsa_pada) <= Date.now()) {
    db.prepare('DELETE FROM sesi WHERE id = ?').run(sha256Hex(token));
    return null;
  }
  return bentukPengguna(baris);
}

export function daftar(db, masukan) {
  const nama = teks(masukan.nama, 'Nama lengkap', { min: 2, maks: 80 });
  const email = emailValid(masukan.email);
  const sandi = sandiValid(masukan.sandi);
  if (masukan.setuju !== true) throw new HttpError(422, 'Centang persetujuan agar kami bisa menyimpan data akunmu.');
  const ada = db.prepare('SELECT 1 FROM pengguna WHERE email = ?').get(email);
  if (ada) throw new HttpError(409, 'Email ini sudah terdaftar. Silakan masuk, atau gunakan email lain.', { kolom: 'email' });
  const id = idBaru('usr_');
  try {
    db.prepare(`INSERT INTO pengguna (id, peran, nama, email, telepon, sandi_hash, dibuat_pada)
      VALUES (?, 'pelanggan', ?, ?, NULL, ?, ?)`).run(id, nama, email, hashSandi(sandi), sekarang());
  } catch (e) {
    if (String(e.message).includes('UNIQUE')) throw new HttpError(409, 'Email ini sudah terdaftar. Silakan masuk, atau gunakan email lain.', { kolom: 'email' });
    throw e;
  }
  return { id, peran: 'pelanggan', nama, email, telepon: '', email_terverifikasi: false, email_terverifikasi_pada: null };
}

/* Mengembalikan pengguna atau null. Pesan galat sengaja sama untuk email salah maupun sandi salah. */
export function masuk(db, masukan) {
  const email = String(masukan.email == null ? '' : masukan.email).trim().toLowerCase();
  const sandi = String(masukan.sandi == null ? '' : masukan.sandi);
  if (!email || !sandi) throw new HttpError(422, 'Isi email dan kata sandi.');
  const baris = db.prepare('SELECT id, peran, nama, email, telepon, email_terverifikasi_pada, sandi_hash FROM pengguna WHERE email = ?').get(email);
  if (!baris || !cekSandi(sandi, baris.sandi_hash)) {
    throw new HttpError(401, 'Email atau kata sandi tidak cocok. Periksa kembali lalu coba lagi.');
  }
  return bentukPengguna(baris);
}

export function bersihkanSesiKedaluwarsa(db) {
  db.prepare('DELETE FROM sesi WHERE kedaluwarsa_pada <= ?').run(sekarang());
}

export function bersihkanResetKedaluwarsa(db) {
  db.prepare('DELETE FROM reset_sandi WHERE kedaluwarsa_pada <= ? OR dipakai_pada IS NOT NULL').run(sekarang());
}

export function bersihkanVerifikasiKedaluwarsa(db) {
  db.prepare('DELETE FROM verifikasi_email WHERE kedaluwarsa_pada <= ? OR dipakai_pada IS NOT NULL').run(sekarang());
}

/* Membuat token verifikasi email baru; token lama milik pengguna yang sama otomatis tidak berlaku. */
export function buatTokenVerifikasi(db, penggunaId) {
  const token = tokenAcak(32);
  const waktu = sekarang();
  db.prepare('DELETE FROM verifikasi_email WHERE pengguna_id = ?').run(penggunaId);
  db.prepare('INSERT INTO verifikasi_email (id, pengguna_id, kedaluwarsa_pada, dipakai_pada, dibuat_pada) VALUES (?, ?, ?, NULL, ?)')
    .run(sha256Hex(token), penggunaId, tambahDetik(waktu, UMUR_VERIFIKASI_EMAIL_DETIK), waktu);
  return token;
}

/* Menukar token verifikasi yang sah dengan status email terverifikasi (sekali pakai). */
export function verifikasiEmail(db, masukan) {
  const token = String(masukan && masukan.token != null ? masukan.token : '').trim();
  const pesanToken = 'Tautan verifikasi email tidak valid atau sudah kedaluwarsa. Minta tautan baru dari dashboard.';
  if (!token || token.length > 200) throw new HttpError(422, pesanToken, { kolom: 'token' });
  return transaksi(db, () => {
    const waktu = sekarang();
    const baris = db.prepare('SELECT id, pengguna_id, kedaluwarsa_pada, dipakai_pada FROM verifikasi_email WHERE id = ?').get(sha256Hex(token));
    if (!baris || baris.dipakai_pada || baris.kedaluwarsa_pada <= waktu) {
      throw new HttpError(422, pesanToken, { kolom: 'token' });
    }
    db.prepare('UPDATE pengguna SET email_terverifikasi_pada = COALESCE(email_terverifikasi_pada, ?) WHERE id = ?').run(waktu, baris.pengguna_id);
    db.prepare('UPDATE verifikasi_email SET dipakai_pada = ? WHERE pengguna_id = ? AND dipakai_pada IS NULL').run(waktu, baris.pengguna_id);
    return bentukPengguna(db.prepare('SELECT id, peran, nama, email, telepon, email_terverifikasi_pada FROM pengguna WHERE id = ?').get(baris.pengguna_id));
  });
}

/* Membuat token reset baru; token lama milik pengguna yang sama otomatis tidak berlaku. */
export function buatTokenReset(db, penggunaId) {
  const token = tokenAcak(32);
  const waktu = sekarang();
  db.prepare('DELETE FROM reset_sandi WHERE pengguna_id = ?').run(penggunaId);
  db.prepare('INSERT INTO reset_sandi (id, pengguna_id, kedaluwarsa_pada, dipakai_pada, dibuat_pada) VALUES (?, ?, ?, NULL, ?)')
    .run(sha256Hex(token), penggunaId, tambahDetik(waktu, UMUR_RESET_DETIK), waktu);
  return token;
}

/* Menukar token reset yang sah dengan kata sandi baru; semua sesi lama dikeluarkan. */
export function resetSandi(db, masukan) {
  const token = String(masukan.token == null ? '' : masukan.token).trim();
  let sandi;
  try {
    sandi = sandiValid(masukan.sandi);
  } catch (e) {
    if (e instanceof HttpError) throw new HttpError(e.status, e.message, { kolom: 'sandi' });
    throw e;
  }
  const pesanToken = 'Tautan reset kata sandi tidak valid atau sudah kedaluwarsa. Minta tautan baru.';
  if (!token || token.length > 200) throw new HttpError(422, pesanToken, { kolom: 'token' });
  return transaksi(db, () => {
    const waktu = sekarang();
    const baris = db.prepare('SELECT id, pengguna_id, kedaluwarsa_pada, dipakai_pada FROM reset_sandi WHERE id = ?').get(sha256Hex(token));
    if (!baris || baris.dipakai_pada || baris.kedaluwarsa_pada <= waktu) {
      throw new HttpError(422, pesanToken, { kolom: 'token' });
    }
    db.prepare('UPDATE pengguna SET sandi_hash = ? WHERE id = ?').run(hashSandi(sandi), baris.pengguna_id);
    db.prepare('UPDATE reset_sandi SET dipakai_pada = ? WHERE pengguna_id = ? AND dipakai_pada IS NULL').run(waktu, baris.pengguna_id);
    // Semua sesi lama dikeluarkan agar perangkat yang mungkin dikuasai orang lain tidak tetap masuk.
    db.prepare('DELETE FROM sesi WHERE pengguna_id = ?').run(baris.pengguna_id);
    return { pengguna_id: baris.pengguna_id };
  });
}

/* Ganti kata sandi saat sudah masuk. Sesi saat ini dipertahankan; sesi perangkat lain dikeluarkan. */
export function gantiSandi(db, penggunaId, masukan, tokenSesi = '') {
  const lama = String(masukan.sandi_lama == null ? '' : masukan.sandi_lama);
  if (!lama) throw new HttpError(422, 'Kata sandi saat ini wajib diisi.', { kolom: 'sandi_lama' });
  let baru;
  try {
    baru = sandiValid(masukan.sandi_baru);
  } catch (e) {
    if (e instanceof HttpError) throw new HttpError(e.status, e.message, { kolom: 'sandi_baru' });
    throw e;
  }
  const baris = db.prepare('SELECT sandi_hash FROM pengguna WHERE id = ?').get(penggunaId);
  if (!baris || !cekSandi(lama, baris.sandi_hash)) {
    throw new HttpError(422, 'Kata sandi saat ini tidak cocok.', { kolom: 'sandi_lama' });
  }
  if (baru === lama) {
    throw new HttpError(422, 'Kata sandi baru harus berbeda dari kata sandi saat ini.', { kolom: 'sandi_baru' });
  }
  transaksi(db, () => {
    const waktu = sekarang();
    db.prepare('UPDATE pengguna SET sandi_hash = ? WHERE id = ?').run(hashSandi(baru), penggunaId);
    db.prepare('UPDATE reset_sandi SET dipakai_pada = ? WHERE pengguna_id = ? AND dipakai_pada IS NULL').run(waktu, penggunaId);
    db.prepare('DELETE FROM sesi WHERE pengguna_id = ? AND id <> ?').run(penggunaId, tokenSesi ? sha256Hex(tokenSesi) : '');
  });
  return { ok: true };
}
