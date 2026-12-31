/* Rute pelanggan. Isolasi data: setiap query memakai pengguna_id dari sesi, tidak pernah dari input. */
import { HttpError } from '../http.js';
import { sekarang, idBaru, acakHex, transaksi } from '../db.js';
import { teks } from '../validasi.js';
import {
  dataAwal, rapikanDataUndangan, periksaKelengkapan, pastikanSlugBebas, slugOtomatis, rapikanBaris,
} from '../layanan/undangan.js';
import {
  ambilUndanganMilik, ambilPesananMilik, pesananLengkap, pesananLengkapDenganPembayaran,
  buatPesanan, batalkanPesanan, daftarPesananMilik, kedaluwarsakanPesanan, hitungFotoTerisi, hapusUndanganMilik,
} from '../layanan/pesanan.js';
import { buatPembayaranSandbox, ambilPembayaran, payloadWebhook, prosesWebhook } from '../layanan/pembayaran.js';
import { ringkasRsvp, daftarRsvp, semuaRsvp, aturSembunyiRsvp, hapusRsvp } from '../layanan/rsvp.js';
import { csvRsvp, kirimCsv } from '../layanan/csv.js';
import { kirimNotifikasiUndanganAktif } from '../layanan/notifikasi.js';
import { kedaluwarsakanUndangan, bacaFitur } from './publik.js';

const WAJIB_PELANGGAN = (ctx) => {
  if (!ctx.pengguna) throw new HttpError(401, 'Silakan masuk terlebih dahulu.');
  if (ctx.pengguna.peran !== 'pelanggan' && ctx.pengguna.peran !== 'admin') throw new HttpError(403, 'Akun ini tidak bisa memakai fitur pelanggan.');
  return ctx.pengguna;
};

const MAKS_UNDANGAN_PER_PENGGUNA = 20;

