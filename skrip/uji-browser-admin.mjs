/* Uji browser alur admin: ubah paket, tambah/nonaktifkan templat, refund pesanan.
   Butuh server berjalan dengan admin@undara.test / sandi-admin-panjang-123 dan data hasil uji-browser. */
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const kandidat = [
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
  await p.screenshot({ path: path.join(OUT, 'admin-pesanan.png') });
  await p.locator('#tab-templat').click();
  await p.waitForTimeout(600);
  await p.screenshot({ path: path.join(OUT, 'admin-templat.png') });
  cek('tanpa galat konsol di admin', galat.length === 0, galat.slice(0, 3).join(' | '));
} catch (e) {
  cek('uji admin berhenti', false, e.message);
} finally {
  await b.close();
}
console.log(`\nRingkasan admin: ${lulus}/${total} lulus`);
process.exit(lulus === total ? 0 : 1);
