/* Rute admin: kelola templat, paket, pesanan, refund, dan rekap RSVP. Wajib peran admin. */
import { HttpError } from '../http.js';
import { sekarang, idBaru, transaksi } from '../db.js';
import { teks, bulat, salahSatu, email as emailValid, sandi as sandiValid } from '../validasi.js';
import { hashSandi } from '../keamanan.js';
import { bacaFitur, templatPublik, paketPublik } from './publik.js';
import { GAYA_TEMPLAT } from '../layanan/undangan.js';
import { pesananLengkap } from '../layanan/pesanan.js';
import { refundOlehAdmin } from '../layanan/pembayaran.js';
import { ringkasRsvp, daftarRsvp, semuaRsvp, aturSembunyiRsvp, hapusRsvp, ambilRsvp } from '../layanan/rsvp.js';
import { csvRsvp, kirimCsv } from '../layanan/csv.js';
import { catatAudit, daftarAudit } from '../layanan/audit.js';
import { kirimNotifikasiRefund } from '../layanan/notifikasi.js';

const POLA_KODE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const STATUS_PESANAN = ['menunggu_bayar', 'dibayar', 'kedaluwarsa', 'dikembalikan', 'dibatalkan'];
const BATAS_DAFTAR_MAKS = 100;
const BATAS_LEGACY = 500;

function wajibAdmin(ctx) {
  if (!ctx.pengguna) throw new HttpError(401, 'Silakan masuk terlebih dahulu.');
  if (ctx.pengguna.peran !== 'admin') throw new HttpError(403, 'Halaman ini hanya untuk admin.');
  return ctx.pengguna;
}

/* Pola LIKE aman: %, _, dan \ dari kata kunci di-escape agar dicari sebagai teks biasa. */
function polaLike(kata) {
  return '%' + kata.replace(/[\\%_]/g, (c) => '\\' + c) + '%';
}

/* Parameter daftar admin: q (cari), halaman, batas (1..100), status (khusus pesanan).
   Tanpa parameter apa pun -> perilaku lama: 500 baris terbaru tanpa paginasi. */
function opsiDaftar(query) {
  const ada = ['q', 'halaman', 'batas', 'status'].some((k) => query.has(k));
  if (!ada) return { q: '', halaman: 1, batas: BATAS_LEGACY, offset: 0, status: '', paginasi: false };
  const q = String(query.get('q') || '').trim().slice(0, 80);
  let batas = Number.parseInt(query.get('batas') || '', 10);
  if (!Number.isFinite(batas) || batas < 1) batas = 10;
  batas = Math.min(batas, BATAS_DAFTAR_MAKS);
  let halaman = Number.parseInt(query.get('halaman') || '', 10);
  if (!Number.isFinite(halaman) || halaman < 1) halaman = 1;
  const status = String(query.get('status') || '').trim();
  return { q, halaman, batas, offset: (halaman - 1) * batas, status, paginasi: true };
}

/* Riwayat perubahan templat undangan oleh admin (terbaru dulu, maksimal `batas`). */
function riwayatTemplat(db, undanganId, batas = 20) {
  return db.prepare(`SELECT r.id, r.dibuat_pada,
      r.templat_lama_id, tl.kode AS templat_lama_kode, tl.nama AS templat_lama_nama,
      r.templat_baru_id, tb.kode AS templat_baru_kode, tb.nama AS templat_baru_nama,
      u.nama AS diubah_oleh_nama, u.email AS diubah_oleh_email
    FROM riwayat_templat r
    LEFT JOIN templat tl ON tl.id = r.templat_lama_id
    JOIN templat tb ON tb.id = r.templat_baru_id
    LEFT JOIN pengguna u ON u.id = r.diubah_oleh
    WHERE r.undangan_id = ?
    ORDER BY r.dibuat_pada DESC, r.rowid DESC LIMIT ?`).all(undanganId, batas);
}

function posisiHalaman(opsi, total) {
  const halaman_total = Math.max(1, Math.ceil(total / opsi.batas));
  const halaman = Math.min(opsi.halaman, halaman_total);
  return { halaman, halaman_total, offset: (halaman - 1) * opsi.batas };
}

