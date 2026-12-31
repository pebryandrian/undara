/* Uji kesiapan produksi: adapter email HTTP + notifikasi pembayaran, backup database + unggahan,
   dan pembersih akun demo. */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { mulaiUji, buatUndanganAktif, dataLengkap, kirimWebhook } from './bantu.js';
import { bukaDb, migrasi } from '../server/db.js';
import { seed } from '../server/seed.js';
import { buatBackup } from '../skrip/backup.mjs';
import { hapusAkunDemo, AKUN_DEMO } from '../skrip/akun-demo.mjs';

async function serverEmailPalsu() {
  const diterima = [];
  let status = 200;
  const srv = http.createServer((req, res) => {
    let isi = '';
    req.on('data', (c) => { isi += c; });
    req.on('end', () => {
      let body = null;
      try { body = JSON.parse(isi); } catch { body = null; }
      diterima.push({ metode: req.method, url: req.url, headers: req.headers, body });
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ id: 'uji' }));
    });
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  return {
    url: `http://127.0.0.1:${srv.address().port}/emails`,
    diterima,
    aturStatus: (s) => { status = s; },
    tutup: () => new Promise((r) => srv.close(r)),
  };
}

describe('email HTTP & notifikasi pembayaran', () => {
  let t, palsu;
  before(async () => {
    palsu = await serverEmailPalsu();
    t = await mulaiUji({ email: { apiKey: 're_uji_rahasia', dari: 'Undara <uji@contoh.com>', apiUrl: palsu.url } });
  });
  after(async () => {
    await t.tutup();
    await palsu.tutup();
  });

  it('lupa sandi memakai adapter HTTP (Authorization, from, to, tautan reset) tanpa menulis outbox', async () => {
    const u = await t.daftar('Email Adapter', 'adapter@contoh.com', 'sandi-adapter-123');
    assert.ok(u.cookie);
    const sebelum = palsu.diterima.length;
    const r = await t.minta('POST', '/app/api/auth/lupa-sandi', { body: { email: 'adapter@contoh.com' } });
    assert.equal(r.status, 200);
    assert.equal(r.json.pratinjau, undefined, 'mode produksi tidak membocorkan tautan di respons');
    assert.equal(palsu.diterima.length, sebelum + 1);
    const kirim = palsu.diterima[palsu.diterima.length - 1];
    assert.equal(kirim.metode, 'POST');
    assert.equal(kirim.url, '/emails');
    assert.equal(kirim.headers.authorization, 'Bearer re_uji_rahasia');
    assert.match(kirim.headers['content-type'], /application\/json/);
    assert.equal(kirim.body.from, 'Undara <uji@contoh.com>');
    assert.deepEqual(kirim.body.to, ['adapter@contoh.com']);
    assert.equal(kirim.body.subject, 'Atur ulang kata sandi Undara');
    const m = kirim.body.text.match(new RegExp(`${t.dasar.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/reset-sandi\\?token=([A-Za-z0-9_-]+)`));
    assert.ok(m, 'tautan reset memakai alamat server');
    const reset = await t.minta('POST', '/app/api/auth/reset-sandi', { body: { token: m[1], sandi: 'sandi-adapter-baru-456' } });
    assert.equal(reset.status, 200);
    assert.equal(fs.readdirSync(t.folderOutbox).length, 0, 'email tidak ditulis ke outbox saat adapter HTTP aktif');
  });

  it('kegagalan penyedia email tidak menggagalkan permintaan lupa sandi', async () => {
    await t.daftar('Email Gagal', 'gagal-email@contoh.com');
    const asliError = console.error;
    const log = [];
    console.error = (...a) => { log.push(a.join(' ')); };
    try {
      palsu.aturStatus(500);
      const r = await t.minta('POST', '/app/api/auth/lupa-sandi', { body: { email: 'gagal-email@contoh.com' } });
      assert.equal(r.status, 200);
      assert.equal(r.json.ok, true);
      assert.ok(log.some((x) => /gagal dikirim/i.test(x)));
    } finally {
      palsu.aturStatus(200);
      console.error = asliError;
    }
  });

  it('pembayaran berhasil mengirim email undangan aktif sekali saja (simulasi & webhook)', async () => {
    const u = await t.daftar('Penerima Notifikasi', 'notif@contoh.com');
    const sebelum = palsu.diterima.length;
    const aktif = await buatUndanganAktif(t, u.cookie, { slug: 'notif-aktif' });
    assert.equal(palsu.diterima.length, sebelum + 1);
    const email = palsu.diterima[sebelum];
    assert.deepEqual(email.body.to, ['notif@contoh.com']);
    assert.match(email.body.subject, /sudah aktif/i);
    assert.ok(email.body.text.includes(`${t.dasar}/u/notif-aktif`));
    assert.ok(email.body.text.includes(`${t.dasar}/dashboard`));

    // Simulasi ulang tidak mengirim email lagi.
    const ulang = await t.minta('POST', `/app/api/pembayaran/${aktif.referensi}/simulasi`, { cookie: u.cookie, body: { tipe: 'berhasil' } });
    assert.equal(ulang.status, 200);
    assert.equal(ulang.json.duplikat, true);
    assert.equal(palsu.diterima.length, sebelum + 1);

    // Jalur webhook asli (bukan simulasi) juga mengirim notifikasi, dan event ganda diabaikan.
    const buat = await t.minta('POST', '/app/api/undangan', { cookie: u.cookie, body: { templat_kode: 'kawung-marun', slug: 'notif-webhook' } });
    const id = buat.json.undangan.id;
    assert.equal((await t.minta('PUT', `/app/api/undangan/${id}`, { cookie: u.cookie, body: { data: dataLengkap() } })).status, 200);
    const co = await t.minta('POST', `/app/api/undangan/${id}/checkout`, { cookie: u.cookie, body: { paket_kode: 'reguler' } });
    const isi = { referensi: co.json.pembayaran.referensi, tipe: 'pembayaran.berhasil', jumlah: 99000 };
    const wh = await kirimWebhook(t, isi);
    assert.equal(wh.status, 200);
    assert.equal(wh.json.status, 'berhasil');
    assert.equal(palsu.diterima.length, sebelum + 2);
    const emailWebhook = palsu.diterima[sebelum + 1];
    assert.ok(emailWebhook.body.text.includes(`${t.dasar}/u/notif-webhook`));
    const wh2 = await kirimWebhook(t, isi);
    assert.equal(wh2.json.duplikat, true);
    assert.equal(palsu.diterima.length, sebelum + 2, 'event webhook ganda tidak mengirim email lagi');
  });
});

