import { HttpError } from './http.js';

export const POLA_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const POLA_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function teks(nilai, label, { min = 0, maks = 200, wajib = false } = {}) {
  const s = nilai == null ? '' : String(nilai).replace(/\s+/g, ' ').trim();
  if ((wajib || min > 0) && s.length < Math.max(min, 1)) {
    throw new HttpError(422, `${label} wajib diisi.`, { kolom: label });
  }
  if (s.length > maks) throw new HttpError(422, `${label} maksimal ${maks} karakter.`, { kolom: label });
  return s;
}

export function email(nilai) {
  const s = teks(nilai, 'Email', { maks: 254 }).toLowerCase();
  if (!POLA_EMAIL.test(s)) throw new HttpError(422, 'Format email belum benar. Contoh: nama@contoh.com');
  return s;
}

export function sandi(nilai) {
  const s = nilai == null ? '' : String(nilai);
  if (s.length < 8) throw new HttpError(422, 'Kata sandi minimal 8 karakter.');
  if (s.length > 200) throw new HttpError(422, 'Kata sandi terlalu panjang.');
  return s;
}

export function bulat(nilai, label, { min = 0, maks = Number.MAX_SAFE_INTEGER, wajib = true } = {}) {
  if (nilai == null || nilai === '') {
    if (wajib) throw new HttpError(422, `${label} wajib diisi.`);
    return null;
  }
  if (typeof nilai !== 'number' || !Number.isInteger(nilai)) {
    throw new HttpError(422, `${label} harus berupa angka bulat tanpa koma.`);
  }
  if (nilai < min || nilai > maks) throw new HttpError(422, `${label} harus di antara ${min} dan ${maks}.`);
  return nilai;
}

export function salahSatu(nilai, label, pilihan) {
  const s = nilai == null ? '' : String(nilai).trim();
  if (!pilihan.includes(s)) throw new HttpError(422, `${label} tidak dikenal.`);
  return s;
}

export function slug(nilai) {
  const s = String(nilai == null ? '' : nilai).trim().toLowerCase();
  if (s.length < 3 || s.length > 60) throw new HttpError(422, 'Alamat undangan harus 3–60 karakter.');
  if (!POLA_SLUG.test(s)) throw new HttpError(422, 'Alamat undangan hanya boleh huruf kecil, angka, dan tanda hubung tanpa spasi.');
  if (s.includes('--')) throw new HttpError(422, 'Alamat undangan tidak boleh memuat dua tanda hubung berturut-turut.');
  return s;
}

export function urlHttps(nilai, label, maks = 500) {
  const s = String(nilai == null ? '' : nilai).trim();
  if (!s) return '';
  if (s.length > maks) throw new HttpError(422, `${label} terlalu panjang.`);
  let url;
  try { url = new URL(s); } catch { throw new HttpError(422, `${label} harus berupa alamat lengkap yang diawali https://`); }
  if (url.protocol !== 'https:') throw new HttpError(422, `${label} harus diawali https://`);
  return url.toString();
}
