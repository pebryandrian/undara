/* Notifikasi email transaksional: undangan aktif, refund pesanan, dan pengingat kedaluwarsa. */
import { asalPublik } from '../http.js';
import { kirimEmail } from './email.js';

const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

function tanggalWib(iso) {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '';
  const d = new Date(ms + 7 * 3600 * 1000);
  return `${d.getUTCDate()} ${BULAN[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

function rupiah(nilai) {
  const angka = Math.round(Number(nilai) || 0);
  return 'Rp' + String(angka).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/* Dipanggil setelah webhook/simulasi pembayaran benar-benar mengaktifkan undangan (bukan duplikat). */
export async function kirimNotifikasiUndanganAktif(db, konteks, req, referensi) {
  const baris = db.prepare(`SELECT p.nomor, p.paket_nama, p.harga, p.status AS pesanan_status, p.dibayar_pada,
      u.nama AS pengguna_nama, u.email AS pengguna_email,
      un.slug, un.judul, un.aktif_sampai, un.status AS undangan_status
    FROM pembayaran b
    JOIN pesanan p ON p.id = b.pesanan_id
    JOIN pengguna u ON u.id = p.pengguna_id
    JOIN undangan un ON un.id = p.undangan_id
    WHERE b.referensi = ?`).get(String(referensi || ''));
  if (!baris || baris.pesanan_status !== 'dibayar' || baris.undangan_status !== 'aktif') return { terkirim: false };
  const asal = asalPublik(req, { aman: konteks.aman, urlPublik: konteks.urlPublik });
  const judul = (baris.judul || 'Undangan Pernikahan').trim();
  const tautan = `${asal}/u/${baris.slug}`;
  const sampai = tanggalWib(baris.aktif_sampai);
  const teks = [
    `Halo ${baris.pengguna_nama},`,
    '',
    `Pembayaran pesanan ${baris.nomor} (${baris.paket_nama}) sudah kami terima.`,
    `Undangan "${judul}" sudah aktif${sampai ? ` sampai ${sampai}` : ''}.`,
    '',
    'Tautan undangan untuk tamu:',
    tautan,
    '',
    `Kelola undanganmu di ${asal}/dashboard`,
    '',
    'Terima kasih,',
    'Undara',
  ].join('\n');
  const hasil = await kirimEmail(konteks, {
    ke: baris.pengguna_email,
    subjek: `Undangan "${judul}" sudah aktif — Undara`,
    teks,
  });
  return { terkirim: hasil.cara !== 'gagal', cara: hasil.cara };
}

/* Dipanggil admin setelah refund berhasil diproses (status pesanan dikembalikan). */
export async function kirimNotifikasiRefund(db, konteks, req, pesananId, alasan = '') {
  const baris = db.prepare(`SELECT p.nomor, p.paket_nama, p.harga, p.status, p.pengguna_id,
      u.nama AS pengguna_nama, u.email AS pengguna_email, un.slug, un.judul
    FROM pesanan p
    JOIN pengguna u ON u.id = p.pengguna_id
    JOIN undangan un ON un.id = p.undangan_id
    WHERE p.id = ?`).get(String(pesananId || ''));
  if (!baris || baris.status !== 'dikembalikan') return { terkirim: false };
  const asal = asalPublik(req, { aman: konteks.aman, urlPublik: konteks.urlPublik });
  const judul = (baris.judul || 'Undangan Pernikahan').trim();
  const teks = [
    `Halo ${baris.pengguna_nama},`,
    '',
    `Pengembalian dana untuk pesanan ${baris.nomor} (${baris.paket_nama}, ${rupiah(baris.harga)}) sudah kami proses.`,
    `Undangan "${judul}" (${asal}/u/${baris.slug}) tidak lagi aktif.`,
    alasan ? `Alasan: ${alasan}` : '',
    '',
    'Bila kamu ingin mengaktifkan undangan lagi, buat pesanan baru dari dashboard atau hubungi kami bila ada pertanyaan.',
    `${asal}/dashboard`,
    '',
    'Terima kasih,',
    'Undara',
  ].filter((b, i, arr) => b !== '' || (i > 0 && arr[i - 1] !== '')).join('\n');
  const hasil = await kirimEmail(konteks, {
    ke: baris.pengguna_email,
    subjek: `Refund pesanan ${baris.nomor} sudah diproses — Undara`,
    teks,
  });
  return { terkirim: hasil.cara !== 'gagal', cara: hasil.cara };
}

/* Undangan aktif yang akan berakhir dalam `hari` hari dan belum pernah diingatkan untuk masa aktif ini. */
export function daftarUndanganAkanKedaluwarsa(db, { hari = 3, sekarangWaktu = new Date() } = {}) {
  const waktu = sekarangWaktu.toISOString();
  const batas = new Date(sekarangWaktu.getTime() + Math.max(0, Number(hari) || 0) * 86400 * 1000).toISOString();
  return db.prepare(`SELECT un.id, un.slug, un.judul, un.aktif_sampai,
      u.nama AS pengguna_nama, u.email AS pengguna_email
    FROM undangan un JOIN pengguna u ON u.id = un.pengguna_id
    WHERE un.status = 'aktif' AND un.aktif_sampai IS NOT NULL AND un.aktif_sampai > ? AND un.aktif_sampai <= ?
      AND (un.pengingat_kedaluwarsa_untuk IS NULL OR un.pengingat_kedaluwarsa_untuk <> un.aktif_sampai)
    ORDER BY un.aktif_sampai ASC, un.id ASC`).all(waktu, batas);
}

/* Mengirim pengingat sekali per masa aktif undangan; email gagal tidak ditandai agar bisa dicoba lagi. */
export async function kirimPengingatKedaluwarsa(db, konteks, { hari = 3, kering = false, sekarangWaktu = new Date() } = {}) {
  const daftar = daftarUndanganAkanKedaluwarsa(db, { hari, sekarangWaktu });
  const asal = asalPublik(null, { aman: konteks.aman, urlPublik: konteks.urlPublik });
  const hasil = [];
  for (const baris of daftar) {
    const judul = (baris.judul || 'Undangan Pernikahan').trim();
    const sampai = tanggalWib(baris.aktif_sampai);
    const teks = [
      `Halo ${baris.pengguna_nama},`,
      '',
      `Undangan "${judul}" akan berakhir pada ${sampai}.`,
      `Setelah tanggal tersebut, tautan ${asal}/u/${baris.slug} tidak lagi bisa dibuka tamu.`,
      '',
      'Bila ingin memperpanjang, buat pesanan baru dari dashboard sebelum masa aktif habis:',
      `${asal}/dashboard`,
      '',
      'Terima kasih,',
      'Undara',
    ].join('\n');
    let terkirim = false;
    let cara = 'kering';
    if (!kering) {
      const kirim = await kirimEmail(konteks, {
        ke: baris.pengguna_email,
        subjek: `Undangan "${judul}" akan segera berakhir — Undara`,
        teks,
      });
      terkirim = kirim.cara !== 'gagal';
      cara = kirim.cara;
      if (terkirim) {
        db.prepare(`UPDATE undangan SET pengingat_kedaluwarsa_pada = ?, pengingat_kedaluwarsa_untuk = ?
          WHERE id = ? AND aktif_sampai = ?`).run(sekarangWaktu.toISOString(), baris.aktif_sampai, baris.id, baris.aktif_sampai);
      }
    }
    hasil.push({
      undangan_id: baris.id, slug: baris.slug, email: baris.pengguna_email,
      aktif_sampai: baris.aktif_sampai, terkirim, cara,
    });
  }
  return {
    hari: Number(hari) || 0,
    kering: !!kering,
    diperiksa: daftar.length,
    terkirim: hasil.filter((h) => h.terkirim).length,
    daftar: hasil,
  };
}
