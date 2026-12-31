/* Rate limit berbasis tabel `percobaan`: jendela tetap per kunci. */
import { HttpError } from '../http.js';
import { sekarang, tambahDetik } from '../db.js';

export function periksaBatas(db, kunci, { batas, jendelaDetik, pesan }) {
  const waktu = sekarang();
  const baris = db.prepare('SELECT jumlah, reset_pada FROM percobaan WHERE kunci = ?').get(kunci);
  if (!baris || baris.reset_pada <= waktu) return;
  if (baris.jumlah >= batas) {
    throw new HttpError(429, pesan || 'Terlalu banyak percobaan. Coba lagi beberapa saat lagi.');
  }
}

export function catatPercobaan(db, kunci, { jendelaDetik }) {
  const waktu = sekarang();
  const baris = db.prepare('SELECT jumlah, reset_pada FROM percobaan WHERE kunci = ?').get(kunci);
  if (!baris || baris.reset_pada <= waktu) {
    db.prepare('INSERT INTO percobaan (kunci, jumlah, reset_pada) VALUES (?, 1, ?) ON CONFLICT(kunci) DO UPDATE SET jumlah = 1, reset_pada = excluded.reset_pada')
      .run(kunci, tambahDetik(waktu, jendelaDetik));
  } else {
    db.prepare('UPDATE percobaan SET jumlah = jumlah + 1 WHERE kunci = ?').run(kunci);
  }
}

export function hapusPercobaan(db, kunci) {
  db.prepare('DELETE FROM percobaan WHERE kunci = ?').run(kunci);
}
