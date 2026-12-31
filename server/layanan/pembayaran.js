/* Layanan pembayaran sandbox: membuat transaksi tiruan dan memproses webhook bertanda tangan.
   Kontraknya dibuat mirip gateway nyata agar bisa diganti tanpa mengubah pesanan/undangan. */
import { sekarang, idBaru, acakHex, transaksi } from '../db.js';
import { HttpError } from '../http.js';
import { verifikasiTandaTangan } from '../keamanan.js';
import { tandaiPesananLunas } from './pesanan.js';

export const PENYEDIA = 'sandbox';
export const TIPE_WEBHOOK = ['pembayaran.berhasil', 'pembayaran.gagal', 'pembayaran.kedaluwarsa', 'refund.berhasil'];

export function pembayaranUntukPesanan(db, pesananId) {
  return db.prepare(`SELECT id, pesanan_id, penyedia, referensi, jumlah, status, alasan_gagal, dibuat_pada, diubah_pada
    FROM pembayaran WHERE pesanan_id = ? ORDER BY dibuat_pada DESC, id DESC`).all(pesananId);
}

export function buatPembayaranSandbox(db, order) {
  if (order.status !== 'menunggu_bayar') throw new HttpError(409, 'Pesanan ini tidak sedang menunggu pembayaran.');
  const ada = db.prepare("SELECT * FROM pembayaran WHERE pesanan_id = ? AND status = 'menunggu' ORDER BY dibuat_pada DESC LIMIT 1").get(order.id);
  if (ada) return ada;
  const waktu = sekarang();
  const id = idBaru('pay_');
  const referensi = 'sbx_' + acakHex(10);
  db.prepare(`INSERT INTO pembayaran (id, pesanan_id, penyedia, referensi, jumlah, status, alasan_gagal, dibuat_pada, diubah_pada)
    VALUES (?, ?, ?, ?, ?, 'menunggu', NULL, ?, ?)`).run(id, order.id, PENYEDIA, referensi, order.harga, waktu, waktu);
  return db.prepare('SELECT * FROM pembayaran WHERE id = ?').get(id);
}

export function ambilPembayaran(db, referensi, { penggunaId } = {}) {
  const row = db.prepare('SELECT * FROM pembayaran WHERE referensi = ?').get(String(referensi || ''));
  if (!row) throw new HttpError(404, 'Transaksi pembayaran tidak ditemukan.');
  if (penggunaId) {
    const milik = db.prepare('SELECT 1 FROM pesanan WHERE id = ? AND pengguna_id = ?').get(row.pesanan_id, penggunaId);
    if (!milik) throw new HttpError(404, 'Transaksi pembayaran tidak ditemukan.');
  }
  return row;
}

/* Membuat muatan event webhook bertanda tangan untuk gateway sandbox (dipakai halaman bayar & tes). */
export function payloadWebhook(referensi, tipe, { jumlah, alasan } = {}) {
  return JSON.stringify({
    referensi,
    tipe,
    ...(jumlah == null ? {} : { jumlah }),
    ...(alasan ? { alasan } : {}),
  });
}

