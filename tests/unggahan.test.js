/* Uji unggah foto galeri: validasi isi berkas, batas ukuran, penyajian /unggahan/, dan izin. */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { mulaiUji, dataLengkap } from './bantu.js';
import { bukaDb, migrasi } from '../server/db.js';
import { seed } from '../server/seed.js';
import { bersihkanMetadata, jenisGambar, bersihkanUnggahanYatim } from '../server/layanan/unggahan.js';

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

/* ---------- Pembersih metadata gambar ---------- */

function chunkPng(tipe, data) {
  const buf = Buffer.alloc(12 + data.length);
  buf.writeUInt32BE(data.length, 0);
  buf.write(tipe, 4, 4, 'ascii');
  data.copy(buf, 8);
  return buf;
}

function pngDenganMetadata() {
  const tanda = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(1, 0); ihdr.writeUInt32BE(1, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([
    tanda,
    chunkPng('IHDR', ihdr),
    chunkPng('tEXt', Buffer.from('Author\0RAHASIA-TEKS', 'utf8')),
    chunkPng('eXIf', Buffer.from('RAHASIA-EXIF', 'utf8')),
    chunkPng('IDAT', Buffer.from([0x78, 0x9c, 0x03, 0x00, 0x00, 0x00, 0x00, 0x01])),
    chunkPng('IEND', Buffer.alloc(0)),
  ]);
}

function segJpeg(penanda, data) {
  const buf = Buffer.alloc(4 + data.length);
  buf[0] = 0xff; buf[1] = penanda;
  buf.writeUInt16BE(2 + data.length, 2);
  data.copy(buf, 4);
  return buf;
}

function jpegDenganExif() {
  return Buffer.concat([
    Buffer.from([0xff, 0xd8]),
    segJpeg(0xe0, Buffer.from('JFIF\0\x01\x01\0\0\x01\0\x01\0\0', 'latin1')),
    segJpeg(0xe1, Buffer.from('Exif\0\0RAHASIA-GPS', 'latin1')),
    segJpeg(0xed, Buffer.from('Photoshop 3.0\0RAHASIA-IPTC', 'latin1')),
    segJpeg(0xfe, Buffer.from('Komentar rahasia', 'latin1')),
    Buffer.concat([Buffer.from([0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00]), Buffer.from([0x12, 0x34, 0xff, 0xd9])]),
  ]);
}

function chunkWebpMentah(fourcc, data) {
  const pad = data.length % 2;
  const buf = Buffer.alloc(8 + data.length + pad);
  buf.write(fourcc, 0, 4, 'ascii');
  buf.writeUInt32LE(data.length, 4);
  data.copy(buf, 8);
  return buf;
}

function webpDenganMetadata() {
  const vp8x = Buffer.alloc(10);
  vp8x[0] = 0x0c; // flag EXIF + XMP menyala
  const isi = Buffer.concat([
    chunkWebpMentah('VP8X', vp8x),
    chunkWebpMentah('VP8 ', Buffer.from([0x00, 0x01, 0x02, 0x03])),
    chunkWebpMentah('EXIF', Buffer.from('RAHASIA-EXIF-WEBP', 'latin1')),
    chunkWebpMentah('XMP ', Buffer.from('RAHASIA-XMP-WEBP', 'latin1')),
  ]);
  const kepala = Buffer.alloc(12);
  kepala.write('RIFF', 0, 4, 'ascii');
  kepala.writeUInt32LE(4 + isi.length, 4);
  kepala.write('WEBP', 8, 4, 'ascii');
  return Buffer.concat([kepala, isi]);
}

describe('pembersih metadata foto unggahan', () => {
  it('membuang EXIF/XMP/IPTC/teks dari JPEG, PNG, dan WebP tanpa merusak struktur', () => {
    const jpg = bersihkanMetadata(jpegDenganExif());
    assert.equal(jenisGambar(jpg), 'jpg');
    assert.ok(!jpg.includes(Buffer.from('RAHASIA')), 'metadata JPEG hilang');
    assert.ok(!jpg.includes(Buffer.from('Komentar rahasia')));
    assert.ok(jpg.includes(Buffer.from('JFIF\0', 'latin1')), 'APP0 dipertahankan');
    assert.ok(jpg.includes(Buffer.from([0x12, 0x34, 0xff, 0xd9])), 'data gambar & EOI utuh');

    const png = bersihkanMetadata(pngDenganMetadata());
    assert.equal(jenisGambar(png), 'png');
    assert.ok(!png.includes(Buffer.from('RAHASIA')), 'metadata PNG hilang');
    assert.ok(png.includes(Buffer.from('IHDR')));
    assert.ok(png.includes(Buffer.from('IDAT')));
    assert.ok(png.includes(Buffer.from('IEND')));

    const webp = bersihkanMetadata(webpDenganMetadata());
    assert.equal(jenisGambar(webp), 'webp');
    assert.ok(!webp.includes(Buffer.from('RAHASIA')), 'metadata WebP hilang');
    assert.ok(!webp.includes(Buffer.from('EXIF')));
    assert.ok(!webp.includes(Buffer.from('XMP ')));
    assert.equal(webp.readUInt32LE(4), webp.length - 8, 'ukuran RIFF dihitung ulang');
    const idxVp8x = webp.indexOf(Buffer.from('VP8X'));
    assert.ok(idxVp8x > 0);
    assert.equal(webp[idxVp8x + 8] & 0x0c, 0, 'flag EXIF/XMP pada VP8X dibersihkan');
    assert.ok(webp.includes(Buffer.from('VP8 ')));
  });

  it('unggahan berisi metadata disimpan & disajikan dalam keadaan bersih', async () => {
    const pelanggan = await t.daftar('Pelanggan Metadata', 'meta@contoh.com');
    const asli = pngDenganMetadata();
    const bersih = bersihkanMetadata(asli);
    const r = await t.minta('POST', '/app/api/unggahan', {
      cookie: pelanggan.cookie, mentah: asli, headers: { 'Content-Type': 'image/png' },
    });
    assert.equal(r.status, 201);
    assert.equal(r.json.berkas.ukuran, bersih.length);
    assert.ok(bersih.length < asli.length);
    const tersimpan = fs.readFileSync(path.join(t.folderUnggahan, r.json.berkas.nama));
    assert.deepEqual(tersimpan, bersih);
    assert.ok(!tersimpan.includes(Buffer.from('RAHASIA')));
    const res = await fetch(t.dasar + r.json.berkas.url);
    assert.equal(res.status, 200);
    assert.deepEqual(Buffer.from(await res.arrayBuffer()), bersih);
  });
});

describe('pembersih berkas unggahan yatim', () => {
  it('hanya menghapus berkas tak terpakai yang lebih tua dari batas; mode kering tidak menghapus', () => {
    const db = bukaDb(':memory:');
    migrasi(db);
    seed(db);
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'undara-yatim-'));
    try {
      const waktu = new Date().toISOString();
      const templat = db.prepare('SELECT id FROM templat LIMIT 1').get();
      db.prepare('INSERT INTO pengguna (id, peran, nama, email, telepon, sandi_hash, dibuat_pada) VALUES (?, ?, ?, ?, NULL, ?, ?)')
        .run('usr_y', 'pelanggan', 'Pengguna Yatim', 'yatim@contoh.com', 'hash', waktu);
      const dirujuk = 'a'.repeat(32) + '.png';
      const yatimLama = 'b'.repeat(32) + '.jpg';
      const yatimBaru = 'c'.repeat(32) + '.webp';
      const asing = 'catatan.txt';
      db.prepare(`INSERT INTO undangan (id, pengguna_id, templat_id, slug, status, data, judul, aktif_sampai, dibuat_pada, diubah_pada)
        VALUES (?, ?, ?, ?, 'draf', ?, '', NULL, ?, ?)`)
        .run('und_y', 'usr_y', templat.id, 'undangan-yatim', JSON.stringify({ galeri: [{ src: `/unggahan/${dirujuk}`, alt: 'x' }] }), waktu, waktu);
      for (const nama of [dirujuk, yatimLama, yatimBaru, asing]) fs.writeFileSync(path.join(folder, nama), nama);
      const tua = new Date(Date.now() - 48 * 3600 * 1000);
      fs.utimesSync(path.join(folder, dirujuk), tua, tua);
      fs.utimesSync(path.join(folder, yatimLama), tua, tua);

      const kering = bersihkanUnggahanYatim(db, folder, { umurJam: 24, kering: true });
      assert.equal(kering.kering, true);
      assert.deepEqual(kering.dihapus.map((x) => x.nama), [yatimLama]);
      assert.ok(fs.existsSync(path.join(folder, yatimLama)), 'mode kering tidak menghapus');

      const nyata = bersihkanUnggahanYatim(db, folder, { umurJam: 24 });
      assert.deepEqual(nyata.dihapus.map((x) => x.nama), [yatimLama]);
      assert.ok(nyata.total_bita > 0);
      assert.equal(nyata.diperiksa, 3, 'hanya berkas bernama unggahan sah yang diperiksa');
      assert.ok(fs.existsSync(path.join(folder, dirujuk)), 'dirujuk undangan dipertahankan');
      assert.ok(fs.existsSync(path.join(folder, yatimBaru)), 'berkas baru dipertahankan');
      assert.ok(fs.existsSync(path.join(folder, asing)), 'nama tidak dikenal tidak disentuh');
      assert.ok(!fs.existsSync(path.join(folder, yatimLama)));
    } finally {
      db.close();
      fs.rmSync(folder, { recursive: true, force: true });
    }
  });
});
