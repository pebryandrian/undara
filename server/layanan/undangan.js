import { HttpError } from '../http.js';
import { POLA_SLUG } from '../validasi.js';
import { POLA_URL_UNGGAHAN } from './unggahan.js';

const POLA_WAKTU = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;

/* Gaya tata letak yang dikenali mesin undangan tamu (lihat src/css/gaya.css). */
export const GAYA_TEMPLAT = ['kawung', 'polos', 'bingkai'];

/* Bagian undangan yang boleh diurutkan & disembunyikan pelanggan lewat data.tampilan.bagian.
   Lengkung pembuka dan penutup selalu tampil sehingga tidak termasuk daftar ini. */
export const BAGIAN_UNDANGAN = ['mempelai', 'cerita', 'hitung', 'acara', 'galeri', 'rsvp', 'amplop'];

const POLA_TEMA = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function dataAwal() {
  return {
    judul: '',
    deskripsi: '',
    mempelai: {
      wanita: { nama: '', panggilan: '', ortu: '' },
      pria: { nama: '', panggilan: '', ortu: '' },
    },
    acara: {
      tanggal: '',
      waktu: '',
      akad: { label: 'Akad', jam: '' },
      resepsi: { label: 'Resepsi', jam: '' },
      lokasi: '',
    },
    kalender: [],
    cerita: [],
    galeri: [
      { src: '', alt: 'Foto 1' },
      { src: '', alt: 'Foto 2' },
      { src: '', alt: 'Foto 3' },
      { src: '', alt: 'Foto 4' },
    ],
    amplop: { bank: '', rekening: '', pemilik: '' },
    kontak: { nomorWA: '' },
    catatan: '',
    tampilan: { tema: '', gaya: '', bagian: [] },
  };
}

/* Merapikan pilihan tampilan: tema & gaya kosong berarti mengikuti templat. */
export function rapikanTampilan(masukan) {
  const t = masukan && typeof masukan === 'object' && !Array.isArray(masukan) ? masukan : {};
  const temaMentah = typeof t.tema === 'string' ? t.tema.trim().toLowerCase() : '';
  const tema = temaMentah.length <= 40 && POLA_TEMA.test(temaMentah) ? temaMentah : '';
  const gaya = GAYA_TEMPLAT.includes(t.gaya) ? t.gaya : '';
  let bagian = [];
  if (Array.isArray(t.bagian)) {
    const dilihat = new Set();
    for (const b of t.bagian.slice(0, BAGIAN_UNDANGAN.length)) {
      const id = b && typeof b === 'object' ? String(b.id || '') : '';
      if (!BAGIAN_UNDANGAN.includes(id) || dilihat.has(id)) continue;
      dilihat.add(id);
      bagian.push({ id, tampil: !(b && b.tampil === false) });
    }
    // Bagian baru yang belum dikenal tetap tampil di urutan paling akhir.
    for (const id of BAGIAN_UNDANGAN) if (!dilihat.has(id)) bagian.push({ id, tampil: true });
  }
  return { tema, gaya, bagian };
}

function waktuValid(nilai) {
  return POLA_WAKTU.test(nilai) && !Number.isNaN(Date.parse(nilai));
}

