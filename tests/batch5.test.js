/* Uji Batch 5: audit admin, verifikasi email, notifikasi refund, pengingat kedaluwarsa, healthcheck. */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { mulaiUji, buatUndanganAktif, dataLengkap } from './bantu.js';
import { sha256Hex } from '../server/keamanan.js';
import { kirimPengingatKedaluwarsa, daftarUndanganAkanKedaluwarsa } from '../server/layanan/notifikasi.js';
import { cekKesehatan } from '../skrip/cek-kesehatan.mjs';

const ADMIN = { email: 'admin@undara.test', sandi: 'sandi-admin-panjang-123' };

function emailUntuk(folder, email, { subjek = null, jalur = null } = {}) {
  if (!fs.existsSync(folder)) return [];
  const hasil = [];
  for (const nama of fs.readdirSync(folder).sort().reverse()) {
    const isi = fs.readFileSync(path.join(folder, nama), 'utf8');
    if (!isi.includes(`Kepada: ${email}\n`)) continue;
    if (subjek && !isi.includes(subjek)) continue;
    if (jalur) {
      const m = isi.match(jalur);
      if (!m) continue;
      hasil.push({ isi, cocok: m });
    } else hasil.push({ isi });
  }
  return hasil;
}

function konteksOutbox(t) {
  return {
    aman: false,
    urlPublik: '',
    folderOutbox: t.folderOutbox,
    email: { apiKey: '', apiUrl: '' },
  };
}

let t;
before(async () => { t = await mulaiUji(); });
after(async () => { await t.tutup(); });

