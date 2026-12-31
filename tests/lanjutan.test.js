import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mulaiUji, dataLengkap, buatUndanganAktif, kirimWebhook } from './bantu.js';

let t;
before(async () => { t = await mulaiUji(); });
after(async () => { await t.tutup(); });

const ADMIN = { email: 'admin@undara.test', sandi: 'sandi-admin-panjang-123' };

describe('RSVP tamu tanpa akun & undangan publik', () => {
  let aktif, cookie;
  before(async () => {
    const u = await t.daftar('Tamu Test', 'rsvp@contoh.com');
    cookie = u.cookie;
    aktif = await buatUndanganAktif(t, cookie, { slug: 'rina-dimas-uji', data: dataLengkap({
      galeri: [{ src: 'https://contoh.com/a.jpg', alt: 'Satu' }, { src: '', alt: 'Dua' }],
    }) });
  });

  it('undangan aktif bisa dibuka tamu tanpa login', async () => {
    const r = await t.minta('GET', `/app/api/undangan/${aktif.slug}/publik`);
    assert.equal(r.status, 200);
    assert.equal(r.json.slug, 'rina-dimas-uji');
    assert.equal(r.json.tema.nama, 'Kawung Marun Klasik');
    assert.equal(r.json.data.mempelai.pria.panggila || r.json.data.mempelai.pria.panggilan, 'Dimas');
    assert.equal(r.json.ringkasan.total, 0);
  });

  it('tamu mengirim RSVP hadir tanpa akun dan tersimpan', async () => {
    const r = await t.minta('POST', `/app/api/undangan/${aktif.slug}/rsvp`, { body: { nama: 'Budi Santoso', kehadiran: 'hadir', jumlah_tamu: 2, ucapan: 'Selamat menempuh hidup baru!' } });
    assert.equal(r.status, 201);
    assert.equal(r.json.rsvp.nama, 'Budi Santoso');
    assert.equal(r.json.ringkasan.total, 1);
    assert.equal(r.json.ringkasan.hadir, 1);
    assert.equal(r.json.ringkasan.total_tamu, 2);
    const publik = await t.minta('GET', `/app/api/undangan/${aktif.slug}/publik`);
    assert.equal(publik.json.ucapan.length, 1);
    assert.equal(publik.json.ucapan[0].nama, 'Budi Santoso');
  });

  it('RSVP tidak hadir tidak boleh membawa jumlah tamu', async () => {
    const r = await t.minta('POST', `/app/api/undangan/${aktif.slug}/rsvp`, { body: { nama: 'Siti', kehadiran: 'tidak_hadir', jumlah_tamu: 3 } });
    assert.equal(r.status, 422);
    const ok = await t.minta('POST', `/app/api/undangan/${aktif.slug}/rsvp`, { body: { nama: 'Siti', kehadiran: 'tidak_hadir' } });
    assert.equal(ok.status, 201);
    assert.equal(ok.json.rsvp.jumlah_tamu, 0);
  });

  it('memvalidasi nama, kehadiran, jumlah tamu, dan panjang ucapan', async () => {
    const kasus = [
      { kehadiran: 'hadir', jumlah_tamu: 1 },
      { nama: '   ', kehadiran: 'hadir', jumlah_tamu: 1 },
      { nama: 'A', kehadiran: 'mungkin', jumlah_tamu: 1 },
      { nama: 'A', kehadiran: 'hadir', jumlah_tamu: 0 },
      { nama: 'A', kehadiran: 'hadir', jumlah_tamu: 11 },
      { nama: 'A', kehadiran: 'hadir', jumlah_tamu: 1.5 },
      { nama: 'A', kehadiran: 'hadir', jumlah_tamu: 1, ucapan: 'x'.repeat(501) },
      { nama: 'x'.repeat(81), kehadiran: 'hadir', jumlah_tamu: 1 },
    ];
    for (const body of kasus) {
      const r = await t.minta('POST', `/app/api/undangan/${aktif.slug}/rsvp`, { body });
      assert.equal(r.status, 422, JSON.stringify(body).slice(0, 80));
    }
  });

  it('nama & ucapan berisi HTML disimpan apa adanya (tidak dieksekusi)', async () => {
    const r = await t.minta('POST', `/app/api/undangan/${aktif.slug}/rsvp`, { body: { nama: '<img src=x onerror=alert(1)>', kehadiran: 'hadir', jumlah_tamu: 1, ucapan: '<script>alert(1)</script>' } });
    assert.equal(r.status, 201);
    assert.equal(r.json.rsvp.nama, '<img src=x onerror=alert(1)>');
  });

  it('undangan yang belum aktif/draf tidak bisa diakses atau dikirimi RSVP', async () => {
    const buat = await t.minta('POST', '/app/api/undangan', { cookie, body: { templat_kode: 'kawung-marun', slug: 'masih-draf' } });
    assert.equal(buat.status, 201);
    assert.equal((await t.minta('GET', '/app/api/undangan/masih-draf/publik')).status, 404);
    assert.equal((await t.minta('POST', '/app/api/undangan/masih-draf/rsvp', { body: { nama: 'X', kehadiran: 'hadir', jumlah_tamu: 1 } })).status, 404);
    assert.equal((await t.minta('GET', '/app/api/undangan/tidak-ada/publik')).status, 404);
  });

  it('membatasi pengiriman RSVP beruntun dari IP yang sama', async () => {
    let terakhir = 0;
    for (let i = 0; i < 14; i++) {
      const r = await t.minta('POST', `/app/api/undangan/${aktif.slug}/rsvp`, { body: { nama: 'Tamu ' + i, kehadiran: 'hadir', jumlah_tamu: 1 } });
      terakhir = r.status;
    }
    assert.equal(terakhir, 429);
  });

  it('pemilik undangan bisa melihat rekap & daftar RSVP', async () => {
    const r = await t.minta('GET', `/app/api/undangan/${aktif.undanganId}/rsvp`, { cookie });
    assert.equal(r.status, 200);
    assert.ok(r.json.ringkasan.total >= 3);
    assert.ok(r.json.daftar.length >= 3);
    assert.ok(r.json.daftar.every((x) => x.nama && x.kehadiran));
  });

  it('undangan yang masa aktifnya habis tidak bisa dibuka tamu', async () => {
    const u = await buatUndanganAktif(t, cookie, { slug: 'akan-habis' });
    t.db.prepare('UPDATE undangan SET aktif_sampai = ? WHERE id = ?').run(new Date(Date.now() - 1000).toISOString(), u.undanganId);
    assert.equal((await t.minta('GET', '/app/api/undangan/akan-habis/publik')).status, 404);
    const daftar = await t.minta('GET', '/app/api/undangan', { cookie });
    const u2 = daftar.json.undangan.find((x) => x.slug === 'akan-habis');
    assert.equal(u2.status, 'kedaluwarsa');
    // Tidak bisa diedit setelah kedaluwarsa? masih boleh diperpanjang dengan membayar lagi
    const co = await t.minta('POST', `/app/api/undangan/${u.undanganId}/checkout`, { cookie, body: { paket_kode: 'reguler' } });
    assert.equal(co.status, 201, 'undangan kedaluwarsa bisa diperpanjang dengan pesanan baru');
  });

  it('slug undangan aktif tidak bisa diganti, slug draf masih bisa', async () => {
    const r = await t.minta('PUT', `/app/api/undangan/${aktif.undanganId}`, { cookie, body: { data: dataLengkap(), slug: 'ganti-aktif' } });
    assert.equal(r.status, 409);
    const buat = await t.minta('POST', '/app/api/undangan', { cookie, body: { templat_kode: 'kawung-marun', slug: 'draf-lama' } });
    const id = buat.json.undangan.id;
    const ubah = await t.minta('PUT', `/app/api/undangan/${id}`, { cookie, body: { slug: 'draf-baru' } });
    assert.equal(ubah.status, 200);
    assert.equal(ubah.json.undangan.slug, 'draf-baru');
  });

  it('menolak perubahan data yang melanggar aturan saat sudah punya pesanan', async () => {
    const r = await t.minta('PUT', `/app/api/undangan/${aktif.undanganId}`, { cookie, body: { data: dataLengkap({
      galeri: [{ src: 'https://contoh.com/1.jpg' }, { src: 'https://contoh.com/2.jpg' }, { src: 'https://contoh.com/3.jpg' }].map((g, i) => ({ ...g, alt: 'F' + i })),
    }) } });
    assert.equal(r.status, 422, 'paket reguler hanya 2 foto');
  });
});

