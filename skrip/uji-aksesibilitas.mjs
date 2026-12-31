/* Audit aksesibilitas otomatis: axe-core (WCAG 2.1 A/AA) pada halaman utama + uji perangkap fokus dialog.
   Butuh server berjalan (UNDARA_URL) dengan akun admin dari env UNDARA_ADMIN_EMAIL / UNDARA_ADMIN_SANDI.
   Jalankan: node skrip/uji-aksesibilitas.mjs */
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AKAR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const kandidat = [
  path.join(AKAR, 'node_modules', 'playwright-core'),
  path.join(process.cwd(), 'node_modules', 'playwright-core'),
  path.join(process.env.LOCALAPPDATA || '', 'npm-cache', '_npx', '705bc6b22212b352', 'node_modules', 'playwright-core'),
  path.join(process.env.APPDATA || '', 'npm', 'node_modules', 'playwright-core'),
];
const akarPlaywright = kandidat.find((p) => fs.existsSync(p));
if (!akarPlaywright) { console.error('playwright-core tidak ditemukan; jalankan npm install atau lewati uji aksesibilitas.'); process.exit(2); }
const require = createRequire(path.join(akarPlaywright, 'package.json'));
const { chromium } = require(akarPlaywright);
const axePath = path.join(AKAR, 'node_modules', 'axe-core', 'axe.min.js');
if (!fs.existsSync(axePath)) { console.error('axe-core tidak ditemukan di node_modules; jalankan npm install.'); process.exit(2); }

const DASAR = process.env.UNDARA_URL || 'http://127.0.0.1:3998';
const ADMIN = {
  email: process.env.UNDARA_ADMIN_EMAIL || 'admin@undara.test',
  sandi: process.env.UNDARA_ADMIN_SANDI || 'sandi-admin-panjang-123',
};

// Bersihkan penghitung rate limit agar pendaftaran akun uji tidak terbentur percobaan sebelumnya.
if (process.env.UNDARA_DB) {
  try {
    const { DatabaseSync } = await import('node:sqlite');
    const db = new DatabaseSync(process.env.UNDARA_DB);
    db.exec('DELETE FROM percobaan');
    db.close();
  } catch (e) { console.warn('Tidak bisa membersihkan tabel percobaan:', e.message); }
}

const hasil = [];
function lapor(nama, ok, detail = '') {
  hasil.push({ nama, ok, detail });
  console.log(`${ok ? 'OK  ' : 'GAGAL'} ${nama}${detail ? ' — ' + detail : ''}`);
}

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, headless: true });
async function konteksBaru(opsi = {}) {
  // bypassCSP hanya untuk menyuntikkan axe-core dari berkas lokal saat pengujian; server tetap memakai CSP ketat.
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, bypassCSP: true, ...opsi });
  await ctx.route('**/*', (rute) => {
    const url = rute.request().url();
    if (url.startsWith(DASAR) || url.startsWith('data:') || url.startsWith('blob:')) return rute.continue();
    return rute.abort();
  });
  return ctx;
}

const DATA_UNDANGAN = {
  judul: 'Undangan A11y Rina & Dimas',
  deskripsi: 'Undangan pernikahan Rina dan Dimas.',
  mempelai: {
    wanita: { nama: 'Rina Lestari', panggilan: 'Rina', ortu: 'Putri Bapak Ahmad dan Ibu Sari' },
    pria: { nama: 'Dimas Pratama', panggilan: 'Dimas', ortu: 'Putra Bapak Budi dan Ibu Wati' },
  },
  acara: {
    tanggal: 'Sabtu, 12 Juni 2027',
    waktu: '2027-06-12T08:00:00+07:00',
    akad: { label: 'Akad', jam: '08.00 WIB' },
    resepsi: { label: 'Resepsi', jam: '11.00 WIB' },
    lokasi: 'Gedung Serbaguna Melati, Bandung',
  },
  kalender: [{ nama: 'Akad Nikah', mulai: '2027-06-12T08:00:00+07:00', selesai: '2027-06-12T10:00:00+07:00' }],
  cerita: [{ waktu: '2019', teks: 'Bertemu di kampus.' }],
  galeri: [],
  amplop: { bank: 'Bank Contoh', rekening: '1234567890', pemilik: 'Rina Lestari' },
  kontak: { nomorWA: '6281234567890' },
  catatan: 'Terima kasih.',
};

