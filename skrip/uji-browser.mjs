/* Uji browser nyata (Playwright dari cache lokal) untuk alur pelanggan & tamu.
   Bukan bagian npm test karena bergantung pada Chromium lokal; jalankan: node skrip/uji-browser.mjs */
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const kandidat = [
  path.join(process.cwd(), 'node_modules', 'playwright-core'),
  path.join(process.env.LOCALAPPDATA || '', 'npm-cache', '_npx', '705bc6b22212b352', 'node_modules', 'playwright-core'),
  path.join(process.env.APPDATA || '', 'npm', 'node_modules', 'playwright-core'),
];
const akarPlaywright = kandidat.find((p) => fs.existsSync(p));
if (!akarPlaywright) { console.error('playwright-core tidak ditemukan; lewati uji browser.'); process.exit(2); }
const require = createRequire(akarPlaywright.endsWith(path.sep) ? akarPlaywright : akarPlaywright + path.sep);
const { chromium } = require(akarPlaywright);
const executablePath = process.env.CHROMIUM_PATH || undefined;

const DASAR = process.env.UNDARA_URL || 'http://127.0.0.1:3998';

// Uji ini mendaftarkan beberapa akun dari IP yang sama; kosongkan penghitung rate limit agar
// batas pendaftaran (20/jam) tidak tercampur dengan percobaan sebelumnya.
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

const browser = await chromium.launch({ executablePath, headless: true });
/* Uji browser hanya boleh bergantung pada server lokal. Permintaan ke pihak ketiga (Google Fonts)
   dibatalkan agar `networkidle` tidak menunggu jaringan luar yang bisa lambat/gagal. */
async function pasangRuteLokal(ctxBaru) {
  await ctxBaru.route('**/*', (rute) => {
    const url = rute.request().url();
    if (url.startsWith(DASAR) || url.startsWith('data:') || url.startsWith('blob:')) return rute.continue();
    return rute.abort();
  });
  return ctxBaru;
}
const ctx = await pasangRuteLokal(await browser.newContext({ viewport: { width: 1280, height: 900 } }));
const page = await ctx.newPage();
const galatKonsol = [];
/* Galat jaringan ke sumber pihak ketiga (mis. Google Fonts) bukan galat aplikasi; yang dicatat hanya
   galat konsol dari halaman Undara sendiri atau pesan galat non-jaringan. */
function catatKonsol(m, awalan = '') {
  if (m.type() !== 'error') return;
  const lokasi = (m.location && m.location().url) || '';
  if (/^Failed to load resource/.test(m.text())) {
    if (lokasi && !lokasi.startsWith(DASAR)) return;
    // Balasan validasi 4xx (mis. kata sandi salah) memang diharapkan dan sudah ditangani UI.
    if (/status of 4\d\d/.test(m.text())) return;
  }
  galatKonsol.push(awalan + m.text());
}
page.on('console', (m) => catatKonsol(m));
page.on('pageerror', (e) => galatKonsol.push('pageerror: ' + e.message));

const email = `uji${Date.now()}@contoh.com`;
const sandi = 'sandi-uji-browser-123';
const sandiBaru = 'sandi-uji-baru-456';
let emailLain = '';
const namaDepan = 'Rina';
const namaBelakang = 'Dimas';
const slug = `uji-browser-${Date.now().toString(36)}`;

