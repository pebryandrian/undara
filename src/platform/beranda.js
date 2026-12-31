/* Beranda Undara: hero panggung dengan pratinjau hidup, pita warna tema, kartu templat ringkas,
   paket harga dua kartu, dan panggung demo tema/gaya yang berputar sendiri. */
import { api } from './api.js';
import { h, rupiah, keadaanMemuat, keadaanKosong } from './ui.js';
import { pasangKerangka } from './tata.js';
import { kartuTemplat, SAMPUL_TEMA } from './kartu.js';
import { segarkanGerak, gerakDiizinkan } from './gerak.js';

const cadangan = {
  templat: [
    { kode: 'kawung-marun', nama: 'Kawung Marun', suasana: 'Mewah klasik', tema: 'kawung-marun', gaya: 'kawung', deskripsi: 'Marun tua, emas, dan pintu kawung bersegel. Untuk pernikahan bernuansa adat yang tenang dan berwibawa.' },
    { kode: 'senja-ungu', nama: 'Senja Ungu', suasana: 'Romantis', tema: 'senja-ungu', gaya: 'kawung', deskripsi: 'Ungu senja dengan aksen emas hangat dan huruf nama yang melengkung lembut.' },
    { kode: 'daun-sage', nama: 'Daun Sage', suasana: 'Segar alami', tema: 'daun-sage', gaya: 'kawung', deskripsi: 'Hijau sage yang sejuk dengan sentuhan gading. Pas untuk pesta kebun.' },
    { kode: 'samudra-biru', nama: 'Samudra Biru', suasana: 'Tenang luas', tema: 'biru-laut', gaya: 'polos', deskripsi: 'Biru laut dalam dan garis tunggal yang lapang untuk pernikahan yang tenang.' },
    { kode: 'terakota-pagi', nama: 'Terakota Pagi', suasana: 'Hangat alami', tema: 'terakota', gaya: 'bingkai', deskripsi: 'Terakota dan krem yang hangat di dalam bingkai klasik.' },
    { kode: 'malam-emas', nama: 'Malam Emas', suasana: 'Elegan malam', tema: 'malam-emas', gaya: 'kawung', deskripsi: 'Hitam pekat dan emas untuk resepsi malam yang khidmat.' },
  ],
  paket: [
    { kode: 'reguler', nama: 'Reguler', harga: 99000, masa_aktif_hari: 180, batas_foto: 2, fitur: ['Semua templat', 'Galeri hingga 2 foto', 'RSVP tanpa batas tamu', 'Amplop digital & simpan kalender', 'Aktif 180 hari'] },
    { kode: 'premium', nama: 'Premium', harga: 199000, masa_aktif_hari: 365, batas_foto: 4, fitur: ['Semua templat', 'Galeri hingga 4 foto', 'RSVP tanpa batas tamu', 'Amplop digital & simpan kalender', 'Aktif 365 hari'] },
  ],
  tema: {},
};

const GAYA_DEMO = [
  { id: 'kawung', nama: 'Kawung' },
  { id: 'polos', nama: 'Polos' },
  { id: 'bingkai', nama: 'Bingkai' },
];
const KUNCI_PILIHAN = 'undara:templat-hero';
const JEDA_DEMO = 5200;
const POLA_WARNA = /^#[0-9a-f]{3,6}$/i;

let katalog = cadangan;
let terpilihHero = '';
let iframeHero = null;
let siapHero = false;

let iframeDemo = null;
let siapDemo = false;
let iframeDemoDimuat = false;
let demoTema = '';
let demoGaya = '';
let demoBeku = false;      // pengguna sudah memilih sendiri → putaran otomatis berhenti
let demoHover = false;
let demoTerlihat = false;
let pewaktuDemo = null;

function warnaAman(nilai, cadanganWarna) {
  const s = String(nilai || '').trim();
  return POLA_WARNA.test(s) && (s.length === 4 || s.length === 7) ? s : cadanganWarna;
}

