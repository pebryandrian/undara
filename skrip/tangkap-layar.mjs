/* Tangkapan layar halaman utama platform untuk pemeriksaan visual. */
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
const errors = [];
async function tangkap(nama, jalur, { width = 1440, height = 900, penuh = false, tunggu = 2600, sebelum } = {}) {
  const p = await b.newPage({ viewport: { width, height } });
  p.on('pageerror', (e) => errors.push(nama + ': ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error') errors.push(nama + ' konsol: ' + m.text()); });
  await p.goto(DASAR + jalur, { waitUntil: 'networkidle' });
  await p.waitForTimeout(tunggu);
  if (sebelum) await sebelum(p);
  await p.screenshot({ path: path.join(OUT, nama + '.png'), fullPage: penuh });
  await p.close();
}

// Beranda: gulir bertahap agar animasi muncul semua lalu ambil tangkapan
async function gulirPenuh(p) {
  const h = await p.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < h; y += 500) { await p.evaluate((v) => window.scrollTo(0, v), y); await p.waitForTimeout(160); }
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.waitForTimeout(900);
}

await tangkap('beranda-hero', '/', { tunggu: 3200 });
await tangkap('beranda-penuh', '/', { penuh: true, tunggu: 1200, sebelum: gulirPenuh });
await tangkap('beranda-375', '/', { width: 375, height: 812, penuh: true, tunggu: 1200, sebelum: gulirPenuh });
await tangkap('galeri', '/galeri', { penuh: true, tunggu: 3000, sebelum: gulirPenuh });
await tangkap('galeri-375', '/galeri', { width: 375, height: 812, penuh: true, tunggu: 3000, sebelum: gulirPenuh });
await tangkap('masuk', '/masuk?mode=daftar', { tunggu: 1800 });
await tangkap('masuk-375', '/masuk', { width: 375, height: 812, penuh: true, tunggu: 1200 });

console.log('galat:', errors.length ? errors.slice(0, 8).join(' | ') : 'tidak ada');
await b.close();
console.log('selesai ->', OUT);
