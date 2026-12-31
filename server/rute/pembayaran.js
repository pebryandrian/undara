/* Rute webhook gateway pembayaran. Tanda tangan diverifikasi atas byte mentah permintaan. */
import { HttpError } from '../http.js';
import { prosesWebhook } from '../layanan/pembayaran.js';

export function daftarkanRute(router, { db, konteks }) {
  router.tambah('POST', '/app/api/pembayaran/webhook', async (req, res, ctx) => {
    const mentah = ctx.mentah;
    if (!Buffer.isBuffer(mentah) || !mentah.length) throw new HttpError(400, 'Muatan webhook kosong.');
    const hasil = prosesWebhook(db, mentah, req.headers['x-undara-signature'], konteks.rahasiaWebhook);
    return [200, hasil];
  });
}
