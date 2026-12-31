/* Uji moderasi ucapan RSVP, paginasi ucapan publik, dan ganti templat undangan oleh admin. */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mulaiUji, buatUndanganAktif, dataLengkap } from './bantu.js';

let t;
before(async () => { t = await mulaiUji(); });
after(async () => { await t.tutup(); });

const ADMIN = { email: 'admin@undara.test', sandi: 'sandi-admin-panjang-123' };

describe('ucapan publik: paginasi & moderasi pemilik', () => {
  let pemilik, lain, aktif, daftarAwal;
  before(async () => {
    pemilik = await t.daftar('Pemilik Moderasi', 'moderasi@contoh.com');
    lain = await t.daftar('Pelanggan Lain Moderasi', 'moderasi-lain@contoh.com');
    aktif = await buatUndanganAktif(t, pemilik.cookie, { slug: 'moderasi-uji' });
    for (let i = 1; i <= 8; i++) {
      const r = await t.minta('POST', '/app/api/undangan/moderasi-uji/rsvp', {
        body: { nama: `Tamu ${String(i).padStart(2, '0')}`, kehadiran: 'hadir', jumlah_tamu: 1, ucapan: `Ucapan ke-${i}` },
      });
      assert.equal(r.status, 201, `RSVP ke-${i}`);
    }
    const r = await t.minta('GET', `/app/api/undangan/${aktif.undanganId}/rsvp`, { cookie: pemilik.cookie });
    assert.equal(r.status, 200);
    daftarAwal = r.json.daftar;
  });

  it('publik mengembalikan 5 ucapan terbaru + total, endpoint /ucapan berhalaman', async () => {
    const p = await t.minta('GET', '/app/api/undangan/moderasi-uji/publik');
    assert.equal(p.status, 200);
    assert.equal(p.json.ucapan.length, 5);
    assert.equal(p.json.ucapan_total, 8);
    assert.equal(p.json.ucapan[0].nama, 'Tamu 08');
    assert.ok(p.json.ucapan[0].id, 'item publik menyertakan id untuk dedupe');

    const hal2 = await t.minta('GET', '/app/api/undangan/moderasi-uji/ucapan?halaman=2&batas=5');
    assert.equal(hal2.status, 200);
    assert.equal(hal2.json.total, 8);
    assert.equal(hal2.json.halaman, 2);
    assert.equal(hal2.json.batas, 5);
    assert.equal(hal2.json.halaman_total, 2);
    assert.deepEqual(hal2.json.ucapan.map((x) => x.nama), ['Tamu 03', 'Tamu 02', 'Tamu 01']);

    const lewat = await t.minta('GET', '/app/api/undangan/moderasi-uji/ucapan?halaman=99&batas=5');
    assert.equal(lewat.json.halaman, 2);
    assert.equal(lewat.json.ucapan.length, 3);
    const batasBesar = await t.minta('GET', '/app/api/undangan/moderasi-uji/ucapan?batas=1000');
    assert.equal(batasBesar.json.batas, 50);

    for (const jalur of ['/app/api/undangan/tidak-ada/ucapan', '/app/api/undangan/moderasi-uji/ucapan']) {
      // Yang pertama 404; yang kedua 200 karena undangan aktif.
      const r = await t.minta('GET', jalur);
      assert.equal(r.status, jalur.includes('tidak-ada') ? 404 : 200, jalur);
    }
  });

  it('pemilik bisa menyembunyikan & menampilkan kembali ucapan; publik tidak menampilkannya', async () => {
    const terbaru = daftarAwal[0];
    assert.equal(terbaru.disembunyikan, false);
    const sembunyi = await t.minta('POST', `/app/api/undangan/${aktif.undanganId}/rsvp/${terbaru.id}/sembunyikan`, {
      cookie: pemilik.cookie, body: { sembunyikan: true },
    });
    assert.equal(sembunyi.status, 200);
    assert.equal(sembunyi.json.rsvp.disembunyikan, true);
    assert.equal(sembunyi.json.ringkasan.disembunyikan, 1);
    assert.equal(sembunyi.json.ringkasan.total, 8, 'ringkasan kehadiran tetap dihitung');

    const p = await t.minta('GET', '/app/api/undangan/moderasi-uji/publik');
    assert.equal(p.json.ucapan_total, 7);
    assert.equal(p.json.ucapan[0].nama, 'Tamu 07');
    assert.ok(!p.json.ucapan.some((x) => x.nama === 'Tamu 08'));
    assert.equal(p.json.ringkasan.disembunyikan, 1);

    const internal = await t.minta('GET', `/app/api/undangan/${aktif.undanganId}/rsvp`, { cookie: pemilik.cookie });
    const baris = internal.json.daftar.find((x) => x.id === terbaru.id);
    assert.equal(baris.disembunyikan, true, 'daftar pemilik tetap memuat yang disembunyikan');

    const tampil = await t.minta('POST', `/app/api/undangan/${aktif.undanganId}/rsvp/${terbaru.id}/sembunyikan`, {
      cookie: pemilik.cookie, body: { sembunyikan: false },
    });
    assert.equal(tampil.status, 200);
    assert.equal(tampil.json.rsvp.disembunyikan, false);
    assert.equal((await t.minta('GET', '/app/api/undangan/moderasi-uji/publik')).json.ucapan_total, 8);
  });

  it('pemilik bisa menghapus RSVP; nilai sembunyikan tidak valid ditolak', async () => {
    const target = daftarAwal.find((x) => x.nama === 'Tamu 01');
    const hapus = await t.minta('DELETE', `/app/api/undangan/${aktif.undanganId}/rsvp/${target.id}`, {
      cookie: pemilik.cookie, body: {},
    });
    assert.equal(hapus.status, 200);
    assert.equal(hapus.json.ringkasan.total, 7);
    const p = await t.minta('GET', '/app/api/undangan/moderasi-uji/publik');
    assert.equal(p.json.ucapan_total, 7);
    const hal2 = await t.minta('GET', '/app/api/undangan/moderasi-uji/ucapan?halaman=2&batas=5');
    assert.ok(!hal2.json.ucapan.some((x) => x.nama === 'Tamu 01'));

    const salah = await t.minta('POST', `/app/api/undangan/${aktif.undanganId}/rsvp/${daftarAwal[0].id}/sembunyikan`, {
      cookie: pemilik.cookie, body: { sembunyikan: 'ya' },
    });
    assert.equal(salah.status, 422);
    assert.equal(salah.json.kolom, 'sembunyikan');
    for (const [m, j, body] of [
      ['POST', `/app/api/undangan/${aktif.undanganId}/rsvp/rsv_tidak_ada/sembunyikan`, { sembunyikan: true }],
      ['DELETE', `/app/api/undangan/${aktif.undanganId}/rsvp/rsv_tidak_ada`, {}],
    ]) {
      assert.equal((await t.minta(m, j, { cookie: pemilik.cookie, body })).status, 404);
    }
  });

  it('pelanggan lain tidak bisa memoderasi/menghapus RSVP undangan bukan miliknya', async () => {
    const target = daftarAwal[0];
    const sembunyi = await t.minta('POST', `/app/api/undangan/${aktif.undanganId}/rsvp/${target.id}/sembunyikan`, {
      cookie: lain.cookie, body: { sembunyikan: true },
    });
    assert.equal(sembunyi.status, 404);
    const hapus = await t.minta('DELETE', `/app/api/undangan/${aktif.undanganId}/rsvp/${target.id}`, { cookie: lain.cookie, body: {} });
    assert.equal(hapus.status, 404);
    assert.equal((await t.minta('POST', `/app/api/undangan/${aktif.undanganId}/rsvp/${target.id}/sembunyikan`, { body: { sembunyikan: true } })).status, 401);
    assert.equal((await t.minta('DELETE', `/app/api/undangan/${aktif.undanganId}/rsvp/${target.id}`, { body: {} })).status, 401);
    // Masih utuh
    assert.equal((await t.minta('GET', '/app/api/undangan/moderasi-uji/publik')).json.ucapan_total, 7);
  });

  it('admin bisa memoderasi & menghapus RSVP undangan siapa pun; non-admin ditolak', async () => {
    const admin = await t.masuk(ADMIN.email, ADMIN.sandi);
    const target = daftarAwal[0];
    const rekap = await t.minta('GET', `/app/api/admin/undangan/${aktif.undanganId}/rsvp`, { cookie: admin.cookie });
    assert.equal(rekap.status, 200);
    const baris = rekap.json.daftar.find((x) => x.id === target.id);
    assert.equal(baris.disembunyikan, false);

    const sembunyi = await t.minta('POST', `/app/api/admin/undangan/${aktif.undanganId}/rsvp/${target.id}/sembunyikan`, {
      cookie: admin.cookie, body: { sembunyikan: true },
    });
    assert.equal(sembunyi.status, 200);
    assert.equal(sembunyi.json.rsvp.disembunyikan, true);
    const publik = await t.minta('GET', '/app/api/undangan/moderasi-uji/publik');
    assert.equal(publik.json.ucapan_total, 6);
    assert.ok(!publik.json.ucapan.some((x) => x.id === target.id));

    const hapus = await t.minta('DELETE', `/app/api/admin/undangan/${aktif.undanganId}/rsvp/${target.id}`, { cookie: admin.cookie, body: {} });
    assert.equal(hapus.status, 200);
    assert.equal(hapus.json.ringkasan.total, 6);

    for (const [m, j, body] of [
      ['POST', `/app/api/admin/undangan/${aktif.undanganId}/rsvp/rsv_asing/sembunyikan`, { sembunyikan: true }],
      ['DELETE', `/app/api/admin/undangan/${aktif.undanganId}/rsvp/rsv_asing`, {}],
      ['POST', '/app/api/admin/undangan/und_asing/rsvp/rsv_asing/sembunyikan', { sembunyikan: true }],
      ['DELETE', '/app/api/admin/undangan/und_asing/rsvp/rsv_asing', {}],
    ]) {
      assert.equal((await t.minta(m, j, { cookie: admin.cookie, body })).status, 404, `${m} ${j}`);
    }
    for (const [m, j, body] of [
      ['POST', `/app/api/admin/undangan/${aktif.undanganId}/rsvp/${target.id}/sembunyikan`, { sembunyikan: true }],
      ['DELETE', `/app/api/admin/undangan/${aktif.undanganId}/rsvp/${target.id}`, {}],
    ]) {
      assert.equal((await t.minta(m, j, { cookie: pemilik.cookie, body })).status, 403, `${m} ${j}`);
      assert.equal((await t.minta(m, j, { body })).status, 401, `${m} ${j}`);
    }
  });
});

