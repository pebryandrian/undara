/* Uji unggah foto galeri: validasi isi berkas, batas ukuran, penyajian /unggahan/, dan izin. */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { mulaiUji, dataLengkap } from './bantu.js';

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);

let t;
before(async () => { t = await mulaiUji(); });
after(async () => { await t.tutup(); });

describe('unggah foto galeri', () => {
  let pelanggan;
  before(async () => { pelanggan = await t.daftar('Pelanggan Unggah', 'unggah@contoh.com'); });

  it('menolak unggahan tanpa login, tipe salah, dan berkas bukan gambar', async () => {
    const tanpaLogin = await t.minta('POST', '/app/api/unggahan', { mentah: PNG, headers: { 'Content-Type': 'image/png' } });
    assert.equal(tanpaLogin.status, 401);

    const tipeSalah = await t.minta('POST', '/app/api/unggahan', { cookie: pelanggan.cookie, body: { a: 1 } });
    assert.equal(tipeSalah.status, 415);

    const bukanGambar = await t.minta('POST', '/app/api/unggahan', {
      cookie: pelanggan.cookie, mentah: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'),
      headers: { 'Content-Type': 'image/png' },
    });
    assert.equal(bukanGambar.status, 422);
    assert.match(bukanGambar.json.galat, /bukan foto/i);
  });

  it('menyimpan foto PNG yang valid lalu menyajikannya di /unggahan/<nama>', async () => {
    const r = await t.minta('POST', '/app/api/unggahan', {
      cookie: pelanggan.cookie, mentah: PNG, headers: { 'Content-Type': 'image/png' },
    });
    assert.equal(r.status, 201);
    const { url, nama, tipe, ukuran } = r.json.berkas;
    assert.match(url, /^\/unggahan\/[a-f0-9]{32}\.png$/);
    assert.equal(tipe, 'image/png');
    assert.equal(ukuran, PNG.length);
    assert.ok(fs.existsSync(path.join(t.folderUnggahan, nama)), 'berkas tersimpan di folder unggahan');

    const res = await fetch(t.dasar + url);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-type'), 'image/png');
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.match(res.headers.get('cache-control'), /immutable/);
    assert.deepEqual(Buffer.from(await res.arrayBuffer()), PNG);

    const kepala = await fetch(t.dasar + url, { method: 'HEAD' });
    assert.equal(kepala.status, 200);
    assert.equal(kepala.headers.get('content-length'), String(PNG.length));
  });

  it('menolak berkas lebih dari 5 MB', async () => {
    const besar = Buffer.alloc(5 * 1024 * 1024 + 1);
    PNG.copy(besar);
    const r = await t.minta('POST', '/app/api/unggahan', {
      cookie: pelanggan.cookie, mentah: besar, headers: { 'Content-Type': 'image/png' },
    });
    assert.equal(r.status, 413);
  });

  it('tidak menyajikan nama berkas yang tidak sah atau keluar folder', async () => {
    for (const jalur of ['/unggahan/../package.json', '/unggahan/abc.png', '/unggahan/' + 'a'.repeat(32) + '.png', '/unggahan/%2e%2e%2fpackage.json']) {
      const res = await fetch(t.dasar + jalur);
      assert.equal(res.status, 404, jalur);
    }
  });

  it('alamat hasil unggahan diterima di galeri undangan, selain https tetap ditolak', async () => {
    const unggah = await t.minta('POST', '/app/api/unggahan', { cookie: pelanggan.cookie, mentah: PNG, headers: { 'Content-Type': 'image/png' } });
    const url = unggah.json.berkas.url;
    const buat = await t.minta('POST', '/app/api/undangan', { cookie: pelanggan.cookie, body: { templat_kode: 'kawung-marun' } });
    const id = buat.json.undangan.id;
    const simpan = await t.minta('PUT', `/app/api/undangan/${id}`, {
      cookie: pelanggan.cookie, body: { data: dataLengkap({ galeri: [{ src: url, alt: 'Unggahan' }] }) },
    });
    assert.equal(simpan.status, 200);
    assert.equal(simpan.json.undangan.data.galeri[0].src, url);

    for (const src of ['http://contoh.com/a.jpg', '/unggahan/../rahasia.png', 'javascript:alert(1)']) {
      const salah = await t.minta('PUT', `/app/api/undangan/${id}`, {
        cookie: pelanggan.cookie, body: { data: dataLengkap({ galeri: [{ src, alt: 'x' }] }) },
      });
      assert.equal(salah.status, 422, src);
      assert.equal(salah.json.kolom, 'galeri.0.src', src);
    }
  });
});