/* ---------- Data contoh untuk pratinjau (mengikuti templat/tema terpilih) ---------- */
function dataHero(templat) {
  const s = SAMPUL_TEMA[templat.tema] || SAMPUL_TEMA['kawung-marun'];
  return {
    judul: `Undangan Pernikahan ${s.kiri} & ${s.kanan}`,
    deskripsi: 'Pratinjau templat Undara.',
    mempelai: {
      wanita: { nama: `${s.kiri} Lestari`, panggilan: s.kiri, ortu: 'Putri Bapak Ahmad dan Ibu Sari' },
      pria: { nama: `${s.kanan} Pratama`, panggilan: s.kanan, ortu: 'Putra Bapak Budi dan Ibu Wati' },
    },
    acara: {
      tanggal: s.tanggal, waktu: '2027-06-12T08:00:00+07:00',
      akad: { label: 'Akad', jam: '08.00 WIB' }, resepsi: { label: 'Resepsi', jam: '11.00 WIB' },
      lokasi: 'Gedung Serbaguna Melati, Bandung',
    },
    kalender: [],
    cerita: [
      { waktu: '2019', teks: 'Pertemuan pertama di acara kampus, berawal dari pinjam-pinjam pulpen.' },
      { waktu: '2024', teks: 'Lamaran di depan keluarga besar, dengan doa dan restu mereka.' },
    ],
    galeri: [{ src: '', alt: 'Foto 1' }, { src: '', alt: 'Foto 2' }, { src: '', alt: 'Foto 3' }],
    amplop: { bank: 'Bank Contoh', rekening: '1234567890', pemilik: `${s.kiri} Lestari` },
    kontak: { nomorWA: '6281234567890' },
    catatan: 'Pratinjau templat. Semua data fiktif.',
    tampilan: { tema: templat.tema, gaya: templat.gaya || 'kawung', bagian: [] },
  };
}

function dataDemo() {
  const tpl = katalog.templat[0] || cadangan.templat[0];
  const data = dataHero(tpl);
  return { ...data, tampilan: { tema: demoTema || tpl.tema, gaya: demoGaya || 'kawung', bagian: [] } };
}

/* ---------- Hero: suasana templat ---------- */
function templatHero() {
  return katalog.templat.find((t) => t.kode === terpilihHero) || katalog.templat[0] || null;
}

function kirimHero() {
  const tpl = templatHero();
  if (!tpl || !siapHero || !iframeHero || !iframeHero.contentWindow) return;
  iframeHero.contentWindow.postMessage({
    jenis: 'undara:pratinjau',
    data: dataHero(tpl),
    tema: katalog.tema[tpl.tema] || null,
  }, location.origin);
}

function perbaruiLencana() {
  const tpl = templatHero();
  const temaEl = document.getElementById('lencana-tema');
  const gayaEl = document.getElementById('lencana-gaya');
  if (temaEl) temaEl.textContent = tpl ? tpl.nama : '—';
  if (gayaEl) gayaEl.textContent = 'gaya ' + ((tpl && tpl.gaya) || 'kawung');
}

function pilihHero(kode) {
  if (kode === terpilihHero) return;
  terpilihHero = kode;
  try { localStorage.setItem(KUNCI_PILIHAN, kode); } catch { /* penyimpanan lokal tidak tersedia */ }
  const wadah = document.getElementById('pilih-suasana');
  if (wadah) wadah.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x.dataset.kode === kode ? 'true' : 'false'));
  perbaruiLencana();
  kirimHero();
}

function gambarPilihSuasana() {
  const wadah = document.getElementById('pilih-suasana');
  if (!wadah) return;
  wadah.replaceChildren(...katalog.templat.map((t) => {
    const w = (katalog.tema[t.tema] && katalog.tema[t.tema].warna) || {};
    const b = h('button', {
      type: 'button', 'aria-pressed': t.kode === terpilihHero ? 'true' : 'false', dataset: { kode: t.kode },
    },
      h('i', { 'aria-hidden': 'true', style: `--warna:${warnaAman(w.emas, '#c9a45c')};--sorot:${warnaAman(w.sorot, '#f0d99a')};--gelap:${warnaAman(w.gelap, '#8a6a2c')}` }),
      t.nama
    );
    b.addEventListener('click', () => pilihHero(t.kode));
    return b;
  }));
}

