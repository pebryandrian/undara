/* Uji lupa kata sandi, reset kata sandi, ganti kata sandi, dan hapus undangan. */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { mulaiUji, buatUndanganAktif, dataLengkap } from './bantu.js';
import { sha256Hex } from '../server/keamanan.js';

let t;
before(async () => { t = await mulaiUji(); });
after(async () => { await t.tutup(); });

function tokenDariOutbox(folder, email) {
  const hasil = [];
  for (const nama of fs.readdirSync(folder).sort().reverse()) {
    const isi = fs.readFileSync(path.join(folder, nama), 'utf8');
    if (!isi.includes(`Kepada: ${email}\n`)) continue;
    const m = isi.match(/\/reset-sandi\?token=([A-Za-z0-9_-]+)/);
    if (m) hasil.push({ token: decodeURIComponent(m[1]), isi });
  }
  return hasil;
}

describe('lupa & reset kata sandi', () => {
  let akun;
  before(async () => {
    akun = await t.daftar('Akun Reset', 'reset-akun@contoh.com', 'sandi-awal-123');
  });

  it('email tidak dikenal tetap dijawab sama tanpa mengirim email', async () => {
    const sebelum = fs.readdirSync(t.folderOutbox).length;
    const r = await t.minta('POST', '/app/api/auth/lupa-sandi', { body: { email: 'tidak-ada@contoh.com' } });
    assert.equal(r.status, 200);
    assert.equal(r.json.ok, true);
    assert.match(r.json.pesan, /Jika email terdaftar/i);
    assert.equal(r.json.pratinjau, undefined, 'tanpa mode pengembangan tidak ada tautan di respons');
    const sesudah = fs.readdirSync(t.folderOutbox);
    assert.equal(sesudah.length, sebelum, 'tidak ada email keluar untuk alamat tak dikenal');
    assert.ok(!sesudah.some((nama) => fs.readFileSync(path.join(t.folderOutbox, nama), 'utf8').includes('tidak-ada@contoh.com')));
  });

  it('menolak format email tidak valid', async () => {
    const r = await t.minta('POST', '/app/api/auth/lupa-sandi', { body: { email: 'bukan-email' } });
    assert.equal(r.status, 422);
    assert.equal(r.json.kolom, 'email');
  });

  it('email terdaftar: token disimpan sebagai hash dan tautan dikirim ke outbox', async () => {
    const r = await t.minta('POST', '/app/api/auth/lupa-sandi', { body: { email: 'reset-akun@contoh.com' } });
    assert.equal(r.status, 200);
    assert.equal(r.json.pratinjau, undefined);
    const daftar = tokenDariOutbox(t.folderOutbox, 'reset-akun@contoh.com');
    assert.equal(daftar.length, 1);
    const { token, isi } = daftar[0];
    assert.ok(token.length >= 40);
    assert.ok(isi.includes('Subjek: Atur ulang kata sandi Undara'));
    assert.ok(isi.includes(`http://127.0.0.1:`));
    const baris = t.db.prepare('SELECT id, pengguna_id, dipakai_pada, kedaluwarsa_pada FROM reset_sandi WHERE pengguna_id = ?').all(akun.pengguna.id);
    assert.equal(baris.length, 1);
    assert.equal(baris[0].id, sha256Hex(token), 'database hanya menyimpan hash token');
    assert.equal(baris[0].dipakai_pada, null);
    assert.ok(Date.parse(baris[0].kedaluwarsa_pada) > Date.now());
  });

  it('permintaan baru membatalkan tautan lama', async () => {
    const sebelum = tokenDariOutbox(t.folderOutbox, 'reset-akun@contoh.com').map((x) => x.token);
    assert.ok(sebelum.length >= 1);
    const lama = sebelum[0];
    const r = await t.minta('POST', '/app/api/auth/lupa-sandi', { body: { email: 'reset-akun@contoh.com' } });
    assert.equal(r.status, 200);
    const semua = tokenDariOutbox(t.folderOutbox, 'reset-akun@contoh.com').map((x) => x.token);
    const baru = semua.find((x) => !sebelum.includes(x));
    assert.ok(baru, 'token baru terkirim');
    const pakaiLama = await t.minta('POST', '/app/api/auth/reset-sandi', { body: { token: lama, sandi: 'sandi-baru-456' } });
    assert.equal(pakaiLama.status, 422);
    assert.equal(pakaiLama.json.kolom, 'token');
    // Simpan token terbaru untuk uji berikutnya lewat variabel modul
    tokenTerbaru = baru;
  });

  let tokenTerbaru = '';

  it('reset menolak kata sandi terlalu pendek lalu berhasil dengan token baru', async () => {
    const pendek = await t.minta('POST', '/app/api/auth/reset-sandi', { body: { token: tokenTerbaru, sandi: '123' } });
    assert.equal(pendek.status, 422);
    assert.equal(pendek.json.kolom, 'sandi');

    const sesiKedua = await t.masuk('reset-akun@contoh.com', 'sandi-awal-123');
    assert.ok(akun.cookie);
    const ok = await t.minta('POST', '/app/api/auth/reset-sandi', { body: { token: tokenTerbaru, sandi: 'sandi-baru-456' } });
    assert.equal(ok.status, 200);
    assert.match(ok.json.pesan, /berhasil diganti/i);

    // Semua sesi lama dikeluarkan
    assert.equal((await t.minta('GET', '/app/api/auth/saya', { cookie: akun.cookie })).json.pengguna, null);
    assert.equal((await t.minta('GET', '/app/api/auth/saya', { cookie: sesiKedua.cookie })).json.pengguna, null);

    // Sandi lama gagal, sandi baru berhasil
    const lama = await t.minta('POST', '/app/api/auth/masuk', { body: { email: 'reset-akun@contoh.com', sandi: 'sandi-awal-123' } });
    assert.equal(lama.status, 401);
    const baru = await t.minta('POST', '/app/api/auth/masuk', { body: { email: 'reset-akun@contoh.com', sandi: 'sandi-baru-456' } });
    assert.equal(baru.status, 200);

    // Token sekali pakai
    const ulang = await t.minta('POST', '/app/api/auth/reset-sandi', { body: { token: tokenTerbaru, sandi: 'sandi-lagi-789' } });
    assert.equal(ulang.status, 422);
    assert.equal(ulang.json.kolom, 'token');
  });

  it('token kedaluwarsa, kosong, atau asing ditolak dengan pesan sama', async () => {
    const sebelum = tokenDariOutbox(t.folderOutbox, 'reset-akun@contoh.com').map((x) => x.token);
    const r = await t.minta('POST', '/app/api/auth/lupa-sandi', { body: { email: 'reset-akun@contoh.com' } });
    assert.equal(r.status, 200);
    const semua = tokenDariOutbox(t.folderOutbox, 'reset-akun@contoh.com').map((x) => x.token);
    const token = semua.find((x) => !sebelum.includes(x));
    assert.ok(token);
    t.db.prepare('UPDATE reset_sandi SET kedaluwarsa_pada = ? WHERE id = ?')
      .run(new Date(Date.now() - 1000).toISOString(), sha256Hex(token));
    const kadaluwarsa = await t.minta('POST', '/app/api/auth/reset-sandi', { body: { token, sandi: 'sandi-lain-999' } });
    assert.equal(kadaluwarsa.status, 422);
    assert.equal(kadaluwarsa.json.kolom, 'token');
    assert.match(kadaluwarsa.json.galat, /tidak valid atau sudah kedaluwarsa/i);

    for (const body of [{ token: '', sandi: 'sandi-lain-999' }, { token: 'token-asing-sekali', sandi: 'sandi-lain-999' }, { token: 'x'.repeat(201), sandi: 'sandi-lain-999' }]) {
      const x = await t.minta('POST', '/app/api/auth/reset-sandi', { body });
      assert.equal(x.status, 422, JSON.stringify(body).slice(0, 60));
      assert.equal(x.json.kolom, 'token');
    }
  });

  it('membatasi permintaan reset per email (5 per jam)', async () => {
    for (let i = 0; i < 5; i++) {
      const r = await t.minta('POST', '/app/api/auth/lupa-sandi', { body: { email: 'batas-reset@contoh.com' } });
      assert.equal(r.status, 200, `permintaan ke-${i + 1}`);
    }
    const lebih = await t.minta('POST', '/app/api/auth/lupa-sandi', { body: { email: 'batas-reset@contoh.com' } });
    assert.equal(lebih.status, 429);
  });

  it('mode pengembangan menyertakan pratinjau tautan reset di respons', async () => {
    const tDev = await mulaiUji({ modeDev: true });
    try {
      const u = await tDev.daftar('Akun Dev', 'dev-reset@contoh.com', 'sandi-dev-123');
      const r = await tDev.minta('POST', '/app/api/auth/lupa-sandi', { body: { email: 'dev-reset@contoh.com' } });
      assert.equal(r.status, 200);
      assert.ok(r.json.pratinjau && /^http:\/\/127\.0\.0\.1:\d+\/reset-sandi\?token=/.test(r.json.pratinjau.tautan));
      const token = new URL(r.json.pratinjau.tautan).searchParams.get('token');
      const ok = await tDev.minta('POST', '/app/api/auth/reset-sandi', { body: { token, sandi: 'sandi-dev-baru-456' } });
      assert.equal(ok.status, 200);
      assert.equal((await tDev.minta('GET', '/app/api/auth/saya', { cookie: u.cookie })).json.pengguna, null);
      assert.equal((await tDev.minta('POST', '/app/api/auth/masuk', { body: { email: 'dev-reset@contoh.com', sandi: 'sandi-dev-baru-456' } })).status, 200);
    } finally {
      await tDev.tutup();
    }
  });
});

