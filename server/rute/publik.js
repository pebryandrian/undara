/* Rute publik: katalog templat & paket, tema untuk pratinjau, undangan tamu, dan RSVP tanpa akun. */
import fs from 'node:fs';
import { HttpError } from '../http.js';
import { sekarang } from '../db.js';
import { alamatIp, hashIp } from '../keamanan.js';
import { periksaBatas, catatPercobaan } from '../layanan/batas.js';
import { kirimRsvp, ringkasRsvp, daftarUcapanPublik } from '../layanan/rsvp.js';
import { rapikanDataUndangan, GAYA_TEMPLAT } from '../layanan/undangan.js';

/* Pratinjau pratinjau editor: memvalidasi data mentah tanpa menyimpannya. */
export function validasiPratinjau(masukan) {
  const { data, galat } = rapikanDataUndangan(masukan);
  return { data, galat };
}

export function templatPublik(db) {
  return db.prepare('SELECT id, kode, nama, deskripsi, suasana, tema, gaya, pratinjau, urutan FROM templat WHERE aktif = 1 ORDER BY urutan, nama').all();
}

export function paketPublik(db) {
  return db.prepare('SELECT kode, nama, harga, masa_aktif_hari, batas_foto, fitur, urutan FROM paket WHERE aktif = 1 ORDER BY urutan, harga').all()
    .map((p) => ({ ...p, fitur: bacaFitur(p.fitur) }));
}

export function bacaFitur(teks) {
  try {
    const isi = JSON.parse(teks);
    return Array.isArray(isi) ? isi.map(String) : [];
  } catch {
    return [];
  }
}

/* Undangan yang masa aktifnya lewat ditandai kedaluwarsa saat diakses. */
export function kedaluwarsakanUndangan(db) {
  const waktu = sekarang();
  db.prepare("UPDATE undangan SET status = 'kedaluwarsa', diubah_pada = ? WHERE status = 'aktif' AND aktif_sampai IS NOT NULL AND aktif_sampai <= ?")
    .run(waktu, waktu);
}

export function undanganPublik(db, slug) {
  kedaluwarsakanUndangan(db);
  const row = db.prepare(`SELECT u.id, u.slug, u.status, u.data, u.aktif_sampai, t.kode AS templat_kode, t.nama AS templat_nama, t.tema, t.gaya
    FROM undangan u JOIN templat t ON t.id = u.templat_id WHERE u.slug = ?`).get(String(slug || ''));
  if (!row || row.status !== 'aktif') return null;
  let data;
  try { data = JSON.parse(row.data); } catch { return null; }
  // Pilihan pelanggan (data.tampilan) menang atas bawaan templat; nilai tak dikenal kembali ke templat.
  const tampilan = (data && data.tampilan && typeof data.tampilan === 'object') ? data.tampilan : {};
  const temaPilihan = typeof tampilan.tema === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(tampilan.tema) ? tampilan.tema : '';
  const gayaPilihan = GAYA_TEMPLAT.includes(tampilan.gaya) ? tampilan.gaya : '';
  return {
    id: row.id,
    slug: row.slug,
    templat: { kode: row.templat_kode, nama: row.templat_nama },
    tema: temaPilihan || row.tema,
    tema_templat: row.tema,
    gaya: gayaPilihan || row.gaya || 'kawung',
    data,
  };
}

export function daftarkanRute(router, { db, konteks }) {
  router.tambah('GET', '/app/api/kesehatan', async () => {
    db.prepare('SELECT 1 AS n').get();
    const folderUnggahan = !!(konteks.folderUnggahan && fs.existsSync(konteks.folderUnggahan));
    const folderOutbox = !!(konteks.folderOutbox && fs.existsSync(konteks.folderOutbox));
    return [200, {
      ok: true,
      waktu: sekarang(),
      basis_data: 'ok',
      folder_unggahan: folderUnggahan,
      folder_outbox: folderOutbox,
    }];
  });

  router.tambah('GET', '/app/api/publik/katalog', async () => {
    return [200, { templat: templatPublik(db), paket: paketPublik(db), tema: konteks.tema }];
  });

  router.tambah('GET', '/app/api/publik/tema', async () => [200, { tema: konteks.tema }]);

  router.tambah('GET', '/app/api/undangan/:slug/publik', async (req, res, ctx) => {
    const undangan = undanganPublik(db, ctx.params.slug);
    if (!undangan) {
      throw new HttpError(404, 'Undangan belum aktif atau tidak ditemukan. Periksa kembali tautan yang kamu terima.');
    }
    const tema = konteks.tema[undangan.tema] || konteks.tema[undangan.tema_templat] || null;
    const awal = daftarUcapanPublik(db, undangan.id, { halaman: 1, batas: 5 });
    return [200, {
      slug: undangan.slug,
      templat: undangan.templat,
      tema,
      gaya: undangan.gaya,
      data: undangan.data,
      aktif_sampai: undangan.aktif_sampai,
      ringkasan: ringkasRsvp(db, undangan.id),
      ucapan: awal.ucapan,
      ucapan_total: awal.total,
      ucapan_batas: awal.batas,
    }];
  });

  router.tambah('GET', '/app/api/undangan/:slug/ucapan', async (req, res, ctx) => {
    const undangan = undanganPublik(db, ctx.params.slug);
    if (!undangan) throw new HttpError(404, 'Undangan belum aktif atau tidak ditemukan. Periksa kembali tautan yang kamu terima.');
    const halaman = ctx.query.get('halaman');
    const batas = ctx.query.get('batas');
    return [200, daftarUcapanPublik(db, undangan.id, { halaman, batas })];
  });

  router.tambah('POST', '/app/api/undangan/:slug/rsvp', async (req, res, ctx) => {
    const undangan = undanganPublik(db, ctx.params.slug);
    if (!undangan) throw new HttpError(404, 'Undangan belum aktif atau tidak ditemukan.');
    const ip = hashIp(alamatIp(req), konteks.rahasia);
    const kunci = `rsvp:${ip}:${undangan.slug}`;
    periksaBatas(db, kunci, { batas: 12, jendelaDetik: 600, pesan: 'Kamu sudah mengirim beberapa RSVP. Tunggu 10 menit sebelum mengirim lagi.' });
    catatPercobaan(db, kunci, { jendelaDetik: 600 });
    const rsvp = kirimRsvp(db, undangan.id, ctx.body, ip);
    return [201, { rsvp, ringkasan: ringkasRsvp(db, undangan.id) }];
  });
}