/* Membuka pratinjau hero di tab baru (iframe di hero hanya pajangan dan tidak menangkap klik). */
function bukaPratinjauHero() {
  window.open('/u.html?pratinjau=1', '_blank', 'noopener');
}

function pasangHero() {
  iframeHero = document.getElementById('pratinjau-hero');
  if (iframeHero) {
    const mintaSiap = () => {
      try { iframeHero.contentWindow?.postMessage({ jenis: 'undara:ping' }, location.origin); } catch { /* iframe belum siap */ }
    };
    iframeHero.addEventListener('load', mintaSiap);
    mintaSiap();
    setTimeout(mintaSiap, 600);
  }
  const bingkai = document.getElementById('bingkai-hero');
  if (bingkai) {
    bingkai.addEventListener('click', bukaPratinjauHero);
    bingkai.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); bukaPratinjauHero(); }
    });
  }
}

/* ---------- Panggung demo tema & gaya ---------- */
function daftarTema() {
  return Object.entries(katalog.tema || {})
    .map(([kode, t]) => ({ kode, nama: (t && t.nama) || kode, warna: (t && t.warna) || {} }))
    .sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
}

function kirimDemo() {
  const tpl = katalog.templat[0];
  if (!tpl || !siapDemo || !iframeDemo || !iframeDemo.contentWindow) return;
  iframeDemo.contentWindow.postMessage({
    jenis: 'undara:pratinjau',
    data: dataDemo(),
    tema: katalog.tema[demoTema] || katalog.tema[tpl.tema] || null,
  }, location.origin);
}

function perbaruiTombolDemo() {
  const wadahTema = document.getElementById('pilih-tema-demo');
  if (wadahTema) wadahTema.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.tema === demoTema ? 'true' : 'false'));
  const wadahGaya = document.getElementById('pilih-gaya-demo');
  if (wadahGaya) wadahGaya.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.gaya === demoGaya ? 'true' : 'false'));
}

function perbaruiDemo() {
  const panggung = document.getElementById('panggung-tema');
  const w = (katalog.tema[demoTema] && katalog.tema[demoTema].warna) || {};
  if (panggung) {
    panggung.style.setProperty('--p-latar', warnaAman(w.latar, '#22090f'));
    panggung.style.setProperty('--p-emas', warnaAman(w.emas, '#c9a45c'));
    panggung.style.setProperty('--p-kartu', warnaAman(w.kartu, '#2e0f17'));
  }
  perbaruiTombolDemo();
  kirimDemo();
}

function setDemoTema(kode, { bekukan = false } = {}) {
  if (bekukan) demoBeku = true;
  if (kode === demoTema) { perbaruiTombolDemo(); return; }
  demoTema = kode;
  perbaruiDemo();
}

function setDemoGaya(gaya, { bekukan = false } = {}) {
  if (bekukan) demoBeku = true;
  if (gaya === demoGaya) { perbaruiTombolDemo(); return; }
  demoGaya = gaya;
  perbaruiDemo();
}

function putarTemaDemo() {
  if (!gerakDiizinkan() || document.hidden || demoBeku || demoHover || !demoTerlihat) return;
  const daftar = daftarTema();
  if (daftar.length < 2) return;
  const i = daftar.findIndex((t) => t.kode === demoTema);
  setDemoTema(daftar[(i + 1) % daftar.length].kode);
}

function pasangDemoTema() {
  iframeDemo = document.getElementById('pratinjau-tema');
  const panggung = document.getElementById('panggung-tema');
  if (!iframeDemo || !panggung) return;

  const muatIframe = () => {
    if (iframeDemoDimuat) return;
    iframeDemoDimuat = true;
    const mintaSiap = () => {
      try { iframeDemo.contentWindow?.postMessage({ jenis: 'undara:ping' }, location.origin); } catch { /* belum siap */ }
    };
    iframeDemo.addEventListener('load', mintaSiap);
    iframeDemo.src = '/u.html?pratinjau=1';
    setTimeout(mintaSiap, 700);
  };

  if (typeof IntersectionObserver === 'undefined') {
    demoTerlihat = true;
    muatIframe();
  } else {
    const io = new IntersectionObserver((entri) => {
      for (const e of entri) {
        if (e.isIntersecting) muatIframe();
        if (e.target === panggung) demoTerlihat = e.intersectionRatio >= 0.2;
      }
    }, { rootMargin: '480px 0px', threshold: [0, 0.2] });
    io.observe(panggung);
  }

  // Putaran tema berhenti sementara saat kursor/fokus di panggung, dan berhenti permanen setelah pengguna memilih.
  panggung.addEventListener('pointerenter', () => { demoHover = true; });
  panggung.addEventListener('pointerleave', () => { demoHover = false; });
  panggung.addEventListener('focusin', () => { demoHover = true; });
  panggung.addEventListener('focusout', () => { demoHover = false; });
  panggung.addEventListener('click', (e) => { if (e.target.closest('button')) demoBeku = true; });
}

