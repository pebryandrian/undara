/* Uji E2E lewat HTTP terhadap server hasil build: mendaftar, mengisi undangan, memilih templat
   bergantian, checkout, membayar sandbox, membuka undangan tamu, dan mengirim RSVP. */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { bukaDb, migrasi, AKAR } from '../server/db.js';
import { seed } from '../server/seed.js';
import { buatServer } from '../server/index.js';

const folderDist = path.join(AKAR, 'dist');
const adaBuild = fs.existsSync(path.join(folderDist, 'index.html'));
const folderOutbox = fs.mkdtempSync(path.join(os.tmpdir(), 'undara-e2e-outbox-'));
let server, dasar, db;

before(async () => {
  if (!adaBuild) return;
  db = bukaDb(':memory:');
  migrasi(db);
  seed(db);
  ({ server } = buatServer({ db, folderStatis: folderDist, folderOutbox, email: { apiKey: '', apiUrl: '' } }));
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  dasar = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  if (server) await new Promise((r) => server.close(r));
  fs.rmSync(folderOutbox, { recursive: true, force: true });
});

async function klien() {
  let cookie = '';
  async function panggil(metode, jalur, body) {
    const headers = {};
    if (cookie) headers.Cookie = cookie;
    let isi;
    if (body !== undefined) { headers['Content-Type'] = 'application/json'; isi = JSON.stringify(body); }
    const res = await fetch(dasar + jalur, { method: metode, headers, body: isi });
    const teks = await res.text();
    let json = null;
    try { json = teks ? JSON.parse(teks) : null; } catch { json = null; }
    const m = (res.headers.get('set-cookie') || '').match(/undara_sesi=([^;]*)/);
    if (m) cookie = m[1] ? `undara_sesi=${m[1]}` : '';
    return { status: res.status, json, teks };
  }
  return { panggil, get cookie() { return cookie; } };
}

test('alur pelanggan ujung ke ujung lewat server hasil build', { skip: !adaBuild }, async () => {
  const k = await klien();
  const daftar = await k.panggil('POST', '/app/api/auth/daftar', { nama: 'Rina Lestari', email: 'rina@contoh.com', sandi: 'sandi-rina-123', setuju: true });
  assert.equal(daftar.status, 201);
  assert.ok(k.cookie.startsWith('undara_sesi='));

  // Undangan baru dari templat pertama -> ganti templat ke Senja Ungu sebelum checkout
  const dibuat = await k.panggil('POST', '/app/api/undangan', { templat_kode: 'kawung-marun', slug: 'rina-dimas' });
  assert.equal(dibuat.status, 201);
  const id = dibuat.json.undangan.id;
  assert.equal(dibuat.json.undangan.status, 'draf');
  assert.equal(dibuat.json.undangan.slug, 'rina-dimas');

  const data = {
    judul: 'Undangan Rina & Dimas',
    mempelai: { wanita: { nama: 'Rina Lestari', panggilan: 'Rina', ortu: 'Putri Bapak Ahmad' }, pria: { nama: 'Dimas Pratama', panggilan: 'Dimas', ortu: 'Putra Bapak Budi' } },
    acara: { tanggal: 'Sabtu, 12 Juni 2027', waktu: '2027-06-12T08:00:00+07:00', akad: { label: 'Akad', jam: '08.00 WIB' }, resepsi: { label: 'Resepsi', jam: '11.00 WIB' }, lokasi: 'Bandung' },
    cerita: [{ waktu: '2019', teks: 'Bertemu di kampus.' }],
    galeri: [{ src: 'https://contoh.com/foto-1.jpg', alt: 'Foto satu' }, { src: 'https://contoh.com/foto-2.jpg', alt: 'Foto dua' }],
    amplop: { bank: 'Bank Contoh', rekening: '1234567890', pemilik: 'Rina Lestari' },
    kontak: { nomorWA: '6281234567890' }, catatan: 'Terima kasih.',
  };
  const simpan = await k.panggil('PUT', `/app/api/undangan/${id}`, { data });
  assert.equal(simpan.status, 200);
  assert.equal(simpan.json.undangan.data.mempelai.wanita.panggilan, 'Rina');

  // Ubah templat ke tema lain (masih draf) dan slug sebelum aktif
  const gantiTema = await db.prepare("SELECT id FROM templat WHERE kode = 'senja-ungu'").get();
  assert.equal((await k.panggil('PUT', `/app/api/undangan/${id}`, { slug: 'rina-dimas-2027' })).status, 200);
  db.prepare('UPDATE undangan SET templat_id = ? WHERE id = ?').run(gantiTema.id, id);
  const cekTema = await k.panggil('GET', `/app/api/undangan/${id}`);
  assert.equal(cekTema.json.undangan.templat_kode, 'senja-ungu');

  // 2 foto https terisi, jadi paket Reguler (batas 2 foto) cukup
  const pratinjau = await k.panggil('POST', `/app/api/undangan/${id}/checkout/pratinjau`, { paket_kode: 'reguler' });
  assert.equal(pratinjau.status, 200);
  assert.equal(pratinjau.json.foto_terisi, 2);
  assert.equal(pratinjau.json.bisa_bayar, true);

  const co = await k.panggil('POST', `/app/api/undangan/${id}/checkout`, { paket_kode: 'reguler' });
  assert.equal(co.status, 201);
  assert.equal(co.json.pesanan.harga, 99000);
  assert.equal(co.json.pembayaran.status, 'menunggu');
  const referensi = co.json.pembayaran.referensi;

  // Belum bisa dibuka tamu
  assert.equal((await k.panggil('GET', '/app/api/undangan/rina-dimas-2027/publik')).status, 404);

  // Bayar sandbox
  const bayar = await k.panggil('POST', `/app/api/pembayaran/${referensi}/simulasi`, { tipe: 'berhasil' });
  assert.equal(bayar.status, 200);
  assert.equal(bayar.json.status, 'berhasil');

  // Halaman tamu & halaman statis bisa dibuka
  const halamanTamu = await fetch(dasar + '/u/rina-dimas-2027');
  assert.equal(halamanTamu.status, 200);
  const htmlTamu = await halamanTamu.text();
  assert.match(htmlTamu, /<title>Undangan Rina &amp; Dimas<\/title>/, 'judul halaman tamu dari data undangan');
  assert.match(htmlTamu, /property="og:title" content="Undangan Rina &amp; Dimas"/, 'og:title');
  assert.match(htmlTamu, /property="og:image" content="https:\/\/contoh\.com\/foto-1\.jpg"/, 'og:image dari galeri pertama');
  assert.match(htmlTamu, /property="og:url" content="http:\/\/127\.0\.0\.1:\d+\/u\/rina-dimas-2027"/, 'og:url absolut');
  assert.match(htmlTamu, /name="twitter:card" content="summary_large_image"/, 'twitter card');
  // Slug draf/tidak dikenal tidak mendapat meta undangan
  const htmlAsing = await (await fetch(dasar + '/u/rina-dimas')).text();
  assert.doesNotMatch(htmlAsing, /property="og:title"/, 'slug draf tanpa og:title');
  const publik = await (await fetch(dasar + '/app/api/undangan/rina-dimas-2027/publik')).json();
  assert.equal(publik.templat.kode, 'senja-ungu');
  assert.equal(publik.tema.nama, 'Senja Ungu Romantis');
  assert.equal(publik.data.galeri[0].src, 'https://contoh.com/foto-1.jpg');

  // Tamu tanpa akun mengirim RSVP
  const tamu = await klien();
  const rsvp = await tamu.panggil('POST', '/app/api/undangan/rina-dimas-2027/rsvp', { nama: 'Budi Santoso', kehadiran: 'hadir', jumlah_tamu: 2, ucapan: 'Selamat berbahagia!' });
  assert.equal(rsvp.status, 201);
  assert.equal(rsvp.json.ringkasan.hadir, 1);

  // Pemilik melihat RSVP di dashboard; bukan pemilik ditolak
  const rekap = await k.panggil('GET', `/app/api/undangan/${id}/rsvp`);
  assert.equal(rekap.json.daftar[0].nama, 'Budi Santoso');
  const lain = await klien();
  await lain.panggil('POST', '/app/api/auth/daftar', { nama: 'Orang Lain', email: 'lain@contoh.com', sandi: 'sandi-lain-123', setuju: true });
  assert.equal((await lain.panggil('GET', `/app/api/undangan/${id}/rsvp`)).status, 404);
  assert.equal((await lain.panggil('GET', `/app/api/pesanan/${co.json.pesanan.id}`)).status, 404);

  // Setelah aktif, slug terkunci
  assert.equal((await k.panggil('PUT', `/app/api/undangan/${id}`, { slug: 'slug-baru' })).status, 409);
});

