/* Uji browser alur admin: ubah paket, tambah/nonaktifkan templat, refund pesanan.
   Butuh server berjalan dengan admin@undara.test / sandi-admin-panjang-123 dan data hasil uji-browser. */
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const kandidat = [
  path.join(process.cwd(), 'node_modules', 'playwright-core'),
  path.join(process.env.LOCALAPPDATA || '', 'npm-cache', '_npx', '705bc6b22212b352', 'node_modules', 'playwright-core'),
  path.join(process.env.APPDATA || '', 'npm', 'node_modules', 'playwright-core'),
];
const akarPlaywright = kandidat.find((p) => fs.existsSync(p));
if (!akarPlaywright) { console.error('playwright-core tidak ditemukan.'); process.exit(2); }
const require = createRequire(akarPlaywright + path.sep);
const { chromium } = require(akarPlaywright);
const DASAR = process.env.UNDARA_URL || 'http://127.0.0.1:3998';
const OUT = path.join(process.env.TEMP || '.', 'undara-shots');
fs.mkdirSync(OUT, { recursive: true });

const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, headless: true });
const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
const galat = [];
p.on('pageerror', (e) => galat.push('pageerror: ' + e.message));
p.on('console', (m) => { if (m.type() === 'error') galat.push('konsol: ' + m.text()); });
let lulus = 0; let total = 0;
const cek = (nama, ok, d = '') => { total++; if (ok) lulus++; console.log((ok ? 'OK   ' : 'GAGAL ') + nama + (d ? ' — ' + d : '')); };