function kodeValid(nilai, label) {
  const kode = teks(nilai, label, { min: 2, maks: 40 }).toLowerCase();
  if (!POLA_KODE.test(kode) || kode.includes('--')) {
    throw new HttpError(422, `${label} hanya boleh huruf kecil, angka, dan tanda hubung.`, { kolom: 'kode' });
  }
  return kode;
}

export function daftarkanRute(router, { db, konteks }) {
  // ---------- Ringkasan ----------
  router.tambah('GET', '/app/api/admin/ringkasan', async (req, res, ctx) => {
    wajibAdmin(ctx);
    const hitung = (sql) => db.prepare(sql).get().n;
    const pendapatan = db.prepare("SELECT COALESCE(SUM(harga), 0) AS n FROM pesanan WHERE status = 'dibayar'").get().n;
    return [200, {
      pengguna: hitung("SELECT COUNT(*) AS n FROM pengguna WHERE peran = 'pelanggan'"),
      undangan: hitung('SELECT COUNT(*) AS n FROM undangan'),
      undangan_aktif: hitung("SELECT COUNT(*) AS n FROM undangan WHERE status = 'aktif'"),
      pesanan: hitung('SELECT COUNT(*) AS n FROM pesanan'),
      menunggu_bayar: hitung("SELECT COUNT(*) AS n FROM pesanan WHERE status = 'menunggu_bayar'"),
      pendapatan,
      templat: hitung('SELECT COUNT(*) AS n FROM templat'),
      templat_aktif: hitung('SELECT COUNT(*) AS n FROM templat WHERE aktif = 1'),
      paket_aktif: hitung('SELECT COUNT(*) AS n FROM paket WHERE aktif = 1'),
    }];
  });

  // ---------- Templat ----------
  const rapikanTemplat = (masukan, { sebagian = false } = {}) => {
    const hasil = {};
    if (!sebagian || masukan.nama !== undefined) hasil.nama = teks(masukan.nama, 'Nama templat', { min: 2, maks: 80 });
    if (!sebagian || masukan.deskripsi !== undefined) hasil.deskripsi = teks(masukan.deskripsi, 'Deskripsi', { min: 10, maks: 400 });
    if (!sebagian || masukan.suasana !== undefined) hasil.suasana = teks(masukan.suasana, 'Suasana', { min: 2, maks: 60 });
    if (!sebagian || masukan.tema !== undefined) {
      const tema = teks(masukan.tema, 'Tema', { min: 2, maks: 60 }).toLowerCase();
      if (!konteks.tema[tema]) throw new HttpError(422, 'Tema tidak ditemukan. Pilih tema yang tersedia di folder tema/.', { kolom: 'tema' });
      hasil.tema = tema;
    }
    if (!sebagian || masukan.gaya !== undefined) {
      const gaya = masukan.gaya === undefined ? 'kawung' : String(masukan.gaya).trim().toLowerCase();
      if (!GAYA_TEMPLAT.includes(gaya)) throw new HttpError(422, 'Gaya templat tidak dikenal. Pilih kawung, polos, atau bingkai.', { kolom: 'gaya' });
      hasil.gaya = gaya;
    }
    if (masukan.aktif !== undefined) {
      if (typeof masukan.aktif !== 'boolean') throw new HttpError(422, 'Status aktif harus true atau false.', { kolom: 'aktif' });
      hasil.aktif = masukan.aktif ? 1 : 0;
    } else if (!sebagian) {
      hasil.aktif = 1;
    }
    if (!sebagian || masukan.urutan !== undefined) hasil.urutan = bulat(masukan.urutan ?? 0, 'Urutan', { min: 0, maks: 9999 });
    return hasil;
  };

  router.tambah('GET', '/app/api/admin/templat', async (req, res, ctx) => {
    wajibAdmin(ctx);
    const daftar = db.prepare('SELECT * FROM templat ORDER BY urutan, nama').all()
      .map((t) => ({ ...t, aktif: !!t.aktif, dipakai: db.prepare('SELECT COUNT(*) AS n FROM undangan WHERE templat_id = ?').get(t.id).n }));
    return [200, { templat: daftar, tema_tersedia: Object.keys(konteks.tema).sort(), gaya_tersedia: GAYA_TEMPLAT }];
  });

  router.tambah('POST', '/app/api/admin/templat', async (req, res, ctx) => {
    const admin = wajibAdmin(ctx);
    const kode = kodeValid(ctx.body.kode, 'Kode templat');
    if (db.prepare('SELECT 1 FROM templat WHERE kode = ?').get(kode)) throw new HttpError(409, 'Kode templat sudah dipakai.', { kolom: 'kode' });
    const isi = rapikanTemplat(ctx.body);
    const waktu = sekarang();
    const id = idBaru('tpl_');
    db.prepare(`INSERT INTO templat (id, kode, nama, deskripsi, suasana, tema, gaya, pratinjau, aktif, urutan, dibuat_pada, diubah_pada)
      VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?)`).run(id, kode, isi.nama, isi.deskripsi, isi.suasana, isi.tema, isi.gaya, isi.aktif, isi.urutan, waktu, waktu);
    catatAudit(db, admin, 'templat.buat', { targetJenis: 'templat', targetId: id, detail: { kode, nama: isi.nama, aktif: !!isi.aktif } });
    return [201, { templat: db.prepare('SELECT * FROM templat WHERE id = ?').get(id) }];
  });

  router.tambah('PUT', '/app/api/admin/templat/:id', async (req, res, ctx) => {
    const admin = wajibAdmin(ctx);
    const ada = db.prepare('SELECT * FROM templat WHERE id = ?').get(ctx.params.id);
    if (!ada) throw new HttpError(404, 'Templat tidak ditemukan.');
    const isi = rapikanTemplat(ctx.body, { sebagian: true });
    if (isi.aktif === 0) {
      const aktifLain = db.prepare('SELECT COUNT(*) AS n FROM templat WHERE aktif = 1 AND id <> ?').get(ada.id).n;
      if (aktifLain === 0) throw new HttpError(422, 'Minimal satu templat harus tetap aktif agar pelanggan bisa memilih templat.');
    }
    const kolom = Object.keys(isi);
    if (!kolom.length) throw new HttpError(422, 'Tidak ada perubahan yang dikirim.');
    const set = kolom.map((k) => `${k} = ?`).join(', ');
    db.prepare(`UPDATE templat SET ${set}, diubah_pada = ? WHERE id = ?`).run(...kolom.map((k) => isi[k]), sekarang(), ada.id);
    const baru = db.prepare('SELECT * FROM templat WHERE id = ?').get(ada.id);
    catatAudit(db, admin, 'templat.ubah', { targetJenis: 'templat', targetId: ada.id, detail: { kode: ada.kode, nama: baru.nama, perubahan: isi } });
    return [200, { templat: baru }];
  });

  // ---------- Paket ----------
  const rapikanPaket = (masukan, { sebagian = false } = {}) => {
    const hasil = {};
    if (!sebagian || masukan.nama !== undefined) hasil.nama = teks(masukan.nama, 'Nama paket', { min: 2, maks: 60 });
    if (!sebagian || masukan.harga !== undefined) hasil.harga = bulat(masukan.harga, 'Harga', { min: 1, maks: 100000000 });
    if (!sebagian || masukan.masa_aktif_hari !== undefined) hasil.masa_aktif_hari = bulat(masukan.masa_aktif_hari, 'Masa aktif', { min: 1, maks: 3650 });
    if (!sebagian || masukan.batas_foto !== undefined) hasil.batas_foto = bulat(masukan.batas_foto, 'Batas foto', { min: 0, maks: 4 });
    if (masukan.aktif !== undefined) {
      if (typeof masukan.aktif !== 'boolean') throw new HttpError(422, 'Status aktif harus true atau false.', { kolom: 'aktif' });
      hasil.aktif = masukan.aktif ? 1 : 0;
    } else if (!sebagian) {
      hasil.aktif = 1;
    }
    if (!sebagian || masukan.urutan !== undefined) hasil.urutan = bulat(masukan.urutan ?? 0, 'Urutan', { min: 0, maks: 9999 });
    if (!sebagian || masukan.fitur !== undefined) {
      if (!Array.isArray(masukan.fitur)) throw new HttpError(422, 'Fitur harus berupa daftar.', { kolom: 'fitur' });
      const fitur = masukan.fitur.map((f) => teks(f, 'Fitur', { maks: 100 })).filter(Boolean).slice(0, 12);
      hasil.fitur = JSON.stringify(fitur);
    }
    return hasil;
  };

  router.tambah('GET', '/app/api/admin/paket', async (req, res, ctx) => {
    wajibAdmin(ctx);
    const daftar = db.prepare('SELECT * FROM paket ORDER BY urutan, harga').all().map((p) => ({
      ...p, aktif: !!p.aktif, fitur: bacaFitur(p.fitur),
      dipakai: db.prepare('SELECT COUNT(*) AS n FROM pesanan WHERE paket_kode = ?').get(p.kode).n,
    }));
    return [200, { paket: daftar }];
  });

  router.tambah('POST', '/app/api/admin/paket', async (req, res, ctx) => {
    const admin = wajibAdmin(ctx);
    const kode = kodeValid(ctx.body.kode, 'Kode paket');
    if (db.prepare('SELECT 1 FROM paket WHERE kode = ?').get(kode)) throw new HttpError(409, 'Kode paket sudah dipakai.', { kolom: 'kode' });
    const isi = rapikanPaket(ctx.body);
    db.prepare(`INSERT INTO paket (kode, nama, harga, masa_aktif_hari, batas_foto, fitur, aktif, urutan, diubah_pada)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(kode, isi.nama, isi.harga, isi.masa_aktif_hari, isi.batas_foto, isi.fitur || '[]', isi.aktif, isi.urutan, sekarang());
    catatAudit(db, admin, 'paket.buat', { targetJenis: 'paket', targetId: kode, detail: { kode, nama: isi.nama, harga: isi.harga, aktif: !!isi.aktif } });
    return [201, { paket: db.prepare('SELECT * FROM paket WHERE kode = ?').get(kode) }];
  });

  router.tambah('PUT', '/app/api/admin/paket/:kode', async (req, res, ctx) => {
    const admin = wajibAdmin(ctx);
    const ada = db.prepare('SELECT * FROM paket WHERE kode = ?').get(ctx.params.kode);
    if (!ada) throw new HttpError(404, 'Paket tidak ditemukan.');
    const isi = rapikanPaket(ctx.body, { sebagian: true });
    if (isi.aktif === 0) {
      const aktifLain = db.prepare('SELECT COUNT(*) AS n FROM paket WHERE aktif = 1 AND kode <> ?').get(ada.kode).n;
      if (aktifLain === 0) throw new HttpError(422, 'Minimal satu paket harus tetap aktif agar pelanggan bisa memilih paket.');
    }
    const kolom = Object.keys(isi);
    if (!kolom.length) throw new HttpError(422, 'Tidak ada perubahan yang dikirim.');
    const set = kolom.map((k) => `${k} = ?`).join(', ');
    db.prepare(`UPDATE paket SET ${set}, diubah_pada = ? WHERE kode = ?`).run(...kolom.map((k) => isi[k]), sekarang(), ada.kode);
    catatAudit(db, admin, 'paket.ubah', { targetJenis: 'paket', targetId: ada.kode, detail: { kode: ada.kode, nama: ada.nama, perubahan: isi } });
    return [200, { paket: db.prepare('SELECT * FROM paket WHERE kode = ?').get(ada.kode) }];
  });

  // ---------- Pesanan ----------
  router.tambah('GET', '/app/api/admin/pesanan', async (req, res, ctx) => {
    wajibAdmin(ctx);
    const opsi = opsiDaftar(ctx.query);
    const syarat = [];
    const nilai = [];
    if (opsi.q) {
      const pola = polaLike(opsi.q);
      syarat.push("(p.nomor LIKE ? ESCAPE '\\' OR u.nama LIKE ? ESCAPE '\\' OR u.email LIKE ? ESCAPE '\\' OR un.slug LIKE ? ESCAPE '\\' OR un.judul LIKE ? ESCAPE '\\')");
      nilai.push(pola, pola, pola, pola, pola);
    }
    if (opsi.status && opsi.status !== 'semua') {
      if (!STATUS_PESANAN.includes(opsi.status)) throw new HttpError(422, 'Status pesanan tidak dikenal.', { kolom: 'status' });
      syarat.push('(p.status = ? OR EXISTS (SELECT 1 FROM pembayaran pb WHERE pb.pesanan_id = p.id AND pb.status = ?))');
      nilai.push(opsi.status, opsi.status);
    }
    const klausa = syarat.length ? 'WHERE ' + syarat.join(' AND ') : '';
    const sumber = `FROM pesanan p JOIN pengguna u ON u.id = p.pengguna_id JOIN undangan un ON un.id = p.undangan_id ${klausa}`;
    const total = db.prepare(`SELECT COUNT(*) AS n ${sumber}`).get(...nilai).n;
    const posisi = posisiHalaman(opsi, total);
    const daftar = db.prepare(`SELECT p.*, u.nama AS pengguna_nama, u.email AS pengguna_email, un.slug AS undangan_slug, un.judul AS undangan_judul
      ${sumber} ORDER BY p.dibuat_pada DESC, p.id DESC LIMIT ? OFFSET ?`).all(...nilai, opsi.batas, posisi.offset)
      .map((o) => ({ ...pesananLengkap(db, o), pengguna_nama: o.pengguna_nama, pengguna_email: o.pengguna_email, undangan_slug: o.undangan_slug, undangan_judul: o.undangan_judul }));
    return [200, { pesanan: daftar, total, halaman: posisi.halaman, batas: opsi.batas, halaman_total: posisi.halaman_total }];
  });

  router.tambah('POST', '/app/api/admin/pesanan/:id/refund', async (req, res, ctx) => {
    const admin = wajibAdmin(ctx);
    const alasan = teks(ctx.body.alasan, 'Alasan pengembalian dana', { min: 5, maks: 200 });
    const order = refundOlehAdmin(db, ctx.params.id, alasan);
    db.prepare("UPDATE pesanan SET catatan = ? WHERE id = ?").run(`Dana dikembalikan (${admin.email}): ${alasan}`, order.id);
    catatAudit(db, admin, 'pesanan.refund', { targetJenis: 'pesanan', targetId: order.id, detail: { nomor: order.nomor, jumlah: order.harga, alasan } });
    await kirimNotifikasiRefund(db, konteks, req, order.id, alasan);
    return [200, { pesanan: pesananLengkap(db, db.prepare('SELECT * FROM pesanan WHERE id = ?').get(order.id)) }];
  });

  router.tambah('POST', '/app/api/admin/pesanan/:id/kedaluwarsa', async (req, res, ctx) => {
    const admin = wajibAdmin(ctx);
    const order = db.prepare('SELECT * FROM pesanan WHERE id = ?').get(ctx.params.id);
    if (!order) throw new HttpError(404, 'Pesanan tidak ditemukan.');
    if (order.status !== 'menunggu_bayar') throw new HttpError(409, 'Hanya pesanan yang menunggu pembayaran yang bisa dijadikan kedaluwarsa.');
    const waktu = sekarang();
    transaksi(db, () => {
      db.prepare("UPDATE pesanan SET status = 'kedaluwarsa', catatan = ?, diubah_pada = ? WHERE id = ?").run('Ditandai kedaluwarsa oleh admin.', waktu, order.id);
      db.prepare("UPDATE pembayaran SET status = 'kedaluwarsa', diubah_pada = ? WHERE pesanan_id = ? AND status = 'menunggu'").run(waktu, order.id);
      db.prepare("UPDATE undangan SET status = 'draf', diubah_pada = ? WHERE id = ? AND status = 'menunggu_bayar'").run(waktu, order.undangan_id);
    });
    catatAudit(db, admin, 'pesanan.kedaluwarsa', { targetJenis: 'pesanan', targetId: order.id, detail: { nomor: order.nomor } });
    return [200, { pesanan: pesananLengkap(db, db.prepare('SELECT * FROM pesanan WHERE id = ?').get(order.id)) }];
  });

  // ---------- Undangan & RSVP ----------
  router.tambah('GET', '/app/api/admin/undangan', async (req, res, ctx) => {
    wajibAdmin(ctx);
    const opsi = opsiDaftar(ctx.query);
    const syarat = [];
    const nilai = [];
    if (opsi.q) {
      const pola = polaLike(opsi.q);
      syarat.push("(un.slug LIKE ? ESCAPE '\\' OR un.judul LIKE ? ESCAPE '\\' OR u.nama LIKE ? ESCAPE '\\' OR u.email LIKE ? ESCAPE '\\' OR t.nama LIKE ? ESCAPE '\\')");
      nilai.push(pola, pola, pola, pola, pola);
    }
    const klausa = syarat.length ? 'WHERE ' + syarat.join(' AND ') : '';
    const sumber = `FROM undangan un JOIN pengguna u ON u.id = un.pengguna_id JOIN templat t ON t.id = un.templat_id ${klausa}`;
    const total = db.prepare(`SELECT COUNT(*) AS n ${sumber}`).get(...nilai).n;
    const posisi = posisiHalaman(opsi, total);
    const daftar = db.prepare(`SELECT un.id, un.slug, un.status, un.judul, un.aktif_sampai, un.dibuat_pada, u.nama AS pengguna_nama, u.email AS pengguna_email, t.kode AS templat_kode, t.nama AS templat_nama
      ${sumber} ORDER BY un.dibuat_pada DESC, un.id DESC LIMIT ? OFFSET ?`).all(...nilai, opsi.batas, posisi.offset);
    return [200, { undangan: daftar, total, halaman: posisi.halaman, batas: opsi.batas, halaman_total: posisi.halaman_total }];
  });

  router.tambah('GET', '/app/api/admin/undangan/:id/rsvp', async (req, res, ctx) => {
    wajibAdmin(ctx);
    const undangan = db.prepare('SELECT id, slug, judul FROM undangan WHERE id = ?').get(ctx.params.id);
    if (!undangan) throw new HttpError(404, 'Undangan tidak ditemukan.');
    return [200, { undangan, ringkasan: ringkasRsvp(db, undangan.id), daftar: daftarRsvp(db, undangan.id, 1000) }];
  });

  router.tambah('GET', '/app/api/admin/undangan/:id/rsvp.csv', async (req, res, ctx) => {
    wajibAdmin(ctx);
    const undangan = db.prepare('SELECT id, slug FROM undangan WHERE id = ?').get(ctx.params.id);
    if (!undangan) throw new HttpError(404, 'Undangan tidak ditemukan.');
    kirimCsv(res, `rsvp-${undangan.slug}.csv`, csvRsvp(semuaRsvp(db, undangan.id)));
    return null;
  });

  router.tambah('POST', '/app/api/admin/undangan/:id/rsvp/:rsvpId/sembunyikan', async (req, res, ctx) => {
    const admin = wajibAdmin(ctx);
    const undangan = db.prepare('SELECT id, slug FROM undangan WHERE id = ?').get(ctx.params.id);
    if (!undangan) throw new HttpError(404, 'Undangan tidak ditemukan.');
    const rsvp = aturSembunyiRsvp(db, undangan.id, ctx.params.rsvpId, ctx.body.sembunyikan);
    catatAudit(db, admin, rsvp.disembunyikan ? 'rsvp.sembunyikan' : 'rsvp.tampilkan', {
      targetJenis: 'rsvp', targetId: rsvp.id,
      detail: { undangan_id: undangan.id, slug: undangan.slug, nama: rsvp.nama },
    });
    return [200, { rsvp, ringkasan: ringkasRsvp(db, undangan.id) }];
  });

  router.tambah('DELETE', '/app/api/admin/undangan/:id/rsvp/:rsvpId', async (req, res, ctx) => {
    const admin = wajibAdmin(ctx);
    const undangan = db.prepare('SELECT id, slug FROM undangan WHERE id = ?').get(ctx.params.id);
    if (!undangan) throw new HttpError(404, 'Undangan tidak ditemukan.');
    const rsvp = ambilRsvp(db, undangan.id, ctx.params.rsvpId);
    hapusRsvp(db, undangan.id, ctx.params.rsvpId);
    catatAudit(db, admin, 'rsvp.hapus', {
      targetJenis: 'rsvp', targetId: ctx.params.rsvpId,
      detail: { undangan_id: undangan.id, slug: undangan.slug, nama: rsvp ? rsvp.nama : '' },
    });
    return [200, { ok: true, ringkasan: ringkasRsvp(db, undangan.id) }];
  });

  router.tambah('GET', '/app/api/admin/undangan/:id/templat/riwayat', async (req, res, ctx) => {
    wajibAdmin(ctx);
    const undangan = db.prepare('SELECT id FROM undangan WHERE id = ?').get(ctx.params.id);
    if (!undangan) throw new HttpError(404, 'Undangan tidak ditemukan.');
    return [200, { riwayat: riwayatTemplat(db, undangan.id) }];
  });

  /* Admin boleh mengganti templat undangan (termasuk yang sudah aktif) tanpa mengubah slug.
     Pilihan tema/gaya pelanggan di data.tampilan tetap dihormati; setiap perubahan dicatat di riwayat_templat. */
  router.tambah('PUT', '/app/api/admin/undangan/:id/templat', async (req, res, ctx) => {
    const admin = wajibAdmin(ctx);
    const undangan = db.prepare(`SELECT un.id, un.slug, un.templat_id, t.kode AS templat_kode
      FROM undangan un JOIN templat t ON t.id = un.templat_id WHERE un.id = ?`).get(ctx.params.id);
    if (!undangan) throw new HttpError(404, 'Undangan tidak ditemukan.');
    const kode = String(ctx.body.templat_kode == null ? '' : ctx.body.templat_kode).trim().toLowerCase();
    if (!kode || !POLA_KODE.test(kode) || kode.includes('--')) {
      throw new HttpError(422, 'Templat tidak valid.', { kolom: 'templat_kode' });
    }
    const templat = db.prepare('SELECT id, kode, nama FROM templat WHERE kode = ?').get(kode);
    if (!templat) throw new HttpError(422, 'Templat tidak ditemukan.', { kolom: 'templat_kode' });
    if (undangan.templat_id !== templat.id) {
      const waktu = sekarang();
      transaksi(db, () => {
        db.prepare(`INSERT INTO riwayat_templat (id, undangan_id, templat_lama_id, templat_baru_id, diubah_oleh, dibuat_pada)
          VALUES (?, ?, ?, ?, ?, ?)`).run(idBaru('rwt_'), undangan.id, undangan.templat_id || null, templat.id, admin.id, waktu);
        db.prepare('UPDATE undangan SET templat_id = ?, diubah_pada = ? WHERE id = ?').run(templat.id, waktu, undangan.id);
        catatAudit(db, admin, 'undangan.ganti_templat', {
          targetJenis: 'undangan', targetId: undangan.id,
          detail: { undangan_id: undangan.id, slug: undangan.slug, dari: undangan.templat_kode, ke: templat.kode },
        });
      });
    }
    return [200, {
      undangan: db.prepare(`SELECT un.id, un.slug, un.judul, un.status, t.id AS templat_id, t.kode AS templat_kode, t.nama AS templat_nama
        FROM undangan un JOIN templat t ON t.id = un.templat_id WHERE un.id = ?`).get(undangan.id),
      riwayat: riwayatTemplat(db, undangan.id),
    }];
  });

  // ---------- Audit admin ----------
  router.tambah('GET', '/app/api/admin/audit', async (req, res, ctx) => {
    wajibAdmin(ctx);
    const hasil = daftarAudit(db, {
      halaman: ctx.query.get('halaman'),
      batas: ctx.query.get('batas'),
      q: ctx.query.get('q') || '',
    });
    return [200, hasil];
  });

  // ---------- Akun admin ----------
  router.tambah('POST', '/app/api/admin/admin', async (req, res, ctx) => {
    const admin = wajibAdmin(ctx);
    const nama = teks(ctx.body.nama, 'Nama', { min: 2, maks: 80 });
    const email = emailValid(ctx.body.email);
    const sandi = sandiValid(ctx.body.sandi);
    if (sandi.length < 12) throw new HttpError(422, 'Kata sandi admin minimal 12 karakter.');
    if (db.prepare('SELECT 1 FROM pengguna WHERE email = ?').get(email)) throw new HttpError(409, 'Email ini sudah terdaftar.', { kolom: 'email' });
    const id = idBaru('usr_');
    db.prepare(`INSERT INTO pengguna (id, peran, nama, email, telepon, sandi_hash, dibuat_pada) VALUES (?, 'admin', ?, ?, NULL, ?, ?)`)
      .run(id, nama, email, hashSandi(sandi), sekarang());
    catatAudit(db, admin, 'admin.buat', { targetJenis: 'pengguna', targetId: id, detail: { email, nama } });
    return [201, { pengguna: { id, peran: 'admin', nama, email } }];
  });
}
