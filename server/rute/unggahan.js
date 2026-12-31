/* Rute unggahan foto pelanggan: POST /app/api/unggahan dengan badan berkas mentah
   (Content-Type image/jpeg, image/png, atau image/webp; maks 5 MB). Wajib masuk. */
import { HttpError } from '../http.js';
import { periksaBatas, catatPercobaan } from '../layanan/batas.js';
import { simpanUnggahan } from '../layanan/unggahan.js';

export function daftarkanRute(router, { db, konteks }) {
  router.tambah('POST', '/app/api/unggahan', async (req, res, ctx) => {
    if (!ctx.pengguna) throw new HttpError(401, 'Silakan masuk terlebih dahulu.');
    if (ctx.pengguna.peran !== 'pelanggan' && ctx.pengguna.peran !== 'admin') {
      throw new HttpError(403, 'Akun ini tidak bisa mengunggah foto.');
    }
    const kunci = `unggah:${ctx.pengguna.id}`;
    periksaBatas(db, kunci, { batas: 80, jendelaDetik: 3600, pesan: 'Terlalu banyak unggahan dalam satu jam ini. Coba lagi beberapa saat lagi.' });
    const berkas = simpanUnggahan(konteks.folderUnggahan, ctx.mentah);
    catatPercobaan(db, kunci, { jendelaDetik: 3600 });
    return [201, { berkas }];
  });
}