/* Merapikan & memvalidasi data undangan. Galat dikumpulkan per kolom agar bisa ditampilkan di editor. */
export function rapikanDataUndangan(masukan) {
  const galat = [];
  const d = masukan && typeof masukan === 'object' && !Array.isArray(masukan) ? masukan : {};
  const teks = (v, kolom, label, maks, { wajib = false } = {}) => {
    const s = v == null ? '' : String(v).replace(/\s+/g, ' ').trim();
    if (wajib && !s) galat.push({ kolom, pesan: `${label} wajib diisi.` });
    else if (s.length > maks) galat.push({ kolom, pesan: `${label} maksimal ${maks} karakter.` });
    return s;
  };

  const m = d.mempelai || {};
  const w = m.wanita || {};
  const p = m.pria || {};
  const a = d.acara || {};
  const akad = a.akad || {};
  const resepsi = a.resepsi || {};
  const amp = d.amplop || {};
  const kontak = d.kontak || {};

  const wanita = {
    nama: teks(w.nama, 'mempelai.wanita.nama', 'Nama mempelai wanita', 80),
    panggilan: teks(w.panggilan, 'mempelai.wanita.panggilan', 'Nama panggilan mempelai wanita', 30),
    ortu: teks(w.ortu, 'mempelai.wanita.ortu', 'Nama orang tua mempelai wanita', 160),
  };
  const pria = {
    nama: teks(p.nama, 'mempelai.pria.nama', 'Nama mempelai pria', 80),
    panggilan: teks(p.panggilan, 'mempelai.pria.panggilan', 'Nama panggilan mempelai pria', 30),
    ortu: teks(p.ortu, 'mempelai.pria.ortu', 'Nama orang tua mempelai pria', 160),
  };

  const waktu = teks(a.waktu, 'acara.waktu', 'Tanggal dan jam acara', 40);
  if (waktu && !waktuValid(waktu)) galat.push({ kolom: 'acara.waktu', pesan: 'Tanggal dan jam acara tidak valid.' });

  const kalender = (Array.isArray(d.kalender) ? d.kalender : []).slice(0, 10).map((k, i) => {
    const nama = teks(k && k.nama, `kalender.${i}.nama`, 'Nama agenda kalender', 80);
    const mulai = teks(k && k.mulai, `kalender.${i}.mulai`, 'Waktu mulai kalender', 40);
    const selesai = teks(k && k.selesai, `kalender.${i}.selesai`, 'Waktu selesai kalender', 40);
    if (mulai && !waktuValid(mulai)) galat.push({ kolom: `kalender.${i}.mulai`, pesan: 'Waktu mulai kalender tidak valid.' });
    if (selesai && !waktuValid(selesai)) galat.push({ kolom: `kalender.${i}.selesai`, pesan: 'Waktu selesai kalender tidak valid.' });
    return { nama: nama || 'Acara', mulai, selesai };
  }).filter((k) => k.mulai);

  const cerita = (Array.isArray(d.cerita) ? d.cerita : []).slice(0, 10).map((c, i) => ({
    waktu: teks(c && c.waktu, `cerita.${i}.waktu`, 'Waktu kisah', 40),
    teks: teks(c && c.teks, `cerita.${i}.teks`, 'Isi kisah', 500),
  })).filter((c) => c.waktu || c.teks);

  const galeri = (Array.isArray(d.galeri) ? d.galeri : []).slice(0, 4).map((g, i) => {
    const src = teks(g && g.src, `galeri.${i}.src`, `Alamat foto ${i + 1}`, 500);
    let bersih = src;
    if (src && !POLA_URL_UNGGAHAN.test(src)) {
      try {
        const url = new URL(src);
        if (url.protocol !== 'https:') throw new Error('protokol');
        bersih = url.toString();
      } catch {
        galat.push({ kolom: `galeri.${i}.src`, pesan: `Alamat foto ${i + 1} harus berupa tautan https:// atau hasil unggahan.` });
        bersih = '';
      }
    }
    return { src: bersih, alt: teks(g && g.alt, `galeri.${i}.alt`, `Keterangan foto ${i + 1}`, 120) || `Foto ${i + 1}` };
  });

  const nomorWA = teks(kontak.nomorWA, 'kontak.nomorWA', 'Nomor WhatsApp', 20).replace(/[\s-]/g, '');
  if (nomorWA && !/^\d{8,15}$/.test(nomorWA)) {
    galat.push({ kolom: 'kontak.nomorWA', pesan: 'Nomor WhatsApp harus 8–15 angka, contoh 6281234567890.' });
  }

  const data = {
    judul: teks(d.judul, 'judul', 'Judul undangan', 100),
    deskripsi: teks(d.deskripsi, 'deskripsi', 'Deskripsi undangan', 300),
    mempelai: { wanita, pria },
    acara: {
      tanggal: teks(a.tanggal, 'acara.tanggal', 'Tanggal acara', 80),
      waktu,
      akad: {
        label: teks(akad.label, 'acara.akad.label', 'Label akad', 40) || 'Akad',
        jam: teks(akad.jam, 'acara.akad.jam', 'Jam akad', 40),
      },
      resepsi: {
        label: teks(resepsi.label, 'acara.resepsi.label', 'Label resepsi', 40) || 'Resepsi',
        jam: teks(resepsi.jam, 'acara.resepsi.jam', 'Jam resepsi', 40),
      },
      lokasi: teks(a.lokasi, 'acara.lokasi', 'Lokasi acara', 200),
    },
    kalender,
    cerita,
    galeri,
    amplop: {
      bank: teks(amp.bank, 'amplop.bank', 'Nama bank', 60),
      rekening: teks(amp.rekening, 'amplop.rekening', 'Nomor rekening', 40),
      pemilik: teks(amp.pemilik, 'amplop.pemilik', 'Nama pemilik rekening', 80),
    },
    kontak: { nomorWA },
    catatan: teks(d.catatan, 'catatan', 'Catatan penutup', 300),
    tampilan: rapikanTampilan(d.tampilan),
  };
  return { data, galat };
}