export function daftarkanRute(router, { db, konteks }) {
  function detailUndangan(penggunaId, undanganId) {
    kedaluwarsakanUndangan(db);
    kedaluwarsakanPesanan(db);
    const undangan = ambilUndanganMilik(db, penggunaId, undanganId);
    const pesananAktif = db.prepare("SELECT id, nomor, paket_kode, paket_nama, harga, status, kedaluwarsa_pada FROM pesanan WHERE undangan_id = ? AND pengguna_id = ? ORDER BY dibuat_pada DESC LIMIT 1")
      .get(undangan.id, penggunaId);
    return { ...undangan, pesanan_terakhir: pesananAktif || null, ringkasan_rsvp: ringkasRsvp(db, undangan.id) };
  }

  router.tambah('GET', '/app/api/undangan', async (req, res, ctx) => {
    const pengguna = WAJIB_PELANGGAN(ctx);
    kedaluwarsakanUndangan(db);
    kedaluwarsakanPesanan(db);
    const rows = db.prepare(`SELECT u.*, t.kode AS templat_kode, t.nama AS templat_nama, t.tema AS tema, t.gaya AS templat_gaya
      FROM undangan u JOIN templat t ON t.id = u.templat_id
      WHERE u.pengguna_id = ? ORDER BY u.diubah_pada DESC, u.id DESC`).all(pengguna.id);
    const daftar = rows.map((r) => {
      const u = rapikanBaris(r);
      const pesanan = db.prepare("SELECT id, nomor, paket_kode, paket_nama, harga, status, kedaluwarsa_pada FROM pesanan WHERE undangan_id = ? AND pengguna_id = ? ORDER BY dibuat_pada DESC LIMIT 1").get(u.id, pengguna.id);
      return { ...u, pesanan_terakhir: pesanan || null, ringkasan_rsvp: ringkasRsvp(db, u.id) };
    });
    return [200, { undangan: daftar }];
  });

  router.tambah('POST', '/app/api/undangan', async (req, res, ctx) => {
    const pengguna = WAJIB_PELANGGAN(ctx);
    const templatKode = teks(ctx.body.templat_kode, 'Templat', { min: 1, maks: 60 });
    const templat = db.prepare('SELECT * FROM templat WHERE kode = ? AND aktif = 1').get(templatKode);
    if (!templat) throw new HttpError(422, 'Templat yang dipilih tidak tersedia. Pilih templat lain di galeri.', { kolom: 'templat_kode' });
    const jumlah = db.prepare('SELECT COUNT(*) AS n FROM undangan WHERE pengguna_id = ?').get(pengguna.id).n;
    if (jumlah >= MAKS_UNDANGAN_PER_PENGGUNA) throw new HttpError(409, `Satu akun memuat hingga ${MAKS_UNDANGAN_PER_PENGGUNA} undangan. Hapus atau selesaikan undangan lama dulu.`);
    const slugDiminta = ctx.body.slug == null ? '' : String(ctx.body.slug).trim();
    const slug = slugDiminta ? pastikanSlugBebas(db, slugDiminta.toLowerCase()) : slugOtomatis(db, templat.kode, acakHex);
    const waktu = sekarang();
    const id = idBaru('und_');
    db.prepare(`INSERT INTO undangan (id, pengguna_id, templat_id, slug, status, data, judul, aktif_sampai, dibuat_pada, diubah_pada)
      VALUES (?, ?, ?, ?, 'draf', ?, '', NULL, ?, ?)`).run(id, pengguna.id, templat.id, slug, JSON.stringify(dataAwal()), waktu, waktu);
    return [201, { undangan: detailUndangan(pengguna.id, id) }];
  });

  router.tambah('GET', '/app/api/undangan/:id', async (req, res, ctx) => {
    const pengguna = WAJIB_PELANGGAN(ctx);
    return [200, { undangan: detailUndangan(pengguna.id, ctx.params.id) }];
  });

  router.tambah('PUT', '/app/api/undangan/:id', async (req, res, ctx) => {
    const pengguna = WAJIB_PELANGGAN(ctx);
    kedaluwarsakanUndangan(db);
    kedaluwarsakanPesanan(db);
    // Tidak ada perubahan yang aman dikirim: tolak agar kesalahan klien ketahuan.
  if (ctx.body.data === undefined && ctx.body.slug === undefined) throw new HttpError(422, 'Tidak ada perubahan yang dikirim.');
  const hasil = transaksi(db, () => {
      const undangan = ambilUndanganMilik(db, pengguna.id, ctx.params.id);
      if (undangan.status === 'nonaktif') throw new HttpError(409, 'Undangan ini nonaktif dan tidak bisa diubah. Hubungi admin bila perlu diaktifkan kembali.');

      // `data` opsional: bila tidak dikirim, isi undangan yang tersimpan tidak diubah.
      let data = undangan.data;
      if (ctx.body.data !== undefined) {
        const rapi = rapikanDataUndangan(ctx.body.data);
        if (rapi.galat.length) throw new HttpError(422, rapi.galat[0].pesan, { galat: rapi.galat, kolom: rapi.galat[0].kolom });
        data = rapi.data;
      }

      // Batas foto mengikuti paket yang sedang dipakai (jika ada).
      const pesanan = db.prepare("SELECT * FROM pesanan WHERE undangan_id = ? AND pengguna_id = ? AND status IN ('menunggu_bayar', 'dibayar') ORDER BY dibuat_pada DESC LIMIT 1")
        .get(undangan.id, pengguna.id);
      if (pesanan) {
        const foto = hitungFotoTerisi(data);
        if (foto > pesanan.batas_foto) {
          throw new HttpError(422, `Paket ${pesanan.paket_nama} memuat hingga ${pesanan.batas_foto} foto. Kurangi foto menjadi ${pesanan.batas_foto} atau pilih paket lebih tinggi.`, { kolom: 'galeri' });
        }
      }

      const slugLama = undangan.slug;
      let slugBaru = slugLama;
      if (ctx.body.slug != null && String(ctx.body.slug).trim().toLowerCase() !== slugLama) {
        if (undangan.status === 'aktif') {
          throw new HttpError(409, 'Alamat undangan yang sudah aktif tidak bisa diganti karena tautan sudah dibagikan ke tamu.', { kolom: 'slug' });
        }
        slugBaru = pastikanSlugBebas(db, String(ctx.body.slug).trim().toLowerCase(), undangan.id);
      }

      const judul = data.judul || `Undangan ${data.mempelai.wanita.panggilan || 'Mempelai'} & ${data.mempelai.pria.panggilan || 'Mempelai'}`.trim();
      const waktu = sekarang();
      db.prepare('UPDATE undangan SET data = ?, judul = ?, slug = ?, diubah_pada = ? WHERE id = ? AND pengguna_id = ?')
        .run(JSON.stringify(data), judul, slugBaru, waktu, undangan.id, pengguna.id);
      return detailUndangan(pengguna.id, undangan.id);
    });
    return [200, { undangan: hasil }];
  });

  router.tambah('DELETE', '/app/api/undangan/:id', async (req, res, ctx) => {
    const pengguna = WAJIB_PELANGGAN(ctx);
    const dihapus = hapusUndanganMilik(db, pengguna.id, ctx.params.id);
    return [200, { ok: true, dihapus }];
  });

  router.tambah('GET', '/app/api/undangan/:id/rsvp', async (req, res, ctx) => {
    const pengguna = WAJIB_PELANGGAN(ctx);
    const undangan = ambilUndanganMilik(db, pengguna.id, ctx.params.id);
    return [200, { ringkasan: ringkasRsvp(db, undangan.id), daftar: daftarRsvp(db, undangan.id, 500) }];
  });

  router.tambah('GET', '/app/api/undangan/:id/rsvp.csv', async (req, res, ctx) => {
    const pengguna = WAJIB_PELANGGAN(ctx);
    const undangan = ambilUndanganMilik(db, pengguna.id, ctx.params.id);
    kirimCsv(res, `rsvp-${undangan.slug}.csv`, csvRsvp(semuaRsvp(db, undangan.id)));
    return null;
  });

  router.tambah('POST', '/app/api/undangan/:id/rsvp/:rsvpId/sembunyikan', async (req, res, ctx) => {
    const pengguna = WAJIB_PELANGGAN(ctx);
    const undangan = ambilUndanganMilik(db, pengguna.id, ctx.params.id);
    const rsvp = aturSembunyiRsvp(db, undangan.id, ctx.params.rsvpId, ctx.body.sembunyikan);
    return [200, { rsvp, ringkasan: ringkasRsvp(db, undangan.id) }];
  });

  router.tambah('DELETE', '/app/api/undangan/:id/rsvp/:rsvpId', async (req, res, ctx) => {
    const pengguna = WAJIB_PELANGGAN(ctx);
    const undangan = ambilUndanganMilik(db, pengguna.id, ctx.params.id);
    hapusRsvp(db, undangan.id, ctx.params.rsvpId);
    return [200, { ok: true, ringkasan: ringkasRsvp(db, undangan.id) }];
  });

  // ---------- Checkout & pesanan ----------

  /* Pra-tinjau checkout: menampilkan jumlah foto yang akan terpakai dan peringatan batas paket
     tanpa membuat pesanan. */
  router.tambah('POST', '/app/api/undangan/:id/checkout/pratinjau', async (req, res, ctx) => {
    const pengguna = WAJIB_PELANGGAN(ctx);
    const undangan = ambilUndanganMilik(db, pengguna.id, ctx.params.id);
    const kodePaket = teks(ctx.body.paket_kode, 'Paket', { min: 1, maks: 40 });
    const paket = db.prepare('SELECT kode, nama, harga, masa_aktif_hari, batas_foto, fitur FROM paket WHERE kode = ? AND aktif = 1').get(kodePaket);
    if (!paket) throw new HttpError(422, 'Paket yang dipilih tidak tersedia. Pilih paket lain.', { kolom: 'paket' });
    const foto = hitungFotoTerisi(undangan.data);
    const kurang = periksaKelengkapan(undangan.data);
    return [200, {
      paket: { ...paket, fitur: bacaFitur(paket.fitur) },
      foto_terisi: foto,
      melebihi_batas_foto: foto > paket.batas_foto,
      kurang,
      bisa_bayar: kurang.length === 0 && foto <= paket.batas_foto && undangan.status !== 'aktif' && undangan.status !== 'nonaktif',
    }];
  });

  router.tambah('POST', '/app/api/undangan/:id/checkout', async (req, res, ctx) => {
    const pengguna = WAJIB_PELANGGAN(ctx);
    const kodePaket = teks(ctx.body.paket_kode, 'Paket', { min: 1, maks: 40 });
    const { pesanan, pakaiUlang } = buatPesanan(db, pengguna.id, ctx.params.id, kodePaket);
    const pembayaran = buatPembayaranSandbox(db, pesanan);
    return [pakaiUlang ? 200 : 201, { pesanan: pesananLengkap(db, pesanan), pembayaran, pakai_ulang: pakaiUlang }];
  });

  router.tambah('GET', '/app/api/pesanan', async (req, res, ctx) => {
    const pengguna = WAJIB_PELANGGAN(ctx);
    const daftar = daftarPesananMilik(db, pengguna.id).map((o) => pesananLengkapDenganPembayaran(db, o));
    return [200, { pesanan: daftar }];
  });

  router.tambah('GET', '/app/api/pesanan/:id', async (req, res, ctx) => {
    const pengguna = WAJIB_PELANGGAN(ctx);
    kedaluwarsakanPesanan(db);
    kedaluwarsakanUndangan(db);
    const order = ambilPesananMilik(db, pengguna.id, ctx.params.id);
    const lengkap = pesananLengkapDenganPembayaran(db, order);
    const undangan = db.prepare('SELECT id, slug, status, aktif_sampai, judul, data FROM undangan WHERE id = ? AND pengguna_id = ?').get(order.undangan_id, pengguna.id);
    return [200, {
      pesanan: lengkap,
      undangan: undangan ? { id: undangan.id, slug: undangan.slug, status: undangan.status, aktif_sampai: undangan.aktif_sampai, judul: undangan.judul } : null,
    }];
  });

  router.tambah('POST', '/app/api/pesanan/:id/bayar', async (req, res, ctx) => {
    const pengguna = WAJIB_PELANGGAN(ctx);
    kedaluwarsakanPesanan(db);
    const order = ambilPesananMilik(db, pengguna.id, ctx.params.id);
    if (order.status !== 'menunggu_bayar') throw new HttpError(409, 'Pesanan ini tidak sedang menunggu pembayaran.');
    const pembayaran = buatPembayaranSandbox(db, order);
    return [200, { pembayaran }];
  });

  router.tambah('POST', '/app/api/pesanan/:id/batal', async (req, res, ctx) => {
    const pengguna = WAJIB_PELANGGAN(ctx);
    const order = batalkanPesanan(db, pengguna.id, ctx.params.id);
    return [200, { pesanan: pesananLengkap(db, order) }];
  });

  /* Simulasi gateway sandbox: membuat event webhook bertanda tangan lalu memprosesnya lewat jalur yang
     sama dengan webhook sungguhan. Hanya pemilik pembayaran yang boleh memicunya. */
  router.tambah('POST', '/app/api/pembayaran/:referensi/simulasi', async (req, res, ctx) => {
    const pengguna = WAJIB_PELANGGAN(ctx);
    const bayar = ambilPembayaran(db, ctx.params.referensi, { penggunaId: pengguna.id });
    const tipe = String(ctx.body.tipe || 'berhasil');
    if (!['berhasil', 'gagal', 'kedaluwarsa'].includes(tipe)) throw new HttpError(422, 'Aksi simulasi tidak dikenal.');
    if (tipe === 'berhasil') {
      if (bayar.status === 'berhasil') return [200, { diproses: false, duplikat: true, status: 'berhasil' }];
      const isi = payloadWebhook(bayar.referensi, 'pembayaran.berhasil', { jumlah: bayar.jumlah });
      const hasil = prosesWebhook(db, Buffer.from(isi, 'utf8'), konteks.tandaTangan(isi), konteks.rahasiaWebhook);
      if (hasil && hasil.diproses && hasil.status === 'berhasil' && hasil.aktif_sampai) {
        await kirimNotifikasiUndanganAktif(db, konteks, req, bayar.referensi);
      }
      return [200, hasil];
    }
    const tipeEvent = tipe === 'gagal' ? 'pembayaran.gagal' : 'pembayaran.kedaluwarsa';
    const isi = payloadWebhook(bayar.referensi, tipeEvent, { alasan: 'Disimulasikan di mode sandbox.' });
    const hasil = prosesWebhook(db, Buffer.from(isi, 'utf8'), konteks.tandaTangan(isi), konteks.rahasiaWebhook);
    return [200, hasil];
  });
}
