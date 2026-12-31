/* Unggahan foto pelanggan: validasi dari isi berkas (bukan dari nama/tipe kiriman), buang metadata
   (EXIF/XMP/IPTC/komentar), simpan dengan nama acak, lalu sajikan dari folder data/unggahan
   pada alamat /unggahan/<nama>. Juga menyediakan pembersih berkas yatim. */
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

/* ---------- Pembersih metadata gambar (tanpa dependensi luar) ---------- */

/* JPEG: buang segmen APP1 (EXIF/XMP), APP13 (IPTC/Photoshop), dan komentar COM.
   Struktur tidak dikenal dibiarkan utuh agar berkas tidak rusak. */
function bersihkanJpeg(isi) {
  if (isi.length < 4 || isi[0] !== 0xff || isi[1] !== 0xd8) return isi;
  const bagian = [isi.subarray(0, 2)];
  let i = 2;
  while (i < isi.length) {
    if (isi[i] !== 0xff) return isi;
    const awal = i;
    while (i < isi.length && isi[i] === 0xff) i++;
    if (i >= isi.length) return isi;
    const penanda = isi[i];
    i += 1;
    if (penanda === 0xd9 || penanda === 0xda) {
      // EOI atau SOS: sisa berkas (data gambar terkompresi) disalin apa adanya.
      bagian.push(isi.subarray(awal));
      return Buffer.concat(bagian);
    }
    if (penanda === 0x01 || (penanda >= 0xd0 && penanda <= 0xd7)) {
      bagian.push(isi.subarray(awal, i));
      continue;
    }
    if (i + 2 > isi.length) return isi;
    const panjang = isi.readUInt16BE(i);
    if (panjang < 2 || i + panjang > isi.length) return isi;
    const akhir = i + panjang;
    if (penanda !== 0xe1 && penanda !== 0xed && penanda !== 0xfe) {
      bagian.push(isi.subarray(awal, akhir));
    }
    i = akhir;
  }
  return isi;
}

/* PNG: buang chunk metadata teks/waktu/eXIf; chunk penting (IHDR, IDAT, IEND, profil warna) tetap. */
function bersihkanPng(isi) {
  const tanda = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (isi.length < 33 || !isi.subarray(0, 8).equals(tanda)) return isi;
  const buang = new Set(['eXIf', 'tEXt', 'iTXt', 'zTXt', 'tIME']);
  const bagian = [isi.subarray(0, 8)];
  let i = 8;
  let adaIHDR = false; let adaIDAT = false; let adaIEND = false;
  while (i + 12 <= isi.length) {
    const panjang = isi.readUInt32BE(i);
    if (panjang > isi.length - i - 12) return isi;
    const tipe = isi.toString('ascii', i + 4, i + 8);
    const total = 12 + panjang;
    if (!buang.has(tipe)) bagian.push(isi.subarray(i, i + total));
    if (tipe === 'IHDR') adaIHDR = true;
    if (tipe === 'IDAT') adaIDAT = true;
    if (tipe === 'IEND') { adaIEND = true; i += total; break; }
    i += total;
  }
  if (!adaIHDR || !adaIDAT || !adaIEND) return isi;
  return Buffer.concat(bagian);
}

function chunkWebp(fourcc, data) {
  const pad = data.length % 2;
  const buf = Buffer.alloc(8 + data.length + pad);
  buf.write(fourcc, 0, 4, 'ascii');
  buf.writeUInt32LE(data.length, 4);
  data.copy(buf, 8);
  return buf;
}