const FOKUSABEL = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

async function auditAxe(page, nama) {
  await page.addScriptTag({ path: axePath });
  const pelanggaran = await page.evaluate(async () => {
    const r = await window.axe.run(document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
    });
    return r.violations.map((v) => ({
      id: v.id, impact: v.impact, help: v.help, jumlah: v.nodes.length,
      contoh: v.nodes.slice(0, 2).map((n) => ({ target: n.target.join(' '), ringkas: (n.failureSummary || '').split('\n').slice(0, 2).join(' ') })),
    }));
  });
  if (pelanggaran.length) {
    for (const v of pelanggaran) {
      console.log(`     axe ${v.id} (${v.impact}, ${v.jumlah}x): ${v.help}`);
      for (const c of v.contoh) console.log(`       - ${c.target}: ${c.ringkas}`);
    }
  }
  lapor(`axe WCAG 2.1 A/AA: ${nama}`, pelanggaran.length === 0, pelanggaran.length ? `${pelanggaran.length} jenis pelanggaran` : '');
}

/* Uji perangkap fokus di dalam .dialog-kotak: Tab/Shift+Tab berputar, fokus tidak keluar. */
async function ujiPerangkapFokus(page, nama) {
  const info = await page.evaluate((SEL) => {
    const k = document.querySelector('.dialog-kotak');
    if (!k) return { ada: false };
    const f = [...k.querySelectorAll(SEL)].filter((el) => !el.hidden && el.offsetParent !== null);
    return { ada: true, jumlah: f.length, awalDiDalam: k.contains(document.activeElement) };
  }, FOKUSABEL);
  if (!info.ada) { lapor(`perangkap fokus ${nama}: dialog punya fokus awal di dalam`, false, 'dialog tidak ada'); return; }
  lapor(`perangkap fokus ${nama}: fokus awal berada di dalam dialog`, info.awalDiDalam && info.jumlah >= 2, `fokusabel=${info.jumlah}`);
  const wrap = async (arah) => {
    return page.evaluate(({ SEL, arah }) => {
      const k = document.querySelector('.dialog-kotak');
      const f = [...k.querySelectorAll(SEL)].filter((el) => !el.hidden && el.offsetParent !== null);
      const target = arah === 'maju' ? f[f.length - 1] : f[0];
      target.focus();
      return true;
    }, { SEL: FOKUSABEL, arah }).then(async () => {
      await page.keyboard.press(arah === 'maju' ? 'Tab' : 'Shift+Tab');
      return page.evaluate(({ SEL, arah }) => {
        const k = document.querySelector('.dialog-kotak');
        const f = [...k.querySelectorAll(SEL)].filter((el) => !el.hidden && el.offsetParent !== null);
        const diharapkan = arah === 'maju' ? f[0] : f[f.length - 1];
        return document.activeElement === diharapkan && k.contains(document.activeElement);
      }, { SEL: FOKUSABEL, arah });
    });
  };
  const maju = await wrap('maju');
  const mundur = await wrap('mundur');
  let tetapDiDalam = true;
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab');
    const di = await page.evaluate(() => {
      const k = document.querySelector('.dialog-kotak');
      return !!(k && k.contains(document.activeElement));
    });
    if (!di) { tetapDiDalam = false; break; }
  }
  lapor(`perangkap fokus ${nama}: Tab & Shift+Tab berputar di dalam dialog tanpa keluar`, maju && mundur && tetapDiDalam, `maju=${maju} mundur=${mundur} 12xTab=${tetapDiDalam}`);
}