describe('audit admin', () => {
  it('mencatat tindakan admin penting dan menyediakan daftar berhalaman + pencarian', async () => {
    const admin = await t.masuk(ADMIN.email, ADMIN.sandi);
    const pemilik = await t.daftar('Pelanggan Audit', 'audit-pelanggan@contoh.com');
    const aktif = await buatUndanganAktif(t, pemilik.cookie, { slug: 'audit-undangan' });

    const templat = await t.minta('POST', '/app/api/admin/templat', {
      cookie: admin.cookie,
      body: { kode: 'templat-audit', nama: 'Templat Audit', deskripsi: 'Templat untuk menguji jejak audit admin.', suasana: 'Tenang', tema: 'kawung-marun', gaya: 'kawung', aktif: true, urutan: 50 },
    });
    assert.equal(templat.status, 201);
    const ubahTemplat = await t.minta('PUT', `/app/api/admin/templat/${templat.json.templat.id}`, { cookie: admin.cookie, body: { aktif: false } });
    assert.equal(ubahTemplat.status, 200);
    const ubahPaket = await t.minta('PUT', '/app/api/admin/paket/reguler', { cookie: admin.cookie, body: { harga: 99000 } });
    assert.equal(ubahPaket.status, 200);

    const rsvp = await t.minta('POST', '/app/api/undangan/audit-undangan/rsvp', {
      body: { nama: 'Tamu Audit', kehadiran: 'hadir', jumlah_tamu: 1, ucapan: 'Ucapan untuk audit.' },
    });
    assert.equal(rsvp.status, 201);
    const rsvpId = rsvp.json.rsvp.id;
    assert.equal((await t.minta('POST', `/app/api/admin/undangan/${aktif.undanganId}/rsvp/${rsvpId}/sembunyikan`, { cookie: admin.cookie, body: { sembunyikan: true } })).status, 200);
    assert.equal((await t.minta('POST', `/app/api/admin/undangan/${aktif.undanganId}/rsvp/${rsvpId}/sembunyikan`, { cookie: admin.cookie, body: { sembunyikan: false } })).status, 200);
    assert.equal((await t.minta('DELETE', `/app/api/admin/undangan/${aktif.undanganId}/rsvp/${rsvpId}`, { cookie: admin.cookie, body: {} })).status, 200);

    const ganti = await t.minta('PUT', `/app/api/admin/undangan/${aktif.undanganId}/templat`, { cookie: admin.cookie, body: { templat_kode: 'senja-ungu' } });
    assert.equal(ganti.status, 200);

    const refund = await t.minta('POST', `/app/api/admin/pesanan/${aktif.pesananId}/refund`, {
      cookie: admin.cookie, body: { alasan: 'Uji refund lewat audit.' },
    });
    assert.equal(refund.status, 200);
    const surelRefund = emailUntuk(t.folderOutbox, pemilik.pengguna.email, { subjek: 'Refund pesanan' });
    assert.equal(surelRefund.length, 1, 'email refund terkirim ke pemilik');
    assert.match(surelRefund[0].isi, /Uji refund lewat audit\./);
    assert.match(surelRefund[0].isi, /refund|dikembalikan/i);

    const orderLain = await t.minta('POST', '/app/api/undangan', { cookie: pemilik.cookie, body: { templat_kode: 'kawung-marun' } });
    assert.equal(orderLain.status, 201);
    assert.equal((await t.minta('PUT', `/app/api/undangan/${orderLain.json.undangan.id}`, { cookie: pemilik.cookie, body: { data: dataLengkap() } })).status, 200);
    const co = await t.minta('POST', `/app/api/undangan/${orderLain.json.undangan.id}/checkout`, { cookie: pemilik.cookie, body: { paket_kode: 'reguler' } });
    assert.equal(co.status, 201);
    const kedaluwarsa = await t.minta('POST', `/app/api/admin/pesanan/${co.json.pesanan.id}/kedaluwarsa`, { cookie: admin.cookie, body: {} });
    assert.equal(kedaluwarsa.status, 200);

    const adminBaru = await t.minta('POST', '/app/api/admin/admin', {
      cookie: admin.cookie, body: { nama: 'Admin Audit Baru', email: 'admin-audit-baru@contoh.com', sandi: 'sandi-admin-baru-123' },
    });
    assert.equal(adminBaru.status, 201);

    const daftar = await t.minta('GET', '/app/api/admin/audit?batas=5&halaman=1', { cookie: admin.cookie });
    assert.equal(daftar.status, 200);
    assert.equal(daftar.json.total, 10);
    assert.equal(daftar.json.halaman, 1);
    assert.equal(daftar.json.halaman_total, 2);
    assert.equal(daftar.json.catatan.length, 5);
    assert.equal(daftar.json.catatan[0].aksi, 'admin.buat', 'tindakan terbaru di atas');
    assert.equal(daftar.json.catatan[0].admin_nama, 'Admin Uji');
    assert.equal(daftar.json.catatan[0].detail.email, 'admin-audit-baru@contoh.com');
    const semua = await t.minta('GET', '/app/api/admin/audit?batas=100', { cookie: admin.cookie });
    const aksi = new Set(semua.json.catatan.map((c) => c.aksi));
    for (const wajib of ['templat.buat', 'templat.ubah', 'paket.ubah', 'rsvp.sembunyikan', 'rsvp.tampilkan', 'rsvp.hapus', 'undangan.ganti_templat', 'pesanan.refund', 'pesanan.kedaluwarsa', 'admin.buat']) {
      assert.ok(aksi.has(wajib), 'aksi tercatat: ' + wajib);
    }
    const refundAudit = semua.json.catatan.find((c) => c.aksi === 'pesanan.refund');
    assert.equal(refundAudit.detail.alasan, 'Uji refund lewat audit.');
    assert.equal(refundAudit.detail.nomor, refund.json.pesanan.nomor);
    const gantiAudit = semua.json.catatan.find((c) => c.aksi === 'undangan.ganti_templat');
    assert.equal(gantiAudit.detail.dari, 'kawung-marun');
    assert.equal(gantiAudit.detail.ke, 'senja-ungu');

    const cari = await t.minta('GET', '/app/api/admin/audit?q=refund', { cookie: admin.cookie });
    assert.equal(cari.json.total, 1);
    assert.equal(cari.json.catatan[0].aksi, 'pesanan.refund');
    const cariDetail = await t.minta('GET', '/app/api/admin/audit?q=Admin%20Audit%20Baru', { cookie: admin.cookie });
    assert.equal(cariDetail.json.total, 1);
    assert.equal(cariDetail.json.catatan[0].aksi, 'admin.buat');
    const kosong = await t.minta('GET', '/app/api/admin/audit?q=tidak-ada-xyz', { cookie: admin.cookie });
    assert.equal(kosong.json.total, 0);
    assert.equal(kosong.json.halaman, 1);
    assert.equal(kosong.json.halaman_total, 1);
    assert.equal((await t.minta('GET', '/app/api/admin/audit', { cookie: pemilik.cookie })).status, 403);
    assert.equal((await t.minta('GET', '/app/api/admin/audit')).status, 401);

    // Refund kedua ditolak dan tidak menambah audit/email
    const refund2 = await t.minta('POST', `/app/api/admin/pesanan/${aktif.pesananId}/refund`, { cookie: admin.cookie, body: { alasan: 'Coba refund lagi.' } });
    assert.equal(refund2.status, 409);
    const setelahRefund2 = await t.minta('GET', '/app/api/admin/audit?batas=100', { cookie: admin.cookie });
    assert.equal(setelahRefund2.json.total, 10);
    assert.equal(emailUntuk(t.folderOutbox, pemilik.pengguna.email, { subjek: 'Refund pesanan' }).length, 1);
  });
});

