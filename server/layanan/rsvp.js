/* Layanan RSVP: simpan konfirmasi kehadiran tamu tanpa akun, moderasi ucapan, dan daftar ucapan publik. */
import { sekarang, idBaru } from '../db.js';
import { HttpError } from '../http.js';
import { teks, salahSatu, bulat } from '../validasi.js';

export function kirimRsvp(db, undanganId, masukan, ipHash) {
  const nama = teks(masukan.nama, 'Nama', { min: 1, maks: 80 });
  const kehadiran = salahSatu(masukan.kehadiran, 'Kehadiran', ['hadir', 'tidak_hadir']);
  let jumlahTamu = 0;
  if (kehadiran === 'hadir') {
    jumlahTamu = bulat(masukan.jumlah_tamu, 'Jumlah tamu', { min: 1, maks: 10 });
  } else if (masukan.jumlah_tamu != null && masukan.jumlah_tamu !== '' && Number(masukan.jumlah_tamu) !== 0) {
    throw new HttpError(422, 'Jumlah tamu hanya diisi bila kamu hadir.', { kolom: 'jumlah_tamu' });
  }
  const ucapan = masukan.ucapan == null ? '' : String(masukan.ucapan).replace(/\s+/g, ' ').trim();
  if (ucapan.length > 500) throw new HttpError(422, 'Ucapan maksimal 500 karakter.', { kolom: 'ucapan' });

  const id = idBaru('rsv_');
  const waktu = sekarang();
  db.prepare(`INSERT INTO rsvp (id, undangan_id, nama, kehadiran, jumlah_tamu, ucapan, alamat_ip_hash, dibuat_pada)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(id, undanganId, nama, kehadiran, jumlahTamu, ucapan || null, ipHash, waktu);
  return { id, nama, kehadiran, jumlah_tamu: jumlahTamu, ucapan: ucapan || '', dibuat_pada: waktu };
}

export function ringkasRsvp(db, undanganId) {
  const b = db.prepare(`SELECT COUNT(*) AS total,
      COALESCE(SUM(CASE WHEN kehadiran = 'hadir' THEN 1 ELSE 0 END), 0) AS hadir,
      COALESCE(SUM(CASE WHEN kehadiran = 'tidak_hadir' THEN 1 ELSE 0 END), 0) AS tidak_hadir,
      COALESCE(SUM(CASE WHEN disembunyikan = 1 THEN 1 ELSE 0 END), 0) AS disembunyikan,
      COALESCE(SUM(jumlah_tamu), 0) AS total_tamu
    FROM rsvp WHERE undangan_id = ?`).get(undanganId);
  return { total: b.total, hadir: b.hadir, tidak_hadir: b.tidak_hadir, total_tamu: b.total_tamu, disembunyikan: b.disembunyikan };
}

/* Daftar RSVP lengkap untuk pemilik/admin (termasuk yang disembunyikan, ditandai). */
export function daftarRsvp(db, undanganId, batas = 300) {
  return db.prepare(`SELECT id, nama, kehadiran, jumlah_tamu, ucapan, disembunyikan, dibuat_pada
    FROM rsvp WHERE undangan_id = ? ORDER BY dibuat_pada DESC, id DESC LIMIT ?`).all(undanganId, batas)
    .map((r) => ({ ...r, disembunyikan: !!r.disembunyikan }));
}

/* Semua RSVP untuk ekspor CSV (urutan kronologis, tanpa batas baris). */
export function semuaRsvp(db, undanganId) {
  return db.prepare(`SELECT id, nama, kehadiran, jumlah_tamu, ucapan, disembunyikan, dibuat_pada
    FROM rsvp WHERE undangan_id = ? ORDER BY dibuat_pada ASC, id ASC`).all(undanganId);
}

/* Daftar ucapan untuk halaman tamu: hanya yang tidak disembunyikan, terbaru dulu, berhalaman. */
export function daftarUcapanPublik(db, undanganId, { halaman = 1, batas = 5 } = {}) {
  let batasAman = Number.parseInt(batas, 10);
  if (!Number.isFinite(batasAman) || batasAman < 1) batasAman = 5;
  batasAman = Math.min(batasAman, 50);
  let halamanDiminta = Number.parseInt(halaman, 10);
  if (!Number.isFinite(halamanDiminta) || halamanDiminta < 1) halamanDiminta = 1;
  const total = db.prepare('SELECT COUNT(*) AS n FROM rsvp WHERE undangan_id = ? AND disembunyikan = 0').get(undanganId).n;
  const halaman_total = Math.max(1, Math.ceil(total / batasAman));
  const halamanAman = Math.min(halamanDiminta, halaman_total);
  const ucapan = db.prepare(`SELECT id, nama, kehadiran, jumlah_tamu, ucapan, dibuat_pada
    FROM rsvp WHERE undangan_id = ? AND disembunyikan = 0
    ORDER BY dibuat_pada DESC, id DESC LIMIT ? OFFSET ?`).all(undanganId, batasAman, (halamanAman - 1) * batasAman);
  return { ucapan, total, halaman: halamanAman, batas: batasAman, halaman_total };
}

export function ambilRsvp(db, undanganId, rsvpId) {
  return db.prepare(`SELECT id, undangan_id, nama, kehadiran, jumlah_tamu, ucapan, disembunyikan, dibuat_pada
    FROM rsvp WHERE id = ? AND undangan_id = ?`).get(String(rsvpId || ''), String(undanganId || ''));
}

export function aturSembunyiRsvp(db, undanganId, rsvpId, sembunyikan) {
  if (typeof sembunyikan !== 'boolean') {
    throw new HttpError(422, 'Nilai sembunyikan harus true atau false.', { kolom: 'sembunyikan' });
  }
  const ada = ambilRsvp(db, undanganId, rsvpId);
  if (!ada) throw new HttpError(404, 'RSVP tidak ditemukan.');
  db.prepare('UPDATE rsvp SET disembunyikan = ? WHERE id = ? AND undangan_id = ?')
    .run(sembunyikan ? 1 : 0, ada.id, undanganId);
  const baru = ambilRsvp(db, undanganId, rsvpId);
  return { ...baru, disembunyikan: !!baru.disembunyikan };
}

export function hapusRsvp(db, undanganId, rsvpId) {
  const ada = ambilRsvp(db, undanganId, rsvpId);
  if (!ada) throw new HttpError(404, 'RSVP tidak ditemukan.');
  db.prepare('DELETE FROM rsvp WHERE id = ? AND undangan_id = ?').run(ada.id, undanganId);
  return { id: ada.id };
}