try {
  // ---------- Siapkan data lewat API (akun pelanggan + undangan aktif + RSVP + draf) ----------
  const ctxPelanggan = await konteksBaru();
  const req = ctxPelanggan.request;
  const email = `a11y${Date.now()}@contoh.com`;
  const sandi = 'sandi-a11y-panjang-123';
  let undanganAktif = null;
  let undanganDraf = null;
  let slug = '';
  try {
    const daftar = await req.post(`${DASAR}/app/api/auth/daftar`, { data: { nama: 'Pelanggan A11y', email, sandi, setuju: true } });
    if (daftar.status() !== 201) throw new Error(`daftar status ${daftar.status()}`);
    const buat = await req.post(`${DASAR}/app/api/undangan`, { data: { templat_kode: 'kawung-marun' } });
    if (buat.status() !== 201) throw new Error(`buat undangan status ${buat.status()}`);
    undanganAktif = (await buat.json()).undangan;
    const simpan = await req.put(`${DASAR}/app/api/undangan/${undanganAktif.id}`, { data: { data: DATA_UNDANGAN } });
    if (simpan.status() !== 200) throw new Error(`simpan data status ${simpan.status()}: ${await simpan.text()}`);
    slug = (await simpan.json()).undangan.slug;
    const co = await req.post(`${DASAR}/app/api/undangan/${undanganAktif.id}/checkout`, { data: { paket_kode: 'reguler' } });
    if (co.status() !== 201) throw new Error(`checkout status ${co.status()}`);
    const referensi = (await co.json()).pembayaran.referensi;
    const bayar = await req.post(`${DASAR}/app/api/pembayaran/${referensi}/simulasi`, { data: { tipe: 'berhasil' } });
    if (bayar.status() !== 200) throw new Error(`simulasi status ${bayar.status()}`);
    const rsvp = await req.post(`${DASAR}/app/api/undangan/${slug}/rsvp`, {
      data: { nama: 'Tamu A11y', kehadiran: 'hadir', jumlah_tamu: 1, ucapan: 'Selamat menempuh hidup baru.' },
    });
    if (rsvp.status() !== 201) throw new Error(`rsvp status ${rsvp.status()}`);
    const draf = await req.post(`${DASAR}/app/api/undangan`, { data: { templat_kode: 'kawung-marun' } });
    if (draf.status() === 201) undanganDraf = (await draf.json()).undangan;
  } catch (e) {
    lapor('menyiapkan data undangan untuk audit aksesibilitas', false, e.message);
  }
  lapor('menyiapkan undangan aktif & RSVP untuk audit', !!slug && !!undanganAktif, slug);

  const page = await ctxPelanggan.newPage();

  // ---------- Halaman publik ----------
  for (const [nama, jalur, tunggu] of [
    ['beranda /', '/', '#daftar-templat .kartu-templat'],
    ['galeri /galeri', '/galeri', '#daftar-galeri'],
    ['masuk /masuk', '/masuk', '#form-masuk'],
    ['lupa kata sandi /masuk?mode=lupa', '/masuk?mode=lupa', '#form-lupa-sandi'],
    ['verifikasi email /verifikasi-email', '/verifikasi-email?token=tidak-ada', '#judul-verifikasi'],
    ['kebijakan privasi /privasi', '/privasi', '#halaman h1'],
    ['syarat layanan /syarat', '/syarat', '#halaman h1'],
  ]) {
    await page.goto(DASAR + jalur, { waitUntil: 'networkidle' });
    await page.waitForSelector(tunggu, { timeout: 10000 }).catch(() => {});
    await page.waitForTimeout(400);
    await auditAxe(page, nama);
  }

  // ---------- Halaman tamu ----------
  if (slug) {
    await page.goto(`${DASAR}/u/${slug}`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#buka');
    await page.waitForTimeout(600);
    await auditAxe(page, 'tamu /u/<slug> (sampul tertutup)');
    await page.click('#buka');
    await page.waitForSelector('#konten:not([inert])', { timeout: 8000 });
    await page.waitForTimeout(2400);
    await auditAxe(page, 'tamu /u/<slug> (undangan terbuka)');
  }

  // ---------- Halaman pelanggan ----------
  await page.goto(`${DASAR}/dashboard`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.kartu-undangan', { timeout: 10000 }).catch(() => {});
  await page.waitForTimeout(500);
  await auditAxe(page, 'dashboard pelanggan');

  if (undanganAktif) {
    await page.goto(`${DASAR}/dashboard?undangan=${undanganAktif.id}`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#rsvp table', { timeout: 10000 }).catch(() => {});
    await page.waitForTimeout(400);
    await auditAxe(page, 'dashboard pelanggan + panel RSVP');
  }
  if (undanganAktif) {
    await page.goto(`${DASAR}/editor?undangan=${undanganAktif.id}`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#form-editor', { timeout: 10000 }).catch(() => {});
    await page.waitForTimeout(600);
    await auditAxe(page, 'editor undangan');
  }

  // Fokus trap dialog konfirmasi hapus undangan di dashboard (jika ada draf)
  if (undanganDraf) {
    await page.goto(`${DASAR}/dashboard`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-hapus-undangan]', { timeout: 10000 }).catch(() => {});
    const tombolHapus = page.locator('[data-hapus-undangan]').first();
    if (await tombolHapus.count()) {
      await tombolHapus.focus();
      await tombolHapus.click();
      await page.waitForSelector('.dialog-cadangan .dialog-kotak[role="alertdialog"]');
      await ujiPerangkapFokus(page, 'dialog hapus undangan (dashboard)');
      await page.keyboard.press('Escape');
      await page.waitForSelector('.dialog-cadangan', { state: 'detached' });
      lapor('fokus kembali ke tombol Hapus undangan setelah Escape',
        await page.evaluate(() => !!(document.activeElement && document.activeElement.hasAttribute('data-hapus-undangan'))));
    }
  }
  await ctxPelanggan.close();

  // ---------- Halaman admin ----------
  const ctxAdmin = await konteksBaru();
  const masuk = await ctxAdmin.request.post(`${DASAR}/app/api/auth/masuk`, { data: { email: ADMIN.email, sandi: ADMIN.sandi } });
  lapor('admin bisa masuk untuk audit', masuk.status() === 200, `status=${masuk.status()}`);
  if (masuk.status() === 200) {
    const pAdmin = await ctxAdmin.newPage();
    await pAdmin.goto(`${DASAR}/admin`, { waitUntil: 'networkidle' });
    await pAdmin.waitForSelector('.ringkasan-angka', { timeout: 10000 }).catch(() => {});
    await pAdmin.waitForTimeout(500);
    await auditAxe(pAdmin, 'admin ringkasan');

    await pAdmin.locator('#tab-undangan').click();
    await pAdmin.waitForSelector('#admin-isi table', { timeout: 10000 }).catch(() => {});
    await pAdmin.waitForTimeout(400);
    await auditAxe(pAdmin, 'admin tab undangan');

    if (await pAdmin.locator('[data-lihat-rsvp]').count()) {
      const picu = pAdmin.locator('[data-lihat-rsvp]').first();
      await picu.focus();
      await picu.click();
      await pAdmin.waitForSelector('.dialog-cadangan .dialog-kotak[role="dialog"]');
      await ujiPerangkapFokus(pAdmin, 'dialog RSVP (admin)');
      await pAdmin.waitForTimeout(500);
      await auditAxe(pAdmin, 'admin dialog RSVP');
      await pAdmin.keyboard.press('Escape');
      await pAdmin.waitForSelector('.dialog-cadangan', { state: 'detached' });
      lapor('fokus kembali ke tombol Lihat RSVP setelah Escape',
        await pAdmin.evaluate(() => !!(document.activeElement && document.activeElement.hasAttribute('data-lihat-rsvp'))));
    }
    if (await pAdmin.locator('[data-ganti-templat]').count()) {
      const picuTemplat = pAdmin.locator('[data-ganti-templat]').first();
      await picuTemplat.focus();
      await picuTemplat.click();
      await pAdmin.waitForSelector('.dialog-cadangan .dialog-kotak[role="dialog"]');
      await ujiPerangkapFokus(pAdmin, 'dialog ganti templat (admin)');
      await pAdmin.waitForTimeout(500);
      await auditAxe(pAdmin, 'admin dialog ganti templat');
      await pAdmin.keyboard.press('Escape');
      await pAdmin.waitForSelector('.dialog-cadangan', { state: 'detached' });
      lapor('fokus kembali ke tombol Ganti templat setelah Escape',
        await pAdmin.evaluate(() => !!(document.activeElement && document.activeElement.hasAttribute('data-ganti-templat'))));
    }
    await pAdmin.locator('#tab-audit').click();
    await pAdmin.waitForFunction(() => /Audit admin/i.test(document.querySelector('#admin-isi')?.innerText || ''), null, { timeout: 10000 }).catch(() => {});
    await pAdmin.waitForTimeout(400);
    await auditAxe(pAdmin, 'admin tab audit');
  }
  await ctxAdmin.close();
} catch (e) {
  lapor('audit aksesibilitas berhenti karena galat', false, e.message);
  console.error(e);
} finally {
  await browser.close();
}
const gagal = hasil.filter((h) => !h.ok);
console.log(`\nRingkasan aksesibilitas: ${hasil.length - gagal.length}/${hasil.length} lulus`);
process.exit(gagal.length ? 1 : 0);
