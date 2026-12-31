/* Uji CMS tampilan: pelanggan memilih tema, gaya sampul, dan urutan/bagian undangan sendiri. */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mulaiUji, dataLengkap, buatUndanganAktif } from './bantu.js';

let t;
before(async () => { t = await mulaiUji(); });
after(async () => { await t.tutup(); });

describe('tampilan undangan pilihan pelanggan', () => {
  let cookie, aktif;
  before(async () => {
    const u = await t.daftar('Pelanggan Tampilan', 'tampilan@contoh.com');
    cookie = u.cookie;
    aktif = await buatUndanganAktif(t, cookie, { slug: 'tampilan-uji', data: dataLengkap() });
  });

  it('undangan tanpa pilihan tampilan memakai tema & gaya bawaan templat', async () => {
    const r = await t.minta('GET', `/app/api/undangan/${aktif.slug}/publik`);
    assert.equal(r.status, 200);
    assert.equal(r.json.tema.nama, 'Kawung Marun Klasik');
    assert.equal(r.json.gaya, 'kawung');
    assert.deepEqual(r.json.data.tampilan, { tema: '', gaya: '', bagian: [] });
  });

  it('pelanggan mengganti tema, gaya, dan urutan bagian pada undangan aktif', async () => {
    const data = dataLengkap({
      tampilan: {
        tema: 'malam-emas',
        gaya: 'polos',
        bagian: [
          { id: 'acara', tampil: true },
          { id: 'rsvp', tampil: true },
          { id: 'amplop', tampil: false },
          { id: 'mempelai', tampil: true },
          { id: 'tidak-ada', tampil: true },
          { id: 'acara', tampil: false },
          { id: 'galeri', tampil: true },
        ],
      },
    });
    const simpan = await t.minta('PUT', `/app/api/undangan/${aktif.undanganId}`, { cookie, body: { data } });
    assert.equal(simpan.status, 200);
    const bagian = simpan.json.undangan.data.tampilan.bagian;
    assert.deepEqual(bagian.map((b) => b.id), ['acara', 'rsvp', 'amplop', 'mempelai', 'galeri', 'cerita', 'hitung']);
    assert.equal(bagian.find((b) => b.id === 'amplop').tampil, false);
    // Duplikat dibuang; status 'tampil' dari kemunculan pertama yang dipakai.
    assert.equal(bagian.find((b) => b.id === 'acara').tampil, true);
    // Bagian yang belum dikenal (mis. bagian baru) tetap tampil di urutan paling akhir.
    assert.equal(bagian.find((b) => b.id === 'cerita').tampil, true);
    assert.equal(bagian.find((b) => b.id === 'hitung').tampil, true);

    const publik = await t.minta('GET', `/app/api/undangan/${aktif.slug}/publik`);
    assert.equal(publik.status, 200);
    assert.equal(publik.json.tema.nama, 'Malam Emas');
    assert.equal(publik.json.gaya, 'polos');
    assert.deepEqual(publik.json.data.tampilan.bagian.map((b) => b.id), ['acara', 'rsvp', 'amplop', 'mempelai', 'galeri', 'cerita', 'hitung']);
  });

  it('tema atau gaya yang tidak dikenal kembali ke bawaan templat', async () => {
    const data = dataLengkap({ tampilan: { tema: 'Tema Hantu!', gaya: 'melayang' } });
    const simpan = await t.minta('PUT', `/app/api/undangan/${aktif.undanganId}`, { cookie, body: { data } });
    assert.equal(simpan.status, 200);
    assert.deepEqual(simpan.json.undangan.data.tampilan, { tema: '', gaya: '', bagian: [] });
    const publik = await t.minta('GET', `/app/api/undangan/${aktif.slug}/publik`);
    assert.equal(publik.json.tema.nama, 'Kawung Marun Klasik');
    assert.equal(publik.json.gaya, 'kawung');
  });

  it('tema berpola sah tetapi tidak ada di server jatuh ke tema templat', async () => {
    const data = dataLengkap({ tampilan: { tema: 'belum-ada', gaya: 'bingkai', bagian: [] } });
    const simpan = await t.minta('PUT', `/app/api/undangan/${aktif.undanganId}`, { cookie, body: { data } });
    assert.equal(simpan.status, 200);
    assert.equal(simpan.json.undangan.data.tampilan.tema, 'belum-ada');
    assert.equal(simpan.json.undangan.data.tampilan.gaya, 'bingkai');
    const publik = await t.minta('GET', `/app/api/undangan/${aktif.slug}/publik`);
    assert.equal(publik.json.tema.nama, 'Kawung Marun Klasik');
    assert.equal(publik.json.gaya, 'bingkai');
  });

  it('tiap templat membawa tema & gaya bawaannya sendiri ke detail pelanggan', async () => {
    const buat = await t.minta('POST', '/app/api/undangan', { cookie, body: { templat_kode: 'terakota-pagi' } });
    assert.equal(buat.status, 201);
    assert.equal(buat.json.undangan.templat_gaya, 'bingkai');
    assert.equal(buat.json.undangan.tema, 'terakota');
    assert.deepEqual(buat.json.undangan.data.tampilan, { tema: '', gaya: '', bagian: [] });
    const buat2 = await t.minta('POST', '/app/api/undangan', { cookie, body: { templat_kode: 'samudra-biru' } });
    assert.equal(buat2.json.undangan.templat_gaya, 'polos');
    assert.equal(buat2.json.undangan.tema, 'biru-laut');
  });
});

describe('admin: gaya templat', () => {
  let admin;
  before(async () => { admin = await t.masuk('admin@undara.test', 'sandi-admin-panjang-123'); });

  it('daftar templat admin menyertakan pilihan gaya', async () => {
    const r = await t.minta('GET', '/app/api/admin/templat', { cookie: admin.cookie });
    assert.equal(r.status, 200);
    assert.deepEqual(r.json.gaya_tersedia, ['kawung', 'polos', 'bingkai']);
    for (const tpl of r.json.templat) assert.ok(['kawung', 'polos', 'bingkai'].includes(tpl.gaya), `gaya ${tpl.kode}`);
  });

  it('admin menolak gaya tak dikenal dan bisa mengganti gaya templat', async () => {
    const salah = await t.minta('POST', '/app/api/admin/templat', {
      cookie: admin.cookie,
      body: { kode: 'gaya-salah', nama: 'Gaya Salah', deskripsi: 'Deskripsi yang cukup panjang.', suasana: 'Tenang', tema: 'kawung-marun', gaya: 'melayang' },
    });
    assert.equal(salah.status, 422);

    const daftar = await t.minta('GET', '/app/api/admin/templat', { cookie: admin.cookie });
    const satu = daftar.json.templat.find((x) => x.kode === 'samudra-biru');
    assert.equal(satu.gaya, 'polos');
    const ubah = await t.minta('PUT', `/app/api/admin/templat/${satu.id}`, { cookie: admin.cookie, body: { gaya: 'bingkai' } });
    assert.equal(ubah.status, 200);
    assert.equal(ubah.json.templat.gaya, 'bingkai');
  });
});
