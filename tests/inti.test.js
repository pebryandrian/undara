import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mulaiUji, dataLengkap, kirimWebhook, RAHASIA_WEBHOOK } from './bantu.js';

let t;
before(async () => { t = await mulaiUji(); });
after(async () => { await t.tutup(); });

describe('registrasi & sesi', () => {
  it('mendaftar pelanggan baru dan mengembalikan cookie sesi HttpOnly', async () => {
    const r = await t.minta('POST', '/app/api/auth/daftar', { body: { nama: 'Sari Dewi', email: 'Sari@Contoh.com', sandi: 'rahasia-panjang-1', setuju: true } });
    assert.equal(r.status, 201);
    assert.equal(r.json.pengguna.email, 'sari@contoh.com');
    assert.equal(r.json.pengguna.peran, 'pelanggan');
    assert.equal(r.json.pengguna.sandi_hash, undefined);
    const setCookie = r.headers.get('set-cookie');
    assert.match(setCookie, /HttpOnly/);
    assert.match(setCookie, /SameSite=Lax/);
    assert.match(setCookie, /Path=\//);
    const saya = await t.minta('GET', '/app/api/auth/saya', { cookie: r.sesi });
    assert.equal(saya.json.pengguna.email, 'sari@contoh.com');
  });

  it('menolak email ganda, sandi pendek, email salah, dan tanpa persetujuan', async () => {
    await t.daftar('Sari', 'sari2@contoh.com');
    const ganda = await t.minta('POST', '/app/api/auth/daftar', { body: { nama: 'Lain', email: 'sari2@contoh.com', sandi: 'rahasia-panjang-1', setuju: true } });
    assert.equal(ganda.status, 409);
    const pendek = await t.minta('POST', '/app/api/auth/daftar', { body: { nama: 'Lain', email: 'x@contoh.com', sandi: '123', setuju: true } });
    assert.equal(pendek.status, 422);
    const salah = await t.minta('POST', '/app/api/auth/daftar', { body: { nama: 'Lain', email: 'bukan-email', sandi: 'rahasia-panjang-1', setuju: true } });
    assert.equal(salah.status, 422);
    const tanpaSetuju = await t.minta('POST', '/app/api/auth/daftar', { body: { nama: 'Lain', email: 'y@contoh.com', sandi: 'rahasia-panjang-1' } });
    assert.equal(tanpaSetuju.status, 422);
  });

  it('masuk dengan sandi benar, menolak sandi salah dengan pesan sama', async () => {
    await t.daftar('Budi', 'budi@contoh.com', 'sandi-budi-123');
    const ok = await t.minta('POST', '/app/api/auth/masuk', { body: { email: 'budi@contoh.com', sandi: 'sandi-budi-123' } });
    assert.equal(ok.status, 200);
    assert.equal(ok.json.pengguna.nama, 'Budi');
    const salah = await t.minta('POST', '/app/api/auth/masuk', { body: { email: 'budi@contoh.com', sandi: 'sandi-salah-999' } });
    const tidakAda = await t.minta('POST', '/app/api/auth/masuk', { body: { email: 'tidakada@contoh.com', sandi: 'sandi-budi-123' } });
    assert.equal(salah.status, 401);
    assert.equal(tidakAda.status, 401);
    assert.equal(salah.json.galat, tidakAda.json.galat);
  });

  it('keluar menghapus sesi sehingga cookie lama tidak berlaku', async () => {
    const u = await t.daftar('Keluar', 'keluar@contoh.com');
    const keluar = await t.minta('POST', '/app/api/auth/keluar', { cookie: u.cookie });
    assert.equal(keluar.status, 200);
    const saya = await t.minta('GET', '/app/api/auth/saya', { cookie: u.cookie });
    assert.equal(saya.json.pengguna, null);
  });

  it('menolak cookie sesi palsu', async () => {
    const saya = await t.minta('GET', '/app/api/auth/saya', { cookie: 'undara_sesi=token-palsu' });
    assert.equal(saya.status, 200);
    assert.equal(saya.json.pengguna, null);
  });

  it('membatasi percobaan masuk berulang', async () => {
    await t.daftar('Batas', 'batas@contoh.com', 'sandi-batas-123');
    let terakhir = 0;
    for (let i = 0; i < 12; i++) {
      const r = await t.minta('POST', '/app/api/auth/masuk', { body: { email: 'batas@contoh.com', sandi: 'salah-terus' } });
      terakhir = r.status;
    }
    assert.equal(terakhir, 429);
    const benar = await t.minta('POST', '/app/api/auth/masuk', { body: { email: 'batas@contoh.com', sandi: 'sandi-batas-123' } });
    assert.equal(benar.status, 429, 'kunci sementara tetap menahan walau sandi benar');
  });

  it('menolak JSON rusak dan Content-Type yang salah', async () => {
    const rusak = await t.minta('POST', '/app/api/auth/masuk', { mentah: '{bukan json', headers: { 'Content-Type': 'application/json' } });
    assert.equal(rusak.status, 400);
    const tipeSalah = await t.minta('POST', '/app/api/auth/masuk', { mentah: 'x', headers: { 'Content-Type': 'text/plain' } });
    assert.equal(tipeSalah.status, 415);
  });
});

describe('katalog publik dan isolasi data pelanggan', () => {
  let a, b, undA, undB;
  before(async () => {
    a = await t.daftar('Pelanggan A', 'a@contoh.com');
    b = await t.daftar('Pelanggan B', 'b@contoh.com');
    const buatA = await t.minta('POST', '/app/api/undangan', { cookie: a.cookie, body: { templat_kode: 'kawung-marun' } });
    const buatB = await t.minta('POST', '/app/api/undangan', { cookie: b.cookie, body: { templat_kode: 'kawung-marun' } });
    undA = buatA.json.undangan.id;
    undB = buatB.json.undangan.id;
    await t.minta('PUT', `/app/api/undangan/${undA}`, { cookie: a.cookie, body: { data: dataLengkap() } });
    await t.minta('PUT', `/app/api/undangan/${undB}`, { cookie: b.cookie, body: { data: dataLengkap({ judul: 'Rahasia B' }) } });
  });

  it('katalog publik berisi 6 templat aktif (tema & gaya) dan 2 paket', async () => {
    const r = await t.minta('GET', '/app/api/publik/katalog');
    assert.equal(r.status, 200);
    assert.equal(r.json.templat.length, 6);
    assert.deepEqual(r.json.templat.map((x) => x.kode), ['kawung-marun', 'senja-ungu', 'daun-sage', 'samudra-biru', 'terakota-pagi', 'malam-emas']);
    assert.equal(r.json.paket.length, 2);
    assert.deepEqual(r.json.paket.map((p) => p.kode), ['reguler', 'premium']);
    assert.ok(r.json.paket.every((p) => Number.isInteger(p.harga) && p.harga > 0));
    for (const kode of ['kawung-marun', 'senja-ungu', 'daun-sage', 'biru-laut', 'terakota', 'malam-emas']) assert.ok(r.json.tema[kode], `tema ${kode} ada`);
    const gayaSah = ['kawung', 'polos', 'bingkai'];
    for (const tpl of r.json.templat) assert.ok(gayaSah.includes(tpl.gaya), `gaya ${tpl.kode} sah: ${tpl.gaya}`);
  });

  it('tanpa login semua endpoint pelanggan menjawab 401', async () => {
    for (const [m, j] of [
      ['GET', '/app/api/undangan'], ['POST', '/app/api/undangan'], ['GET', `/app/api/undangan/${undA}`],
      ['PUT', `/app/api/undangan/${undA}`], ['POST', `/app/api/undangan/${undA}/checkout`],
      ['GET', `/app/api/undangan/${undA}/rsvp`], ['GET', '/app/api/pesanan'],
    ]) {
      const r = await t.minta(m, j, { body: m === 'GET' ? undefined : {} });
      assert.equal(r.status, 401, `${m} ${j}`);
    }
  });

  it('pelanggan B tidak bisa membaca undangan A', async () => {
    const r = await t.minta('GET', `/app/api/undangan/${undA}`, { cookie: b.cookie });
    assert.equal(r.status, 404);
    assert.ok(!r.teks.includes('Rina Lestari'));
  });

  it('pelanggan B tidak bisa mengubah undangan A maupun mengganti slug-nya', async () => {
    const r = await t.minta('PUT', `/app/api/undangan/${undA}`, { cookie: b.cookie, body: { data: dataLengkap({ judul: 'Diretas' }), slug: 'punya-b' } });
    assert.equal(r.status, 404);
    const cek = await t.minta('GET', `/app/api/undangan/${undA}`, { cookie: a.cookie });
    assert.equal(cek.json.undangan.data.judul, 'Undangan Rina & Dimas');
  });

  it('daftar undangan & pesanan hanya berisi milik sendiri', async () => {
    const daftarB = await t.minta('GET', '/app/api/undangan', { cookie: b.cookie });
    assert.deepEqual(daftarB.json.undangan.map((u) => u.id), [undB]);
    const pesananB = await t.minta('GET', '/app/api/pesanan', { cookie: b.cookie });
    assert.equal(pesananB.json.pesanan.length, 0);
  });

  it('pelanggan B tidak bisa checkout, membaca RSVP, atau membatalkan pesanan A', async () => {
    const coA = await t.minta('POST', `/app/api/undangan/${undA}/checkout`, { cookie: a.cookie, body: { paket_kode: 'reguler' } });
    assert.equal(coA.status, 201);
    const pesananId = coA.json.pesanan.id;
    const referensi = coA.json.pembayaran.referensi;

    assert.equal((await t.minta('POST', `/app/api/undangan/${undA}/checkout`, { cookie: b.cookie, body: { paket_kode: 'reguler' } })).status, 404);
    assert.equal((await t.minta('GET', `/app/api/pesanan/${pesananId}`, { cookie: b.cookie })).status, 404);
    assert.equal((await t.minta('POST', `/app/api/pesanan/${pesananId}/bayar`, { cookie: b.cookie, body: {} })).status, 404);
    assert.equal((await t.minta('POST', `/app/api/pesanan/${pesananId}/batal`, { cookie: b.cookie, body: {} })).status, 404);
    assert.equal((await t.minta('POST', `/app/api/pembayaran/${referensi}/simulasi`, { cookie: b.cookie, body: { tipe: 'berhasil' } })).status, 404);
    assert.equal((await t.minta('GET', `/app/api/undangan/${undA}/rsvp`, { cookie: b.cookie })).status, 404);
    const setelah = await t.minta('GET', `/app/api/pesanan/${pesananId}`, { cookie: a.cookie });
    assert.equal(setelah.json.pesanan.status, 'menunggu_bayar', 'pesanan A tidak berubah oleh percobaan B');
  });

  it('pelanggan B tidak bisa memakai pengguna_id dari body untuk mengakses data A', async () => {
    const r = await t.minta('POST', '/app/api/undangan', { cookie: b.cookie, body: { templat_kode: 'kawung-marun', pengguna_id: a.pengguna.id } });
    assert.equal(r.status, 201);
    const daftarA = await t.minta('GET', '/app/api/undangan', { cookie: a.cookie });
    assert.ok(!daftarA.json.undangan.some((u) => u.id === r.json.undangan.id));
    const daftarB = await t.minta('GET', '/app/api/undangan', { cookie: b.cookie });
    assert.ok(daftarB.json.undangan.some((u) => u.id === r.json.undangan.id));
  });

  it('pelanggan B tidak bisa memicu webhook untuk pesanan A lewat endpoint simulasi', async () => {
    const r = await t.minta('POST', `/app/api/undangan/${undA}/checkout/pratinjau`, { cookie: b.cookie, body: { paket_kode: 'reguler' } });
    assert.equal(r.status, 404);
  });
});

describe('checkout, validasi, dan transisi status', () => {
  let a;
  before(async () => { a = await t.daftar('Checkout', 'checkout@contoh.com'); });

  it('menolak slug terpakai dan slug tidak valid', async () => {
    const u1 = await t.minta('POST', '/app/api/undangan', { cookie: a.cookie, body: { templat_kode: 'kawung-marun', slug: 'sama-slug' } });
    assert.equal(u1.status, 201);
    const u2 = await t.minta('POST', '/app/api/undangan', { cookie: a.cookie, body: { templat_kode: 'kawung-marun', slug: 'sama-slug' } });
    assert.equal(u2.status, 409);
    const buruk = await t.minta('POST', '/app/api/undangan', { cookie: a.cookie, body: { templat_kode: 'kawung-marun', slug: 'Huruf Besar!' } });
    assert.equal(buruk.status, 422);
    const cadangan = await t.minta('POST', '/app/api/undangan', { cookie: a.cookie, body: { templat_kode: 'kawung-marun', slug: 'admin' } });
    assert.equal(cadangan.status, 422);
  });

  it('menolak templat tidak aktif/tidak dikenal', async () => {
    const r = await t.minta('POST', '/app/api/undangan', { cookie: a.cookie, body: { templat_kode: 'tidak-ada' } });
    assert.equal(r.status, 422);
  });

  it('menolak checkout bila data wajib belum lengkap', async () => {
    const buat = await t.minta('POST', '/app/api/undangan', { cookie: a.cookie, body: { templat_kode: 'kawung-marun' } });
    const id = buat.json.undangan.id;
    const co = await t.minta('POST', `/app/api/undangan/${id}/checkout`, { cookie: a.cookie, body: { paket_kode: 'reguler' } });
    assert.equal(co.status, 422);
    assert.ok(co.json.kurang.length >= 5);
    const pre = await t.minta('POST', `/app/api/undangan/${id}/checkout/pratinjau`, { cookie: a.cookie, body: { paket_kode: 'reguler' } });
    assert.equal(pre.status, 200);
    assert.equal(pre.json.bisa_bayar, false);
  });

  it('menolak foto melebihi batas paket Reguler (2 foto) tetapi menerima Premium (4 foto)', async () => {
    const buat = await t.minta('POST', '/app/api/undangan', { cookie: a.cookie, body: { templat_kode: 'kawung-marun' } });
    const id = buat.json.undangan.id;
    const data = dataLengkap({ galeri: [
      { src: 'https://contoh.com/1.jpg', alt: 'Satu' }, { src: 'https://contoh.com/2.jpg', alt: 'Dua' },
      { src: 'https://contoh.com/3.jpg', alt: 'Tiga' }, { src: '', alt: 'Empat' },
    ] });
    assert.equal((await t.minta('PUT', `/app/api/undangan/${id}`, { cookie: a.cookie, body: { data } })).status, 200);
    const reguler = await t.minta('POST', `/app/api/undangan/${id}/checkout`, { cookie: a.cookie, body: { paket_kode: 'reguler' } });
    assert.equal(reguler.status, 422);
    const premium = await t.minta('POST', `/app/api/undangan/${id}/checkout`, { cookie: a.cookie, body: { paket_kode: 'premium' } });
    assert.equal(premium.status, 201);
    assert.equal(premium.json.pesanan.harga, 199000);
  });

  it('menolak foto dengan alamat selain https dan nomor WA tidak valid', async () => {
    const buat = await t.minta('POST', '/app/api/undangan', { cookie: a.cookie, body: { templat_kode: 'kawung-marun' } });
    const id = buat.json.undangan.id;
    const r1 = await t.minta('PUT', `/app/api/undangan/${id}`, { cookie: a.cookie, body: { data: dataLengkap({ galeri: [{ src: 'javascript:alert(1)', alt: 'x' }] }) } });
    assert.equal(r1.status, 422);
    assert.equal(r1.json.kolom, 'galeri.0.src');
    const r2 = await t.minta('PUT', `/app/api/undangan/${id}`, { cookie: a.cookie, body: { data: dataLengkap({ kontak: { nomorWA: 'abc' } }) } });
    assert.equal(r2.status, 422);
  });

  it('checkout kedua memakai ulang pesanan menunggu_bayar, bukan membuat baru', async () => {
    const buat = await t.minta('POST', '/app/api/undangan', { cookie: a.cookie, body: { templat_kode: 'daun-sage' } });
    const id = buat.json.undangan.id;
    await t.minta('PUT', `/app/api/undangan/${id}`, { cookie: a.cookie, body: { data: dataLengkap() } });
    const c1 = await t.minta('POST', `/app/api/undangan/${id}/checkout`, { cookie: a.cookie, body: { paket_kode: 'reguler' } });
    const c2 = await t.minta('POST', `/app/api/undangan/${id}/checkout`, { cookie: a.cookie, body: { paket_kode: 'premium' } });
    assert.equal(c1.status, 201);
    assert.equal(c2.status, 200);
    assert.equal(c2.json.pesanan.id, c1.json.pesanan.id);
    assert.equal(c2.json.pesanan.harga, 99000, 'harga mengikuti pesanan yang sudah dibuat');
  });

  it('membatalkan pesanan mengembalikan undangan ke draf', async () => {
    const buat = await t.minta('POST', '/app/api/undangan', { cookie: a.cookie, body: { templat_kode: 'kawung-marun' } });
    const id = buat.json.undangan.id;
    await t.minta('PUT', `/app/api/undangan/${id}`, { cookie: a.cookie, body: { data: dataLengkap() } });
    const c1 = await t.minta('POST', `/app/api/undangan/${id}/checkout`, { cookie: a.cookie, body: { paket_kode: 'reguler' } });
    const batal = await t.minta('POST', `/app/api/pesanan/${c1.json.pesanan.id}/batal`, { cookie: a.cookie, body: {} });
    assert.equal(batal.status, 200);
    assert.equal(batal.json.pesanan.status, 'dibatalkan');
    const u = await t.minta('GET', `/app/api/undangan/${id}`, { cookie: a.cookie });
    assert.equal(u.json.undangan.status, 'draf');
    assert.equal(u.json.undangan.pesanan_terakhir.status, 'dibatalkan');
    // Setelah batal bisa checkout lagi dengan paket berbeda
    const c2 = await t.minta('POST', `/app/api/undangan/${id}/checkout`, { cookie: a.cookie, body: { paket_kode: 'premium' } });
    assert.equal(c2.status, 201);
    assert.equal(c2.json.pesanan.harga, 199000);
  });
});

describe('pembayaran sandbox & webhook', () => {
  let a;
  before(async () => { a = await t.daftar('Bayar', 'bayar@contoh.com'); });

  async function siapCheckout(slug, paket = 'reguler', data = dataLengkap()) {
    const buat = await t.minta('POST', '/app/api/undangan', { cookie: a.cookie, body: { templat_kode: 'kawung-marun', slug } });
    const id = buat.json.undangan.id;
    await t.minta('PUT', `/app/api/undangan/${id}`, { cookie: a.cookie, body: { data } });
    const co = await t.minta('POST', `/app/api/undangan/${id}/checkout`, { cookie: a.cookie, body: { paket_kode: paket } });
    return { id, slug, pesananId: co.json.pesanan.id, referensi: co.json.pembayaran.referensi, jumlah: co.json.pesanan.harga };
  }

  it('webhook dengan tanda tangan salah ditolak 401 dan tidak mengubah status', async () => {
    const x = await siapCheckout('ttd-salah');
    const r = await kirimWebhook(t, { referensi: x.referensi, tipe: 'pembayaran.berhasil', jumlah: x.jumlah }, 'rahasia-palsu');
    assert.equal(r.status, 401);
    const p = await t.minta('GET', `/app/api/pesanan/${x.pesananId}`, { cookie: a.cookie });
    assert.equal(p.json.pesanan.status, 'menunggu_bayar');
    assert.equal(p.json.pesanan.pembayaran[0].status, 'menunggu');
  });

  it('nominal tidak cocok ditandai gagal dan undangan tetap belum aktif', async () => {
    const x = await siapCheckout('nominal-salah');
    const r = await kirimWebhook(t, { referensi: x.referensi, tipe: 'pembayaran.berhasil', jumlah: x.jumlah - 1 });
    assert.equal(r.status, 200);
    assert.equal(r.json.status, 'gagal');
    const p = await t.minta('GET', `/app/api/pesanan/${x.pesananId}`, { cookie: a.cookie });
    assert.equal(p.json.pesanan.status, 'menunggu_bayar');
    assert.equal(p.json.pesanan.pembayaran[0].status, 'gagal');
    const u = await t.minta('GET', `/app/api/undangan/${x.id}`, { cookie: a.cookie });
    assert.equal(u.json.undangan.status, 'menunggu_bayar');
    assert.equal((await t.minta('GET', `/app/api/undangan/${x.slug}/publik`)).status, 404);
  });

  it('pembayaran berhasil mengaktifkan undangan dan masa aktifnya sesuai paket', async () => {
    const x = await siapCheckout('berhasil-satu', 'reguler');
    const r = await kirimWebhook(t, { referensi: x.referensi, tipe: 'pembayaran.berhasil', jumlah: x.jumlah });
    assert.equal(r.status, 200);
    assert.equal(r.json.status, 'berhasil');
    const p = await t.minta('GET', `/app/api/pesanan/${x.pesananId}`, { cookie: a.cookie });
    assert.equal(p.json.pesanan.status, 'dibayar');
    assert.equal(p.json.pesanan.pembayaran[0].status, 'berhasil');
    assert.equal(p.json.undangan.status, 'aktif');
    const selisihHari = (Date.parse(p.json.pesanan.dibayar_pada) - Date.parse(p.json.pesanan.dibuat_pada)) / 86400000;
    assert.ok(selisihHari < 1);
    const aktifSampai = Date.parse(p.json.undangan.aktif_sampai);
    assert.ok(aktifSampai - Date.parse(p.json.pesanan.dibayar_pada) > 179 * 86400000 && aktifSampai - Date.parse(p.json.pesanan.dibayar_pada) < 181 * 86400000);
    // Undangan bisa dibuka tamu
    const tamu = await t.minta('GET', `/app/api/undangan/${x.slug}/publik`);
    assert.equal(tamu.status, 200);
    assert.equal(tamu.json.data.mempelai.wanita.nama, 'Rina Lestari');
  });

  it('webhook ganda tidak memproses dua kali dan tidak memperpanjang masa aktif', async () => {
    const x = await siapCheckout('ganda', 'premium');
    const isi = { referensi: x.referensi, tipe: 'pembayaran.berhasil', jumlah: x.jumlah };
    const r1 = await kirimWebhook(t, isi);
    assert.equal(r1.json.diproses, true);
    const sebelum = await t.minta('GET', `/app/api/pesanan/${x.pesananId}`, { cookie: a.cookie });
    const r2 = await kirimWebhook(t, isi);
    assert.equal(r2.status, 200);
    assert.equal(r2.json.duplikat, true);
    assert.equal(r2.json.diproses, false);
    const sesudah = await t.minta('GET', `/app/api/pesanan/${x.pesananId}`, { cookie: a.cookie });
    assert.equal(sesudah.json.undangan.aktif_sampai, sebelum.json.undangan.aktif_sampai);
    const whk = t.db.prepare('SELECT COUNT(*) AS n FROM webhook_masuk WHERE referensi = ?').get(x.referensi).n;
    assert.equal(whk, 1);
  });

  it('pembayaran gagal bisa dicoba lagi lewat /bayar tanpa mengubah pesanan', async () => {
    const x = await siapCheckout('coba-lagi');
    const gagal = await t.minta('POST', `/app/api/pembayaran/${x.referensi}/simulasi`, { cookie: a.cookie, body: { tipe: 'gagal' } });
    assert.equal(gagal.json.status, 'gagal');
    const lagi = await t.minta('POST', `/app/api/pesanan/${x.pesananId}/bayar`, { cookie: a.cookie, body: {} });
    assert.equal(lagi.status, 200);
    assert.notEqual(lagi.json.pembayaran.referensi, x.referensi);
    const ok = await t.minta('POST', `/app/api/pembayaran/${lagi.json.pembayaran.referensi}/simulasi`, { cookie: a.cookie, body: { tipe: 'berhasil' } });
    assert.equal(ok.json.status, 'berhasil');
    const p = await t.minta('GET', `/app/api/pesanan/${x.pesananId}`, { cookie: a.cookie });
    assert.equal(p.json.pesanan.status, 'dibayar');
    assert.equal(p.json.pesanan.pembayaran.length, 2);
  });

  it('pembayaran yang masuk setelah batas waktu tidak mengaktifkan undangan dan ditandai untuk admin', async () => {
    const x = await siapCheckout('telat-bayar');
    t.db.prepare('UPDATE pesanan SET kedaluwarsa_pada = ? WHERE id = ?').run(new Date(Date.now() - 1000).toISOString(), x.pesananId);
    const r = await kirimWebhook(t, { referensi: x.referensi, tipe: 'pembayaran.berhasil', jumlah: x.jumlah });
    assert.equal(r.status, 200);
    assert.equal(r.json.perlu_tindakan, 'pesanan_kedaluwarsa');
    const p = await t.minta('GET', `/app/api/pesanan/${x.pesananId}`, { cookie: a.cookie });
    assert.equal(p.json.pesanan.status, 'kedaluwarsa');
    assert.equal(p.json.undangan.status, 'draf');
    assert.equal(p.json.pesanan.catatan.includes('refund'), true);
    assert.equal((await t.minta('GET', `/app/api/undangan/${x.slug}/publik`)).status, 404);
  });

  it('pesanan lewat batas waktu otomatis kedaluwarsa saat daftar dibuka', async () => {
    const x = await siapCheckout('auto-kedaluwarsa');
    t.db.prepare('UPDATE pesanan SET kedaluwarsa_pada = ? WHERE id = ?').run(new Date(Date.now() - 1000).toISOString(), x.pesananId);
    const daftar = await t.minta('GET', '/app/api/pesanan', { cookie: a.cookie });
    const p = daftar.json.pesanan.find((o) => o.id === x.pesananId);
    assert.equal(p.status, 'kedaluwarsa');
    const u = await t.minta('GET', `/app/api/undangan/${x.id}`, { cookie: a.cookie });
    assert.equal(u.json.undangan.status, 'draf');
  });

  it('perubahan harga paket oleh admin tidak mengubah pesanan yang sudah dibuat', async () => {
    const x = await siapCheckout('harga-tetap');
    t.db.prepare("UPDATE paket SET harga = 149000 WHERE kode = 'reguler'").run();
    try {
      const p = await t.minta('GET', `/app/api/pesanan/${x.pesananId}`, { cookie: a.cookie });
      assert.equal(p.json.pesanan.harga, 99000);
      const r = await kirimWebhook(t, { referensi: x.referensi, tipe: 'pembayaran.berhasil', jumlah: 99000 });
      assert.equal(r.json.status, 'berhasil');
    } finally {
      t.db.prepare("UPDATE paket SET harga = 99000 WHERE kode = 'reguler'").run();
    }
  });

  it('pelanggan tidak bisa checkout untuk undangan yang sudah aktif', async () => {
    const x = await siapCheckout('sudah-aktif');
    await kirimWebhook(t, { referensi: x.referensi, tipe: 'pembayaran.berhasil', jumlah: x.jumlah });
    const co = await t.minta('POST', `/app/api/undangan/${x.id}/checkout`, { cookie: a.cookie, body: { paket_kode: 'reguler' } });
    assert.equal(co.status, 409);
  });
});
