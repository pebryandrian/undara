/* Rute webhook gateway pembayaran. Tanda tangan diverifikasi atas byte mentah permintaan. */
import { HttpError } from '../http.js';
import { prosesWebhook } from '../layanan/pembayaran.js';
import { kirimNotifikasiUndanganAktif } from '../layanan/notifikasi.js';

export function daftarkanRute(router, { db, konteks }) {
  router.tambah('POST', '/app/api/pembayaran/webhook', async (req, res, ctx) => {
    const mentah = ctx.mentah;
    if (!Buffer.isBuffer(mentah) || !mentah.length) throw new HttpError(400, 'Muatan webhook kosong.');
    const hasil = prosesWebhook(db, mentah, req.headers['x-undara-signature'], konteks.rahasiaWebhook);
    if (hasil && hasil.diproses && hasil.status === 'berhasil' && hasil.aktif_sampai) {
      let referensi = '';
      try { referensi = String(JSON.parse(mentah.toString('utf8')).referensi || ''); } catch { referensi = ''; }
      if (referensi) await kirimNotifikasiUndanganAktif(db, konteks, req, referensi);
    }
    return [200, hasil];
  });
}
