/* Notifikasi email transaksional. Saat ini: pemberitahuan undangan aktif setelah pembayaran berhasil. */
import { asalPublik } from '../http.js';
import { kirimEmail } from './email.js';

const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

function tanggalWib(iso) {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '';
  const d = new Date(ms + 7 * 3600 * 1000);
  return `${d.getUTCDate()} ${BULAN[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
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