/* Inti pemrosesan webhook. Idempoten: event dengan isi sama yang dikirim ulang tidak diproses dua kali. */
export function prosesWebhook(db, mentah, headerTandaTangan, rahasia) {
  if (!verifikasiTandaTangan(mentah, headerTandaTangan, rahasia)) {
    throw new HttpError(401, 'Tanda tangan webhook tidak valid.');
  }
  let isi;
  try { isi = JSON.parse(Buffer.from(mentah).toString('utf8')); } catch { throw new HttpError(400, 'Muatan webhook tidak valid.'); }
  if (!isi || typeof isi !== 'object' || Array.isArray(isi)) throw new HttpError(400, 'Muatan webhook tidak valid.');
  const referensi = String(isi.referensi || '');
  const tipe = String(isi.tipe || '');
  if (!referensi || !TIPE_WEBHOOK.includes(tipe)) throw new HttpError(422, 'Jenis atau referensi event tidak dikenal.');
  // `muatan` sengaja tanpa id event agar pengiriman ulang event yang sama terdeteksi duplikat.
  const muatan = JSON.stringify({ referensi, tipe, jumlah: isi.jumlah == null ? null : isi.jumlah, alasan: isi.alasan || null });

  return transaksi(db, () => {
    const bayar = db.prepare('SELECT * FROM pembayaran WHERE referensi = ?').get(referensi);
    if (!bayar) throw new HttpError(404, 'Transaksi pembayaran tidak ditemukan.');
    const sudah = db.prepare('SELECT 1 FROM webhook_masuk WHERE penyedia = ? AND referensi = ? AND tipe = ? AND muatan = ?')
      .get(PENYEDIA, referensi, tipe, muatan);
    if (sudah) {
      const kini = db.prepare('SELECT status FROM pembayaran WHERE id = ?').get(bayar.id);
      return { diproses: false, duplikat: true, status: kini.status };
    }

    const waktu = sekarang();
    db.prepare('INSERT INTO webhook_masuk (id, penyedia, referensi, tipe, muatan, diterima_pada) VALUES (?, ?, ?, ?, ?, ?)')
      .run(idBaru('whk_'), PENYEDIA, referensi, tipe, muatan, waktu);
    const order = db.prepare('SELECT * FROM pesanan WHERE id = ?').get(bayar.pesanan_id);
    if (!order) throw new HttpError(404, 'Pesanan untuk pembayaran ini tidak ditemukan.');

    if (tipe === 'pembayaran.berhasil') {
      if (bayar.status === 'berhasil') return { diproses: false, duplikat: true, status: 'berhasil' };
      if (bayar.status !== 'menunggu') {
        return { diproses: false, status: bayar.status, alasan: 'Pembayaran tidak lagi menunggu.' };
      }
      const jumlahCocok = Number.isSafeInteger(isi.jumlah) && isi.jumlah === order.harga;
      if (!jumlahCocok) {
        const alasan = 'Nominal pembayaran tidak sesuai dengan tagihan.';
        db.prepare("UPDATE pembayaran SET status = 'gagal', alasan_gagal = ?, diubah_pada = ? WHERE id = ?").run(alasan, waktu, bayar.id);
        return { diproses: true, status: 'gagal', alasan };
      }
      if (order.status === 'menunggu_bayar') {
        // Dicek tepat sebelum melunasi agar pesanan yang lewat batas tidak mengaktifkan undangan.
        if (order.kedaluwarsa_pada <= waktu) {
          db.prepare("UPDATE pembayaran SET status = 'berhasil', diubah_pada = ? WHERE id = ?").run(waktu, bayar.id);
          db.prepare("UPDATE pesanan SET status = 'kedaluwarsa', catatan = ?, diubah_pada = ? WHERE id = ?")
            .run('Pembayaran masuk setelah batas waktu. Perlu ditindaklanjuti admin (refund).', waktu, order.id);
          db.prepare("UPDATE undangan SET status = 'draf', diubah_pada = ? WHERE id = ? AND status = 'menunggu_bayar'").run(waktu, order.undangan_id);
          return { diproses: true, status: 'berhasil', perlu_tindakan: 'pesanan_kedaluwarsa' };
        }
        db.prepare("UPDATE pembayaran SET status = 'berhasil', alasan_gagal = NULL, diubah_pada = ? WHERE id = ?").run(waktu, bayar.id);
        const aktifSampai = tandaiPesananLunas(db, order, waktu, order.masa_aktif_hari);
        return { diproses: true, status: 'berhasil', aktif_sampai: aktifSampai };
      }
      // Pesanan sudah dibayar oleh transaksi lain, atau sudah dibatalkan/kedaluwarsa/dikembalikan.
      db.prepare("UPDATE pembayaran SET status = 'dikembalikan', alasan_gagal = ?, diubah_pada = ? WHERE id = ?")
        .run('Pesanan tidak berstatus menunggu pembayaran; dana perlu dikembalikan.', waktu, bayar.id);
      return { diproses: true, status: 'dikembalikan', alasan: 'Pesanan tidak menunggu pembayaran.' };
    }

    if (tipe === 'pembayaran.gagal') {
      if (bayar.status !== 'menunggu') return { diproses: false, status: bayar.status };
      db.prepare("UPDATE pembayaran SET status = 'gagal', alasan_gagal = ?, diubah_pada = ? WHERE id = ?")
        .run(String(isi.alasan || 'Pembayaran gagal di penyedia.').slice(0, 200), waktu, bayar.id);
      return { diproses: true, status: 'gagal' };
    }

    if (tipe === 'pembayaran.kedaluwarsa') {
      if (bayar.status !== 'menunggu') return { diproses: false, status: bayar.status };
      db.prepare("UPDATE pembayaran SET status = 'kedaluwarsa', diubah_pada = ? WHERE id = ?").run(waktu, bayar.id);
      return { diproses: true, status: 'kedaluwarsa' };
    }

    if (tipe === 'refund.berhasil') {
      if (bayar.status !== 'berhasil') return { diproses: false, status: bayar.status };
      db.prepare("UPDATE pembayaran SET status = 'dikembalikan', diubah_pada = ? WHERE id = ?").run(waktu, bayar.id);
      if (order.status === 'dibayar') {
        db.prepare("UPDATE pesanan SET status = 'dikembalikan', catatan = ?, diubah_pada = ? WHERE id = ?")
          .run('Dana dikembalikan: ' + String(isi.alasan || 'tanpa alasan').slice(0, 160), waktu, order.id);
        db.prepare("UPDATE undangan SET status = 'nonaktif', diubah_pada = ? WHERE id = ?").run(waktu, order.undangan_id);
      }
      return { diproses: true, status: 'dikembalikan' };
    }
    throw new HttpError(422, 'Jenis event tidak dikenal.');
  });
}