describe('verifikasi email', () => {
  it('mengirim tautan verifikasi saat daftar, menyimpan hash token, dan bisa diverifikasi sekali', async () => {
    const email = 'verif-utama@contoh.com';
    const daftar = await t.minta('POST', '/app/api/auth/daftar', { body: { nama: 'Verif Utama', email, sandi: 'sandi-verif-123', setuju: true } });
    assert.equal(daftar.status, 201);
    assert.equal(daftar.json.pengguna.email_terverifikasi, false);
    const surel = emailUntuk(t.folderOutbox, email, { subjek: 'Verifikasi email akun Undara', jalur: /\/verifikasi-email\?token=([A-Za-z0-9_-]+)/ });
    assert.equal(surel.length, 1);
    const token = surel[0].cocok[1];
    assert.ok(token.length >= 40);
    assert.match(surel[0].isi, /berlaku 24 jam/);
    const baris = t.db.prepare('SELECT id, pengguna_id, dipakai_pada, kedaluwarsa_pada FROM verifikasi_email WHERE pengguna_id = ?').all(daftar.json.pengguna.id);
    assert.equal(baris.length, 1);
    assert.equal(baris[0].id, sha256Hex(token), 'database hanya menyimpan hash token');
    assert.equal(baris[0].dipakai_pada, null);
    assert.ok(Date.parse(baris[0].kedaluwarsa_pada) > Date.now());

    const verif = await t.minta('POST', '/app/api/auth/verifikasi-email', { body: { token } });
    assert.equal(verif.status, 200);
    assert.equal(verif.json.pengguna.email_terverifikasi, true);
    assert.ok(verif.json.pengguna.email_terverifikasi_pada);
    const sesi = `undara_sesi=${(daftar.headers.get('set-cookie') || '').match(/undara_sesi=([^;]*)/)?.[1] || ''}`;
    const saya = await t.minta('GET', '/app/api/auth/saya', { cookie: sesi });
    assert.equal(saya.json.pengguna.email_terverifikasi, true);
    const masuk = await t.minta('POST', '/app/api/auth/masuk', { body: { email, sandi: 'sandi-verif-123' } });
    assert.equal(masuk.json.pengguna.email_terverifikasi, true);
    const ulang = await t.minta('POST', '/app/api/auth/verifikasi-email', { body: { token } });
    assert.equal(ulang.status, 422);
    assert.equal(ulang.json.kolom, 'token');
  });

  it('kirim ulang butuh login, membatalkan token lama, dan berhenti bila sudah terverifikasi', async () => {
    const pengguna = await t.daftar('Verif Ulang', 'verif-ulang@contoh.com');
    const tokenLama = emailUntuk(t.folderOutbox, 'verif-ulang@contoh.com', { subjek: 'Verifikasi email akun Undara', jalur: /\/verifikasi-email\?token=([A-Za-z0-9_-]+)/ })[0].cocok[1];
    assert.equal((await t.minta('POST', '/app/api/auth/kirim-verifikasi', { body: {} })).status, 401);
    const jumlahAwal = emailUntuk(t.folderOutbox, 'verif-ulang@contoh.com', { subjek: 'Verifikasi email akun Undara' }).length;
    const kirim = await t.minta('POST', '/app/api/auth/kirim-verifikasi', { cookie: pengguna.cookie, body: {} });
    assert.equal(kirim.status, 200);
    assert.equal(kirim.json.pratinjau, undefined, 'tanpa mode dev tidak membocorkan tautan');
    assert.equal(emailUntuk(t.folderOutbox, 'verif-ulang@contoh.com', { subjek: 'Verifikasi email akun Undara' }).length, jumlahAwal + 1);
    const tokenBaru = emailUntuk(t.folderOutbox, 'verif-ulang@contoh.com', { subjek: 'Verifikasi email akun Undara', jalur: /\/verifikasi-email\?token=([A-Za-z0-9_-]+)/ })[0].cocok[1];
    assert.notEqual(tokenBaru, tokenLama);
    assert.equal((await t.minta('POST', '/app/api/auth/verifikasi-email', { body: { token: tokenLama } })).status, 422, 'token lama batal');
    assert.equal((await t.minta('POST', '/app/api/auth/verifikasi-email', { body: { token: tokenBaru } })).status, 200);

    const sebelum = emailUntuk(t.folderOutbox, 'verif-ulang@contoh.com', { subjek: 'Verifikasi email akun Undara' }).length;
    const sudah = await t.minta('POST', '/app/api/auth/kirim-verifikasi', { cookie: pengguna.cookie, body: {} });
    assert.equal(sudah.status, 200);
    assert.equal(sudah.json.sudah, true);
    assert.equal(emailUntuk(t.folderOutbox, 'verif-ulang@contoh.com', { subjek: 'Verifikasi email akun Undara' }).length, sebelum);
  });

  it('menolak token tidak valid/kedaluwarsa dan membatasi laju kirim ulang', async () => {
    assert.equal((await t.minta('POST', '/app/api/auth/verifikasi-email', { body: { token: 'token-ngawur' } })).status, 422);
    const pengguna = await t.daftar('Verif Expired', 'verif-expired@contoh.com');
    t.db.prepare('UPDATE verifikasi_email SET kedaluwarsa_pada = ? WHERE pengguna_id = ?').run('2000-01-01T00:00:00.000Z', pengguna.pengguna.id);
    const token = emailUntuk(t.folderOutbox, 'verif-expired@contoh.com', { subjek: 'Verifikasi email akun Undara', jalur: /\/verifikasi-email\?token=([A-Za-z0-9_-]+)/ })[0].cocok[1];
    const kedaluwarsa = await t.minta('POST', '/app/api/auth/verifikasi-email', { body: { token } });
    assert.equal(kedaluwarsa.status, 422);
    assert.equal(kedaluwarsa.json.kolom, 'token');

    const batas = await t.daftar('Verif Batas', 'verif-batas@contoh.com');
    for (let i = 1; i <= 5; i++) {
      assert.equal((await t.minta('POST', '/app/api/auth/kirim-verifikasi', { cookie: batas.cookie, body: {} })).status, 200, `kirim ke-${i}`);
    }
    const lebih = await t.minta('POST', '/app/api/auth/kirim-verifikasi', { cookie: batas.cookie, body: {} });
    assert.equal(lebih.status, 429);
  });

  it('mode pengembangan mengembalikan tautan verifikasi di respons daftar & kirim ulang', async () => {
    const td = await mulaiUji({ modeDev: true });
    try {
      const daftar = await td.minta('POST', '/app/api/auth/daftar', { body: { nama: 'Verif Dev', email: 'verif-dev@contoh.com', sandi: 'sandi-verif-123', setuju: true } });
      assert.equal(daftar.status, 201);
      assert.match(daftar.json.pratinjau.tautan, /\/verifikasi-email\?token=/);
      const token = daftar.json.pratinjau.tautan.match(/token=([A-Za-z0-9_-]+)/)[1];
      const kirim = await td.minta('POST', '/app/api/auth/kirim-verifikasi', { cookie: `undara_sesi=${(daftar.headers.get('set-cookie') || '').match(/undara_sesi=([^;]*)/)?.[1] || ''}`, body: {} });
      assert.equal(kirim.status, 200);
      assert.match(kirim.json.pratinjau.tautan, /\/verifikasi-email\?token=/);
      const tokenBaru = kirim.json.pratinjau.tautan.match(/token=([A-Za-z0-9_-]+)/)[1];
      assert.equal((await td.minta('POST', '/app/api/auth/verifikasi-email', { body: { token } })).status, 422, 'token daftar batal setelah kirim ulang');
      assert.equal((await td.minta('POST', '/app/api/auth/verifikasi-email', { body: { token: tokenBaru } })).status, 200);
    } finally {
      await td.tutup();
    }
  });
});

