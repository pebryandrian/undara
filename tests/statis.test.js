/* Asap (uji singkat): memastikan server melayani halaman & berkas statis hasil build. */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { bukaDb, migrasi, AKAR } from '../server/db.js';
import { seed } from '../server/seed.js';
import { buatServer } from '../server/index.js';

const folderDist = path.join(AKAR, 'dist');
const adaBuild = fs.existsSync(path.join(folderDist, 'index.html'));
let server, dasar, db;

before(async () => {
  if (!adaBuild) return;
  db = bukaDb(':memory:');
  migrasi(db);
  seed(db);
  ({ server } = buatServer({ db, folderStatis: folderDist }));
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  dasar = `http://127.0.0.1:${server.address().port}`;
});
after(async () => { if (server) await new Promise((r) => server.close(r)); });

const halaman = ['/', '/galeri', '/masuk', '/reset-sandi', '/verifikasi-email', '/privasi', '/syarat', '/editor', '/checkout', '/bayar', '/dashboard', '/admin'];

test('halaman platform dilayani dengan URL bersih dan header keamanan', { skip: !adaBuild }, async () => {
  for (const jalur of halaman) {
    const res = await fetch(dasar + jalur);
    assert.equal(res.status, 200, jalur);
    assert.match(res.headers.get('content-type'), /text\/html/);
    const html = await res.text();
    assert.match(html, /<main id="halaman"/, jalur + ' punya kerangka');
    assert.ok(res.headers.get('content-security-policy'), 'CSP ada di ' + jalur);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('x-frame-options'), 'DENY');
  }
});

test('halaman legal & verifikasi email tersedia dan memuat kerangka', { skip: !adaBuild }, async () => {
  for (const [jalur, pola] of [['/privasi', /Kebijakan Privasi/], ['/syarat', /Syarat Layanan/], ['/verifikasi-email', /Verifikasi email/]]) {
    const res = await fetch(dasar + jalur);
    assert.equal(res.status, 200, jalur);
    const html = await res.text();
    assert.match(html, pola, jalur);
    assert.match(html, /<main id="halaman"/, jalur + ' punya kerangka');
  }
});

test('halaman tamu /u/<slug> dilayani oleh u.html', { skip: !adaBuild }, async () => {
  for (const jalur of ['/u/rina-dimas', '/u/rina-dimas/']) {
    const res = await fetch(dasar + jalur);
    assert.equal(res.status, 200, jalur);
    assert.match(await res.text(), /src\/js\/tamu\/mulai|assets\/undangan/, 'skrip tamu ada');
  }
});

test('path traversal dan berkas yang tidak ada tidak membocorkan isi folder proyek', { skip: !adaBuild }, async () => {
  for (const jalur of ['/..%2fpackage.json', '/%2e%2e/%2e%2e/package.json', '/assets/../../package.json', '/tidak-ada', '/app/../server/db.js']) {
    const res = await fetch(dasar + jalur);
    assert.equal(res.status, 404, jalur);
  }
});

test('halaman statis pelanggan lama tetap dilayani', { skip: !adaBuild }, async () => {
  const res = await fetch(dasar + '/rina-dimas/');
  assert.equal(res.status, 200);
  assert.match(await res.text(), /meta name="pelanggan" content="rina-dimas"/);
});

test('API tetap berjalan di server yang sama dan tidak di-cache', { skip: !adaBuild }, async () => {
  const res = await fetch(dasar + '/app/api/kesehatan');
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  const katalog = await (await fetch(dasar + '/app/api/publik/katalog')).json();
  assert.equal(katalog.templat.length, 6);
});
