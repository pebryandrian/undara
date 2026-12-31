/* Uji ekspor CSV RSVP (pelanggan & admin) serta pencarian/paginasi daftar admin. */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mulaiUji, buatUndanganAktif } from './bantu.js';
import { selCsv, csvRsvp } from '../server/layanan/csv.js';

let t;
before(async () => { t = await mulaiUji(); });
after(async () => { await t.tutup(); });

const ADMIN = { email: 'admin@undara.test', sandi: 'sandi-admin-panjang-123' };

describe('ekspor CSV RSVP', () => {
  let admin, pemilik, lain, aktif, aktifLain;
  before(async () => {
    admin = await t.masuk(ADMIN.email, ADMIN.sandi);
    pemilik = await t.daftar('Pemilik CSV', 'csv@contoh.com');
    lain = await t.daftar('Pelanggan Lain CSV', 'csv-lain@contoh.com');
    aktif = await buatUndanganAktif(t, pemilik.cookie, { slug: 'csv-utama' });
    aktifLain = await buatUndanganAktif(t, lain.cookie, { slug: 'csv-lain' });
    await t.minta('POST', '/app/api/undangan/csv-utama/rsvp', {
      body: { nama: 'Budi "Hebat", Santoso', kehadiran: 'hadir', jumlah_tamu: 2, ucapan: '=1+1 Selamat ya' },
    });
    await t.minta('POST', '/app/api/undangan/csv-utama/rsvp', {
      body: { nama: 'Siti', kehadiran: 'tidak_hadir' },
    });
    await t.minta('POST', '/app/api/undangan/csv-utama/rsvp', {
      body: { nama: '@Andi', kehadiran: 'hadir', jumlah_tamu: 1, ucapan: '+cmd| /C calc!A0' },
    });
    await t.minta('POST', '/app/api/undangan/csv-lain/rsvp', {
      body: { nama: 'Tamu Lain', kehadiran: 'hadir', jumlah_tamu: 1, ucapan: 'Jangan bocor.' },
    });
  });

  it('selCsv meng-escape kutip, koma, baris baru, dan menetralkan formula', () => {
    assert.equal(selCsv('biasa'), 'biasa');
    assert.equal(selCsv('a,b'), '"a,b"');
    assert.equal(selCsv('a"b'), '"a""b"');
    assert.equal(selCsv('a\nb'), '"a\nb"');
    assert.equal(selCsv(' a '), '" a "');
    for (const awal of ['=1+1', '+cmd', '-2+3', '@SUM(A1)', '\tx']) {
      assert.ok(selCsv(awal).startsWith("'"), `formula ${JSON.stringify(awal)} dinetralkan`);
    }
    const csv = csvRsvp([
      { nama: '=A1', kehadiran: 'hadir', jumlah_tamu: 2, ucapan: 'a,b "c"', dibuat_pada: '2027-01-01T00:00:00.000Z' },
      { nama: 'Siti', kehadiran: 'tidak_hadir', jumlah_tamu: 0, ucapan: '', dibuat_pada: '2027-01-02T00:00:00.000Z' },
    ]);
    assert.equal(csv.charCodeAt(0), 0xfeff, 'diawali BOM UTF-8');
    assert.ok(csv.includes('\r\n'), 'memakai CRLF');
    assert.ok(csv.includes("1,'=A1,Hadir,2,\"a,b \"\"c\"\"\",2027-01-01T00:00:00.000Z\r\n"));
    assert.ok(csv.includes('2,Siti,Tidak hadir,0,,2027-01-02T00:00:00.000Z\r\n'));
  });

  it('pemilik unduhan CSV miliknya: header, BOM, escaping, dan penjaga formula', async () => {
    const url = `/app/api/undangan/${aktif.undanganId}/rsvp.csv`;
    const res = await fetch(t.dasar + url, { headers: { Cookie: pemilik.cookie } });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-type'), 'text/csv; charset=utf-8');
    assert.equal(res.headers.get('content-disposition'), 'attachment; filename="rsvp-csv-utama.csv"');
    assert.equal(res.headers.get('cache-control'), 'no-store');
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    const bita = Buffer.from(await res.arrayBuffer());
    assert.deepEqual(bita.subarray(0, 3), Buffer.from([0xef, 0xbb, 0xbf]), 'diawali BOM UTF-8');
    const teks = bita.toString('utf8');
    assert.equal(teks.charCodeAt(0), 0xfeff);

    const baris = teks.slice(1).split('\r\n');
    assert.equal(baris[0], 'No,Nama,Kehadiran,Jumlah Tamu,Ucapan,Dikirim');
    assert.equal(baris.length, 5, 'header + 3 RSVP + baris kosong penutup');
    assert.match(baris[1], /^1,"Budi ""Hebat"", Santoso",Hadir,2,'=1\+1 Selamat ya,\d{4}-\d{2}-\d{2}T/);
    assert.match(baris[2], /^2,Siti,Tidak hadir,0,,\d{4}-\d{2}-\d{2}T/);
    assert.match(baris[3], /^3,'@Andi,Hadir,1,'\+cmd\| \/C calc!A0,\d{4}-\d{2}-\d{2}T/);
    assert.equal(baris[4], '');
    assert.ok(!teks.includes('Tamu Lain'), 'RSVP undangan lain tidak ikut');
  });

  it('pelanggan lain tidak bisa mengunduh CSV undangan bukan miliknya', async () => {
    const r = await t.minta('GET', `/app/api/undangan/${aktif.undanganId}/rsvp.csv`, { cookie: lain.cookie });
    assert.equal(r.status, 404);
    const tanpa = await t.minta('GET', `/app/api/undangan/${aktif.undanganId}/rsvp.csv`);
    assert.equal(tanpa.status, 401);
    const bukan = await t.minta('GET', '/app/api/undangan/tidak-ada/rsvp.csv', { cookie: pemilik.cookie });
    assert.equal(bukan.status, 404);
  });

  it('admin bisa mengunduh CSV RSVP undangan siapa pun; non-admin ditolak', async () => {
    const adminRes = await t.minta('GET', `/app/api/admin/undangan/${aktif.undanganId}/rsvp.csv`, { cookie: admin.cookie });
    assert.equal(adminRes.status, 200);
    assert.equal(adminRes.headers.get('content-disposition'), 'attachment; filename="rsvp-csv-utama.csv"');
    const pemilikRes = await t.minta('GET', `/app/api/undangan/${aktif.undanganId}/rsvp.csv`, { cookie: pemilik.cookie });
    assert.equal(adminRes.teks, pemilikRes.teks);

    const lainRes = await t.minta('GET', `/app/api/admin/undangan/${aktifLain.undanganId}/rsvp.csv`, { cookie: admin.cookie });
    assert.equal(lainRes.status, 200);
    assert.ok(lainRes.teks.includes('Tamu Lain'));
    assert.ok(!lainRes.teks.includes('Budi'));

    assert.equal((await t.minta('GET', `/app/api/admin/undangan/${aktif.undanganId}/rsvp.csv`, { cookie: pemilik.cookie })).status, 403);
    assert.equal((await t.minta('GET', `/app/api/admin/undangan/${aktif.undanganId}/rsvp.csv`)).status, 401);
    assert.equal((await t.minta('GET', '/app/api/admin/undangan/tidak-ada/rsvp.csv', { cookie: admin.cookie })).status, 404);
  });

  it('undangan tanpa RSVP tetap menghasilkan CSV berisi header', async () => {
    const kosong = await buatUndanganAktif(t, lain.cookie, { slug: 'csv-kosong' });
    const r = await t.minta('GET', `/app/api/undangan/${kosong.undanganId}/rsvp.csv`, { cookie: lain.cookie });
    assert.equal(r.status, 200);
    assert.equal(r.teks, 'No,Nama,Kehadiran,Jumlah Tamu,Ucapan,Dikirim\r\n');
  });
});

describe('admin: pencarian & paginasi daftar', () => {
  let admin, pelanggan, lain;
  const ids = [];
  before(async () => {
    admin = await t.masuk(ADMIN.email, ADMIN.sandi);
    pelanggan = await t.daftar('Pelanggan Cari', 'cari@contoh.com');
    lain = await t.daftar('Pelanggan Lain Cari', 'cari-lain@contoh.com');
    for (let i = 1; i <= 12; i++) {
      const u = await buatUndanganAktif(t, pelanggan.cookie, { slug: `cari-undangan-${String(i).padStart(2, '0')}` });
      ids.push(u);
    }
    await buatUndanganAktif(t, lain.cookie, { slug: 'rahasia-pencarian' });
  });

  it('tanpa parameter tetap mengembalikan daftar lama (semua baris)', async () => {
    const pesanan = await t.minta('GET', '/app/api/admin/pesanan', { cookie: admin.cookie });
    assert.equal(pesanan.status, 200);
    assert.ok(pesanan.json.pesanan.length >= 14);
    assert.equal(pesanan.json.total, pesanan.json.pesanan.length);
    assert.equal(pesanan.json.halaman, 1);

    const undangan = await t.minta('GET', '/app/api/admin/undangan', { cookie: admin.cookie });
    assert.equal(undangan.status, 200);
    assert.ok(undangan.json.undangan.some((u) => u.slug === 'rahasia-pencarian'));
    assert.equal(undangan.json.total, undangan.json.undangan.length);
  });

  it('pesanan: cari berdasarkan slug, email, dan nomor dengan paginasi', async () => {
    const perSlug = await t.minta('GET', '/app/api/admin/pesanan?q=cari-undangan-05&batas=10', { cookie: admin.cookie });
    assert.equal(perSlug.status, 200);
    assert.equal(perSlug.json.total, 1);
    assert.equal(perSlug.json.pesanan.length, 1);
    assert.equal(perSlug.json.pesanan[0].undangan_slug, 'cari-undangan-05');
    assert.equal(perSlug.json.halaman, 1);
    assert.equal(perSlug.json.batas, 10);
    assert.equal(perSlug.json.halaman_total, 1);

    const nomor = perSlug.json.pesanan[0].nomor;
    const perNomor = await t.minta('GET', `/app/api/admin/pesanan?q=${encodeURIComponent(nomor)}`, { cookie: admin.cookie });
    assert.equal(perNomor.json.total, 1);
    assert.equal(perNomor.json.pesanan[0].nomor, nomor);

    const perEmail = await t.minta('GET', '/app/api/admin/pesanan?q=cari@contoh.com&batas=10', { cookie: admin.cookie });
    assert.equal(perEmail.json.total, 12);
    assert.equal(perEmail.json.pesanan.length, 10);
    assert.equal(perEmail.json.halaman, 1);
    assert.equal(perEmail.json.halaman_total, 2);

    const hal2 = await t.minta('GET', '/app/api/admin/pesanan?q=cari@contoh.com&batas=10&halaman=2', { cookie: admin.cookie });
    assert.equal(hal2.json.total, 12);
    assert.equal(hal2.json.pesanan.length, 2);
    assert.equal(hal2.json.halaman, 2);
    const idHal1 = new Set(perEmail.json.pesanan.map((o) => o.id));
    assert.ok(hal2.json.pesanan.every((o) => !idHal1.has(o.id)), 'halaman 2 tidak mengulang halaman 1');

    // Halaman di luar jangkauan dijepit ke halaman terakhir
    const lewat = await t.minta('GET', '/app/api/admin/pesanan?q=cari@contoh.com&batas=10&halaman=99', { cookie: admin.cookie });
    assert.equal(lewat.json.halaman, 2);
    assert.equal(lewat.json.pesanan.length, 2);
  });

  it('pesanan: saringan status dikerjakan server bersama pencarian', async () => {
    const dibayar = await t.minta('GET', `/app/api/admin/pesanan?q=${encodeURIComponent('cari@contoh.com')}&status=dibayar&batas=5&halaman=2`, { cookie: admin.cookie });
    assert.equal(dibayar.status, 200);
    assert.equal(dibayar.json.total, 12);
    assert.equal(dibayar.json.pesanan.length, 5);
    assert.ok(dibayar.json.pesanan.every((o) => o.status === 'dibayar'));

    const refund = await t.minta('GET', `/app/api/admin/pesanan?q=${encodeURIComponent('cari@contoh.com')}&status=dikembalikan&batas=10`, { cookie: admin.cookie });
    assert.equal(refund.json.total, 0);
    assert.equal(refund.json.pesanan.length, 0);

    const salah = await t.minta('GET', '/app/api/admin/pesanan?status=ngawur', { cookie: admin.cookie });
    assert.equal(salah.status, 422);
  });

  it('pencarian meng-escape wildcard LIKE (% dan _) sebagai teks biasa', async () => {
    const persen = await t.minta('GET', '/app/api/admin/pesanan?q=%25', { cookie: admin.cookie });
    assert.equal(persen.status, 200);
    assert.equal(persen.json.total, 0);
    const garis = await t.minta('GET', '/app/api/admin/undangan?q=_', { cookie: admin.cookie });
    assert.equal(garis.status, 200);
    assert.equal(garis.json.total, 0);
  });

  it('undangan: cari berdasarkan slug, nama pelanggan, dan templat + paginasi', async () => {
    const perSlug = await t.minta('GET', '/app/api/admin/undangan?q=rahasia-pencarian', { cookie: admin.cookie });
    assert.equal(perSlug.json.total, 1);
    assert.equal(perSlug.json.undangan[0].slug, 'rahasia-pencarian');

    const perNama = await t.minta('GET', `/app/api/admin/undangan?q=${encodeURIComponent('Pelanggan Cari')}&batas=5&halaman=2`, { cookie: admin.cookie });
    assert.equal(perNama.json.total, 12);
    assert.equal(perNama.json.undangan.length, 5);
    assert.equal(perNama.json.halaman, 2);
    assert.equal(perNama.json.halaman_total, 3);
    assert.ok(perNama.json.undangan.every((u) => u.pengguna_email === 'cari@contoh.com'));

    const hal3 = await t.minta('GET', `/app/api/admin/undangan?q=${encodeURIComponent('Pelanggan Cari')}&batas=5&halaman=3`, { cookie: admin.cookie });
    assert.equal(hal3.json.undangan.length, 2);

    const perTemplat = await t.minta('GET', '/app/api/admin/undangan?q=kawung&batas=10', { cookie: admin.cookie });
    assert.ok(perTemplat.json.total >= 13);
    assert.ok(perTemplat.json.undangan.every((u) => /kawung/i.test(u.templat_nama)));

    const batasBesar = await t.minta('GET', '/app/api/admin/undangan?batas=1000', { cookie: admin.cookie });
    assert.equal(batasBesar.json.batas, 100, 'batas dibatasi 100');
  });

  it('pencarian admin ditolak untuk non-admin dan tanpa login', async () => {
    for (const jalur of ['/app/api/admin/pesanan?q=cari', '/app/api/admin/undangan?q=cari']) {
      assert.equal((await t.minta('GET', jalur, { cookie: pelanggan.cookie })).status, 403, jalur);
      assert.equal((await t.minta('GET', jalur)).status, 401, jalur);
    }
  });
});
