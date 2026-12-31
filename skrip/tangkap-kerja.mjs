/* Tangkapan layar halaman kerja (setelah masuk) untuk pemeriksaan visual.
   Jalankan setelah uji-browser pada server & database yang sama. */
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
const DASAR = process.env.UNDARA_URL || 'http://127.0.0.1:3996';
const OUT = path.join(process.env.TEMP || '.', 'undara-shots');
fs.mkdirSync(OUT, { recursive: true });

const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, headless: true });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const galat = [];
p.on('pageerror', (e) => galat.push('pageerror: ' + e.message));
p.on('console', (m) => { if (m.type() === 'error') galat.push('konsol: ' + m.text()); });

// Daftar pelanggan baru dan lengkapi undangan lewat UI
await p.goto(DASAR + '/masuk?mode=daftar', { waitUntil: 'networkidle' });
await p.fill('#nama', 'Sari Dewi'); await p.fill('#email', `layar${Date.now()}@contoh.com`);
await p.fill('#sandi', 'sandi-tangkapan-123'); await p.check('#setuju');
await Promise.all([p.waitForURL('**/dashboard'), p.click('#form-daftar button[type=submit]')]);
await p.waitForSelector('.dashboard-kepala h1');
await p.waitForTimeout(900);
await p.screenshot({ path: path.join(OUT, 'kerja-dashboard-kosong.png') });

await p.goto(DASAR + '/galeri', { waitUntil: 'networkidle' });
await p.waitForTimeout(1800);
await p.locator('#daftar-galeri a', { hasText: /^Pakai$/ }).first().click();
await p.waitForSelector('#form-editor');
await p.waitForTimeout(600);
await p.fill('[name="mempelai.wanita.nama"]', 'Rina Lestari'); await p.fill('[name="mempelai.pria.nama"]', 'Dimas Pratama');
await p.fill('[name="mempelai.wanita.panggilan"]', 'Rina'); await p.fill('[name="mempelai.pria.panggilan"]', 'Dimas');
await p.fill('[name="mempelai.wanita.ortu"]', 'Putri Bapak Ahmad dan Ibu Sari'); await p.fill('[name="mempelai.pria.ortu"]', 'Putra Bapak Budi dan Ibu Wati');
await p.locator('#bagian-acara summary').click();
await p.fill('[name="acara.tanggal"]', 'Sabtu, 12 Juni 2027'); await p.fill('[name="acara.waktu"]', '2027-06-12T08:00:00+07:00');
await p.fill('[name="acara.akad.jam"]', '08.00 WIB'); await p.fill('[name="acara.resepsi.jam"]', '11.00 WIB'); await p.fill('[name="acara.lokasi"]', 'Gedung Serbaguna Melati, Bandung');
await p.waitForTimeout(2400);
await p.evaluate(() => window.scrollTo(0, 0));
await p.screenshot({ path: path.join(OUT, 'kerja-editor.png') });
// Bagian Tampilan (CMS): tema, gaya sampul, urutan bagian
await p.locator('#bagian-tampilan summary').click();
await p.waitForTimeout(1400);
await p.locator('#bagian-tampilan').scrollIntoViewIfNeeded();
await p.waitForTimeout(500);
await p.screenshot({ path: path.join(OUT, 'kerja-editor-tampilan.png') });
await p.locator('#bagian-tampilan summary').click();
await p.evaluate(() => window.scrollTo(0, 0));
await p.setViewportSize({ width: 375, height: 812 });
await p.waitForTimeout(600);
await p.screenshot({ path: path.join(OUT, 'kerja-editor-375.png') });
await p.setViewportSize({ width: 1440, height: 900 });

await p.locator('#editor-akar a', { hasText: 'Lanjut ke pembayaran' }).click();
await p.waitForSelector('#buat-pesanan');
await p.waitForTimeout(700);
await p.screenshot({ path: path.join(OUT, 'kerja-checkout.png') });
await p.click('#buat-pesanan');
await p.waitForSelector('#simulasi-berhasil');
await p.waitForTimeout(700);
await p.screenshot({ path: path.join(OUT, 'kerja-bayar.png') });
await p.click('#simulasi-berhasil');
await p.waitForSelector('#salin-tautan');
await p.waitForTimeout(900);
await p.screenshot({ path: path.join(OUT, 'kerja-bayar-sukses.png') });
const tautan = await p.locator('#tautan-undangan').inputValue();

// Tamu mengirim RSVP supaya dashboard berisi data
const t = await b.newPage({ viewport: { width: 390, height: 844 } });
await t.goto(tautan + '?to=Budi%20Santoso', { waitUntil: 'networkidle' });
await t.waitForSelector('#buka');
await t.waitForTimeout(500);
await t.screenshot({ path: path.join(OUT, 'tamu-sampul.png') });
await t.click('#buka');
await t.waitForTimeout(2700);
await t.locator('#rsvp').scrollIntoViewIfNeeded();
await t.fill('#nama', 'Budi Santoso'); await t.selectOption('#hadir', 'hadir'); await t.selectOption('#jumlah', '2');
await t.fill('#ucapan', 'Selamat menempuh hidup baru, semoga sakinah mawaddah warahmah.');
await t.click('#rsvp button[type=submit]');
await t.waitForSelector('.sukses-tamu:not([hidden])');
await t.waitForTimeout(500);
await t.screenshot({ path: path.join(OUT, 'tamu-rsvp.png') });
await t.close();

await p.goto(DASAR + '/dashboard', { waitUntil: 'networkidle' });
await p.waitForSelector('.kartu-undangan');
await p.waitForTimeout(1300);
await p.screenshot({ path: path.join(OUT, 'kerja-dashboard.png'), fullPage: true });
await p.locator('.kartu-undangan a', { hasText: 'Lihat RSVP' }).click();
await p.waitForSelector('#rsvp table');
await p.waitForTimeout(800);
await p.locator('#rsvp').scrollIntoViewIfNeeded();
await p.waitForTimeout(500);
await p.screenshot({ path: path.join(OUT, 'kerja-dashboard-rsvp.png') });

// Admin
const a = await b.newPage({ viewport: { width: 1440, height: 900 } });
await a.goto(DASAR + '/masuk', { waitUntil: 'networkidle' });
await a.fill('#email', 'admin@undara.test'); await a.fill('#sandi', 'sandi-admin-panjang-123');
await Promise.all([a.waitForURL('**/admin'), a.click('#form-masuk button[type=submit]')]);
await a.waitForSelector('.ringkasan-angka');
await a.waitForTimeout(900);
await a.screenshot({ path: path.join(OUT, 'kerja-admin-ringkasan.png') });
await a.locator('#tab-pesanan').click();
await a.waitForSelector('#admin-isi table');
await a.waitForTimeout(500);
await a.screenshot({ path: path.join(OUT, 'kerja-admin-pesanan.png') });
await a.locator('#tab-paket').click();
await a.waitForSelector('#admin-isi table');
await a.waitForTimeout(500);
await a.screenshot({ path: path.join(OUT, 'kerja-admin-paket.png') });
await a.locator('#tab-templat').click();
await a.waitForSelector('#admin-isi table');
await a.waitForTimeout(500);
await a.screenshot({ path: path.join(OUT, 'kerja-admin-templat.png') });
await a.close();

console.log('galat:', galat.length ? galat.slice(0, 6).join(' | ') : 'tidak ada');
await b.close();
console.log('selesai ->', OUT);