describe('backup database & unggahan', () => {
  let akar;
  before(() => { akar = fs.mkdtempSync(path.join(os.tmpdir(), 'undara-backup-uji-')); });
  after(() => { fs.rmSync(akar, { recursive: true, force: true }); });

  it('membuat snapshot konsisten (VACUUM INTO) + salinan unggahan dan merotasi backup lama', () => {
    const dbFile = path.join(akar, 'undara.db');
    const unggahan = path.join(akar, 'unggahan');
    const tujuan = path.join(akar, 'backup');
    fs.mkdirSync(unggahan, { recursive: true });
    fs.writeFileSync(path.join(unggahan, 'foto-a.jpg'), Buffer.from('foto-a'));
    fs.writeFileSync(path.join(unggahan, 'foto-b.webp'), Buffer.from('foto-b'));
    const db = bukaDb(dbFile);
    migrasi(db);
    seed(db);
    db.prepare('INSERT INTO pengguna (id, peran, nama, email, telepon, sandi_hash, dibuat_pada) VALUES (?, ?, ?, ?, NULL, ?, ?)')
      .run('usr_backup_uji', 'pelanggan', 'Pengguna Backup', 'backup@contoh.com', 'hash', new Date().toISOString());

    // Database sumber tetap terbuka (seperti server yang sedang berjalan, mode WAL).
    const pertama = buatBackup({ dbFile, folderUnggahan: unggahan, folderTujuan: tujuan, simpan: 2, waktu: new Date('2027-01-02T03:04:05.678Z') });
    db.close();
    assert.equal(pertama.nama, 'backup-20270102-030405-678');
    assert.ok(fs.existsSync(path.join(pertama.folder, 'undara.db')));
    assert.equal(pertama.info.berkas_unggahan, 2);
    assert.equal(pertama.info.ukuran_db, fs.statSync(path.join(pertama.folder, 'undara.db')).size);
    const salinan = new DatabaseSync(path.join(pertama.folder, 'undara.db'));
    assert.equal(salinan.prepare("SELECT COUNT(*) AS n FROM pengguna WHERE email = 'backup@contoh.com'").get().n, 1, 'data terbaru ikut ter-backup');
    salinan.close();
    assert.deepEqual(fs.readFileSync(path.join(pertama.folder, 'unggahan', 'foto-a.jpg'), 'utf8'), 'foto-a');
    assert.ok(fs.readFileSync(path.join(pertama.folder, 'info.json'), 'utf8').includes('2027-01-02T03:04:05.678Z'));

    const kedua = buatBackup({ dbFile, folderUnggahan: unggahan, folderTujuan: tujuan, simpan: 2, waktu: new Date('2027-01-02T03:05:00.000Z') });
    assert.equal(kedua.dihapus.length, 0);
    const ketiga = buatBackup({ dbFile, folderUnggahan: unggahan, folderTujuan: tujuan, simpan: 2, waktu: new Date('2027-01-02T03:06:00.000Z') });
    assert.deepEqual(ketiga.dihapus, [pertama.nama]);
    assert.equal(ketiga.total_backup, 2);
    const sisa = fs.readdirSync(tujuan).sort();
    assert.deepEqual(sisa, ['backup-20270102-030500-000', 'backup-20270102-030600-000']);
  });

  it('menolak dengan pesan jelas bila database belum ada', () => {
    assert.throws(() => buatBackup({ dbFile: path.join(akar, 'tidak-ada.db'), folderTujuan: path.join(akar, 'b2') }), /tidak ditemukan/i);
  });
});