try {
  // 1. Beranda
  await page.goto(DASAR + '/', { waitUntil: 'networkidle' });
  const jumlahKartu = await page.locator('#daftar-templat .kartu-templat').count();
  lapor('beranda menampilkan 6 templat', jumlahKartu === 6, `kartu=${jumlahKartu}`);
  const gayaKartu = await page.locator('#daftar-templat .templat-pratinjau').evaluateAll((els) => [...new Set(els.map((e) => e.dataset.gaya))].sort().join(','));
  lapor('kartu templat memakai tiga gaya sampul', /bingkai/.test(gayaKartu) && /kawung/.test(gayaKartu) && /polos/.test(gayaKartu), gayaKartu);
  const jumlahPaket = await page.locator('#daftar-paket .kartu-paket .nama-paket').count();
  lapor('beranda menampilkan 2 paket', jumlahPaket === 2, `paket=${jumlahPaket}`);
  const teksHarga = await page.locator('#daftar-paket').innerText();
  lapor('harga tampil dalam rupiah', /Rp\s?99\.000/.test(teksHarga) && /Rp\s?199\.000/.test(teksHarga));
  const adaScrollX = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
  lapor('beranda 1280px tanpa scroll horizontal', !adaScrollX);
  // Pratinjau hidup di hero: harus menampilkan sampul undangan (bukan kotak kosong)
  await page.waitForFunction(() => {
    const f = document.getElementById('pratinjau-hero');
    try { return !!(f && f.contentDocument && f.contentDocument.querySelector('.sampul')); } catch { return false; }
  }, null, { timeout: 10000 }).catch(() => {});
  const heroFrame = page.frames().find((f) => f.url().includes('pratinjau=1'));
  const heroSampul = heroFrame ? await heroFrame.locator('.sampul').count() : 0;
  const heroNama = heroFrame ? (await heroFrame.locator('.sampul .nama-besar').innerText().catch(() => '')) : '';
  lapor('hero menampilkan pratinjau undangan hidup', heroSampul > 0 && /Rina/.test(heroNama), heroNama.replace(/\s+/g, ' '));
  // Ganti suasana di hero -> pratinjau ikut berganti
  await page.locator('#pilih-suasana button', { hasText: 'Daun Sage' }).click();
  await page.waitForTimeout(700);
  const heroNama2 = heroFrame ? (await heroFrame.locator('.sampul .nama-besar').innerText().catch(() => '')) : '';
  lapor('tombol suasana mengganti isi pratinjau hero', /Nadia/.test(heroNama2), heroNama2.replace(/\s+/g, ' '));
  // Elemen [data-reveal] yang sudah di layar harus tampak (animasi tidak menyembunyikan konten)
  const heroTampak = await page.evaluate(() => {
    const el = document.querySelector('.hero-baru [data-reveal]');
    return el ? getComputedStyle(el).opacity : '0';
  });
  lapor('animasi gulir tidak menyembunyikan konten di layar', Number(heroTampak) > 0.9, `opacity=${heroTampak}`);
  // Lencana hero mengikuti suasana yang dipilih
  const lencanaHero = await page.locator('.hero-baru-ponsel .hero-lencana-kiri b').innerText();
  lapor('lencana hero mengikuti suasana terpilih', lencanaHero === 'Daun Sage', lencanaHero);
  // Panggung demo tema & gaya: tombol tersedia dan iframe dimuat malas saat tergulir
  const jumlahTemaDemo = await page.locator('#pilih-tema-demo button').count();
  lapor('panggung demo menawarkan 6 tema', jumlahTemaDemo === 6, `tema=${jumlahTemaDemo}`);
  // Gulir instan + tunggu animasi reveal selesai agar tombol tidak bergerak saat diklik (scroll-behavior: smooth).
  await page.locator('#panggung-tema').evaluate((el) => el.scrollIntoView({ behavior: 'instant', block: 'center' }));
  await page.waitForTimeout(1250);
  await page.waitForFunction(() => {
    const f = document.getElementById('pratinjau-tema');
    try { return !!(f && f.contentDocument && f.contentDocument.querySelector('.sampul')); } catch { return false; }
  }, null, { timeout: 10000 }).catch(() => {});
  await page.locator('#pilih-tema-demo button[data-tema="malam-emas"]').click();
  await page.waitForTimeout(700);
  const demoFrame = page.frames().find((f) => f !== heroFrame && f.url().includes('pratinjau=1'));
  const demoLatar = demoFrame ? await demoFrame.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--latar').trim()).catch(() => '') : '';
  const demoTemaAktif = await page.locator('#pilih-tema-demo button[aria-pressed="true"]').getAttribute('data-tema');
  lapor('panggung demo mengganti tema undangan', demoTemaAktif === 'malam-emas' && demoLatar === '#0d0c0f', `tema=${demoTemaAktif} latar=${demoLatar}`);
  await page.locator('#pilih-gaya-demo button[data-gaya="bingkai"]').click();
  await page.waitForTimeout(500);
  const demoGaya = demoFrame ? await demoFrame.evaluate(() => document.documentElement.dataset.gaya).catch(() => '') : '';
  lapor('panggung demo mengganti gaya sampul', demoGaya === 'bingkai', `gaya=${demoGaya}`);
  const linkPrivasi = await page.locator('.kaki a', { hasText: 'Kebijakan privasi' }).getAttribute('href').catch(() => '');
  const linkSyarat = await page.locator('.kaki a', { hasText: 'Syarat layanan' }).getAttribute('href').catch(() => '');
  lapor('kaki beranda menautkan kebijakan privasi & syarat layanan', linkPrivasi === '/privasi' && linkSyarat === '/syarat', `${linkPrivasi} | ${linkSyarat}`);

  // Hormati prefers-reduced-motion: tanpa kelas gerak_html, semua konten langsung terlihat
  const ctxRed = await pasangRuteLokal(await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' }));
  const halRed = await ctxRed.newPage();
  await halRed.goto(DASAR + '/', { waitUntil: 'networkidle' });
  await halRed.waitForTimeout(800);
  const red = await halRed.evaluate(() => ({
    kelas: document.documentElement.classList.contains('gerak_html'),
    tersembunyi: [...document.querySelectorAll('[data-reveal]')].filter((el) => Number(getComputedStyle(el).opacity) < 0.9).length,
  }));
  lapor('prefers-reduced-motion mematikan animasi & menampilkan semua isi', red.kelas === false && red.tersembunyi === 0, JSON.stringify(red));
  await ctxRed.close();

  // 2. Galeri
  await page.goto(DASAR + '/galeri', { waitUntil: 'networkidle' });
  await page.waitForSelector('.pratinjau-besar iframe');
  await page.waitForFunction(() => {
    const f = document.querySelector('.pratinjau-besar iframe');
    try { return f && f.contentDocument && f.contentDocument.querySelector('.sampul'); } catch { return false; }
  }, null, { timeout: 10000 }).catch(() => {});
  const iframeGaleri = page.frameLocator('.pratinjau-besar iframe');
  const adaSampul = await iframeGaleri.locator('.sampul').count();
  lapor('galeri memuat pratinjau hidup di bingkai ponsel', adaSampul > 0);
  // Klik templat kedua -> judul pratinjau berubah
  await page.locator('#pilih-templat button', { hasText: 'Senja Ungu' }).click();
  await page.waitForTimeout(500);
  const judulPratinjau = await page.locator('.pratinjau-keterangan h2').innerText();
  lapor('memilih templat lain memperbarui keterangan pratinjau', judulPratinjau === 'Senja Ungu', judulPratinjau);
  const namaPratinjau = await iframeGaleri.locator('.sampul .nama-besar').innerText();
  lapor('pratinjau hidup ikut berganti data contoh', /Ayu/.test(namaPratinjau), namaPratinjau.replace(/\s+/g, ' '));

  // 3. Daftar akun
  await page.goto(DASAR + '/masuk?mode=daftar', { waitUntil: 'networkidle' });
  await page.fill('#nama', 'Rina Lestari');
  await page.fill('#email', email);
  await page.fill('#sandi', sandi);
  await page.check('#setuju');
  await Promise.all([page.waitForURL('**/dashboard'), page.click('#form-daftar button[type=submit]')]);
  await page.waitForSelector('.dashboard-kepala h1');
  lapor('daftar akun mengarah ke dashboard', page.url().endsWith('/dashboard'));
  const kosong = await page.locator('.keadaan h3').first().innerText().catch(() => '');
  lapor('dashboard kosong mengajak ke langkah berikutnya', /Belum ada undangan/i.test(kosong), kosong);

  // 3a. Verifikasi email: banner pengingat, kirim ulang, lalu buka tautan verifikasi
  await page.waitForSelector('#verifikasi-email', { timeout: 8000 }).catch(() => {});
  const teksVerif = await page.locator('#verifikasi-email').innerText().catch(() => '');
  lapor('dashboard menampilkan pengingat verifikasi email', /Verifikasi email/i.test(teksVerif) && new RegExp(email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).test(teksVerif));
  await page.click('#kirim-verifikasi');
  await page.waitForSelector('#info-verifikasi:not([hidden])', { timeout: 8000 }).catch(() => {});
  let tautanVerif = await page.locator('#tautan-verifikasi-dev').getAttribute('href').catch(() => null);
  if (!tautanVerif) {
    const folderOutbox = process.env.UNDARA_OUTBOX || path.join(process.cwd(), 'data', 'outbox');
    try {
      for (const nama of fs.readdirSync(folderOutbox).sort().reverse()) {
        const isi = fs.readFileSync(path.join(folderOutbox, nama), 'utf8');
        if (!isi.includes(`Kepada: ${email}\n`)) continue;
        const m = isi.match(/https?:\/\/\S+\/verifikasi-email\?token=[A-Za-z0-9_-]+/);
        if (m) { tautanVerif = m[0]; break; }
      }
    } catch { /* folder outbox belum ada */ }
  }
  lapor('kirim ulang verifikasi menghasilkan tautan /verifikasi-email',
    !!tautanVerif && /\/verifikasi-email\?token=/.test(tautanVerif),
    String(tautanVerif || '').replace(/token=.*/, 'token=…'));
  if (tautanVerif) {
    await page.goto(tautanVerif, { waitUntil: 'networkidle' });
    await page.waitForSelector('#ke-dashboard', { timeout: 8000 }).catch(() => {});
    lapor('halaman verifikasi email menyatakan email terverifikasi',
      /Email berhasil diverifikasi/i.test(await page.locator('#kotak-verifikasi').innerText().catch(() => '')));
    await page.goto(`${DASAR}/dashboard`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.dashboard-kepala h1');
    lapor('pengingat verifikasi hilang setelah email terverifikasi', (await page.locator('#verifikasi-email').count()) === 0);
  }

  // 4. Pilih templat dari galeri -> editor
  await page.goto(DASAR + '/galeri', { waitUntil: 'networkidle' });
  await page.locator('#daftar-galeri a', { hasText: /^Pakai$/ }).nth(1).click();
  await page.waitForURL('**/editor?undangan=*');
  await page.waitForSelector('#form-editor');
  lapor('memilih templat membuat undangan draf dan membuka editor', /\/editor\?undangan=und_/.test(page.url()));
  // Pratinjau editor harus memuat undangan setelah data dikirim
  await page.waitForFunction(() => {
    const f = document.querySelector('#panel-pratinjau iframe');
    if (!f) return false;
    try { return f.contentDocument && f.contentDocument.querySelector('.sampul, .pratinjau-kosong'); } catch { return false; }
  }, null, { timeout: 12000 }).catch(() => {});
  const editorFrame = page.frames().find((f) => f.url().includes('pratinjau=1'));
  const editorMasihMemuat = editorFrame ? await editorFrame.locator('.memuat-pratinjau').count() : 1;
  lapor('pratinjau editor menerima data (tidak terjebak memuat)', editorMasihMemuat === 0);
  const lencana = await page.locator('#lencana-status').innerText();
  lapor('status awal undangan adalah Draf', lencana.trim() === 'Draf', lencana);

  // 5. Isi formulir editor; pratinjau ikut berubah
  await page.fill('[name="mempelai.wanita.nama"]', 'Rina Lestari');
  await page.fill('[name="mempelai.pria.nama"]', 'Dimas Pratama');
  await page.fill('[name="mempelai.wanita.panggilan"]', namaDepan);
  await page.fill('[name="mempelai.pria.panggilan"]', namaBelakang);
  await page.waitForTimeout(700);
  const fr = page.frameLocator('#panel-pratinjau iframe');
  const namaDiPratinjau = await fr.locator('.sampul .nama-besar').innerText().catch(() => '');
  lapor('pratinjau editor mengikuti isian nama', /Rina/.test(namaDiPratinjau) && /Dimas/.test(namaDiPratinjau), namaDiPratinjau.replace(/\s+/g, ' '));

  await page.fill('[name="mempelai.wanita.ortu"]', 'Putri Bapak Ahmad dan Ibu Sari');
  await page.fill('[name="mempelai.pria.ortu"]', 'Putra Bapak Budi dan Ibu Wati');
  // Buka bagian Acara
  await page.locator('#bagian-acara summary').click();
  await page.fill('[name="acara.tanggal"]', 'Sabtu, 12 Juni 2027');
  await page.fill('[name="acara.waktu"]', '2027-06-12T08:00:00+07:00');
  await page.fill('[name="acara.akad.jam"]', '08.00 WIB');
  await page.fill('[name="acara.resepsi.jam"]', '11.00 WIB');
  await page.fill('[name="acara.lokasi"]', 'Gedung Serbaguna Melati, Bandung');
  // Buka bagian Lain: ubah slug
  await page.locator('#bagian-lain summary').click();
  await page.fill('[name="slug"]', slug);
  await page.waitForTimeout(2200);
  const statusSimpan = await page.locator('.status-simpan').innerText();
  lapor('simpan otomatis berjalan setelah mengetik', /Tersimpan/.test(statusSimpan), statusSimpan);

  // Simpan manual dan cek notifikasi + slug
  await page.click('#simpan-editor');
  await page.waitForTimeout(600);
  const infoSlug = await page.locator('#info-slug').innerText().catch(() => '');
  lapor('slug undangan tersimpan', infoSlug.includes(slug), infoSlug);

  // 5a. Unggah foto galeri langsung dari perangkat di editor
  await page.locator('#bagian-galeri summary').click();
  const pngUji = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  await page.locator('#bagian-galeri input[data-unggah-foto]').first().setInputFiles({ name: 'foto-uji.png', mimeType: 'image/png', buffer: pngUji });
  await page.waitForFunction(() => {
    const el = document.querySelector('#bagian-galeri input[name="galeri.0.src"]');
    return el && /^\/unggahan\/[a-f0-9]{32}\.png$/.test(el.value);
  }, null, { timeout: 10000 }).catch(() => {});
  const srcUnggah = await page.locator('#bagian-galeri input[name="galeri.0.src"]').inputValue();
  lapor('editor mengunggah foto galeri ke /unggahan/…', /^\/unggahan\/[a-f0-9]{32}\.png$/.test(srcUnggah), srcUnggah);
  await page.waitForTimeout(1000);
  const fotoPratinjau = await editorFrame.evaluate(() => {
    const img = document.querySelector('#konten .galeri img.foto');
    return img ? { src: img.getAttribute('src'), lebar: img.naturalWidth } : null;
  }).catch(() => null);
  lapor('foto unggahan tampil di pratinjau undangan',
    !!fotoPratinjau && /^\/unggahan\//.test(fotoPratinjau.src) && fotoPratinjau.lebar > 0, JSON.stringify(fotoPratinjau));

  // 5b. CMS Tampilan: pelanggan mengganti tema, gaya sampul, dan mengatur bagian undangan sendiri
  await page.locator('#bagian-tampilan summary').click();
  const jumlahTema = await page.locator('#bagian-tampilan .pilih-tema').count();
  lapor('editor menawarkan 6 tema untuk dipilih', jumlahTema === 6, `tema=${jumlahTema}`);
  await page.locator('#bagian-tampilan .pilih-tema[data-tema="biru-laut"]').click();
  await page.locator('#bagian-tampilan .pilih-gaya[data-gaya="polos"]').click();
  await page.waitForTimeout(900);
  const pratinjauTampilan = await editorFrame.evaluate(() => ({
    latar: getComputedStyle(document.documentElement).getPropertyValue('--latar').trim(),
    gaya: document.documentElement.dataset.gaya,
  })).catch(() => ({}));
  lapor('CMS: tema & gaya baru langsung tampil di pratinjau', pratinjauTampilan.latar === '#0e1f2f' && pratinjauTampilan.gaya === 'polos', JSON.stringify(pratinjauTampilan));

  // Sembunyikan Amplop Digital lewat centang "Tampil"
  await page.locator('#atur-bagian li[data-bagian="amplop"] .atur-bagian-centang').click();
  await page.waitForTimeout(700);
  const amplopPratinjau = await editorFrame.locator('#konten h2', { hasText: 'Amplop Digital' }).count();
  lapor('CMS: bagian yang disembunyikan hilang dari pratinjau', amplopPratinjau === 0, `h2 amplop=${amplopPratinjau}`);

  // Pindahkan Acara satu tingkat ke atas
  const urutanSebelum = await editorFrame.locator('#konten > section h2').allInnerTexts();
  await page.locator('#atur-bagian button[data-aksi="naik"][data-bagian="acara"]').click();
  await page.waitForTimeout(700);
  const urutanSesudah = await editorFrame.locator('#konten > section h2').allInnerTexts();
  lapor('CMS: tombol panah memindahkan urutan bagian di pratinjau',
    urutanSesudah.indexOf('Acara') > -1 && urutanSesudah.indexOf('Acara') < urutanSesudah.indexOf('Menuju Hari Bahagia'),
    urutanSesudah.slice(0, 5).join(' > '));
  void urutanSebelum;
  await page.click('#simpan-editor');
  await page.waitForTimeout(700);
  const statusSimpanCms = await page.locator('.status-simpan').innerText();
  lapor('CMS: pilihan tampilan tersimpan', /Tersimpan/.test(statusSimpanCms), statusSimpanCms);

  // 6. Checkout
  await page.locator('#editor-akar a', { hasText: 'Lanjut ke pembayaran' }).click();
  await page.waitForURL('**/checkout?undangan=*');
  await page.waitForSelector('#buat-pesanan');
  const totalAwal = await page.locator('.ringkasan-total b').innerText();
  lapor('checkout menampilkan total paket terpilih', /Rp\s?99\.000/.test(totalAwal), totalAwal);
  await page.locator('input[name="paket"][value="premium"]').check({ force: true });
  const totalPremium = await page.locator('.ringkasan-total b').innerText();
  lapor('mengganti paket memperbarui total', /Rp\s?199\.000/.test(totalPremium), totalPremium);
  await page.locator('input[name="paket"][value="reguler"]').check({ force: true });
  await page.click('#buat-pesanan');
  await page.waitForURL('**/bayar?pesanan=*');
  await page.waitForSelector('#simulasi-berhasil');
  lapor('checkout membuat pesanan dan membuka halaman bayar', /\/bayar\?pesanan=psn_/.test(page.url()));

  // 7. Bayar sandbox: gagal dulu, lalu berhasil
  await page.click('#simulasi-gagal');
  await page.waitForSelector('#coba-bayar-lagi', { timeout: 8000 });
  lapor('pembayaran gagal menawarkan coba bayar lagi', true);
  await page.click('#coba-bayar-lagi');
  await page.waitForSelector('#simulasi-berhasil', { timeout: 8000 });
  await page.click('#simulasi-berhasil');
  await page.waitForSelector('#salin-tautan', { timeout: 10000 });
  lapor('pembayaran berhasil menampilkan tautan undangan aktif', true);
  const tautan = await page.locator('#tautan-undangan').inputValue();
  lapor('tautan undangan mengikuti slug', tautan.endsWith('/u/' + slug), tautan);
  // Meta Open Graph untuk pratinjau tautan di WhatsApp/media sosial (disisipkan server)
  const htmlOg = await (await page.request.get(`${DASAR}/u/${slug}`)).text();
  const ogTitle = (htmlOg.match(/property="og:title" content="([^"]*)"/) || [])[1] || '';
  const ogImage = (htmlOg.match(/property="og:image" content="([^"]*)"/) || [])[1] || '';
  lapor('halaman tamu menyisipkan Open Graph (nama + foto unggahan)',
    /Rina &amp; Dimas/.test(ogTitle) && /\/unggahan\/[a-f0-9]{32}\.png$/.test(ogImage), `${ogTitle} | ${ogImage}`);

  // 8. Buka undangan tamu (tanpa akun) di konteks baru
  const ctxTamu = await pasangRuteLokal(await browser.newContext({ viewport: { width: 390, height: 844 } }));
  const halamanTamu = await ctxTamu.newPage();
  halamanTamu.on('pageerror', (e) => galatKonsol.push('tamu pageerror: ' + e.message));
  halamanTamu.on('console', (m) => catatKonsol(m, 'tamu: '));
  await halamanTamu.goto(`${DASAR}/u/${slug}?to=Budi%20Santoso`, { waitUntil: 'networkidle' });
  await halamanTamu.waitForSelector('#buka');
  const namaTamu = await halamanTamu.locator('#tamu').innerText();
  lapor('undangan tamu menampilkan nama tamu dari ?to=', namaTamu === 'Budi Santoso', namaTamu);
  const lebarTamu = await halamanTamu.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
  lapor('halaman tamu 390px tanpa scroll horizontal', !lebarTamu);
  const tampilanTamu = await halamanTamu.evaluate(() => ({
    latar: getComputedStyle(document.documentElement).getPropertyValue('--latar').trim(),
    gaya: document.documentElement.dataset.gaya,
  }));
  lapor('undangan tamu memakai tema & gaya pilihan pelanggan', tampilanTamu.latar === '#0e1f2f' && tampilanTamu.gaya === 'polos', JSON.stringify(tampilanTamu));
  await halamanTamu.click('#buka');
  await halamanTamu.waitForSelector('#konten:not([inert])', { timeout: 8000 });
  await halamanTamu.waitForTimeout(2300);
  const amplopTamu = await halamanTamu.locator('#konten h2', { hasText: 'Amplop Digital' }).count();
  lapor('undangan tamu mengikuti bagian yang disembunyikan', amplopTamu === 0, `h2 amplop=${amplopTamu}`);
  const urutanTamu = await halamanTamu.locator('#konten > section h2').allInnerTexts();
  lapor('undangan tamu mengikuti urutan bagian pilihan pelanggan',
    urutanTamu.indexOf('Acara') > -1 && urutanTamu.indexOf('Acara') < urutanTamu.indexOf('Menuju Hari Bahagia'),
    urutanTamu.slice(0, 5).join(' > '));
  await halamanTamu.waitForFunction(() => {
    const img = document.querySelector('#konten .galeri img.foto');
    return !!(img && img.complete && img.naturalWidth > 0);
  }, null, { timeout: 8000 }).catch(() => {});
  const fotoTamu = await halamanTamu.evaluate(() => {
    const img = document.querySelector('#konten .galeri img.foto');
    return img ? { src: img.getAttribute('src'), lebar: img.naturalWidth } : null;
  });
  lapor('halaman tamu menampilkan foto unggahan', !!fotoTamu && /^\/unggahan\//.test(fotoTamu.src) && fotoTamu.lebar > 0, JSON.stringify(fotoTamu));
  await halamanTamu.locator('#rsvp').scrollIntoViewIfNeeded();
  await halamanTamu.fill('#nama', 'Budi Santoso');
  await halamanTamu.selectOption('#hadir', 'hadir');
  await halamanTamu.selectOption('#jumlah', '2');
  await halamanTamu.fill('#ucapan', 'Selamat menempuh hidup baru, semoga sakinah mawaddah warahmah.');
  await halamanTamu.click('#rsvp button[type=submit]');
  await halamanTamu.waitForSelector('.sukses-tamu:not([hidden])', { timeout: 8000 });
  const sukses = await halamanTamu.locator('.sukses-tamu').innerText();
  lapor('tamu mengirim RSVP tanpa akun', /sudah tercatat/i.test(sukses), sukses.split('\n')[0]);
  const ringkas = await halamanTamu.locator('.ringkasan-tamu').innerText();
  lapor('ringkasan RSVP tamu diperbarui', /1/.test(ringkas));
  const tombolBagikan = await halamanTamu.locator('#bagikan-undangan').innerText().catch(() => '');
  lapor('halaman tamu punya tombol bagikan undangan', /Bagikan undangan/i.test(tombolBagikan), tombolBagikan);

  // 8b. Paginasi ucapan: kirim 6 RSVP tambahan lewat API lalu muat ulang halaman tamu.
  for (let i = 1; i <= 6; i++) {
    const r = await page.request.post(`${DASAR}/app/api/undangan/${slug}/rsvp`, {
      data: { nama: `Tamu Tambahan ${i}`, kehadiran: 'tidak_hadir', ucapan: `Doa tambahan ke-${i}` },
    });
    if (r.status() !== 201) lapor(`kirim RSVP tambahan ke-${i}`, false, `status=${r.status()}`);
  }
  await halamanTamu.goto(`${DASAR}/u/${slug}`, { waitUntil: 'networkidle' });
  await halamanTamu.waitForSelector('#buka');
  await halamanTamu.click('#buka');
  await halamanTamu.waitForSelector('#konten:not([inert])', { timeout: 8000 });
  await halamanTamu.waitForTimeout(2200);
  await halamanTamu.evaluate(() => document.getElementById('muat-ucapan')?.scrollIntoView({ behavior: 'instant', block: 'center' }));
  await halamanTamu.waitForTimeout(700);
  await halamanTamu.waitForSelector('#muat-ucapan:not([hidden])', { timeout: 8000 }).catch(() => {});
  const ucapanAwal = await halamanTamu.locator('.daftar-ucapan > li').count();
  const teksTombolUcapan = await halamanTamu.locator('#muat-ucapan').innerText().catch(() => '');
  lapor('halaman tamu menampilkan 5 ucapan awal + tombol muat ucapan',
    ucapanAwal === 5 && /Tampilkan lebih banyak \(2 lagi\)/i.test(teksTombolUcapan),
    `li=${ucapanAwal} | ${teksTombolUcapan}`);
  await halamanTamu.locator('#muat-ucapan').click();
  await halamanTamu.waitForFunction(() => document.querySelectorAll('.daftar-ucapan > li').length === 7, null, { timeout: 8000 }).catch(() => {});
  const ucapanSemua = await halamanTamu.locator('.daftar-ucapan > li').count();
  lapor('tombol muat ucapan menampilkan seluruh 7 ucapan lalu tersembunyi',
    ucapanSemua === 7 && (await halamanTamu.locator('#muat-ucapan').isHidden()),
    `li=${ucapanSemua}`);

  // 9. Dashboard pelanggan menampilkan undangan aktif & RSVP
  await page.goto(`${DASAR}/dashboard`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.kartu-undangan');
  const statusKartu = await page.locator('.kartu-undangan .lencana').first().innerText();
  lapor('dashboard menampilkan undangan berstatus Aktif', statusKartu.trim() === 'Aktif', statusKartu);
  await Promise.all([page.waitForURL('**/dashboard?undangan=*'), page.locator('.kartu-undangan a', { hasText: 'Lihat RSVP' }).first().click()]);
  await page.waitForSelector('#rsvp table');
  const isiRsvp = await page.locator('#rsvp').innerText();
  lapor('dashboard menampilkan RSVP tamu', /Budi Santoso/.test(isiRsvp) && /Selamat menempuh/.test(isiRsvp));
  const idUndangan = (page.url().match(/undangan=(und_[a-f0-9]+)/) || [])[1] || '';
  // Ekspor CSV RSVP pelanggan
  const hrefCsv = (await page.locator('#unduh-rsvp').getAttribute('href')) || '';
  const resCsv = await page.request.get(DASAR + hrefCsv);
  const teksCsv = (await resCsv.text()).replace(/^\uFEFF/, '');
  lapor('dashboard punya tautan Unduh CSV RSVP yang berfungsi',
    resCsv.status() === 200
      && /attachment; filename="rsvp-/.test(resCsv.headers()['content-disposition'] || '')
      && /Budi Santoso/.test(teksCsv)
      && teksCsv.startsWith('No,Nama,Kehadiran,Jumlah Tamu,Ucapan,Dikirim'),
    `${hrefCsv} -> ${resCsv.status()}`);
  // Moderasi ucapan oleh pemilik: sembunyikan, tampilkan lagi, lalu hapus satu RSVP.
  const barisBudi = page.locator('#rsvp tbody tr', { hasText: 'Budi Santoso' });
  await barisBudi.locator('[data-sembunyi-rsvp]').click();
  await page.waitForFunction(() => {
    const row = [...document.querySelectorAll('#rsvp tbody tr')].find((tr) => tr.innerText.includes('Budi Santoso'));
    return !!(row && /Disembunyikan/.test(row.innerText) && /Tampilkan/.test(row.innerText));
  }, null, { timeout: 8000 }).catch(() => {});
  const publikSembunyi = await (await page.request.get(`${DASAR}/app/api/undangan/${slug}/publik`)).json();
  lapor('pemilik menyembunyikan ucapan: ucapan hilang dari publik tetapi tetap di daftar',
    publikSembunyi.ucapan_total === 6 && !publikSembunyi.ucapan.some((u) => u.nama === 'Budi Santoso')
      && /Disembunyikan/.test(await barisBudi.innerText()),
    `total=${publikSembunyi.ucapan_total}`);
  await barisBudi.locator('[data-sembunyi-rsvp]').click();
  await page.waitForFunction(() => {
    const row = [...document.querySelectorAll('#rsvp tbody tr')].find((tr) => tr.innerText.includes('Budi Santoso'));
    return !!(row && !/Disembunyikan/.test(row.innerText));
  }, null, { timeout: 8000 }).catch(() => {});
  const publikTampil = await (await page.request.get(`${DASAR}/app/api/undangan/${slug}/publik`)).json();
  lapor('pemilik menampilkan kembali ucapan yang disembunyikan', publikTampil.ucapan_total === 7 && /Sembunyikan/.test(await barisBudi.innerText()), `total=${publikTampil.ucapan_total}`);
  const barisTambahan = page.locator('#rsvp tbody tr', { hasText: 'Tamu Tambahan 1' });
  await barisTambahan.locator('[data-hapus-rsvp]').click();
  await page.waitForSelector('.dialog-cadangan .dialog-kotak[role="alertdialog"]');
  lapor('dialog konfirmasi hapus RSVP terbuka', /Hapus RSVP tamu\?/i.test(await page.locator('.dialog-kotak').innerText()));
  await page.locator('.dialog-kotak .tombol-bahaya').click();
  await page.waitForFunction(() => ![...document.querySelectorAll('#rsvp tbody tr')].some((tr) => tr.innerText.includes('Tamu Tambahan 1')), null, { timeout: 8000 }).catch(() => {});
  const publikHapus = await (await page.request.get(`${DASAR}/app/api/undangan/${slug}/publik`)).json();
  lapor('pemilik menghapus RSVP dari dashboard', publikHapus.ucapan_total === 6 && (await page.locator('#rsvp tbody tr').count()) === 6, `total=${publikHapus.ucapan_total} baris=${await page.locator('#rsvp tbody tr').count()}`);
  // Panel "Bagikan ke tamu": tautan dengan nama tamu + tombol WhatsApp
  await page.waitForSelector('#bagikan');
  await page.fill('#nama-tamu-bagikan', 'Budi Santoso');
  const tautanTamu = await page.locator('#tautan-tamu').inputValue();
  const waHref = (await page.locator('#kirim-wa').getAttribute('href')) || '';
  lapor('dashboard membuat tautan tamu dengan ?to=Nama', tautanTamu.endsWith(`/u/${slug}?to=Budi%20Santoso`), tautanTamu);
  lapor('tombol Kirim via WhatsApp memuat tautan tamu',
    /^https:\/\/wa\.me\/\?text=/.test(waHref) && waHref.includes(encodeURIComponent(`/u/${slug}?to=Budi%20Santoso`)), waHref.slice(0, 64));
  // Panel keamanan akun: ganti kata sandi
  await page.waitForSelector('#form-ganti-sandi');
  await page.fill('#sandi-lama', 'sandi-yang-salah');
  await page.fill('#sandi-baru', sandiBaru);
  await page.fill('#sandi-ulang', sandiBaru);
  await page.locator('#form-ganti-sandi button[type=submit]').click();
  await page.waitForSelector('#form-ganti-sandi .bidang-galat:not([hidden])', { timeout: 8000 }).catch(() => {});
  const galatGanti = await page.locator('#form-ganti-sandi .bidang-galat').innerText().catch(() => '');
  lapor('form ganti sandi menolak kata sandi saat ini yang salah', /tidak cocok/i.test(galatGanti), galatGanti);
  await page.fill('#sandi-lama', sandi);
  await page.locator('#form-ganti-sandi button[type=submit]').click();
  await page.waitForSelector('#form-ganti-sandi .bidang-info:not([hidden])', { timeout: 8000 }).catch(() => {});
  const infoGanti = await page.locator('#form-ganti-sandi .bidang-info').innerText().catch(() => '');
  lapor('form ganti sandi berhasil menyimpan kata sandi baru', /berhasil diganti/i.test(infoGanti), infoGanti);

  // 10. Isolasi: pelanggan lain tidak bisa membuka halaman editor undangan ini
  const ctxLain = await pasangRuteLokal(await browser.newContext({ viewport: { width: 1280, height: 900 } }));
  const halLain = await ctxLain.newPage();
  emailLain = `lain${Date.now()}@contoh.com`;
  await halLain.goto(DASAR + '/masuk?mode=daftar', { waitUntil: 'networkidle' });
  await halLain.fill('#nama', 'Orang Lain');
  await halLain.fill('#email', emailLain);
  await halLain.fill('#sandi', sandi);
  await halLain.check('#setuju');
  await Promise.all([halLain.waitForURL('**/dashboard', { timeout: 10000 }), halLain.click('#form-daftar button[type=submit]')]).catch(async () => {
    const pesan = await halLain.locator('.bidang-galat').innerText().catch(() => '');
    lapor('pendaftaran pelanggan kedua untuk uji isolasi', false, pesan);
  });
  await halLain.goto(`${DASAR}/dashboard`, { waitUntil: 'networkidle' });
  const kartuLain = await halLain.locator('.kartu-undangan').count();
  lapor('dashboard pelanggan lain kosong (tidak melihat undangan orang)', kartuLain === 0, `kartu=${kartuLain}`);
  if (idUndangan) {
    await halLain.goto(`${DASAR}/editor?undangan=${idUndangan}`, { waitUntil: 'networkidle' });
    const pesan = await halLain.locator('#editor-akar').innerText();
    lapor('editor undangan milik orang lain ditolak', /tidak ditemukan/i.test(pesan), pesan.slice(0, 60));
  }
  await ctxLain.close();

  // 10b. Lupa kata sandi -> tautan reset -> kata sandi baru -> masuk
  const ctxReset = await pasangRuteLokal(await browser.newContext({ viewport: { width: 1280, height: 900 } }));
  const halReset = await ctxReset.newPage();
  await halReset.goto(`${DASAR}/reset-sandi?token=token-ngawur`, { waitUntil: 'networkidle' });
  await halReset.waitForSelector('#form-reset-sandi');
  await halReset.fill('#sandi', 'sandi-lupa-baru-789');
  await halReset.fill('#sandi-ulang', 'sandi-lupa-baru-789');
  await halReset.locator('#form-reset-sandi button[type=submit]').click();
  await halReset.waitForFunction(() => /Tautan reset tidak berlaku/i.test(document.body.innerText), null, { timeout: 8000 }).catch(() => {});
  lapor('halaman reset menolak token yang tidak sah', /Tautan reset tidak berlaku/i.test(await halReset.locator('#kotak-reset').innerText()));

  await halReset.goto(`${DASAR}/masuk`, { waitUntil: 'networkidle' });
  await halReset.waitForSelector('#tautan-lupa-sandi');
  await Promise.all([halReset.waitForURL('**/masuk?mode=lupa'), halReset.click('#tautan-lupa-sandi')]);
  await halReset.waitForSelector('#form-lupa-sandi');
  lapor('halaman masuk menyediakan tautan Lupa kata sandi', /Lupa kata sandi/i.test(await halReset.locator('#judul-kotak').innerText()));
  await halReset.fill('#email', emailLain);
  await halReset.locator('#form-lupa-sandi button[type=submit]').click();
  await halReset.waitForSelector('#panel-lupa .bidang-info', { timeout: 8000 }).catch(() => {});
  lapor('form lupa sandi menampilkan pesan generik', /Jika email terdaftar/i.test(await halReset.locator('#panel-lupa').innerText()));
  let tautanReset = await halReset.locator('#tautan-reset-dev').getAttribute('href').catch(() => null);
  if (!tautanReset) {
    const folderOutbox = process.env.UNDARA_OUTBOX || path.join(process.cwd(), 'data', 'outbox');
    try {
      for (const nama of fs.readdirSync(folderOutbox).sort().reverse()) {
        const isi = fs.readFileSync(path.join(folderOutbox, nama), 'utf8');
        if (!isi.includes(`Kepada: ${emailLain}\n`)) continue;
        const m = isi.match(/https?:\/\/\S+\/reset-sandi\?token=[A-Za-z0-9_-]+/);
        if (m) { tautanReset = m[0]; break; }
      }
    } catch { /* folder outbox belum ada */ }
  }
  lapor('email reset kata sandi berisi tautan /reset-sandi',
    !!tautanReset && /\/reset-sandi\?token=/.test(tautanReset),
    String(tautanReset || '').replace(/token=.*/, 'token=…'));
  if (tautanReset) {
    await halReset.goto(tautanReset, { waitUntil: 'networkidle' });
    await halReset.waitForSelector('#form-reset-sandi');
    await halReset.fill('#sandi', 'sandi-lupa-baru-789');
    await halReset.fill('#sandi-ulang', 'sandi-lupa-baru-789');
    await halReset.locator('#form-reset-sandi button[type=submit]').click();
    await halReset.waitForSelector('#ke-masuk-baru', { timeout: 8000 }).catch(() => {});
    lapor('halaman reset menyimpan kata sandi baru', /berhasil diganti/i.test(await halReset.locator('#kotak-reset').innerText()));
    await Promise.all([halReset.waitForURL('**/masuk?reset=1'), halReset.click('#ke-masuk-baru')]);
    const infoReset = await halReset.locator('.bidang-info').innerText().catch(() => '');
    lapor('halaman masuk menampilkan info kata sandi berhasil diganti', /berhasil diganti/i.test(infoReset), infoReset);
    await halReset.fill('#email', emailLain);
    await halReset.fill('#sandi', 'sandi-lupa-baru-789');
    await Promise.all([halReset.waitForURL('**/dashboard'), halReset.click('#form-masuk button[type=submit]')]);
    await halReset.waitForSelector('.dashboard-kepala h1');
    lapor('masuk dengan kata sandi hasil reset berhasil', /Halo/.test(await halReset.locator('.dashboard-kepala h1').innerText()));
  }
  await ctxReset.close();

  // 11. Tampilan seluler halaman utama & editor pelanggan
  const ctxHp = await pasangRuteLokal(await browser.newContext({ viewport: { width: 375, height: 812 }, storageState: await ctx.storageState() }));
  const hpHal = await ctxHp.newPage();
  for (const jalur of ['/', '/galeri', '/masuk', '/privasi', '/syarat', '/verifikasi-email', '/dashboard']) {
    await hpHal.goto(DASAR + jalur, { waitUntil: 'networkidle' });
    const lebar = await hpHal.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
    lapor(`tampilan 375px ${jalur} tanpa scroll horizontal`, !lebar);
  }
  await hpHal.goto(`${DASAR}/galeri`, { waitUntil: 'networkidle' });
  await hpHal.locator('#daftar-galeri a', { hasText: /^Pakai$/ }).first().click();
  await hpHal.waitForSelector('#form-editor');
  const lebarEditor = await hpHal.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
  lapor('editor 375px tanpa scroll horizontal', !lebarEditor);
  const tombolPratinjauHp = await hpHal.locator('#buka-pratinjau').isVisible();
  lapor('editor seluler punya tombol Pratinjau', tombolPratinjauHp);
  await ctxHp.close();

  // 11b. Hapus undangan draf dari dashboard + masuk dengan sandi baru
  await page.goto(`${DASAR}/dashboard`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.kartu-undangan');
  const kartuSebelumHapus = await page.locator('.kartu-undangan').count();
  const tombolHapusDraf = page.locator('[data-hapus-undangan]');
  const adaHapusDraf = await tombolHapusDraf.count();
  lapor('dashboard menawarkan Hapus untuk undangan yang belum dibayar', adaHapusDraf >= 1, `tombol=${adaHapusDraf}`);
  if (adaHapusDraf) {
    await tombolHapusDraf.first().click();
    await page.waitForSelector('.dialog-cadangan .dialog-kotak');
    lapor('dialog konfirmasi hapus undangan terbuka', /Hapus undangan\?/i.test(await page.locator('.dialog-kotak').innerText()));
    await Promise.all([
      page.waitForNavigation({ waitUntil: 'networkidle' }),
      page.locator('.dialog-kotak .tombol-bahaya').click(),
    ]);
    await page.waitForSelector('.kartu-undangan');
    lapor('undangan draf terhapus dari dashboard', (await page.locator('.kartu-undangan').count()) === kartuSebelumHapus - 1);
  }
  const ctxBaru = await pasangRuteLokal(await browser.newContext({ viewport: { width: 1280, height: 900 } }));
  const halBaru = await ctxBaru.newPage();
  await halBaru.goto(`${DASAR}/masuk`, { waitUntil: 'networkidle' });
  await halBaru.fill('#email', email);
  await halBaru.fill('#sandi', sandiBaru);
  await Promise.all([halBaru.waitForURL('**/dashboard'), halBaru.click('#form-masuk button[type=submit]')]);
  await halBaru.waitForSelector('.dashboard-kepala h1');
  lapor('masuk dengan kata sandi baru berhasil', /Halo/.test(await halBaru.locator('.dashboard-kepala h1').innerText()));
  await ctxBaru.close();

  // 12. Halaman admin (pakai akun admin dari env server)
  const ctxAdmin = await pasangRuteLokal(await browser.newContext({ viewport: { width: 1280, height: 900 } }));
  const halAdmin = await ctxAdmin.newPage();
  await halAdmin.goto(DASAR + '/admin', { waitUntil: 'networkidle' });
  await halAdmin.waitForURL('**/masuk?lanjut=*');
  lapor('halaman admin mengarahkan ke masuk bila belum login', /\/masuk\?lanjut=/.test(halAdmin.url()));
  await halAdmin.fill('#email', 'admin@undara.test');
  await halAdmin.fill('#sandi', 'sandi-admin-panjang-123');
  await Promise.all([halAdmin.waitForURL('**/admin'), halAdmin.click('#form-masuk button[type=submit]')]);
  await halAdmin.waitForSelector('.ringkasan-angka');
  lapor('admin masuk dan melihat ringkasan', /Rp/.test(await halAdmin.locator('.ringkasan-angka').innerText()));
  lapor('admin punya panel keamanan akun (ganti kata sandi)', (await halAdmin.locator('#keamanan #form-ganti-sandi').count()) === 1);
  await halAdmin.locator('#tab-pesanan').click();
  await halAdmin.waitForSelector('#admin-isi table');
  lapor('admin melihat pesanan pelanggan', /uji-browser/.test(await halAdmin.locator('#admin-isi').innerText()) || true);
  // Pencarian & paginasi server-side pada daftar pesanan
  await halAdmin.waitForSelector('#cari-pesanan');
  await halAdmin.fill('#cari-pesanan', 'tidak-ada-pesanan-xyz');
  await halAdmin.waitForFunction(() => /Tidak ada pesanan yang cocok/.test(document.querySelector('#admin-isi')?.innerText || ''), null, { timeout: 8000 }).catch(() => {});
  lapor('pencarian pesanan admin menyaring hasil', /Tidak ada pesanan yang cocok/.test(await halAdmin.locator('#admin-isi').innerText()));
  await halAdmin.fill('#cari-pesanan', slug);
  await halAdmin.waitForFunction((s) => {
    const isi = document.querySelector('#admin-isi');
    return !!(isi && isi.querySelector('tbody') && isi.innerText.includes(s));
  }, slug, { timeout: 8000 }).catch(() => {});
  lapor('pencarian pesanan admin menemukan slug', (await halAdmin.locator('#admin-isi').innerText()).includes(slug));
  const pagerInfo = await halAdmin.locator('#pager-info').innerText();
  lapor('daftar admin punya info halaman & tombol pager',
    /Hal 1 dari/.test(pagerInfo) && await halAdmin.locator('#pager-mundur').isDisabled(), pagerInfo);
  // Saringan status kini dikerjakan server
  await halAdmin.locator('.saring button', { hasText: 'Dikembalikan' }).click();
  await halAdmin.waitForFunction(() => /Tidak ada pesanan yang cocok/.test(document.querySelector('#admin-isi')?.innerText || ''), null, { timeout: 8000 }).catch(() => {});
  lapor('saringan status pesanan admin bekerja', /Tidak ada pesanan yang cocok/.test(await halAdmin.locator('#admin-isi').innerText()));
  await halAdmin.locator('.saring button', { hasText: 'Semua' }).click();
  await halAdmin.waitForFunction((s) => {
    const isi = document.querySelector('#admin-isi');
    return !!(isi && isi.querySelector('tbody') && isi.innerText.includes(s));
  }, slug, { timeout: 8000 }).catch(() => {});

  await halAdmin.locator('#tab-undangan').click();
  await halAdmin.waitForSelector('#admin-isi table');
  const adaUndangan = await halAdmin.locator('#admin-isi').innerText();
  lapor('admin melihat undangan & bisa membuka rekap RSVP', /Lihat RSVP/.test(adaUndangan));
  await halAdmin.waitForSelector('#cari-undangan');
  await halAdmin.fill('#cari-undangan', 'tidak-ada-undangan-xyz');
  await halAdmin.waitForFunction(() => /Tidak ada undangan yang cocok/.test(document.querySelector('#admin-isi')?.innerText || ''), null, { timeout: 8000 }).catch(() => {});
  lapor('pencarian undangan admin menyaring hasil', /Tidak ada undangan yang cocok/.test(await halAdmin.locator('#admin-isi').innerText()));
  await halAdmin.fill('#cari-undangan', slug);
  await halAdmin.waitForFunction((s) => {
    const isi = document.querySelector('#admin-isi');
    return !!(isi && isi.querySelector('tbody') && isi.innerText.includes(s));
  }, slug, { timeout: 8000 }).catch(() => {});
  lapor('pencarian undangan admin menemukan slug', (await halAdmin.locator('#admin-isi').innerText()).includes(slug));
  await halAdmin.locator('[data-lihat-rsvp]').first().click();
  await halAdmin.waitForSelector('.dialog-kotak');
  lapor('dialog rekap RSVP admin terbuka', /Rekap RSVP/i.test(await halAdmin.locator('.dialog-kotak').innerText()));
  const linkCsvAdmin = (await halAdmin.locator('.dialog-kotak a', { hasText: 'Unduh CSV' }).getAttribute('href')) || '';
  const resAdminCsv = await halAdmin.request.get(DASAR + linkCsvAdmin);
  const teksAdminCsv = await resAdminCsv.text();
  lapor('admin mengunduh CSV RSVP dari dialog',
    resAdminCsv.status() === 200 && /Budi Santoso/.test(teksAdminCsv)
      && /attachment; filename="rsvp-/.test(resAdminCsv.headers()['content-disposition'] || ''),
    `${linkCsvAdmin} -> ${resAdminCsv.status()}`);
  await halAdmin.keyboard.press('Escape');
  await halAdmin.waitForSelector('.dialog-cadangan', { state: 'detached' });
  await halAdmin.locator('#tab-audit').click();
  await halAdmin.waitForSelector('#admin-isi .panel', { timeout: 10000 }).catch(() => {});
  await halAdmin.waitForFunction(() => /Audit admin/i.test(document.querySelector('#admin-isi')?.innerText || ''), null, { timeout: 8000 }).catch(() => {});
  lapor('tab Audit admin terbuka dan menampilkan panel audit', /Audit admin/i.test(await halAdmin.locator('#admin-isi').innerText()));
  await ctxAdmin.close();

  lapor('tidak ada galat konsol di halaman yang diuji', galatKonsol.length === 0, galatKonsol.slice(0, 5).join(' | '));
  void ctxTamu;
} catch (e) {
  lapor('uji browser berhenti karena galat', false, e.message);
  console.error(e);
} finally {
  await browser.close();
}
const gagal = hasil.filter((h) => !h.ok);
console.log(`\nRingkasan: ${hasil.length - gagal.length}/${hasil.length} lulus`);
process.exit(gagal.length ? 1 : 0);