/* Refund oleh admin via gateway sandbox: transaksi dianggap selesai seketika. */
export function refundOlehAdmin(db, pesananId, alasan) {
  return transaksi(db, () => {
    const order = db.prepare('SELECT * FROM pesanan WHERE id = ?').get(String(pesananId || ''));
    if (!order) throw new HttpError(404, 'Pesanan tidak ditemukan.');
    const berhasil = db.prepare("SELECT * FROM pembayaran WHERE pesanan_id = ? AND status = 'berhasil'").get(order.id);
    if (!berhasil) {
      throw new HttpError(409, 'Hanya pesanan dengan pembayaran berhasil yang bisa dikembalikan dananya.');
    }
    const waktu = sekarang();
    db.prepare("UPDATE pembayaran SET status = 'dikembalikan', diubah_pada = ? WHERE id = ?").run(waktu, berhasil.id);
    if (order.status === 'kedaluwarsa') {
      // Pembayaran yang telat masuk setelah pesanan kedaluwarsa.
      db.prepare("UPDATE pesanan SET status = 'dikembalikan', catatan = ?, diubah_pada = ? WHERE id = ?")
        .run('Dana dikembalikan: ' + String(alasan).slice(0, 160), waktu, order.id);
    } else {
      if (order.status !== 'dibayar') throw new HttpError(409, 'Status pesanan ini tidak bisa dikembalikan dananya.');
      db.prepare("UPDATE pesanan SET status = 'dikembalikan', catatan = ?, diubah_pada = ? WHERE id = ?")
        .run('Dana dikembalikan: ' + String(alasan).slice(0, 160), waktu, order.id);
      db.prepare("UPDATE undangan SET status = 'nonaktif', diubah_pada = ? WHERE id = ?").run(waktu, order.undangan_id);
    }
    return db.prepare('SELECT * FROM pesanan WHERE id = ?').get(order.id);
  });
}