/* WebP: buang chunk EXIF & XMP, bersihkan flag EXIF/XMP pada VP8X, lalu hitung ulang ukuran RIFF. */
function bersihkanWebp(isi) {
  if (isi.length < 20 || isi.toString('ascii', 0, 4) !== 'RIFF' || isi.toString('ascii', 8, 12) !== 'WEBP') return isi;
  const daftar = [];
  let i = 12;
  let adaGambar = false;
  while (i + 8 <= isi.length) {
    const fourcc = isi.toString('ascii', i, i + 4);
    const panjang = isi.readUInt32LE(i + 4);
    const total = 8 + panjang + (panjang % 2);
    if (i + 8 + panjang > isi.length) return isi;
    let data = isi.subarray(i + 8, i + 8 + panjang);
    if (fourcc === 'VP8X' && panjang >= 1) {
      const salin = Buffer.from(data);
      salin[0] &= ~0x0c; // bit EXIF (0x08) & XMP (0x04) dihapus
      data = salin;
      daftar.push(chunkWebp(fourcc, data));
    } else if (fourcc !== 'EXIF' && fourcc !== 'XMP ') {
      daftar.push(chunkWebp(fourcc, data));
      if (fourcc === 'VP8 ' || fourcc === 'VP8L') adaGambar = true;
    }
    i += total;
  }
  if (!adaGambar) return isi;
  const badan = Buffer.concat(daftar);
  const kepala = Buffer.alloc(12);
  kepala.write('RIFF', 0, 4, 'ascii');
  kepala.writeUInt32LE(4 + badan.length, 4);
  kepala.write('WEBP', 8, 4, 'ascii');
  return Buffer.concat([kepala, badan]);
}

/* Menghapus metadata yang tidak diperlukan dari gambar yang sudah lolos jenisGambar(). */
export function bersihkanMetadata(isi) {
  const jenis = jenisGambar(isi);
  if (jenis === 'jpg') return bersihkanJpeg(isi);
  if (jenis === 'png') return bersihkanPng(isi);
  if (jenis === 'webp') return bersihkanWebp(isi);
  return isi;
}

export function simpanUnggahan(folder, mentah) {
  if (!mentah || !mentah.length) throw new HttpError(422, 'Berkas foto kosong. Pilih foto lalu unggah lagi.');
  if (mentah.length > BATAS_UKURAN_UNGGAHAN) throw new HttpError(413, 'Ukuran foto maksimal 5 MB.');
  const jenis = jenisGambar(mentah);
  if (!jenis) throw new HttpError(422, 'Berkas bukan foto JPG, PNG, atau WebP yang valid.');
  const bersih = bersihkanMetadata(mentah);
  fs.mkdirSync(folder, { recursive: true });
  const nama = crypto.randomBytes(16).toString('hex') + '.' + jenis;
  fs.writeFileSync(path.join(folder, nama), bersih, { mode: 0o644 });
  return { url: `/unggahan/${nama}`, nama, tipe: TIPE_UNGGAHAN[jenis], ukuran: bersih.length };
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

/* ---------- Pembersih berkas unggahan yatim ---------- */

/* Nama berkas unggahan yang masih dirujuk galeri undangan mana pun. */
export function namaUnggahanTerpakai(db) {
  const terpakai = new Set();
  for (const baris of db.prepare('SELECT data FROM undangan').all()) {
    let data;
    try { data = JSON.parse(baris.data); } catch { continue; }
    const galeri = Array.isArray(data && data.galeri) ? data.galeri : [];
    for (const item of galeri) {
      const src = item && typeof item.src === 'string' ? item.src : '';
      if (src.startsWith('/unggahan/')) {
        const nama = src.slice('/unggahan/'.length);
        if (POLA_NAMA.test(nama)) terpakai.add(nama);
      }
    }
  }
  return terpakai;
}

/* Menghapus berkas unggahan yang tidak dirujuk undangan mana pun dan lebih tua dari `umurJam`.
   Berkas baru dipertahankan agar unggahan yang sedang diisi di editor belum terhapus. */
export function bersihkanUnggahanYatim(db, folder, { umurJam = 24, waktu = Date.now(), kering = false } = {}) {
  const hasil = { diperiksa: 0, dihapus: [], dipertahankan: 0, total_bita: 0, kering: !!kering };
  if (!fs.existsSync(folder)) return hasil;
  const terpakai = namaUnggahanTerpakai(db);
  const batas = waktu - umurJam * 3600 * 1000;
  for (const nama of fs.readdirSync(folder)) {
    if (!POLA_NAMA.test(nama)) continue;
    hasil.diperiksa += 1;
    if (terpakai.has(nama)) { hasil.dipertahankan += 1; continue; }
    let info;
    try { info = fs.statSync(path.join(folder, nama)); } catch { continue; }
    if (!info.isFile() || info.mtimeMs > batas) { hasil.dipertahankan += 1; continue; }
    if (!kering) {
      try { fs.unlinkSync(path.join(folder, nama)); } catch { continue; }
    }
    hasil.dihapus.push({ nama, ukuran: info.size });
    hasil.total_bita += info.size;
  }
  return hasil;
}
