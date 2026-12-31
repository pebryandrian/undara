/* Pengiriman email transaksional.
   - Bila UNDARA_EMAIL_API_KEY (dan URL API) diisi: kirim lewat API HTTP kompatibel Resend
     (POST JSON { from, to, subject, text } + Authorization: Bearer <kunci>) memakai fetch bawaan.
   - Bila tidak diisi: email disimpan sebagai berkas .txt di folder outbox (bawaan data/outbox)
     untuk pengembangan/pengujian lokal. Jangan andalkan outbox di produksi. */
import fs from 'node:fs';
import path from 'node:path';
import { acakHex, sekarang } from '../db.js';

export const EMAIL_API_BAWAAN = 'https://api.resend.com/emails';
export const EMAIL_DARI_BAWAAN = 'Undara <no-reply@undara.id>';

export function tulisOutbox(konteks, { ke, subjek, teks }) {
  const folder = konteks.folderOutbox;
  try {
    fs.mkdirSync(folder, { recursive: true });
    const nama = `${Date.now()}-${acakHex(6)}.txt`;
    const berkas = path.join(folder, nama);
    const isi = `Kepada: ${ke}\nSubjek: ${subjek}\nDibuat: ${sekarang()}\n\n${teks}\n`;
    fs.writeFileSync(berkas, isi, { mode: 0o600 });
    return { nama, berkas };
  } catch (e) {
    // Jangan pernah mencatat isi email (bisa berisi tautan reset) ke log galat.
    console.error('[undara] email keluar gagal disimpan:', e && e.message);
    return null;
  }
}

/* Tidak pernah melempar galat ke pemanggil: kegagalan pengiriman dicatat ke log dan dikembalikan
   sebagai { cara: 'gagal' } agar alur bisnis (reset sandi, webhook pembayaran) tidak ikut gagal. */
export async function kirimEmail(konteks, { ke, subjek, teks }) {
  const email = konteks.email || {};
  const apiKey = String(email.apiKey || '').trim();
  const apiUrl = String(email.apiUrl || EMAIL_API_BAWAAN).trim();
  if (apiKey) {
    try {
      const res = await fetch(apiUrl, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: email.dari || EMAIL_DARI_BAWAAN, to: [ke], subject: subjek, text: teks }),
        signal: AbortSignal.timeout(Number(email.timeoutMs) || 8000),
      });
      // Kosongkan badan respons agar koneksi bisa dipakai ulang.
      await res.arrayBuffer().catch(() => {});
      if (!res.ok) {
        console.error(`[undara] email ke ${ke} gagal dikirim (HTTP ${res.status}).`);
        return { cara: 'gagal', status: res.status };
      }
      return { cara: 'api' };
    } catch (e) {
      console.error(`[undara] email ke ${ke} gagal dikirim:`, e && e.message);
      return { cara: 'gagal' };
    }
  }
  const hasil = tulisOutbox(konteks, { ke, subjek, teks });
  return hasil ? { cara: 'outbox', ...hasil } : { cara: 'gagal' };
}