test('undangan aktif tanpa foto memakai gambar Open Graph bawaan 1200×630', { skip: !adaBuild }, async () => {
  const k = await klien();
  const daftar = await k.panggil('POST', '/app/api/auth/daftar', { nama: 'Tamu Tanpa Foto', email: 'tanpafoto@contoh.com', sandi: 'sandi-foto-123', setuju: true });
  assert.equal(daftar.status, 201);
  const buat = await k.panggil('POST', '/app/api/undangan', { templat_kode: 'kawung-marun', slug: 'tanpa-foto-2027' });
  assert.equal(buat.status, 201);
  const id = buat.json.undangan.id;
  const data = {
    judul: 'Undangan Tanpa Foto',
    mempelai: { wanita: { nama: 'Ayu Lestari', panggilan: 'Ayu', ortu: 'Bapak Ahmad' }, pria: { nama: 'Bima Pratama', panggilan: 'Bima', ortu: 'Bapak Budi' } },
    acara: { tanggal: 'Minggu, 20 Juni 2027', waktu: '2027-06-20T09:00:00+07:00', akad: { label: 'Akad', jam: '09.00 WIB' }, resepsi: { label: 'Resepsi', jam: '11.00 WIB' }, lokasi: 'Bandung' },
    galeri: [{ src: '', alt: 'Foto 1' }],
    kontak: { nomorWA: '6281234567890' },
  };
  assert.equal((await k.panggil('PUT', `/app/api/undangan/${id}`, { data })).status, 200);
  const co = await k.panggil('POST', `/app/api/undangan/${id}/checkout`, { paket_kode: 'reguler' });
  assert.equal(co.status, 201);
  const bayar = await k.panggil('POST', `/app/api/pembayaran/${co.json.pembayaran.referensi}/simulasi`, { tipe: 'berhasil' });
  assert.equal(bayar.status, 200);

  const html = await (await fetch(dasar + '/u/tanpa-foto-2027')).text();
  assert.match(html, new RegExp(`property="og:image" content="${dasar.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/og-undara\\.jpg"`));
  assert.match(html, /property="og:image:alt" content="Undara — undangan pernikahan digital"/);
  assert.match(html, /name="twitter:card" content="summary_large_image"/);
  assert.match(html, new RegExp(`name="twitter:image" content="${dasar.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/og-undara\\.jpg"`));
  const gambar = await fetch(dasar + '/og-undara.jpg');
  assert.equal(gambar.status, 200);
  assert.equal(gambar.headers.get('content-type'), 'image/jpeg');
  const bita = Buffer.from(await gambar.arrayBuffer());
  assert.equal(bita[0], 0xff);
  assert.equal(bita[1], 0xd8);
});