try {
  await p.goto(DASAR + '/masuk', { waitUntil: 'networkidle' });
  await p.fill('#email', 'admin@undara.test'); await p.fill('#sandi', 'sandi-admin-panjang-123');
  await Promise.all([p.waitForURL('**/admin'), p.click('#form-masuk button[type=submit]')]);
  await p.waitForSelector('.ringkasan-angka');

  // Paket: ubah harga lewat dialog
  await p.locator('#tab-paket').click();
  await p.waitForSelector('#admin-isi table');
  await p.locator("[data-ubah-paket='reguler']").click();
  await p.waitForSelector('.dialog-kotak');
  await p.fill('#p-harga', '109000');
  await p.locator('.dialog-kotak .tombol', { hasText: 'Simpan perubahan' }).click();
  await p.waitForSelector('.dialog-kotak', { state: 'detached' });
  await p.waitForTimeout(400);
  cek('admin mengubah harga paket lewat dialog', /109\.000/.test(await p.locator('#admin-isi table').innerText()));

  // Validasi harga tidak valid
  await p.locator("[data-ubah-paket='reguler']").click();
  await p.waitForSelector('.dialog-kotak');
  await p.fill('#p-harga', '12.5');
  await p.locator('.dialog-kotak .tombol', { hasText: 'Simpan perubahan' }).click();
  await p.waitForTimeout(300);
  cek('dialog menolak harga tidak bulat', await p.locator('.dialog-kotak .bidang-galat').isVisible());
  await p.keyboard.press('Escape');
  await p.waitForTimeout(200);
  // Kembalikan harga
  await p.locator("[data-ubah-paket='reguler']").click();
  await p.fill('#p-harga', '99000');
  await p.locator('.dialog-kotak .tombol', { hasText: 'Simpan perubahan' }).click();
  await p.waitForSelector('.dialog-kotak', { state: 'detached' });

  // Templat: tambah templat baru (kode unik agar uji bisa dijalankan berulang di database yang sama)
  await p.locator('#tab-templat').click();
  await p.waitForTimeout(400);
  const sebelum = await p.locator('#admin-isi tbody tr').count();
  const kodeUji = 'biru-laut-' + Date.now().toString(36);
  await p.locator('#tambah-templat').click();
  await p.fill('#t-nama', 'Biru Laut'); await p.fill('#t-kode', kodeUji); await p.fill('#t-suasana', 'Tenang');
  await p.fill('#t-deskripsi', 'Templat biru laut untuk acara di tepi pantai bersama keluarga.');
  await p.selectOption('#t-gaya', 'polos');
  await p.locator('.dialog-kotak .tombol', { hasText: 'Tambah templat' }).click();
  await p.waitForSelector('.dialog-kotak', { state: 'detached' });
  await p.waitForTimeout(400);
  cek('admin menambah templat baru lewat dialog', (await p.locator('#admin-isi tbody tr').count()) === sebelum + 1);
  cek('gaya templat baru tersimpan', /polos/.test(await p.locator('#admin-isi tbody tr', { hasText: kodeUji }).innerText()));
  // Baris dicari berdasarkan kode agar tidak bergantung urutan urutan+ nama
  await p.locator('#admin-isi tbody tr', { hasText: kodeUji }).locator('[data-toggle-templat]').click();
  await p.waitForTimeout(700);
  cek('admin menonaktifkan templat', /Nonaktif/.test(await p.locator('#admin-isi tbody tr', { hasText: kodeUji }).innerText()));

  // Pesanan: refund pesanan dibayar
  await p.locator('#tab-pesanan').click();
  await p.waitForSelector('#admin-isi table');
  const tombolRefund = p.locator('[data-refund]').first();
  const adaRefund = (await tombolRefund.count()) > 0;
  cek('ada tombol refund untuk pesanan dibayar', adaRefund);
  if (adaRefund) {
    await tombolRefund.click();
    await p.waitForSelector('.dialog-kotak');
    await p.fill('#alasan-refund', 'Uji refund lewat browser.');
    await p.locator('.dialog-kotak .tombol', { hasText: 'Kembalikan dana' }).click();
    await p.waitForSelector('.dialog-kotak', { state: 'detached' });
    await p.waitForTimeout(500);
    cek('refund diproses dan status berubah', /Dana dikembalikan/.test(await p.locator('#admin-isi table').innerText()));
  }
  // Undangan: moderasi ucapan & ganti templat undangan aktif lewat dialog
  await p.locator('#tab-undangan').click();
  await p.waitForSelector('#admin-isi table');
  const barisUndangan = p.locator('#admin-isi tbody tr', { hasText: '/u/uji-browser-' }).first();
  const teksBarisUndangan = await barisUndangan.innerText().catch(() => '');
  const slugUji = (teksBarisUndangan.match(/\/u\/(uji-browser-[a-z0-9]+)/) || [])[1] || '';
  cek('daftar undangan admin memuat undangan uji-browser', !!slugUji, slugUji);
  if (slugUji) {
    const undanganIdUji = await barisUndangan.locator('[data-lihat-rsvp]').getAttribute('data-lihat-rsvp');
    const rekapAwal = await (await p.request.get(`${DASAR}/app/api/admin/undangan/${undanganIdUji}/rsvp`)).json();
    const totalAwal = rekapAwal.ringkasan.total;
    await barisUndangan.locator('[data-lihat-rsvp]').click();
    await p.waitForSelector('.dialog-kotak');
    const dialogRsvp = p.locator('.dialog-kotak');
    cek('dialog RSVP admin memuat aksi Sembunyikan & Hapus',
      /Sembunyikan/.test(await dialogRsvp.innerText()) && /Hapus/.test(await dialogRsvp.innerText()));
    await dialogRsvp.locator('li', { hasText: 'Budi Santoso' }).locator('[data-sembunyi-rsvp-admin]').click();
    await p.waitForFunction(() => {
      const li = [...document.querySelectorAll('.dialog-kotak li')].find((el) => el.innerText.includes('Budi Santoso'));
      return !!(li && /Disembunyikan/.test(li.innerText) && /Tampilkan/.test(li.innerText));
    }, null, { timeout: 8000 }).catch(() => {});
    const rekapSembunyi = await (await p.request.get(`${DASAR}/app/api/admin/undangan/${undanganIdUji}/rsvp`)).json();
    const budiSembunyi = rekapSembunyi.daftar.find((x) => x.nama === 'Budi Santoso');
    cek('admin menyembunyikan ucapan tamu dari dialog RSVP',
      rekapSembunyi.ringkasan.disembunyikan === 1 && budiSembunyi && budiSembunyi.disembunyikan === true,
      `disembunyikan=${rekapSembunyi.ringkasan.disembunyikan}`);
    await dialogRsvp.locator('li', { hasText: 'Budi Santoso' }).locator('[data-sembunyi-rsvp-admin]').click();
    await p.waitForFunction(() => {
      const li = [...document.querySelectorAll('.dialog-kotak li')].find((el) => el.innerText.includes('Budi Santoso'));
      return !!(li && !/Disembunyikan/.test(li.innerText));
    }, null, { timeout: 8000 }).catch(() => {});
    const rekapTampil = await (await p.request.get(`${DASAR}/app/api/admin/undangan/${undanganIdUji}/rsvp`)).json();
    cek('admin menampilkan kembali ucapan yang disembunyikan',
      rekapTampil.ringkasan.disembunyikan === 0 && rekapTampil.daftar.find((x) => x.nama === 'Budi Santoso').disembunyikan === false);
    await dialogRsvp.locator('li', { hasText: 'Tamu Tambahan 2' }).locator('[data-hapus-rsvp-admin]').click();
    await p.waitForFunction(() => /Hapus RSVP tamu\?/.test(document.querySelector('.dialog-kotak')?.innerText || ''), null, { timeout: 8000 }).catch(() => {});
    cek('admin mendapat dialog konfirmasi sebelum menghapus RSVP', /Hapus RSVP tamu\?/i.test(await p.locator('.dialog-kotak').innerText()));
    await p.locator('.dialog-kotak .tombol-bahaya').click();
    await p.waitForFunction(() => {
      const dlg = document.querySelector('.dialog-kotak');
      return !!(dlg && /Rekap RSVP/.test(dlg.innerText) && !/Tamu Tambahan 2/.test(dlg.innerText));
    }, null, { timeout: 8000 }).catch(() => {});
    const rekapHapus = await (await p.request.get(`${DASAR}/app/api/admin/undangan/${undanganIdUji}/rsvp`)).json();
    cek('admin menghapus RSVP dari dialog RSVP',
      rekapHapus.ringkasan.total === totalAwal - 1 && !rekapHapus.daftar.some((x) => x.nama === 'Tamu Tambahan 2') && !/Tamu Tambahan 2/.test(await p.locator('.dialog-kotak').innerText()),
      `total=${rekapHapus.ringkasan.total}/${totalAwal}`);
    await p.keyboard.press('Escape');
    await p.waitForSelector('.dialog-cadangan', { state: 'detached' });
    cek('Escape menutup dialog dan fokus kembali ke tombol pemicu',
      await p.evaluate(() => !!(document.activeElement && document.activeElement.hasAttribute('data-lihat-rsvp'))));

    // Ganti templat undangan aktif ke templat yang berbeda dari templat saat ini
    const daftarSebelum = await (await p.request.get(`${DASAR}/app/api/admin/undangan?q=${encodeURIComponent(slugUji)}`)).json();
    const barisSebelum = (daftarSebelum.undangan || []).find((u) => u.id === undanganIdUji);
    const templatLama = { kode: barisSebelum.templat_kode, nama: barisSebelum.templat_nama };
    const templatBaru = templatLama.kode === 'senja-ungu'
      ? { kode: 'kawung-marun', nama: 'Kawung Marun' }
      : { kode: 'senja-ungu', nama: 'Senja Ungu' };
    await barisUndangan.locator('[data-ganti-templat]').click();
    await p.waitForSelector('.dialog-kotak');
    const jumlahPilihanTemplat = await p.locator('#ganti-templat-pilih option').count();
    cek('dialog ganti templat menawarkan semua templat', /Ganti templat undangan/i.test(await p.locator('.dialog-kotak').innerText()) && jumlahPilihanTemplat >= 6, `opsi=${jumlahPilihanTemplat}`);
    await p.selectOption('#ganti-templat-pilih', templatBaru.kode);
    await p.locator('.dialog-kotak .tombol', { hasText: 'Ganti templat' }).click();
    await p.waitForSelector('.dialog-cadangan', { state: 'detached' });
    await p.waitForFunction(({ s, nama }) => {
      const row = [...document.querySelectorAll('#admin-isi tbody tr')].find((tr) => tr.innerText.includes('/u/' + s));
      return !!(row && row.innerText.includes(nama));
    }, { s: slugUji, nama: templatBaru.nama }, { timeout: 8000 }).catch(() => {});
    cek('admin mengganti templat undangan dan tabel diperbarui',
      (await p.locator('#admin-isi tbody tr', { hasText: '/u/' + slugUji }).innerText()).includes(templatBaru.nama),
      `${templatLama.nama} -> ${templatBaru.nama}`);
    const daftarSetelah = await (await p.request.get(`${DASAR}/app/api/admin/undangan?q=${encodeURIComponent(slugUji)}`)).json();
    const barisSetelah = (daftarSetelah.undangan || []).find((u) => u.id === undanganIdUji);
    cek('ganti templat tersimpan dan slug undangan tidak berubah',
      !!barisSetelah && barisSetelah.templat_kode === templatBaru.kode && barisSetelah.slug === slugUji,
      barisSetelah ? `${barisSetelah.templat_kode} | ${barisSetelah.slug}` : 'tidak ditemukan');

    // Riwayat perubahan templat tampil saat dialog dibuka kembali
    await p.locator('#admin-isi tbody tr', { hasText: '/u/' + slugUji }).locator('[data-ganti-templat]').click();
    await p.waitForSelector('.dialog-kotak #riwayat-templat');
    const teksRiwayat = await p.locator('.dialog-kotak #riwayat-templat').innerText();
    cek('dialog ganti templat menampilkan riwayat perubahan',
      teksRiwayat.includes(templatLama.nama) && teksRiwayat.includes(templatBaru.nama) && /Admin/.test(teksRiwayat),
      teksRiwayat.replace(/\s+/g, ' ').slice(0, 80));
    await p.keyboard.press('Escape');
    await p.waitForSelector('.dialog-cadangan', { state: 'detached' });
  }

  // Audit admin: semua tindakan di atas tercatat dan bisa dicari
  await p.locator('#tab-audit').click();
  await p.waitForSelector('#admin-isi table', { timeout: 10000 }).catch(() => {});
  const isiAudit = await p.locator('#admin-isi').innerText().catch(() => '');
  cek('tab Audit admin menampilkan jejak tindakan admin',
    /Audit admin/.test(isiAudit) && /Ganti templat undangan/.test(isiAudit) && /Refund pesanan/.test(isiAudit) && /Sembunyikan ucapan/.test(isiAudit),
    isiAudit.slice(0, 100).replace(/\s+/g, ' '));
  cek('tanpa galat konsol di admin', galat.length === 0, galat.slice(0, 3).join(' | '));
} catch (e) {
  cek('uji admin berhenti', false, e.message);
} finally {
  await b.close();
}
console.log(`\nRingkasan admin: ${lulus}/${total} lulus`);
process.exit(lulus === total ? 0 : 1);
