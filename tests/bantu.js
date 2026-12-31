/* Perlengkapan tes: database di memori, server di port acak, dan klien HTTP kecil. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { bukaDb, migrasi } from '../server/db.js';
import { seed } from '../server/seed.js';
import { buatServer } from '../server/index.js';
import { tandaTanganWebhook } from '../server/keamanan.js';

export const RAHASIA = 'rahasia-tes-undara';
export const RAHASIA_WEBHOOK = 'rahasia-webhook-tes';

export async function mulaiUji({ adminEmail = 'admin@undara.test', adminSandi = 'sandi-admin-panjang-123', modeDev = false, email = {} } = {}) {
  const db = bukaDb(':memory:');
  migrasi(db);
  seed(db, { adminEmail, adminSandi, adminNama: 'Admin Uji' });
  const folderUnggahan = fs.mkdtempSync(path.join(os.tmpdir(), 'undara-unggahan-'));
  const folderOutbox = fs.mkdtempSync(path.join(os.tmpdir(), 'undara-outbox-'));
  const { server, aplikasi } = buatServer({
    db, rahasia: RAHASIA, rahasiaWebhook: RAHASIA_WEBHOOK,
    folderStatis: 'tidak-ada-folder-statis', folderUnggahan, folderOutbox, modeDev,
    // Uji memakai outbox kecuali tes secara eksplisit menguji adapter HTTP.
    email: { apiKey: '', apiUrl: '', ...email },
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const dasar = `http://127.0.0.1:${port}`;

  async function minta(metode, jalur, { body, cookie, headers = {}, mentah } = {}) {
    const h = { ...headers };
    if (cookie) h.Cookie = cookie;
    let isi;
    if (mentah !== undefined) {
      isi = mentah;
      if (!h['Content-Type']) h['Content-Type'] = 'application/json';
    } else if (body !== undefined) {
      isi = JSON.stringify(body);
      if (!h['Content-Type']) h['Content-Type'] = 'application/json';
    } else if (metode !== 'GET' && !mentah) {
      isi = '{}';
      if (!h['Content-Type']) h['Content-Type'] = 'application/json';
    }
    if (!h['Content-Type'] && (metode !== 'GET' || body !== undefined)) h['Content-Type'] = 'application/json';
    const res = await fetch(dasar + jalur, { method: metode, headers: h, body: isi });
    const teks = await res.text();
    let json = null;
    try { json = teks ? JSON.parse(teks) : null; } catch { json = null; }
    const setCookie = res.headers.get('set-cookie') || '';
    const m = setCookie.match(/undara_sesi=([^;]*)/);
    const sesi = m ? `undara_sesi=${m[1]}` : '';
    return { status: res.status, json, teks, sesi, headers: res.headers };
  }

  async function daftar(nama, email, sandi = 'sandi-pelanggan-123') {
    const r = await minta('POST', '/app/api/auth/daftar', { body: { nama, email, sandi, setuju: true } });
    if (r.status !== 201) throw new Error('Gagal daftar: ' + r.teks);
    return { cookie: r.sesi, pengguna: r.json.pengguna };
  }

  async function masuk(email, sandi) {
    const r = await minta('POST', '/app/api/auth/masuk', { body: { email, sandi } });
    if (r.status !== 200) throw new Error('Gagal masuk: ' + r.teks);
    return { cookie: r.sesi, pengguna: r.json.pengguna };
  }

  return {
    db, server, aplikasi, dasar, minta, daftar, masuk, folderUnggahan, folderOutbox,
    tutup: async () => {
      await new Promise((r) => server.close(r));
      fs.rmSync(folderUnggahan, { recursive: true, force: true });
      fs.rmSync(folderOutbox, { recursive: true, force: true });
    },
  };
}

export function dataLengkap(ubah = {}) {
  return {
    judul: 'Undangan Rina & Dimas',
    deskripsi: 'Undangan pernikahan Rina dan Dimas.',
    mempelai: {
      wanita: { nama: 'Rina Lestari', panggilan: 'Rina', ortu: 'Putri Bapak Ahmad dan Ibu Sari' },
      pria: { nama: 'Dimas Pratama', panggilan: 'Dimas', ortu: 'Putra Bapak Budi dan Ibu Wati' },
    },
    acara: {
      tanggal: 'Sabtu, 12 Juni 2027',
      waktu: '2027-06-12T08:00:00+07:00',
      akad: { label: 'Akad', jam: '08.00 WIB' },
      resepsi: { label: 'Resepsi', jam: '11.00 WIB' },
      lokasi: 'Gedung Serbaguna Melati, Bandung',
    },
    kalender: [{ nama: 'Akad Nikah', mulai: '2027-06-12T08:00:00+07:00', selesai: '2027-06-12T10:00:00+07:00' }],
    cerita: [{ waktu: '2019', teks: 'Bertemu di kampus.' }],
    galeri: [{ src: '', alt: 'Foto 1' }],
    amplop: { bank: 'Bank Contoh', rekening: '1234567890', pemilik: 'Rina Lestari' },
    kontak: { nomorWA: '6281234567890' },
    catatan: 'Terima kasih.',
    ...ubah,
  };
}

/* Membuat undangan, mengisi data, checkout, dan membayar sampai aktif. Mengembalikan semua id penting. */
export async function buatUndanganAktif(t, cookie, { slug = '', paket = 'reguler', data = dataLengkap(), templat = 'kawung-marun' } = {}) {
  const buat = await t.minta('POST', '/app/api/undangan', { cookie, body: { templat_kode: templat, ...(slug ? { slug } : {}) } });
  if (buat.status !== 201) throw new Error('Gagal buat undangan: ' + buat.teks);
  const id = buat.json.undangan.id;
  const simpan = await t.minta('PUT', `/app/api/undangan/${id}`, { cookie, body: { data } });
  if (simpan.status !== 200) throw new Error('Gagal simpan undangan: ' + simpan.teks);
  const co = await t.minta('POST', `/app/api/undangan/${id}/checkout`, { cookie, body: { paket_kode: paket } });
  if (co.status !== 201) throw new Error('Gagal checkout: ' + co.teks);
  const referensi = co.json.pembayaran.referensi;
  const bayar = await t.minta('POST', `/app/api/pembayaran/${referensi}/simulasi`, { cookie, body: { tipe: 'berhasil' } });
  if (bayar.status !== 200) throw new Error('Gagal bayar: ' + bayar.teks);
  return { undanganId: id, slug: simpan.json.undangan.slug, pesananId: co.json.pesanan.id, referensi };
}

export function kirimWebhook(t, isi, rahasia = RAHASIA_WEBHOOK) {
  const mentah = typeof isi === 'string' ? isi : JSON.stringify(isi);
  return t.minta('POST', '/app/api/pembayaran/webhook', {
    mentah,
    headers: { 'X-Undara-Signature': tandaTanganWebhook(mentah, rahasia) },
  });
}