/* Syarat undangan boleh dibayar/diterbitkan. */
export function periksaKelengkapan(data) {
  const kurang = [];
  const cek = (kolom, nilai, pesan) => { if (!nilai || !String(nilai).trim()) kurang.push({ kolom, pesan }); };
  cek('mempelai.wanita.nama', data.mempelai && data.mempelai.wanita.nama, 'Nama lengkap mempelai wanita belum diisi.');
  cek('mempelai.wanita.panggilan', data.mempelai && data.mempelai.wanita.panggilan, 'Nama panggilan mempelai wanita belum diisi.');
  cek('mempelai.pria.nama', data.mempelai && data.mempelai.pria.nama, 'Nama lengkap mempelai pria belum diisi.');
  cek('mempelai.pria.panggilan', data.mempelai && data.mempelai.pria.panggilan, 'Nama panggilan mempelai pria belum diisi.');
  cek('acara.tanggal', data.acara && data.acara.tanggal, 'Tanggal acara belum diisi.');
  cek('acara.waktu', data.acara && data.acara.waktu, 'Tanggal dan jam acara belum diisi.');
  cek('acara.lokasi', data.acara && data.acara.lokasi, 'Lokasi acara belum diisi.');
  return kurang;
}

const CADANGAN_SLUG = new Set(['admin', 'app', 'api', 'u', 'undara', 'resmi', 'official', 'index', 'templat', 'assets']);

export function slugDariNama(teksNama) {
  return String(teksNama || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
}

export function pastikanSlugBebas(db, calon, kecualiId = '') {
  const s = String(calon || '').toLowerCase();
  if (!POLA_SLUG.test(s) || s.length < 3 || s.length > 60 || s.includes('--')) {
    throw new HttpError(422, 'Alamat undangan hanya boleh huruf kecil, angka, dan tanda hubung (3–60 karakter).', { kolom: 'slug' });
  }
  if (CADANGAN_SLUG.has(s)) throw new HttpError(422, 'Alamat undangan itu tidak bisa dipakai. Pilih alamat lain.', { kolom: 'slug' });
  const ada = db.prepare('SELECT id FROM undangan WHERE slug = ? AND id <> ?').get(s, kecualiId);
  if (ada) throw new HttpError(409, 'Alamat undangan sudah dipakai. Coba tambahkan angka atau variasi lain.', { kolom: 'slug' });
  return s;
}

export function slugOtomatis(db, dasar, acak) {
  const inti = slugDariNama(dasar) || 'undangan';
  for (let i = 0; i < 20; i++) {
    const calon = `${inti.slice(0, 44)}-${acak(3)}`;
    if (!db.prepare('SELECT 1 FROM undangan WHERE slug = ?').get(calon)) return calon;
  }
  throw new HttpError(500, 'Gagal membuat alamat undangan. Coba lagi.');
}

export function rapikanBaris(row) {
  if (!row) return null;
  let data;
  try { data = JSON.parse(row.data); } catch { data = dataAwal(); }
  return {
    id: row.id,
    slug: row.slug,
    status: row.status,
    templat_id: row.templat_id,
    templat_kode: row.templat_kode,
    templat_nama: row.templat_nama,
    templat_gaya: row.templat_gaya || 'kawung',
    tema: row.tema,
    data,
    aktif_sampai: row.aktif_sampai,
    dibuat_pada: row.dibuat_pada,
    diubah_pada: row.diubah_pada,
  };
}
