/* Layanan pesanan pelanggan. Semua query pelanggan WAJIB menyaring pengguna_id dari sesi. */
import { sekarang, idBaru, tambahDetik, tambahHari, acakHex, transaksi } from '../db.js';
import { HttpError } from '../http.js';
import { periksaKelengkapan, rapikanBaris } from './undangan.js';

export const UMUR_PESANAN_DETIK = 24 * 3600;
export const STATUS_PESANAN = ['menunggu_bayar', 'dibayar', 'dibatalkan', 'kedaluwarsa', 'dikembalikan'];

export function ambilUndanganMilik(db, penggunaId, undanganId) {
  const row = db.prepare(`SELECT u.*, t.kode AS templat_kode, t.nama AS templat_nama, t.tema AS tema, t.gaya AS templat_gaya
    FROM undangan u JOIN templat t ON t.id = u.templat_id
    WHERE u.id = ? AND u.pengguna_id = ?`).get(String(undanganId || ''), penggunaId);
  if (!row) throw new HttpError(404, 'Undangan tidak ditemukan.');
  return rapikanBaris(row);
}

export function ambilPesananMilik(db, penggunaId, pesananId) {
  const row = db.prepare('SELECT * FROM pesanan WHERE id = ? AND pengguna_id = ?').get(String(pesananId || ''), penggunaId);
  if (!row) throw new HttpError(404, 'Pesanan tidak ditemukan.');
  return row;
}

export function pembayaranPesanan(db, pesananId) {
  return db.prepare(`SELECT id, pesanan_id, penyedia, referensi, jumlah, status, alasan_gagal, dibuat_pada, diubah_pada
    FROM pembayaran WHERE pesanan_id = ? ORDER BY dibuat_pada DESC, id DESC`).all(pesananId);
}

export function pesananLengkap(db, order) {
  const undangan = db.prepare('SELECT id, slug, status, aktif_sampai, judul, templat_id FROM undangan WHERE id = ?').get(order.undangan_id);
  return { ...order, pembayaran: pembayaranPesanan(db, order.id), undangan: undangan || null };
}

export function pesananLengkapDenganPembayaran(db, order) {
  return { ...order, pembayaran: pembayaranPesanan(db, order.id) };
}

/* Tandai pesanan yang lewat batas bayar. Aman dipanggil berulang. */
export function kedaluwarsakanPesanan(db, pakaiSekarang = false) {
  const waktu = sekarang();
  const batas = pakaiSekarang ? new Date().toISOString() : waktu;
  const basi = db.prepare("SELECT id, undangan_id FROM pesanan WHERE status = 'menunggu_bayar' AND kedaluwarsa_pada <= ?").all(batas);
  if (!basi.length) return 0;
  transaksi(db, () => {
    for (const p of basi) {
      db.prepare("UPDATE pesanan SET status = 'kedaluwarsa', diubah_pada = ? WHERE id = ? AND status = 'menunggu_bayar'").run(waktu, p.id);
      db.prepare("UPDATE pembayaran SET status = 'kedaluwarsa', diubah_pada = ? WHERE pesanan_id = ? AND status = 'menunggu'").run(waktu, p.id);
      db.prepare("UPDATE undangan SET status = 'draf', diubah_pada = ? WHERE id = ? AND status = 'menunggu_bayar'").run(waktu, p.undangan_id);
    }
  });
  return basi.length;
}

function nomorBaru(db) {
  const hari = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  for (let i = 0; i < 10; i++) {
    const nomor = `UND-${hari}-${acakHex(3).toUpperCase()}`;
    if (!db.prepare('SELECT 1 FROM pesanan WHERE nomor = ?').get(nomor)) return nomor;
  }
  throw new HttpError(500, 'Gagal membuat nomor pesanan. Coba lagi.');
}

export function hitungFotoTerisi(data) {
  return (data.galeri || []).filter((g) => g && g.src).length;
}

/* Membuat pesanan (atau memakai ulang pesanan yang masih menunggu bayar untuk undangan yang sama).
   Harga & masa aktif paket disalin sebagai snapshot. */