describe('pengingat kedaluwarsa & healthcheck', () => {
  it('mengirim pengingat sekali per masa aktif, mendukung mode kering, dan mengirim ulang setelah masa aktif berubah', async () => {
    const pemilik = await t.daftar('Pengingat Undangan', 'pengingat@contoh.com');
    const aktif = await buatUndanganAktif(t, pemilik.cookie, { slug: 'pengingat-undangan' });
    const dekat = new Date(Date.now() + 2 * 86400 * 1000).toISOString();
    t.db.prepare('UPDATE undangan SET aktif_sampai = ?, pengingat_kedaluwarsa_pada = NULL, pengingat_kedaluwarsa_untuk = NULL WHERE id = ?').run(dekat, aktif.undanganId);
    assert.equal(daftarUndanganAkanKedaluwarsa(t.db, { hari: 3 }).filter((x) => x.id === aktif.undanganId).length, 1);

    const konteks = konteksOutbox(t);
    const kering = await kirimPengingatKedaluwarsa(t.db, konteks, { hari: 3, kering: true });
    const itemKering = kering.daftar.find((x) => x.slug === 'pengingat-undangan');
    assert.ok(itemKering);
    assert.equal(itemKering.terkirim, false);
    assert.equal(itemKering.cara, 'kering');
    assert.equal(kering.terkirim, 0);
    assert.equal(emailUntuk(t.folderOutbox, pemilik.pengguna.email, { subjek: 'akan segera berakhir' }).length, 0);
    const belumDitandai = t.db.prepare('SELECT pengingat_kedaluwarsa_pada, pengingat_kedaluwarsa_untuk FROM undangan WHERE id = ?').get(aktif.undanganId);
    assert.equal(belumDitandai.pengingat_kedaluwarsa_pada, null);

    const kirim = await kirimPengingatKedaluwarsa(t.db, konteks, { hari: 3 });
    const item = kirim.daftar.find((x) => x.slug === 'pengingat-undangan');
    assert.ok(item && item.terkirim);
    assert.equal(emailUntuk(t.folderOutbox, pemilik.pengguna.email, { subjek: 'akan segera berakhir' }).length, 1);
    const ditandai = t.db.prepare('SELECT pengingat_kedaluwarsa_pada, pengingat_kedaluwarsa_untuk FROM undangan WHERE id = ?').get(aktif.undanganId);
    assert.ok(ditandai.pengingat_kedaluwarsa_pada);
    assert.equal(ditandai.pengingat_kedaluwarsa_untuk, dekat);

    const ulang = await kirimPengingatKedaluwarsa(t.db, konteks, { hari: 3 });
    assert.equal(ulang.daftar.filter((x) => x.slug === 'pengingat-undangan').length, 0);
    assert.equal(emailUntuk(t.folderOutbox, pemilik.pengguna.email, { subjek: 'akan segera berakhir' }).length, 1);

    // Masa aktif diperpanjang/diubah -> pengingat boleh dikirim lagi untuk masa aktif baru.
    const baru = new Date(Date.now() + 2.5 * 86400 * 1000).toISOString();
    t.db.prepare('UPDATE undangan SET aktif_sampai = ? WHERE id = ?').run(baru, aktif.undanganId);
    const kirimLagi = await kirimPengingatKedaluwarsa(t.db, konteks, { hari: 3 });
    assert.equal(kirimLagi.daftar.find((x) => x.slug === 'pengingat-undangan').terkirim, true);
    assert.equal(emailUntuk(t.folderOutbox, pemilik.pengguna.email, { subjek: 'akan segera berakhir' }).length, 2);
    const ditandaiBaru = t.db.prepare('SELECT pengingat_kedaluwarsa_untuk FROM undangan WHERE id = ?').get(aktif.undanganId);
    assert.equal(ditandaiBaru.pengingat_kedaluwarsa_untuk, baru);
  });

  it('healthcheck melaporkan basis data & folder serta dipakai skrip pemantauan', async () => {
    const res = await t.minta('GET', '/app/api/kesehatan');
    assert.equal(res.status, 200);
    assert.equal(res.json.ok, true);
    assert.equal(res.json.basis_data, 'ok');
    assert.equal(typeof res.json.folder_unggahan, 'boolean');
    assert.equal(typeof res.json.folder_outbox, 'boolean');
    const sehat = await cekKesehatan(t.dasar, { timeoutMs: 2000 });
    assert.equal(sehat.sehat, true);
    assert.equal(sehat.status, 200);
    const gagal = await cekKesehatan('http://127.0.0.1:9', { timeoutMs: 300 });
    assert.equal(gagal.sehat, false);
  });
});