function siapkanDemo() {
  const panggung = document.getElementById('panggung-tema');
  if (!panggung) return;
  const daftar = daftarTema();
  const tplAwal = katalog.templat[0] || null;
  if (!daftar.some((t) => t.kode === demoTema)) {
    demoTema = tplAwal && daftar.some((t) => t.kode === tplAwal.tema) ? tplAwal.tema : (daftar[0] ? daftar[0].kode : '');
  }
  if (!GAYA_DEMO.some((g) => g.id === demoGaya)) demoGaya = (tplAwal && tplAwal.gaya) || 'kawung';

  const wadahTema = document.getElementById('pilih-tema-demo');
  if (wadahTema) {
    wadahTema.replaceChildren(...daftar.map((t) => {
      const w = t.warna || {};
      const b = h('button', {
        type: 'button', 'aria-pressed': t.kode === demoTema ? 'true' : 'false', dataset: { tema: t.kode },
      },
        h('i', { 'aria-hidden': 'true', style: `--warna:${warnaAman(w.emas, '#c9a45c')};--sorot:${warnaAman(w.sorot, '#f0d99a')};--gelap:${warnaAman(w.gelap, '#8a6a2c')}` }),
        t.nama
      );
      b.addEventListener('click', () => setDemoTema(t.kode, { bekukan: true }));
      return b;
    }));
    const grup = wadahTema.closest('.pilih-grup');
    if (grup) grup.hidden = daftar.length === 0;
  }

  const wadahGaya = document.getElementById('pilih-gaya-demo');
  if (wadahGaya) {
    wadahGaya.replaceChildren(...GAYA_DEMO.map((g) => {
      const b = h('button', {
        type: 'button', 'aria-pressed': g.id === demoGaya ? 'true' : 'false', dataset: { gaya: g.id },
      },
        h('span', { class: 'gaya-ikon', dataset: { gaya: g.id }, 'aria-hidden': 'true' }, h('i', null)),
        g.nama
      );
      b.addEventListener('click', () => setDemoGaya(g.id, { bekukan: true }));
      return b;
    }));
  }

  perbaruiDemo();
  if (gerakDiizinkan() && !pewaktuDemo) {
    pewaktuDemo = setInterval(putarTemaDemo, JEDA_DEMO);
    window.addEventListener('pagehide', () => clearInterval(pewaktuDemo), { once: true });
  }
}

/* ---------- Daftar templat & paket ---------- */
function gambarTemplat(wadah) {
  wadah.replaceChildren();
  if (!katalog.templat.length) {
    wadah.append(keadaanKosong('Belum ada templat aktif', 'Admin sedang menyiapkan katalog. Coba lagi beberapa saat lagi.'));
    return;
  }
  let simpanan = '';
  try { simpanan = localStorage.getItem(KUNCI_PILIHAN) || ''; } catch { simpanan = ''; }
  if (!katalog.templat.some((t) => t.kode === terpilihHero)) {
    terpilihHero = katalog.templat.some((t) => t.kode === simpanan) ? simpanan : katalog.templat[0].kode;
  }
  wadah.append(h('div', { class: 'kisi-katalog' },
    katalog.templat.map((t, i) => kartuTemplat(t, katalog.tema[t.tema], { indeks: i + 1, ringkas: true }))));
  segarkanGerak(wadah);
  gambarPilihSuasana();
  perbaruiLencana();
  kirimHero();
}

