/* Alamat aset (foto) yang diisi pelanggan lewat JSON.
   Aturan sederhana:
   - "gambar/rina-dimas/foto-1.jpg" -> diambil dari folder public/gambar/...
   - "https://..." atau "data:..."    -> dipakai apa adanya
   - kosong                           -> kotak contoh */
const BASE = import.meta.env.BASE_URL || '/';

export function alamatAset(src) {
  const s = String(src || '').trim();
  if (!s) return '';
  if (/^(https?:|data:|blob:|\/\/)/i.test(s)) return s;
  const dasar = BASE.endsWith('/') ? BASE : BASE + '/';
  return dasar + s.replace(/^\.?\//, '');
}