describe('admin: ganti templat undangan (termasuk yang aktif)', () => {
  let admin, pemilik, aktif;
  before(async () => {
    admin = await t.masuk(ADMIN.email, ADMIN.sandi);
    pemilik = await t.daftar('Pemilik Ganti Templat', 'ganti-templat@contoh.com');
    aktif = await buatUndanganAktif(t, pemilik.cookie, { slug: 'ganti-templat-aktif' });
  });

  it('daftar admin menyertakan templat_kode dan admin bisa mengganti templat undangan aktif', async () => {
    const daftar = await t.minta('GET', '/app/api/admin/undangan?q=ganti-templat-aktif', { cookie: admin.cookie });
    const baris = daftar.json.undangan.find((u) => u.id === aktif.undanganId);
    assert.equal(baris.templat_kode, 'kawung-marun');

    const ganti = await t.minta('PUT', `/app/api/admin/undangan/${aktif.undanganId}/templat`, {
      cookie: admin.cookie, body: { templat_kode: 'senja-ungu' },
    });
    assert.equal(ganti.status, 200);
    assert.equal(ganti.json.undangan.templat_kode, 'senja-ungu');
    assert.equal(ganti.json.undangan.slug, 'ganti-templat-aktif', 'slug tidak berubah');

    const publik = await t.minta('GET', '/app/api/undangan/ganti-templat-aktif/publik');
    assert.equal(publik.status, 200);
    assert.equal(publik.json.templat.kode, 'senja-ungu');
    assert.equal(publik.json.tema.nama, 'Senja Ungu Romantis');
    const detail = await t.minta('GET', `/app/api/undangan/${aktif.undanganId}`, { cookie: pemilik.cookie });
    assert.equal(detail.json.undangan.templat_kode, 'senja-ungu');
  });

  it('mencatat riwayat perubahan templat (tanpa duplikat bila templat sama) dan hanya untuk admin', async () => {
    const riw1 = await t.minta('GET', `/app/api/admin/undangan/${aktif.undanganId}/templat/riwayat`, { cookie: admin.cookie });
    assert.equal(riw1.status, 200);
    assert.equal(riw1.json.riwayat.length, 1);
    const pertama = riw1.json.riwayat[0];
    assert.equal(pertama.templat_lama_kode, 'kawung-marun');
    assert.equal(pertama.templat_baru_kode, 'senja-ungu');
    assert.equal(pertama.diubah_oleh_nama, 'Admin Uji');
    assert.ok(pertama.dibuat_pada, 'waktu perubahan tercatat');

    const balik = await t.minta('PUT', `/app/api/admin/undangan/${aktif.undanganId}/templat`, {
      cookie: admin.cookie, body: { templat_kode: 'kawung-marun' },
    });
    assert.equal(balik.status, 200);
    assert.equal(balik.json.riwayat.length, 2);
    assert.equal(balik.json.riwayat[0].templat_lama_kode, 'senja-ungu');
    assert.equal(balik.json.riwayat[0].templat_baru_kode, 'kawung-marun');
    assert.equal(balik.json.riwayat[1].templat_lama_kode, 'kawung-marun');
    assert.equal(balik.json.riwayat[1].templat_baru_kode, 'senja-ungu');

    const sama = await t.minta('PUT', `/app/api/admin/undangan/${aktif.undanganId}/templat`, {
      cookie: admin.cookie, body: { templat_kode: 'kawung-marun' },
    });
    assert.equal(sama.status, 200);
    assert.equal(sama.json.riwayat.length, 2, 'templat yang sama tidak menambah riwayat');

    assert.equal((await t.minta('GET', `/app/api/admin/undangan/${aktif.undanganId}/templat/riwayat`, { cookie: pemilik.cookie })).status, 403);
    assert.equal((await t.minta('GET', `/app/api/admin/undangan/${aktif.undanganId}/templat/riwayat`)).status, 401);
    assert.equal((await t.minta('GET', '/app/api/admin/undangan/und_asing/templat/riwayat', { cookie: admin.cookie })).status, 404);
  });

  it('ganti templat oleh admin mempertahankan tema & gaya pilihan pelanggan', async () => {
    const cust = await t.daftar('Pemilik Tampilan', 'tampilan@contoh.com');
    const aktif2 = await buatUndanganAktif(t, cust.cookie, {
      slug: 'ganti-templat-tampilan',
      data: dataLengkap({ tampilan: { tema: 'biru-laut', gaya: 'polos' } }),
    });
    const ganti = await t.minta('PUT', `/app/api/admin/undangan/${aktif2.undanganId}/templat`, {
      cookie: admin.cookie, body: { templat_kode: 'senja-ungu' },
    });
    assert.equal(ganti.status, 200);
    const publik = await t.minta('GET', '/app/api/undangan/ganti-templat-tampilan/publik');
    assert.equal(publik.status, 200);
    assert.equal(publik.json.templat.kode, 'senja-ungu');
    assert.equal(publik.json.tema.nama, 'Biru Laut Tenang');
    assert.equal(publik.json.gaya, 'polos');
    const detail = await t.minta('GET', `/app/api/undangan/${aktif2.undanganId}`, { cookie: cust.cookie });
    assert.equal(detail.json.undangan.data.tampilan.tema, 'biru-laut');
    assert.equal(detail.json.undangan.data.tampilan.gaya, 'polos');
  });

  it('menolak templat tidak dikenal/kosong, undangan tak dikenal, dan non-admin', async () => {
    for (const body of [{ templat_kode: 'tidak-ada' }, { templat_kode: '' }, { templat_kode: 'BAD CODE' }]) {
      const r = await t.minta('PUT', `/app/api/admin/undangan/${aktif.undanganId}/templat`, { cookie: admin.cookie, body });
      assert.equal(r.status, 422, JSON.stringify(body));
      assert.equal(r.json.kolom, 'templat_kode');
    }
    assert.equal((await t.minta('PUT', '/app/api/admin/undangan/und_asing/templat', { cookie: admin.cookie, body: { templat_kode: 'senja-ungu' } })).status, 404);
    assert.equal((await t.minta('PUT', `/app/api/admin/undangan/${aktif.undanganId}/templat`, { cookie: pemilik.cookie, body: { templat_kode: 'senja-ungu' } })).status, 403);
    assert.equal((await t.minta('PUT', `/app/api/admin/undangan/${aktif.undanganId}/templat`, { body: { templat_kode: 'senja-ungu' } })).status, 401);
  });
});
