/* Unggahan foto pelanggan: validasi dari isi berkas (bukan dari nama/tipe kiriman), simpan dengan
   nama acak, lalu sajikan dari folder data/unggahan pada alamat /unggahan/<nama>. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { HttpError } from '../http.js';

export const BATAS_UKURAN_UNGGAHAN = 5 * 1024 * 1024; // 5 MB per foto
export const TIPE_UNGGAHAN = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

/* Alamat foto hasil unggahan yang sah (dipakai validasi data undangan & penyaji berkas). */
export const POLA_URL_UNGGAHAN = /^\/unggahan\/[a-f0-9]{32}\.(?:jpg|png|webp)$/;
const POLA_NAMA = /^[a-f0-9]{32}\.(jpg|png|webp)$/;

/* Mengenali jenis gambar dari beberapa bita pertama. SVG sengaja tidak diterima (bisa berisi skrip). */
export function jenisGambar(isi) {
  if (!isi || isi.length < 12) return '';
  if (isi[0] === 0xff && isi[1] === 0xd8 && isi[2] === 0xff) return 'jpg';
  if (isi[0] === 0x89 && isi[1] === 0x50 && isi[2] === 0x4e && isi[3] === 0x47
    && isi[4] === 0x0d && isi[5] === 0x0a && isi[6] === 0x1a && isi[7] === 0x0a) return 'png';
  if (isi.toString('ascii', 0, 4) === 'RIFF' && isi.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  return '';
}

export function simpanUnggahan(folder, mentah) {
  if (!mentah || !mentah.length) throw new HttpError(422, 'Berkas foto kosong. Pilih foto lalu unggah lagi.');
  if (mentah.length > BATAS_UKURAN_UNGGAHAN) throw new HttpError(413, 'Ukuran foto maksimal 5 MB.');
  const jenis = jenisGambar(mentah);
  if (!jenis) throw new HttpError(422, 'Berkas bukan foto JPG, PNG, atau WebP yang valid.');
  fs.mkdirSync(folder, { recursive: true });
  const nama = crypto.randomBytes(16).toString('hex') + '.' + jenis;
  fs.writeFileSync(path.join(folder, nama), mentah, { mode: 0o644 });
  return { url: `/unggahan/${nama}`, nama, tipe: TIPE_UNGGAHAN[jenis], ukuran: mentah.length };
}

/* Menyajikan berkas unggahan. Mengembalikan false bila nama tidak sah atau berkas tidak ada. */
export function layaniUnggahan(folder, req, res, pathname) {
  const nama = pathname.startsWith('/unggahan/') ? pathname.slice('/unggahan/'.length) : '';
  if (!POLA_NAMA.test(nama)) return false;
  const berkas = path.join(folder, nama);
  let info;
  try { info = fs.statSync(berkas); } catch { return false; }
  if (!info.isFile()) return false;
  res.writeHead(200, {
    'Content-Type': TIPE_UNGGAHAN[nama.split('.').pop()],
    'Content-Length': info.size,
    'Cache-Control': 'public, max-age=31536000, immutable',
    'Content-Disposition': 'inline',
  });
  if (req.method === 'HEAD') { res.end(); return true; }
  fs.createReadStream(berkas).on('error', () => res.destroy()).pipe(res);
  return true;
}
