/* Pengiriman email tahap awal: disimpan sebagai berkas .txt di folder outbox (bawaan data/outbox).
   Belum terhubung ke SMTP; sambungkan pengirim SMTP/penyedia email di sini tanpa mengubah pemanggil. */
import fs from 'node:fs';
import path from 'node:path';
import { acakHex, sekarang } from '../db.js';

export function kirimEmail(konteks, { ke, subjek, teks }) {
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