function gambarPaket(wadah) {
  wadah.replaceChildren();
  if (!katalog.paket.length) {
    wadah.append(keadaanKosong('Belum ada paket aktif', 'Admin sedang menyiapkan paket harga. Coba lagi beberapa saat lagi.'));
    return;
  }
  const paket = [...katalog.paket].sort((a, b) => a.harga - b.harga);
  const termahal = Math.max(...paket.map((p) => p.harga));
  const kisi = h('div', { class: 'kartu-paket-kisi' }, paket.map((p, i) => {
    const unggul = paket.length > 1 && p.harga === termahal;
    return h('article', {
      class: `kartu-paket${unggul ? ' kartu-paket-unggul' : ''}`,
      'data-tilt': '3', 'data-tepi': '', 'data-sorot': '', 'data-reveal': '', style: `--tunda:${i * 110}ms`,
    },
      h('div', { class: 'kartu-paket-kepala' },
        h('p', { class: 'kartu-paket-etiket' }, unggul ? 'Paling lengkap' : 'Sekali bayar'),
        h('h3', { class: 'nama-paket' }, p.nama),
        h('p', { class: 'kartu-paket-harga' },
          h('b', { dataset: { hitung: String(p.harga), awalan: 'Rp', format: 'ribu' } }, rupiah(p.harga))
        ),
        h('p', { class: 'kartu-paket-masa' }, `Aktif ${p.masa_aktif_hari} hari · galeri hingga ${p.batas_foto} foto`)
      ),
      h('ul', { class: 'kartu-paket-fitur' }, (p.fitur || []).map((f) => h('li', null, f))),
      h('a', { class: `tombol${unggul ? ' tombol-emas' : ''}`, href: '/masuk?mode=daftar', 'data-magnetik': '3' }, 'Pilih ' + p.nama)
    );
  }));
  wadah.append(kisi);
  segarkanGerak(wadah);
}

/* ---------- Pita warna: salin daftar agar berjalan mulus tanpa lompatan ---------- */
function siapkanPita() {
  const rel = document.getElementById('pita-rel');
  if (!rel) return;
  const ul = rel.querySelector('ul');
  if (ul && rel.children.length === 1) rel.append(ul.cloneNode(true));
}

/* ---------- Pesan dari iframe pratinjau ---------- */
window.addEventListener('message', (e) => {
  if (e.origin !== location.origin || !e.data || e.data.jenis !== 'undara:pratinjau-siap') return;
  if (iframeHero && e.source === iframeHero.contentWindow) {
    if (!siapHero) { siapHero = true; kirimHero(); }
    return;
  }
  if (iframeDemo && e.source === iframeDemo.contentWindow) {
    if (!siapDemo) { siapDemo = true; kirimDemo(); }
  }
});

async function mulai() {
  await pasangKerangka({ aktif: '/' });
  siapkanPita();
  pasangHero();
  pasangDemoTema();

  // Baris judul hero naik satu per satu setelah halaman siap.
  const judul = document.getElementById('judul-hero');
  if (judul) requestAnimationFrame(() => requestAnimationFrame(() => judul.classList.add('tampak')));

  const wadahTemplat = document.getElementById('daftar-templat');
  const wadahPaket = document.getElementById('daftar-paket');
  wadahTemplat.append(keadaanMemuat('Memuat templat…'));
  wadahPaket.append(keadaanMemuat('Memuat paket…'));

  let gagal = false;
  try {
    katalog = await api('/app/api/publik/katalog');
  } catch {
    katalog = cadangan;
    gagal = true;
  }

  gambarTemplat(wadahTemplat);
  gambarPaket(wadahPaket);
  siapkanDemo();

  if (gagal) {
    const peringatan = h('div', { class: 'wadah' },
      h('p', { class: 'kecil redup', role: 'status', style: 'margin: 16px 0 0' },
        'Menampilkan informasi bawaan karena katalog terbaru belum bisa dimuat. Harga dan ketersediaan dikonfirmasi lagi saat kamu masuk.'));
    const pita = document.querySelector('.pita');
    if (pita) pita.before(peringatan);
  }
}

mulai();