export function buatPesanan(db, penggunaId, undanganId, kodePaket) {
  kedaluwarsakanPesanan(db);
  return transaksi(db, () => {
    const undangan = ambilUndanganMilik(db, penggunaId, undanganId);
    if (undangan.status === 'aktif') throw new HttpError(409, 'Undangan ini sudah aktif. Tidak perlu membuat pesanan baru.');
    if (undangan.status === 'nonaktif') throw new HttpError(409, 'Undangan ini sedang nonaktif. Hubungi admin untuk mengaktifkannya kembali.');
    const kurang = periksaKelengkapan(undangan.data);
    if (kurang.length) {
      throw new HttpError(422, 'Lengkapi dulu data undangan sebelum lanjut ke pembayaran.', { kurang });
    }
    const paket = db.prepare('SELECT * FROM paket WHERE kode = ? AND aktif = 1').get(String(kodePaket || ''));
    if (!paket) throw new HttpError(422, 'Paket yang dipilih tidak tersedia. Pilih paket lain.', { kolom: 'paket' });
    const foto = hitungFotoTerisi(undangan.data);
    if (foto > paket.batas_foto) {
      throw new HttpError(422, `Paket ${paket.nama} memuat hingga ${paket.batas_foto} foto, sedangkan undanganmu punya ${foto} foto. Kurangi foto di editor atau pilih paket lain.`, { kolom: 'paket' });
    }
    const ada = db.prepare("SELECT * FROM pesanan WHERE undangan_id = ? AND pengguna_id = ? AND status = 'menunggu_bayar'").get(undangan.id, penggunaId);
    if (ada) return { pesanan: ada, pakaiUlang: true };

    const waktu = sekarang();
    const id = idBaru('psn_');
    db.prepare(`INSERT INTO pesanan (id, nomor, pengguna_id, undangan_id, paket_kode, paket_nama, harga, masa_aktif_hari, batas_foto, status, kedaluwarsa_pada, dibayar_pada, dibuat_pada, diubah_pada, catatan)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'menunggu_bayar', ?, NULL, ?, ?, NULL)`)
      .run(id, nomorBaru(db), penggunaId, undangan.id, paket.kode, paket.nama, paket.harga, paket.masa_aktif_hari, paket.batas_foto, tambahDetik(waktu, UMUR_PESANAN_DETIK), waktu, waktu);
    db.prepare("UPDATE undangan SET status = 'menunggu_bayar', diubah_pada = ? WHERE id = ? AND pengguna_id = ?").run(waktu, undangan.id, penggunaId);
    return { pesanan: db.prepare('SELECT * FROM pesanan WHERE id = ?').get(id), pakaiUlang: false };
  });
}

export function batalkanPesanan(db, penggunaId, pesananId) {
  kedaluwarsakanPesanan(db);
  return transaksi(db, () => {
    const order = ambilPesananMilik(db, penggunaId, pesananId);
    if (order.status !== 'menunggu_bayar') {
      throw new HttpError(409, 'Hanya pesanan yang menunggu pembayaran yang bisa dibatalkan.');
    }
    const waktu = sekarang();
    db.prepare("UPDATE pesanan SET status = 'dibatalkan', diubah_pada = ? WHERE id = ? AND pengguna_id = ?").run(waktu, order.id, penggunaId);
    db.prepare("UPDATE pembayaran SET status = 'dibatalkan', diubah_pada = ? WHERE pesanan_id = ? AND status = 'menunggu'").run(waktu, order.id);
    db.prepare("UPDATE undangan SET status = 'draf', diubah_pada = ? WHERE id = ? AND pengguna_id = ? AND status = 'menunggu_bayar'").run(waktu, order.undangan_id, penggunaId);
    return db.prepare('SELECT * FROM pesanan WHERE id = ?').get(order.id);
  });
}

/* Hapus undangan milik pelanggan. Hanya undangan yang belum pernah dibayar (tidak aktif dan tanpa
   pesanan dibayar/dikembalikan) yang boleh dihapus agar catatan keuangan tetap utuh. */
export function hapusUndanganMilik(db, penggunaId, undanganId) {
  kedaluwarsakanPesanan(db);
  return transaksi(db, () => {
    const undangan = ambilUndanganMilik(db, penggunaId, undanganId);
    if (undangan.status === 'aktif') {
      throw new HttpError(409, 'Undangan yang sudah aktif tidak bisa dihapus. Hubungi admin bila perlu dinonaktifkan.');
    }
    const lunas = db.prepare(`SELECT COUNT(*) AS n FROM pesanan p
      WHERE p.undangan_id = ? AND (p.status IN ('dibayar', 'dikembalikan')
        OR EXISTS (SELECT 1 FROM pembayaran b WHERE b.pesanan_id = p.id AND b.status = 'berhasil'))`).get(undangan.id).n;
    if (lunas > 0) {
      throw new HttpError(409, 'Undangan ini punya pesanan yang sudah dibayar sehingga tidak bisa dihapus. Hubungi admin bila perlu pengembalian dana.');
    }
    db.prepare('DELETE FROM pembayaran WHERE pesanan_id IN (SELECT id FROM pesanan WHERE undangan_id = ?)').run(undangan.id);
    db.prepare('DELETE FROM pesanan WHERE undangan_id = ?').run(undangan.id);
    db.prepare('DELETE FROM undangan WHERE id = ? AND pengguna_id = ?').run(undangan.id, penggunaId);
    return { id: undangan.id, slug: undangan.slug };
  });
}

export function daftarPesananMilik(db, penggunaId) {
  kedaluwarsakanPesanan(db);
  return db.prepare('SELECT * FROM pesanan WHERE pengguna_id = ? ORDER BY dibuat_pada DESC, id DESC').all(penggunaId);
}

/* Dipakai webhook saat pembayaran berhasil. Wajib dipanggil di dalam transaksi oleh pemanggil. */
export function tandaiPesananLunas(db, order, waktuBayar, hariAktif) {
  const waktu = sekarang();
  const aktifSampai = tambahHari(waktuBayar, hariAktif);
  db.prepare("UPDATE pesanan SET status = 'dibayar', dibayar_pada = ?, diubah_pada = ? WHERE id = ?").run(waktuBayar, waktu, order.id);
  db.prepare("UPDATE undangan SET status = 'aktif', aktif_sampai = ?, diubah_pada = ? WHERE id = ?").run(aktifSampai, waktu, order.undangan_id);
  return aktifSampai;
}