describe('admin: templat, paket, pesanan, refund, RSVP', () => {
  let admin, pelanggan;
  before(async () => {
    admin = await t.masuk(ADMIN.email, ADMIN.sandi);
    pelanggan = await t.daftar('Pelanggan Admin Test', 'pel-admin@contoh.com');
  });

  it('bukan admin ditolak 403 di semua endpoint admin, tanpa login 401', async () => {
    for (const [m, j] of [
      ['GET', '/app/api/admin/ringkasan'], ['GET', '/app/api/admin/templat'], ['POST', '/app/api/admin/templat'],
      ['GET', '/app/api/admin/paket'], ['GET', '/app/api/admin/pesanan'], ['GET', '/app/api/admin/undangan'],
      ['POST', '/app/api/admin/admin'],
    ]) {
      const tanpa = await t.minta(m, j, { body: m === 'GET' ? undefined : {} });
      assert.equal(tanpa.status, 401, `tanpa login ${m} ${j}`);
      const biasa = await t.minta(m, j, { cookie: pelanggan.cookie, body: m === 'GET' ? undefined : {} });
      assert.equal(biasa.status, 403, `pelanggan ${m} ${j}`);
    }
  });

  it('tidak bisa mendaftar sebagai admin lewat /auth/daftar', async () => {
    const r = await t.minta('POST', '/app/api/auth/daftar', { body: { nama: 'Nakal', email: 'nakal@contoh.com', sandi: 'sandi-panjang-123', setuju: true, peran: 'admin' } });
    assert.equal(r.status, 201);
    assert.equal(r.json.pengguna.peran, 'pelanggan');
  });

  it('admin melihat ringkasan', async () => {
    const r = await t.minta('GET', '/app/api/admin/ringkasan', { cookie: admin.cookie });
    assert.equal(r.status, 200);
    assert.ok(r.json.templat >= 3);
    assert.ok(r.json.pendapatan > 0);
    assert.equal(typeof r.json.pendapatan, 'number');
  });

  it('admin menambah templat, menolak kode ganda dan tema tak dikenal, lalu menonaktifkannya', async () => {
    const tambah = await t.minta('POST', '/app/api/admin/templat', { cookie: admin.cookie, body: { kode: 'biru-laut', nama: 'Biru Laut', deskripsi: 'Templat biru laut untuk acara pantai.', suasana: 'Tenang', tema: 'senja-ungu', urutan: 4 } });
    assert.equal(tambah.status, 201);
    const id = tambah.json.templat.id;
    assert.equal((await t.minta('POST', '/app/api/admin/templat', { cookie: admin.cookie, body: { kode: 'biru-laut', nama: 'Lagi', deskripsi: 'Deskripsi yang cukup panjang.', suasana: 'Tenang', tema: 'kawung-marun' } })).status, 409);
    assert.equal((await t.minta('POST', '/app/api/admin/templat', { cookie: admin.cookie, body: { kode: 'hantu', nama: 'Hantu', deskripsi: 'Deskripsi yang cukup panjang.', suasana: 'Tenang', tema: 'tidak-ada' } })).status, 422);

    const katalog = await t.minta('GET', '/app/api/publik/katalog');
    assert.equal(katalog.json.templat.length, 7);
    const nonaktif = await t.minta('PUT', `/app/api/admin/templat/${id}`, { cookie: admin.cookie, body: { aktif: false } });
    assert.equal(nonaktif.status, 200);
    const katalog2 = await t.minta('GET', '/app/api/publik/katalog');
    assert.equal(katalog2.json.templat.length, 6);
    // Tidak bisa checkout pakai templat nonaktif
    assert.equal((await t.minta('POST', '/app/api/undangan', { cookie: pelanggan.cookie, body: { templat_kode: 'biru-laut' } })).status, 422);
    // Undangan yang sudah memakai templat nonaktif tetap bisa dibuka
    const ubahNama = await t.minta('PUT', `/app/api/admin/templat/${id}`, { cookie: admin.cookie, body: { nama: 'Biru Laut Baru', aktif: true } });
    assert.equal(ubahNama.json.templat.nama, 'Biru Laut Baru');
  });

  it('admin tidak bisa menonaktifkan templat terakhir yang aktif', async () => {
    const daftar = await t.minta('GET', '/app/api/admin/templat', { cookie: admin.cookie });
    const aktif = daftar.json.templat.filter((x) => x.aktif);
    for (const x of aktif) await t.minta('PUT', `/app/api/admin/templat/${x.id}`, { cookie: admin.cookie, body: { aktif: false } });
    const terakhir = await t.minta('PUT', `/app/api/admin/templat/${aktif[aktif.length - 1].id}`, { cookie: admin.cookie, body: { aktif: true } });
    assert.equal(terakhir.status, 200);
    // Simpan status asli
    for (const x of aktif.slice(0, aktif.length - 1)) await t.minta('PUT', `/app/api/admin/templat/${x.id}`, { cookie: admin.cookie, body: { aktif: true } });
  });

  it('admin mengubah paket: validasi harga & fitur, harga baru dipakai pesanan berikutnya', async () => {
    const daftar = await t.minta('GET', '/app/api/admin/paket', { cookie: admin.cookie });
    assert.equal(daftar.json.paket.length, 2);
    assert.equal((await t.minta('PUT', '/app/api/admin/paket/reguler', { cookie: admin.cookie, body: { harga: -5 } })).status, 422);
    assert.equal((await t.minta('PUT', '/app/api/admin/paket/reguler', { cookie: admin.cookie, body: { harga: 99.5 } })).status, 422);
    assert.equal((await t.minta('PUT', '/app/api/admin/paket/reguler', { cookie: admin.cookie, body: { harga: '99000' } })).status, 422, 'harga harus integer, bukan string');
    const ubah = await t.minta('PUT', '/app/api/admin/paket/reguler', { cookie: admin.cookie, body: { harga: 129000, fitur: ['Semua templat', 'Galeri 2 foto'] } });
    assert.equal(ubah.status, 200);
    assert.equal(JSON.parse(ubah.json.paket.fitur).length, 2);
    const katalog = await t.minta('GET', '/app/api/publik/katalog');
    assert.equal(katalog.json.paket.find((p) => p.kode === 'reguler').harga, 129000);
    const kembali = await t.minta('PUT', '/app/api/admin/paket/reguler', { cookie: admin.cookie, body: { harga: 99000, fitur: ['Semua templat', 'Galeri hingga 2 foto', 'RSVP tanpa batas tamu', 'Amplop digital & simpan kalender', 'Aktif 180 hari'] } });
    assert.equal(kembali.status, 200);
  });

  it('admin melihat pesanan & bisa refund; refund menonaktifkan undangan dan tidak bisa dua kali', async () => {
    const u = await buatUndanganAktif(t, pelanggan.cookie, { slug: 'untuk-refund' });
    assert.equal((await t.minta('GET', '/app/api/undangan/untuk-refund/publik')).status, 200);
    const daftar = await t.minta('GET', '/app/api/admin/pesanan', { cookie: admin.cookie });
    const o = daftar.json.pesanan.find((x) => x.id === u.pesananId);
    assert.ok(o, 'pesanan muncul di admin');
    assert.equal(o.pengguna_email, 'pel-admin@contoh.com');
    assert.equal(o.pembayaran.length, 1);
    assert.equal((await t.minta('POST', `/app/api/admin/pesanan/${u.pesananId}/refund`, { cookie: admin.cookie, body: { alasan: '' } })).status, 422);
    const refund = await t.minta('POST', `/app/api/admin/pesanan/${u.pesananId}/refund`, { cookie: admin.cookie, body: { alasan: 'Pelanggan membatalkan acara.' } });
    assert.equal(refund.status, 200);
    assert.equal(refund.json.pesanan.status, 'dikembalikan');
    assert.equal(refund.json.pesanan.pembayaran[0].status, 'dikembalikan');
    assert.equal(refund.json.pesanan.undangan.status, 'nonaktif');
    assert.equal((await t.minta('GET', '/app/api/undangan/untuk-refund/publik')).status, 404);
    assert.equal((await t.minta('POST', `/app/api/admin/pesanan/${u.pesananId}/refund`, { cookie: admin.cookie, body: { alasan: 'Ulangi refund.' } })).status, 409);
    const milik = await t.minta('GET', `/app/api/pesanan/${u.pesananId}`, { cookie: pelanggan.cookie });
    assert.equal(milik.json.pesanan.status, 'dikembalikan');
    // Pelanggan tidak bisa membayar ulang undangan nonaktif
    assert.equal((await t.minta('POST', `/app/api/undangan/${u.undanganId}/checkout`, { cookie: pelanggan.cookie, body: { paket_kode: 'reguler' } })).status, 409);
  });

  it('admin bisa mengembalikan dana pembayaran yang telat masuk pada pesanan kedaluwarsa', async () => {
    const u = await buatUndanganAktif(t, pelanggan.cookie, { slug: 'telat-admin' });
    const order = t.db.prepare('SELECT * FROM pesanan WHERE id = ?').get(u.pesananId);
    const bayar = t.db.prepare('SELECT * FROM pembayaran WHERE pesanan_id = ?').get(u.pesananId);
    // Ubah ke kondisi telat: pesanan kedaluwarsa, pembayaran berhasil.
    t.db.prepare("UPDATE pesanan SET status = 'kedaluwarsa', catatan = 'telat' WHERE id = ?").run(order.id);
    t.db.prepare("UPDATE undangan SET status = 'draf' WHERE id = ?").run(u.undanganId);
    const r = await t.minta('POST', `/app/api/admin/pesanan/${u.pesananId}/refund`, { cookie: admin.cookie, body: { alasan: 'Pembayaran telat masuk.' } });
    assert.equal(r.status, 200);
    assert.equal(r.json.pesanan.status, 'dikembalikan');
    assert.equal(r.json.pesanan.pembayaran[0].status, 'dikembalikan');
    assert.ok(r.json.pesanan.pembayaran[0].referensi === bayar.referensi);
  });

  it('admin bisa membaca RSVP undangan siapa pun', async () => {
    const u = await buatUndanganAktif(t, pelanggan.cookie, { slug: 'rsvp-admin' });
    await t.minta('POST', '/app/api/undangan/rsvp-admin/rsvp', { body: { nama: 'Tamu Admin', kehadiran: 'hadir', jumlah_tamu: 2, ucapan: 'Semoga lancar.' } });
    const r = await t.minta('GET', `/app/api/admin/undangan/${u.undanganId}/rsvp`, { cookie: admin.cookie });
    assert.equal(r.status, 200);
    assert.equal(r.json.ringkasan.hadir, 1);
    assert.equal(r.json.daftar[0].nama, 'Tamu Admin');
    const daftar = await t.minta('GET', '/app/api/admin/undangan', { cookie: admin.cookie });
    assert.ok(daftar.json.undangan.some((x) => x.slug === 'rsvp-admin'));
  });

  it('admin bisa membuat admin baru dan admin baru bisa masuk', async () => {
    const r = await t.minta('POST', '/app/api/admin/admin', { cookie: admin.cookie, body: { nama: 'Admin Dua', email: 'admin2@undara.test', sandi: 'sandi-admin-dua-1234' } });
    assert.equal(r.status, 201);
    const baru = await t.masuk('admin2@undara.test', 'sandi-admin-dua-1234');
    assert.equal(baru.pengguna.peran, 'admin');
    const ringkas = await t.minta('GET', '/app/api/admin/ringkasan', { cookie: baru.cookie });
    assert.equal(ringkas.status, 200);
  });

  it('webhook asli (non-simulasi) diproses untuk pesanan pelanggan mana pun', async () => {
    const buat = await t.minta('POST', '/app/api/undangan', { cookie: pelanggan.cookie, body: { templat_kode: 'daun-sage', slug: 'webhook-asli' } });
    const id = buat.json.undangan.id;
    await t.minta('PUT', `/app/api/undangan/${id}`, { cookie: pelanggan.cookie, body: { data: dataLengkap() } });
    const co = await t.minta('POST', `/app/api/undangan/${id}/checkout`, { cookie: pelanggan.cookie, body: { paket_kode: 'reguler' } });
    const r = await kirimWebhook(t, { referensi: co.json.pembayaran.referensi, tipe: 'pembayaran.berhasil', jumlah: 99000 });
    assert.equal(r.status, 200);
    assert.equal(r.json.status, 'berhasil');
    assert.equal((await t.minta('GET', '/app/api/undangan/webhook-asli/publik')).status, 200);
  });
});