describe('ganti kata sandi saat sudah masuk', () => {
  let pengguna, sesiLain;
  before(async () => {
    pengguna = await t.daftar('Pengguna Ganti', 'ganti-sandi@contoh.com', 'sandi-lama-123');
    sesiLain = await t.masuk('ganti-sandi@contoh.com', 'sandi-lama-123');
  });

  it('menolak tanpa login dan memvalidasi isian', async () => {
    const tanpa = await t.minta('POST', '/app/api/auth/ganti-sandi', { body: { sandi_lama: 'x', sandi_baru: 'sandi-baru-456' } });
    assert.equal(tanpa.status, 401);

    const kosong = await t.minta('POST', '/app/api/auth/ganti-sandi', { cookie: pengguna.cookie, body: { sandi_lama: '', sandi_baru: 'sandi-baru-456' } });
    assert.equal(kosong.status, 422);
    assert.equal(kosong.json.kolom, 'sandi_lama');

    const salah = await t.minta('POST', '/app/api/auth/ganti-sandi', { cookie: pengguna.cookie, body: { sandi_lama: 'bukan-sandi-ini', sandi_baru: 'sandi-baru-456' } });
    assert.equal(salah.status, 422);
    assert.equal(salah.json.kolom, 'sandi_lama');
    assert.match(salah.json.galat, /tidak cocok/i);

    const pendek = await t.minta('POST', '/app/api/auth/ganti-sandi', { cookie: pengguna.cookie, body: { sandi_lama: 'sandi-lama-123', sandi_baru: '123' } });
    assert.equal(pendek.status, 422);
    assert.equal(pendek.json.kolom, 'sandi_baru');

    const sama = await t.minta('POST', '/app/api/auth/ganti-sandi', { cookie: pengguna.cookie, body: { sandi_lama: 'sandi-lama-123', sandi_baru: 'sandi-lama-123' } });
    assert.equal(sama.status, 422);
    assert.equal(sama.json.kolom, 'sandi_baru');
  });

  it('mengganti sandi mempertahankan sesi saat ini dan mengeluarkan sesi lain', async () => {
    const r = await t.minta('POST', '/app/api/auth/ganti-sandi', { cookie: pengguna.cookie, body: { sandi_lama: 'sandi-lama-123', sandi_baru: 'sandi-ganti-baru-456' } });
    assert.equal(r.status, 200);
    assert.match(r.json.pesan, /berhasil diganti/i);
    assert.equal((await t.minta('GET', '/app/api/auth/saya', { cookie: pengguna.cookie })).json.pengguna.email, 'ganti-sandi@contoh.com');
    assert.equal((await t.minta('GET', '/app/api/auth/saya', { cookie: sesiLain.cookie })).json.pengguna, null);
    assert.equal((await t.minta('POST', '/app/api/auth/masuk', { body: { email: 'ganti-sandi@contoh.com', sandi: 'sandi-lama-123' } })).status, 401);
    assert.equal((await t.minta('POST', '/app/api/auth/masuk', { body: { email: 'ganti-sandi@contoh.com', sandi: 'sandi-ganti-baru-456' } })).status, 200);
  });

  it('ganti sandi juga membatalkan token reset yang belum dipakai', async () => {
    const sebelum = tokenDariOutbox(t.folderOutbox, 'ganti-sandi@contoh.com').map((x) => x.token);
    const minta = await t.minta('POST', '/app/api/auth/lupa-sandi', { body: { email: 'ganti-sandi@contoh.com' } });
    assert.equal(minta.status, 200);
    const semua = tokenDariOutbox(t.folderOutbox, 'ganti-sandi@contoh.com').map((x) => x.token);
    const token = semua.find((x) => !sebelum.includes(x));
    assert.ok(token);
    const ganti = await t.minta('POST', '/app/api/auth/ganti-sandi', { cookie: pengguna.cookie, body: { sandi_lama: 'sandi-ganti-baru-456', sandi_baru: 'sandi-ganti-lagi-789' } });
    assert.equal(ganti.status, 200);
    const reset = await t.minta('POST', '/app/api/auth/reset-sandi', { body: { token, sandi: 'sandi-tidak-dipakai-999' } });
    assert.equal(reset.status, 422);
    assert.equal(reset.json.kolom, 'token');
  });

  it('membatasi 5 percobaan kata sandi saat ini yang salah', async () => {
    const u = await t.daftar('Pengguna Batas Ganti', 'batas-ganti@contoh.com', 'sandi-benar-123');
    for (let i = 0; i < 5; i++) {
      const salah = await t.minta('POST', '/app/api/auth/ganti-sandi', { cookie: u.cookie, body: { sandi_lama: 'salah-sandi', sandi_baru: 'sandi-baru-456' } });
      assert.equal(salah.status, 422, `percobaan ke-${i + 1}`);
    }
    const lebih = await t.minta('POST', '/app/api/auth/ganti-sandi', { cookie: u.cookie, body: { sandi_lama: 'sandi-benar-123', sandi_baru: 'sandi-baru-456' } });
    assert.equal(lebih.status, 429);
  });
});

