/* Layanan autentikasi: hash sandi, sesi cookie, pendaftaran, masuk, keluar. */
import { sekarang, idBaru, tambahDetik } from '../db.js';
import { HttpError } from '../http.js';
import { hashSandi, cekSandi, tokenAcak, sha256Hex } from '../keamanan.js';
import { email as emailValid, sandi as sandiValid, teks } from '../validasi.js';

export const UMUR_SESI_DETIK = 14 * 24 * 3600;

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
  const baris = db.prepare(`SELECT p.id, p.peran, p.nama, p.email, p.telepon, s.kedaluwarsa_pada
    FROM sesi s JOIN pengguna p ON p.id = s.pengguna_id WHERE s.id = ?`).get(sha256Hex(token));
  if (!baris) return null;
  if (Date.parse(baris.kedaluwarsa_pada) <= Date.now()) {
    db.prepare('DELETE FROM sesi WHERE id = ?').run(sha256Hex(token));
    return null;
  }
  return { id: baris.id, peran: baris.peran, nama: baris.nama, email: baris.email, telepon: baris.telepon || '' };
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
  return { id, peran: 'pelanggan', nama, email, telepon: '' };
}

/* Mengembalikan pengguna atau null. Pesan galat sengaja sama untuk email salah maupun sandi salah. */
export function masuk(db, masukan) {
  const email = String(masukan.email == null ? '' : masukan.email).trim().toLowerCase();
  const sandi = String(masukan.sandi == null ? '' : masukan.sandi);
  if (!email || !sandi) throw new HttpError(422, 'Isi email dan kata sandi.');
  const baris = db.prepare('SELECT id, peran, nama, email, telepon, sandi_hash FROM pengguna WHERE email = ?').get(email);
  if (!baris || !cekSandi(sandi, baris.sandi_hash)) {
    throw new HttpError(401, 'Email atau kata sandi tidak cocok. Periksa kembali lalu coba lagi.');
  }
  return { id: baris.id, peran: baris.peran, nama: baris.nama, email: baris.email, telepon: baris.telepon || '' };
}

export function bersihkanSesiKedaluwarsa(db) {
  db.prepare('DELETE FROM sesi WHERE kedaluwarsa_pada <= ?').run(sekarang());
}