describe('hapus akun demo', () => {
  it('menghapus akun demo beserta datanya tanpa menyentuh akun lain', () => {
    const db = bukaDb(':memory:');
    migrasi(db);
    seed(db);
    const waktu = new Date().toISOString();
    const templat = db.prepare('SELECT id FROM templat LIMIT 1').get();
    const tambahPengguna = (id, peran, email) => db.prepare(
      'INSERT INTO pengguna (id, peran, nama, email, telepon, sandi_hash, dibuat_pada) VALUES (?, ?, ?, ?, NULL, ?, ?)',
    ).run(id, peran, 'Nama ' + email, email, 'hash', waktu);
    tambahPengguna('usr_demo_admin', 'admin', AKUN_DEMO.admin.email);
    tambahPengguna('usr_demo_pel', 'pelanggan', AKUN_DEMO.pelanggan.email);
    tambahPengguna('usr_asli', 'pelanggan', 'asli@contoh.com');

    const tambahUndangan = (id, penggunaId, slug) => db.prepare(
      `INSERT INTO undangan (id, pengguna_id, templat_id, slug, status, data, judul, aktif_sampai, dibuat_pada, diubah_pada)
       VALUES (?, ?, ?, ?, 'draf', '{}', '', NULL, ?, ?)`,
    ).run(id, penggunaId, templat.id, slug, waktu, waktu);
    tambahUndangan('und_demo', 'usr_demo_pel', 'demo-rina-dimas');
    tambahUndangan('und_asli', 'usr_asli', 'undangan-asli');

    db.prepare(`INSERT INTO pesanan (id, nomor, pengguna_id, undangan_id, paket_kode, paket_nama, harga, masa_aktif_hari, batas_foto, status, kedaluwarsa_pada, dibayar_pada, dibuat_pada, diubah_pada)
      VALUES ('psn_demo', 'UND-DEMO-1', 'usr_demo_pel', 'und_demo', 'premium', 'Premium', 199000, 365, 4, 'dibayar', ?, ?, ?, ?)`).run(waktu, waktu, waktu, waktu);
    db.prepare(`INSERT INTO pembayaran (id, pesanan_id, penyedia, referensi, jumlah, status, alasan_gagal, dibuat_pada, diubah_pada)
      VALUES ('pay_demo', 'psn_demo', 'sandbox', 'sbx_demo', 199000, 'berhasil', NULL, ?, ?)`).run(waktu, waktu);
    db.prepare(`INSERT INTO rsvp (id, undangan_id, nama, kehadiran, jumlah_tamu, ucapan, alamat_ip_hash, dibuat_pada)
      VALUES ('rsv_demo', 'und_demo', 'Tamu', 'hadir', 1, NULL, 'hash', ?)`).run(waktu);
    db.prepare('INSERT INTO sesi (id, pengguna_id, kedaluwarsa_pada, dibuat_pada) VALUES (?, ?, ?, ?)').run('sesi_demo', 'usr_demo_pel', waktu, waktu);
    db.prepare('INSERT INTO reset_sandi (id, pengguna_id, kedaluwarsa_pada, dipakai_pada, dibuat_pada) VALUES (?, ?, ?, NULL, ?)').run('reset_demo', 'usr_demo_pel', waktu, waktu);

    const hasil = hapusAkunDemo(db);
    assert.equal(hasil.pengguna, 2);
    assert.equal(hasil.undangan, 1);
    assert.equal(hasil.pesanan, 1);
    assert.equal(hasil.pembayaran, 1);
    assert.equal(hasil.rsvp, 1);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM pengguna WHERE email IN (?, ?)').get(AKUN_DEMO.admin.email, AKUN_DEMO.pelanggan.email).n, 0);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM undangan WHERE id = ?').get('und_demo').n, 0);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM pesanan WHERE id = ?').get('psn_demo').n, 0);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM pembayaran WHERE id = ?').get('pay_demo').n, 0);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM sesi WHERE pengguna_id = ?').get('usr_demo_pel').n, 0);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM reset_sandi WHERE pengguna_id = ?').get('usr_demo_pel').n, 0);
    // Akun dan undangan lain tetap utuh
    assert.ok(db.prepare('SELECT 1 FROM pengguna WHERE id = ?').get('usr_asli'));
    assert.ok(db.prepare('SELECT 1 FROM undangan WHERE id = ?').get('und_asli'));
    const ulang = hapusAkunDemo(db);
    assert.equal(ulang.pengguna, 0);
    db.close();
  });
});