describe('hapus undangan pelanggan', () => {
  let pemilik, lain;
  before(async () => {
    pemilik = await t.daftar('Pemilik Hapus', 'hapus@contoh.com');
    lain = await t.daftar('Pelanggan Lain Hapus', 'hapus-lain@contoh.com');
  });

  it('menolak tanpa login dan tidak bisa menghapus undangan orang lain', async () => {
    const buat = await t.minta('POST', '/app/api/undangan', { cookie: pemilik.cookie, body: { templat_kode: 'kawung-marun', slug: 'punya-pemilik' } });
    const id = buat.json.undangan.id;
    assert.equal((await t.minta('DELETE', `/app/api/undangan/${id}`)).status, 401);
    assert.equal((await t.minta('DELETE', `/app/api/undangan/${id}`, { cookie: lain.cookie })).status, 404);
    assert.equal((await t.minta('GET', `/app/api/undangan/${id}`, { cookie: pemilik.cookie })).status, 200);
  });

  it('menghapus draf beserta RSVP dan membebaskan slug', async () => {
    const buat = await t.minta('POST', '/app/api/undangan', { cookie: pemilik.cookie, body: { templat_kode: 'kawung-marun', slug: 'draf-dihapus' } });
    const id = buat.json.undangan.id;
    t.db.prepare(`INSERT INTO rsvp (id, undangan_id, nama, kehadiran, jumlah_tamu, ucapan, alamat_ip_hash, dibuat_pada)
      VALUES ('rsv_hapus_uji', ?, 'Tamu Draf', 'hadir', 1, NULL, 'hash', ?)`).run(id, new Date().toISOString());
    const hapus = await t.minta('DELETE', `/app/api/undangan/${id}`, { cookie: pemilik.cookie, body: {} });
    assert.equal(hapus.status, 200);
    assert.equal(hapus.json.dihapus.slug, 'draf-dihapus');
    assert.equal((await t.minta('GET', `/app/api/undangan/${id}`, { cookie: pemilik.cookie })).status, 404);
    assert.equal(t.db.prepare('SELECT COUNT(*) AS n FROM rsvp WHERE undangan_id = ?').get(id).n, 0, 'RSVP ikut terhapus');
    const daftar = await t.minta('GET', '/app/api/undangan', { cookie: pemilik.cookie });
    assert.ok(!daftar.json.undangan.some((u) => u.id === id));
    const pakaiLagi = await t.minta('POST', '/app/api/undangan', { cookie: pemilik.cookie, body: { templat_kode: 'kawung-marun', slug: 'draf-dihapus' } });
    assert.equal(pakaiLagi.status, 201, 'slug bisa dipakai lagi setelah dihapus');
  });

  it('menghapus draf dengan pesanan menunggu bayar ikut membersihkan pesanan & pembayaran', async () => {
    const buat = await t.minta('POST', '/app/api/undangan', { cookie: pemilik.cookie, body: { templat_kode: 'kawung-marun', slug: 'belum-dibayar' } });
    const id = buat.json.undangan.id;
    assert.equal((await t.minta('PUT', `/app/api/undangan/${id}`, { cookie: pemilik.cookie, body: { data: dataLengkap() } })).status, 200);
    const co = await t.minta('POST', `/app/api/undangan/${id}/checkout`, { cookie: pemilik.cookie, body: { paket_kode: 'reguler' } });
    assert.equal(co.status, 201);
    const pesananId = co.json.pesanan.id;
    const hapus = await t.minta('DELETE', `/app/api/undangan/${id}`, { cookie: pemilik.cookie, body: {} });
    assert.equal(hapus.status, 200);
    assert.equal(t.db.prepare('SELECT COUNT(*) AS n FROM pesanan WHERE id = ?').get(pesananId).n, 0);
    assert.equal(t.db.prepare('SELECT COUNT(*) AS n FROM pembayaran WHERE pesanan_id = ?').get(pesananId).n, 0);
  });

  it('undangan aktif atau yang pernah dibayar tidak bisa dihapus', async () => {
    const aktif = await buatUndanganAktif(t, pemilik.cookie, { slug: 'sudah-dibayar' });
    const tolak = await t.minta('DELETE', `/app/api/undangan/${aktif.undanganId}`, { cookie: pemilik.cookie, body: {} });
    assert.equal(tolak.status, 409);
    assert.match(tolak.json.galat, /sudah aktif|sudah dibayar/i);
    assert.equal((await t.minta('GET', `/app/api/undangan/${aktif.slug}/publik`)).status, 200, 'undangan tetap ada');

    // Undangan kedaluwarsa yang pernah dibayar juga tetap dilindungi.
    t.db.prepare('UPDATE undangan SET aktif_sampai = ? WHERE id = ?')
      .run(new Date(Date.now() - 1000).toISOString(), aktif.undanganId);
    await t.minta('GET', '/app/api/undangan', { cookie: pemilik.cookie });
    const tolakKedaluwarsa = await t.minta('DELETE', `/app/api/undangan/${aktif.undanganId}`, { cookie: pemilik.cookie, body: {} });
    assert.equal(tolakKedaluwarsa.status, 409);
    assert.ok(t.db.prepare('SELECT 1 FROM undangan WHERE id = ?').get(aktif.undanganId));
    assert.ok(t.db.prepare('SELECT 1 FROM pesanan WHERE undangan_id = ?').get(aktif.undanganId));
  });
});
