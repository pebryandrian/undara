/* ===== EDITOR UNDANGAN: formulir bertahap + pratinjau hidup di bingkai ponsel ===== */
import { api, unggahFoto, penggunaSaatIni, wajibMasuk, GalatApi } from './api.js';
import { h, bidang, aturGalatBidang, tombolSibuk, keadaanMemuat, keadaanGalat, keadaanKosong, lencana, beritahu, tanggalPendek } from './ui.js';
import { pasangKepala } from './tata.js';
import { mulaiGerak } from './gerak.js';

const PARAM = new URLSearchParams(location.search);

let pengguna = null;
let katalog = null;
let undangan = null;      // objek undangan dari server (id, slug, status, data, ...)
let templat = null;       // templat terpilih dari katalog
let tampilan = { tema: '', gaya: '', bagian: [] }; // pilihan tampilan pelanggan ('' = ikut templat)
let iframe = null;
let siapPratinjau = false;
let kotor = false;
let pewaktuSimpan = null;
let pewaktuPratinjau = null;
let sedangSimpan = false;
let form = null;
let statusSimpanEl = null;
let judulEditor = null;
let lencanaStatus = null;
let aksiBawah = null;
let panelPratinjau = null;

const PESAN_GALAT_UMUM = 'Data belum tersimpan. Periksa koneksi lalu coba Simpan lagi.';

/* Pilihan yang bisa diatur pelanggan sendiri di bagian Tampilan (CMS undangan). */
const GAYA_SAH = [
  { id: 'kawung', nama: 'Kawung', ket: 'Lengkung klasik, pintu & segel bulat.' },
  { id: 'polos', nama: 'Polos', ket: 'Minimalis, garis tunggal, sudut tegas.' },
  { id: 'bingkai', nama: 'Bingkai', ket: 'Bingkai ganda, sudut siku, garis lurus.' },
];
const BAGIAN_SAH = [
  { id: 'mempelai', nama: 'Mempelai', ket: 'Nama kedua mempelai dan orang tua.' },
  { id: 'cerita', nama: 'Kisah kami', ket: 'Linimasa cerita; hilang otomatis bila kosong.' },
  { id: 'hitung', nama: 'Hitung mundur', ket: 'Penghitung menuju hari bahagia.' },
  { id: 'acara', nama: 'Acara', ket: 'Tanggal, akad, resepsi, lokasi, dan peta.' },
  { id: 'galeri', nama: 'Galeri foto', ket: 'Foto dari bagian Galeri foto.' },
  { id: 'rsvp', nama: 'RSVP & ucapan', ket: 'Formulir kehadiran dan daftar doa tamu.' },
  { id: 'amplop', nama: 'Amplop digital', ket: 'Rekening dan tombol salin.' },
];

function tampilanAwal(data) {
  const t = (data && data.tampilan) || {};
  const masuk = Array.isArray(t.bagian) ? t.bagian : [];
  const bagian = [];
  for (const b of masuk) {
    const id = b && typeof b === 'object' ? String(b.id || '') : '';
    if (!BAGIAN_SAH.some((x) => x.id === id) || bagian.some((x) => x.id === id)) continue;
    bagian.push({ id, tampil: b.tampil !== false });
  }
  for (const b of BAGIAN_SAH) if (!bagian.some((x) => x.id === b.id)) bagian.push({ id: b.id, tampil: true });
  return {
    tema: typeof t.tema === 'string' ? t.tema : '',
    gaya: GAYA_SAH.some((g) => g.id === t.gaya) ? t.gaya : '',
    bagian,
  };
}

/* ---------- Utilitas data ---------- */
function dataKosong() {
  return {
    judul: '', deskripsi: '',
    mempelai: { wanita: { nama: '', panggilan: '', ortu: '' }, pria: { nama: '', panggilan: '', ortu: '' } },
    acara: { tanggal: '', waktu: '', akad: { label: 'Akad', jam: '' }, resepsi: { label: 'Resepsi', jam: '' }, lokasi: '' },
    kalender: [], cerita: [],
    galeri: [{ src: '', alt: 'Foto 1' }, { src: '', alt: 'Foto 2' }, { src: '', alt: 'Foto 3' }, { src: '', alt: 'Foto 4' }],
    amplop: { bank: '', rekening: '', pemilik: '' }, kontak: { nomorWA: '' }, catatan: '',
    tampilan: { tema: '', gaya: '', bagian: [] },
  };
}

const ambil = (obj, jalur) => jalur.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
function atur(obj, jalur, nilai) {
  const bagian = jalur.split('.');
  let o = obj;
  for (let i = 0; i < bagian.length - 1; i++) {
    if (o[bagian[i]] == null || typeof o[bagian[i]] !== 'object') o[bagian[i]] = {};
    o = o[bagian[i]];
  }
  o[bagian[bagian.length - 1]] = nilai;
}

function fotoTerisi(data) {
  return (data.galeri || []).filter((g) => g && String(g.src || '').trim()).length;
}

function batasFoto() {
  const p = undangan && undangan.pesanan_terakhir;
  if (!p) return 4;
  const pk = (katalog.paket || []).find((x) => x.kode === p.paket_kode);
  if (pk) return pk.batas_foto;
  return p.paket_kode === 'reguler' ? 2 : 4;
}

/* ---------- Input ---------- */
function input({ nama, label, nilai = '', petunjuk = '', tipe = 'text', wajib = false, maks = 200, placeholder = '', autocomplete = 'off' }) {
  const kendali = h('input', { id: `f-${nama.replace(/\./g, '-')}`, name: nama, type: tipe, value: nilai, maxlength: maks, placeholder, autocomplete, 'aria-describedby': petunjuk ? `f-${nama.replace(/\./g, '-')}-petunjuk` : null });
  return bidang({ id: kendali.id, label, petunjuk, kendali });
}
function area({ nama, label, nilai = '', petunjuk = '', baris = 3, maks = 500, placeholder = '' }) {
  const kendali = h('textarea', { id: `f-${nama.replace(/\./g, '-')}`, name: nama, rows: baris, maxlength: maks, placeholder });
  kendali.value = nilai || '';
  return bidang({ id: kendali.id, label, petunjuk, kendali });
}

function bagianForm({ id, judul, ringkas, terbuka = false }, ...isi) {
  const d = h('details', { class: 'bagian-form', id, open: terbuka },
    h('summary', null, judul, ringkas ? h('small', null, ringkas) : null),
    h('div', { class: 'bagian-form-isi' }, ...isi)
  );
  return d;
}

/* ---------- Baris berulang ---------- */
function barisKisah(item = { waktu: '', teks: '' }, indeks = 0) {
  const baris = h('div', { class: 'baris-ulang', dataset: { ulang: 'cerita' } },
    h('div', { class: 'baris-ulang-kepala' }, h('span', null, `Kisah ${indeks + 1}`),
      h('button', { type: 'button', class: 'tautan-teks', dataset: { aksi: 'hapus' } }, 'Hapus')),
    h('div', { class: 'baris-bidang' },
      input({ nama: `cerita.${indeks}.waktu`, label: 'Waktu / tahun', nilai: item.waktu, maks: 40, placeholder: '2019' }),
      input({ nama: `cerita.${indeks}.teks`, label: 'Cerita singkat', nilai: item.teks, maks: 500, placeholder: 'Pertemuan pertama…' })
    )
  );
  return baris;
}

function barisKalender(item = { nama: '', mulai: '', selesai: '' }, indeks = 0) {
  return h('div', { class: 'baris-ulang', dataset: { ulang: 'kalender' } },
    h('div', { class: 'baris-ulang-kepala' }, h('span', null, `Agenda ${indeks + 1}`),
      h('button', { type: 'button', class: 'tautan-teks', dataset: { aksi: 'hapus' } }, 'Hapus')),
    input({ nama: `kalender.${indeks}.nama`, label: 'Nama agenda', nilai: item.nama, maks: 80, placeholder: 'Akad Nikah' }),
    h('div', { class: 'baris-bidang' },
      input({ nama: `kalender.${indeks}.mulai`, label: 'Mulai (format tanggal & jam)', nilai: item.mulai, maks: 40, placeholder: '2027-06-12T08:00:00+07:00', petunjuk: 'Contoh: 2027-06-12T08:00:00+07:00' }),
      input({ nama: `kalender.${indeks}.selesai`, label: 'Selesai (boleh dikosongkan)', nilai: item.selesai, maks: 40, placeholder: '2027-06-12T10:00:00+07:00' })
    )
  );
}

function barisGaleri(item = { src: '', alt: '' }, indeks = 0) {
  const cuplik = h('img', { class: 'galeri-cuplik', alt: '', src: item.src || null, hidden: !item.src });
  const kendali = h('input', {
    type: 'file', class: 'berkas-tersembunyi', accept: 'image/jpeg,image/png,image/webp',
    dataset: { unggahFoto: '1' }, 'aria-label': `Unggah foto ${indeks + 1} dari perangkat`,
  });
  const status = h('span', { class: 'unggah-status kecil redup', role: 'status', 'aria-live': 'polite' });
  return h('div', { class: 'baris-ulang galeri-bidang', dataset: { ulang: 'galeri' } },
    h('div', { class: 'baris-ulang-kepala' }, h('span', null, `Foto ${indeks + 1}`),
      h('button', { type: 'button', class: 'tautan-teks', dataset: { aksi: 'hapus', hapusFoto: '1' } }, 'Kosongkan')),
    h('div', { class: 'galeri-atas' }, cuplik,
      h('div', { class: 'galeri-unggah' },
        h('label', { class: 'tombol tombol-garis tombol-kecil tombol-unggah' }, 'Unggah foto', kendali),
        status,
        h('small', { class: 'petunjuk-unggah' }, 'JPG, PNG, atau WebP, maks. 5 MB.')
      )
    ),
    input({ nama: `galeri.${indeks}.src`, label: 'Alamat foto', nilai: item.src, maks: 500, placeholder: 'https://contoh.com/foto.jpg', petunjuk: 'Terisi otomatis setelah mengunggah, atau tempel tautan foto berawalan https://.' }),
    input({ nama: `galeri.${indeks}.alt`, label: 'Keterangan foto', nilai: item.alt, maks: 120, placeholder: 'Rina dan Dimas di taman' })
  );
}

const TIPE_FOTO = ['image/jpeg', 'image/png', 'image/webp'];
const BATAS_FOTO_BITA = 5 * 1024 * 1024;

function aturPesanUnggah(el, teks, galat = false) {
  if (!el) return;
  el.textContent = teks || '';
  el.classList.toggle('galat', !!galat);
  el.classList.toggle('sukses', !!teks && !galat);
}

/* Mengunggah foto dari baris galeri lalu mengisi kolom alamatnya (memicu simpan otomatis & pratinjau). */
async function prosesUnggahFoto(kendali) {
  const berkas = kendali.files && kendali.files[0];
  if (!berkas) return;
  const baris = kendali.closest('[data-ulang]');
  if (!baris) return;
  const status = baris.querySelector('.unggah-status');
  const cuplik = baris.querySelector('.galeri-cuplik');
  const tombol = baris.querySelector('.tombol-unggah');
  const src = baris.querySelector('input[name$=".src"]');
  if (!TIPE_FOTO.includes(berkas.type)) {
    aturPesanUnggah(status, 'Format harus JPG, PNG, atau WebP.', true);
    kendali.value = '';
    return;
  }
  if (berkas.size > BATAS_FOTO_BITA) {
    aturPesanUnggah(status, 'Ukuran foto maksimal 5 MB.', true);
    kendali.value = '';
    return;
  }
  tombol.classList.add('sibuk');
  tombol.setAttribute('aria-busy', 'true');
  aturPesanUnggah(status, 'Mengunggah foto…');
  try {
    const hasil = await unggahFoto(berkas);
    if (src) {
      src.value = hasil.url;
      src.dispatchEvent(new Event('input', { bubbles: true }));
    }
    if (cuplik) { cuplik.src = hasil.url; cuplik.hidden = false; }
    aturPesanUnggah(status, 'Foto terunggah dan akan tersimpan otomatis.');
  } catch (err) {
    aturPesanUnggah(status, (err && err.message) || 'Foto gagal diunggah. Coba lagi.', true);
  } finally {
    kendali.value = '';
    tombol.classList.remove('sibuk');
    tombol.removeAttribute('aria-busy');
  }
}

function wadahUlang(jenis) {
  return form.querySelector(`#wadah-${jenis}`);
}
function nomorUlangDiForm() {
  // Penomoran ulang nama bidang agar sesuai urutan tampil
  return;
}

function tambahBaris(jenis) {
  const wadah = wadahUlang(jenis);
  if (!wadah) return;
  const jumlah = wadah.querySelectorAll('[data-ulang]').length;
  let baru;
  if (jenis === 'cerita') baru = barisKisah({}, jumlah);
  else if (jenis === 'kalender') baru = barisKalender({}, jumlah);
  else if (jenis === 'galeri') baru = barisGaleri({}, jumlah);
  wadah.append(baru);
  const fokus = baru.querySelector('input');
  if (fokus) fokus.focus();
  tandaiKotor();
}

function hapusBaris(tombol) {
  const baris = tombol.closest('[data-ulang]');
  if (!baris) return;
  baris.remove();
  tandaiKotor();
}

/* ---------- Bagian Tampilan (CMS): tema, gaya sampul, urutan bagian ---------- */
function warnaAmanTema(nilai, cadangan) {
  const s = String(nilai || '').trim();
  return /^#[0-9a-f]{3,8}$/i.test(s) ? s : cadangan;
}
function fontAmanTema(nilai, cadangan) {
  const s = String(nilai || '').trim();
  return s && !/[;{}<>]|url\(/i.test(s) ? s : cadangan;
}

function muatHurufTema() {
  if (window.__undaraHurufTema) return;
  window.__undaraHurufTema = true;
  for (const tema of Object.values(katalog.tema || {})) {
    const google = tema && tema.huruf && tema.huruf.google;
    if (typeof google !== 'string' || !/^[A-Za-z0-9:;@&+=_.%,-]+$/.test(google)) continue;
    const href = 'https://fonts.googleapis.com/css2?family=' + google + '&display=swap';
    if (document.head.querySelector(`link[data-huruf-pilihan="${CSS.escape(href)}"]`)) continue;
    const l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = href;
    l.dataset.hurufPilihan = href;
    document.head.append(l);
  }
}

function kisiTema() {
  const wadah = h('div', { class: 'kisi-tema', role: 'group', 'aria-label': 'Tema warna dan huruf' });
  const daftar = Object.entries(katalog.tema || {})
    .sort((a, b) => String((a[1] && a[1].nama) || a[0]).localeCompare(String((b[1] && b[1].nama) || b[0]), 'id'));
  const aktif = () => tampilan.tema || (templat && templat.tema) || '';
  for (const [kode, tema] of daftar) {
    const w = (tema && tema.warna) || {};
    const hu = (tema && tema.huruf) || {};
    const gaya = [
      `--t-latar:${warnaAmanTema(w.latar, '#22090f')}`,
      `--t-kartu:${warnaAmanTema(w.kartu, '#2e0f17')}`,
      `--t-kartu-terang:${warnaAmanTema(w.kartuTerang, '#4a1c27')}`,
      `--t-emas:${warnaAmanTema(w.emas, '#c9a45c')}`,
      `--t-gading:${warnaAmanTema(w.gading, '#f3e9d5')}`,
      `--t-judul:${fontAmanTema(hu.judul, 'Georgia, serif')}`,
      `--t-nama:${fontAmanTema(hu.nama, 'cursive')}`,
    ].join(';');
    const tombol = h('button', {
      type: 'button', class: 'pilih-tema', 'aria-pressed': kode === aktif() ? 'true' : 'false',
      dataset: { tema: kode }, style: gaya,
    },
      h('span', { class: 'pilih-tema-contoh', 'aria-hidden': 'true' },
        h('span', { class: 'pilih-tema-aa' }, 'Aa'),
        h('span', { class: 'pilih-tema-script' }, 'R & D')
      ),
      h('span', { class: 'pilih-tema-label' }, (tema && tema.nama) || kode)
    );
    tombol.addEventListener('click', () => {
      tampilan.tema = kode;
      wadah.querySelectorAll('button[data-tema]').forEach((x) => x.setAttribute('aria-pressed', x.dataset.tema === kode ? 'true' : 'false'));
      tandaiKotor();
    });
    wadah.append(tombol);
  }
  return wadah;
}

function kisiGaya() {
  const wadah = h('div', { class: 'kisi-gaya', role: 'group', 'aria-label': 'Gaya sampul' });
  const aktif = () => tampilan.gaya || (templat && templat.gaya) || 'kawung';
  for (const g of GAYA_SAH) {
    const tombol = h('button', {
      type: 'button', class: 'pilih-gaya', 'aria-pressed': g.id === aktif() ? 'true' : 'false', dataset: { gaya: g.id },
    },
      h('span', { class: 'pilih-gaya-contoh', 'aria-hidden': 'true', dataset: { gaya: g.id } }, h('i', null)),
      h('span', { class: 'pilih-gaya-teks' }, h('strong', null, g.nama), h('small', null, g.ket))
    );
    tombol.addEventListener('click', () => {
      tampilan.gaya = g.id;
      wadah.querySelectorAll('button[data-gaya]').forEach((x) => x.setAttribute('aria-pressed', x.dataset.gaya === g.id ? 'true' : 'false'));
      tandaiKotor();
    });
    wadah.append(tombol);
  }
  return wadah;
}

function daftarBagian() {
  const ol = h('ol', { class: 'atur-bagian', id: 'atur-bagian' });

  function gambar(fokus) {
    ol.replaceChildren(...tampilan.bagian.map((b, i) => {
      const info = BAGIAN_SAH.find((x) => x.id === b.id) || { nama: b.id, ket: '' };
      const tersembunyi = b.tampil === false;
      return h('li', { class: `atur-bagian-baris${tersembunyi ? ' tersembunyi' : ''}`, dataset: { bagian: b.id } },
        h('span', { class: 'atur-bagian-no', 'aria-hidden': 'true' }, String(i + 1)),
        h('div', { class: 'atur-bagian-info' },
          h('label', { for: `tampil-${b.id}` }, info.nama),
          h('small', null, tersembunyi ? 'Disembunyikan dari undangan tamu.' : info.ket)
        ),
        h('div', { class: 'atur-bagian-aksi' },
          h('button', {
            type: 'button', class: 'tombol-panah', dataset: { aksi: 'naik', bagian: b.id },
            'aria-label': `Naikkan ${info.nama}`, title: 'Naikkan', disabled: i === 0,
          }, '\u2191'),
          h('button', {
            type: 'button', class: 'tombol-panah', dataset: { aksi: 'turun', bagian: b.id },
            'aria-label': `Turunkan ${info.nama}`, title: 'Turunkan', disabled: i === tampilan.bagian.length - 1,
          }, '\u2193'),
          h('label', { class: 'atur-bagian-centang', for: `tampil-${b.id}` },
            h('input', { type: 'checkbox', id: `tampil-${b.id}`, dataset: { aksi: 'tampil', bagian: b.id }, checked: !tersembunyi }),
            h('span', null, 'Tampil')
          )
        )
      );
    }));
    if (fokus) {
      const id = CSS.escape(fokus.bagian);
      const el = ol.querySelector(`[data-aksi="${fokus.aksi}"][data-bagian="${id}"]:not(:disabled)`)
        || ol.querySelector(`[data-aksi="${fokus.aksi === 'naik' ? 'turun' : 'naik'}"][data-bagian="${id}"]:not(:disabled)`)
        || ol.querySelector(`input[data-bagian="${id}"]`);
      if (el) el.focus();
    }
  }

  ol.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-aksi]');
    if (!btn || btn.disabled) return;
    const i = tampilan.bagian.findIndex((x) => x.id === btn.dataset.bagian);
    const j = btn.dataset.aksi === 'naik' ? i - 1 : i + 1;
    if (i < 0 || j < 0 || j >= tampilan.bagian.length) return;
    [tampilan.bagian[i], tampilan.bagian[j]] = [tampilan.bagian[j], tampilan.bagian[i]];
    gambar({ aksi: btn.dataset.aksi, bagian: btn.dataset.bagian });
    tandaiKotor();
  });
  ol.addEventListener('change', (e) => {
    const cek = e.target.closest('input[data-aksi="tampil"]');
    if (!cek) return;
    const item = tampilan.bagian.find((x) => x.id === cek.dataset.bagian);
    if (!item) return;
    item.tampil = cek.checked;
    gambar({ aksi: 'tampil', bagian: item.id });
    tandaiKotor();
  });

  gambar();
  return ol;
}

/* ---------- Merakit formulir ---------- */
function rakitForm() {
  const d = undangan.data;
  const fotoMaks = batasFoto();
  form = h('form', { class: 'editor-form', id: 'form-editor', novalidate: true, autocomplete: 'off' });

  const statusBanner = h('div', { id: 'editor-pesan', hidden: true });

  const detailTampilan = bagianForm({ id: 'bagian-tampilan', judul: 'Tampilan', ringkas: 'Tema, gaya sampul, urutan bagian', terbuka: false },
    h('p', { class: 'petunjuk-bagian' }, 'Atur suasana undanganmu sendiri. Perubahan langsung tampil di pratinjau dan bisa diubah kapan saja, termasuk setelah undangan aktif.'),
    h('h3', { class: 'sub-judul' }, 'Tema warna & huruf'),
    kisiTema(),
    h('h3', { class: 'sub-judul' }, 'Gaya sampul'),
    kisiGaya(),
    h('h3', { class: 'sub-judul' }, 'Urutan & bagian undangan'),
    h('p', { class: 'petunjuk-bagian', style: 'margin-bottom: 10px' }, 'Naikkan atau turunkan bagian dengan tombol panah, lalu hapus centang untuk menyembunyikannya. Lengkung pembuka dan penutup selalu tampil.'),
    daftarBagian()
  );
  // Huruf tiap tema baru dimuat saat bagian Tampilan dibuka agar halaman editor tetap ringan.
  detailTampilan.addEventListener('toggle', () => { if (detailTampilan.open) muatHurufTema(); });

  form.append(
    statusBanner,

    detailTampilan,

    bagianForm({ id: 'bagian-mempelai', judul: 'Mempelai', ringkas: 'Nama, panggilan, orang tua', terbuka: true },
      h('p', { class: 'petunjuk-bagian' }, 'Nama panggilan yang akan tampil besar di sampul dan undangan.'),
      h('div', { class: 'baris-bidang' },
        input({ nama: 'mempelai.wanita.nama', label: 'Nama lengkap mempelai wanita', nilai: d.mempelai.wanita.nama, maks: 80, placeholder: 'Rina Lestari' }),
        input({ nama: 'mempelai.pria.nama', label: 'Nama lengkap mempelai pria', nilai: d.mempelai.pria.nama, maks: 80, placeholder: 'Dimas Pratama' })
      ),
      h('div', { class: 'baris-bidang' },
        input({ nama: 'mempelai.wanita.panggilan', label: 'Nama panggilan wanita', nilai: d.mempelai.wanita.panggilan, maks: 30, placeholder: 'Rina' }),
        input({ nama: 'mempelai.pria.panggilan', label: 'Nama panggilan pria', nilai: d.mempelai.pria.panggilan, maks: 30, placeholder: 'Dimas' })
      ),
      h('div', { class: 'baris-bidang' },
        input({ nama: 'mempelai.wanita.ortu', label: 'Orang tua mempelai wanita', nilai: d.mempelai.wanita.ortu, maks: 160, placeholder: 'Putri Bapak Ahmad dan Ibu Sari' }),
        input({ nama: 'mempelai.pria.ortu', label: 'Orang tua mempelai pria', nilai: d.mempelai.pria.ortu, maks: 160, placeholder: 'Putra Bapak Budi dan Ibu Wati' })
      )
    ),

    bagianForm({ id: 'bagian-acara', judul: 'Acara', ringkas: 'Tanggal, akad, resepsi, lokasi' },
      h('p', { class: 'petunjuk-bagian' }, 'Tanggal dan jam dipakai untuk hitung mundur serta tombol simpan ke kalender.'),
      h('div', { class: 'baris-bidang' },
        input({ nama: 'acara.tanggal', label: 'Tanggal yang ditampilkan', nilai: d.acara.tanggal, maks: 80, placeholder: 'Sabtu, 12 Juni 2027' }),
        input({ nama: 'acara.waktu', label: 'Tanggal & jam mulai (ISO + zona)', nilai: d.acara.waktu, maks: 40, placeholder: '2027-06-12T08:00:00+07:00', petunjuk: 'Contoh: 2027-06-12T08:00:00+07:00' })
      ),
      h('div', { class: 'baris-bidang-3' },
        input({ nama: 'acara.akad.label', label: 'Label akad', nilai: d.acara.akad.label, maks: 40, placeholder: 'Akad' }),
        input({ nama: 'acara.akad.jam', label: 'Jam akad', nilai: d.acara.akad.jam, maks: 40, placeholder: '08.00 WIB' }),
        h('div', null)
      ),
      h('div', { class: 'baris-bidang-3' },
        input({ nama: 'acara.resepsi.label', label: 'Label resepsi', nilai: d.acara.resepsi.label, maks: 40, placeholder: 'Resepsi' }),
        input({ nama: 'acara.resepsi.jam', label: 'Jam resepsi', nilai: d.acara.resepsi.jam, maks: 40, placeholder: '11.00 WIB' }),
        h('div', null)
      ),
      input({ nama: 'acara.lokasi', label: 'Lokasi acara', nilai: d.acara.lokasi, maks: 200, placeholder: 'Gedung Serbaguna Melati, Bandung' })
    ),

    bagianForm({ id: 'bagian-kisah', judul: 'Kisah kami', ringkas: 'Opsional · linimasa cerita', terbuka: false },
      h('p', { class: 'petunjuk-bagian' }, 'Tulis momen penting kalian. Kosongkan bila tidak ingin menampilkan bagian ini.'),
      h('div', { id: 'wadah-cerita' }, ...(d.cerita.length ? d.cerita : []).map((c, i) => barisKisah(c, i))),
      h('button', { type: 'button', class: 'tombol tombol-garis tombol-kecil aksi-tambah', 'data-tambah': 'cerita' }, '+ Tambah kisah')
    ),

    bagianForm({ id: 'bagian-kalender', judul: 'Agenda kalender', ringkas: 'Opsional · tombol simpan ke kalender', terbuka: false },
      h('p', { class: 'petunjuk-bagian' }, 'Agenda yang muncul di tombol Simpan ke Kalender. Gunakan format 2027-06-12T08:00:00+07:00.'),
      h('div', { id: 'wadah-kalender' }, ...d.kalender.map((k, i) => barisKalender(k, i))),
      h('button', { type: 'button', class: 'tombol tombol-garis tombol-kecil aksi-tambah', 'data-tambah': 'kalender' }, '+ Tambah agenda')
    ),

    bagianForm({ id: 'bagian-galeri', judul: 'Galeri foto', ringkas: `Maks ${fotoMaks} foto di paketmu`, terbuka: false },
      h('p', { class: 'petunjuk-bagian' }, `Unggah foto dari perangkat (JPG, PNG, atau WebP, maks. 5 MB) atau tempel tautan https://. Maksimal ${fotoMaks} foto berisi sesuai paket yang dipakai; foto kosong tampil sebagai kotak contoh.`),
      h('div', { id: 'wadah-galeri' }, ...d.galeri.map((g, i) => barisGaleri(g, i))),
      h('button', { type: 'button', class: 'tombol tombol-garis tombol-kecil aksi-tambah', 'data-tambah': 'galeri' }, '+ Tambah foto')
    ),

    bagianForm({ id: 'bagian-amplop', judul: 'Amplop digital', ringkas: 'Opsional · rekening & WhatsApp', terbuka: false },
      h('div', { class: 'baris-bidang-3' },
        input({ nama: 'amplop.bank', label: 'Nama bank / e-wallet', nilai: d.amplop.bank, maks: 60, placeholder: 'Bank Contoh' }),
        input({ nama: 'amplop.rekening', label: 'Nomor rekening', nilai: d.amplop.rekening, maks: 40, placeholder: '1234567890' }),
        input({ nama: 'amplop.pemilik', label: 'Nama pemilik rekening', nilai: d.amplop.pemilik, maks: 80, placeholder: 'Rina Lestari' })
      ),
      input({ nama: 'kontak.nomorWA', label: 'Nomor WhatsApp (opsional)', nilai: d.kontak.nomorWA, maks: 20, placeholder: '6281234567890', petunjuk: '8–15 angka diawali kode negara, contoh 6281234567890. Dipakai untuk tombol tanya via WhatsApp.' })
    ),

    bagianForm({ id: 'bagian-lain', judul: 'Judul, alamat & catatan', ringkas: 'Alamat tautan dan teks penutup', terbuka: false },
      input({ nama: 'judul', label: 'Judul undangan (opsional)', nilai: d.judul, maks: 100, placeholder: 'Undangan Pernikahan Rina & Dimas', petunjuk: 'Tampil di tab peramban. Bila kosong, dibuat otomatis dari nama panggilan.' }),
      input({ nama: 'deskripsi', label: 'Deskripsi untuk mesin pencari (opsional)', nilai: d.deskripsi, maks: 300, placeholder: 'Undangan pernikahan Rina dan Dimas.' }),
      bidang({
        id: 'f-slug', label: 'Alamat undangan', petunjuk: 'Tautan tamu: /u/alamat-ini. Hanya huruf kecil, angka, dan tanda hubung.',
        kendali: h('input', { id: 'f-slug', name: 'slug', value: undangan.slug, maxlength: 60, autocomplete: 'off', disabled: undangan.status === 'aktif' || undangan.status === 'nonaktif', 'aria-describedby': 'f-slug-petunjuk' }),
      }),
      input({ nama: 'catatan', label: 'Catatan penutup (opsional)', nilai: d.catatan, maks: 300, placeholder: 'Terima kasih telah menjadi bagian dari hari bahagia kami.' })
    )
  );

  // Aksi tambah & hapus baris
  form.addEventListener('click', (e) => {
    const tambah = e.target.closest('[data-tambah]');
    if (tambah) { tambahBaris(tambah.dataset.tambah); return; }
    const hapus = e.target.closest('[data-aksi="hapus"]');
    if (hapus) {
      if (hapus.dataset.hapusFoto === '1') {
        // Kosongkan foto, bukan hapus baris, agar tata letak input stabil
        const baris = hapus.closest('[data-ulang]');
        const src = baris.querySelector('input[name$=".src"]');
        if (src) { src.value = ''; src.dispatchEvent(new Event('input', { bubbles: true })); }
        const cuplik = baris.querySelector('.galeri-cuplik');
        if (cuplik) { cuplik.hidden = true; cuplik.removeAttribute('src'); }
        aturPesanUnggah(baris.querySelector('.unggah-status'), '');
        return;
      }
      hapusBaris(hapus);
    }
  });

  // Setiap ketikan menandai kotor + memperbarui pratinjau
  form.addEventListener('input', (e) => {
    const src = e.target.closest && e.target.closest('input[name$=".src"]');
    if (src) {
      const cuplik = src.closest('[data-ulang]')?.querySelector('.galeri-cuplik');
      if (cuplik) {
        const nilai = src.value.trim();
        cuplik.hidden = !nilai;
        if (nilai) cuplik.src = nilai;
        else cuplik.removeAttribute('src');
      }
    }
    if (e.target.closest('#form-editor')) tandaiKotor();
  });
  form.addEventListener('change', (e) => {
    const kendali = e.target.closest && e.target.closest('input[data-unggah-foto]');
    if (kendali) { prosesUnggahFoto(kendali); return; }
    if (e.target.closest('#form-editor')) tandaiKotor();
  });
  form.addEventListener('submit', (e) => e.preventDefault());

  return form;
}

/* ---------- Mengumpulkan data dari formulir ---------- */
function bacaForm() {
  const d = dataKosong();
  // Bidang bertitik (mempelai, acara, amplop, kontak, judul, dll.)
  for (const el of form.querySelectorAll('input[name], textarea[name]')) {
    if (el.name === 'slug' || el.closest('[data-ulang]')) continue;
    if (el.tagName === 'INPUT' && el.type === 'checkbox') continue;
    atur(d, el.name, el.value.trim());
  }
  // Baris berulang: nama bidang memakai indeks tampil (cerita.0.waktu, dst.)
  const kumpul = (jenis, kunci) => {
    const baris = [...form.querySelectorAll(`[data-ulang="${jenis}"]`)];
    return baris.map((b) => {
      const isi = {};
      for (const el of b.querySelectorAll('input[name], textarea[name]')) isi[el.name.split('.').pop()] = el.value.trim();
      return isi;
    }).filter((x) => kunci.some((k) => x[k]));
  };
  d.cerita = kumpul('cerita', ['waktu', 'teks']);
  d.kalender = kumpul('kalender', ['mulai']);
  d.galeri = kumpul('galeri', ['src', 'alt']);
  // Pastikan bentuk objek lengkap
  d.mempelai = { wanita: { nama: '', panggilan: '', ortu: '', ...d.mempelai.wanita }, pria: { nama: '', panggilan: '', ortu: '', ...d.mempelai.pria } };
  d.acara = { tanggal: '', waktu: '', lokasi: '', ...d.acara, akad: { label: 'Akad', jam: '', ...(d.acara.akad || {}) }, resepsi: { label: 'Resepsi', jam: '', ...(d.acara.resepsi || {}) } };
  d.tampilan = {
    tema: tampilan.tema,
    gaya: tampilan.gaya,
    bagian: tampilan.bagian.map((b) => ({ id: b.id, tampil: b.tampil !== false })),
  };
  return d;
}

/* ---------- Pratinjau ---------- */
function kirimPratinjau() {
  if (!iframe || !iframe.contentWindow) return;
  const data = bacaForm();
  const kodeTema = tampilan.tema || (templat && templat.tema) || '';
  const kodeGaya = tampilan.gaya || (templat && templat.gaya) || 'kawung';
  // Pratinjau memakai nilai yang sudah diselesaikan (bukan '' = ikut templat).
  data.tampilan.tema = kodeTema;
  data.tampilan.gaya = kodeGaya;
  const tema = (katalog.tema && (katalog.tema[kodeTema] || katalog.tema[templat.tema])) || null;
  iframe.contentWindow.postMessage({ jenis: 'undara:pratinjau', data, tema }, location.origin);
}

function jadwalkanPratinjau() {
  clearTimeout(pewaktuPratinjau);
  pewaktuPratinjau = setTimeout(kirimPratinjau, 180);
}

function pasangPratinjau() {
  const wadah = h('div', { class: 'bingkai-ponsel' });
  iframe = document.createElement('iframe');
  iframe.title = 'Pratinjau undangan';
  iframe.src = '/u.html?pratinjau=1';
  wadah.append(h('div', { class: 'memuat-pratinjau' }, 'Menyiapkan pratinjau…'), iframe);
  iframe.addEventListener('load', () => {
    const m = wadah.querySelector('.memuat-pratinjau');
    if (m) m.remove();
  });

  // Pesan "siap" dari iframe tiba di window induk; satu listener global memilih iframe yang tepat.
  if (!window.__undaraPratinjau) {
    window.__undaraPratinjau = true;
    window.addEventListener('message', (e) => {
      if (e.origin !== location.origin || !e.data || e.data.jenis !== 'undara:pratinjau-siap') return;
      if (!iframe || e.source !== iframe.contentWindow) return;
      siapPratinjau = true;
      kirimPratinjau();
    });
  }

  const kotak = h('div', { class: 'pratinjau-kotak' },
    h('div', { class: 'pratinjau-kotak-kepala' },
      h('h2', null, 'Pratinjau hidup'),
      h('button', { type: 'button', class: 'tombol tombol-garis tombol-kecil', id: 'tutup-pratinjau' }, 'Tutup')
    ),
    wadah,
    h('p', { class: 'pratinjau-kaki' }, 'Data di pratinjau mengikuti isianmu dan belum tentu sudah tersimpan. Tekan Buka Undangan untuk mencoba sampul.')
  );
  panelPratinjau = h('aside', { class: 'editor-pratinjau', id: 'panel-pratinjau', 'aria-label': 'Pratinjau undangan' }, kotak);
  kotak.querySelector('#tutup-pratinjau').addEventListener('click', () => panelPratinjau.classList.remove('terbuka'));
  return panelPratinjau;
}

/* ---------- Status & simpan ---------- */
function perbaruiJudul() {
  const d = undangan.data;
  const judul = d.judul || `Undangan ${d.mempelai.wanita.panggilan || 'Mempelai'} & ${d.mempelai.pria.panggilan || 'Mempelai'}`;
  if (judulEditor) judulEditor.textContent = judul;
  document.title = `${judul} — Editor Undara`;
}

function perbaruiAksiBawah() {
  if (!aksiBawah) return;
  aksiBawah.replaceChildren();
  const p = undangan.pesanan_terakhir;
  if (undangan.status === 'draf') {
    aksiBawah.append(...[
      h('p', { class: 'kecil', style: 'margin: 0 0 12px; color: var(--teks-redup)' }, 'Sudah yakin dengan isinya? Pilih paket dan bayar untuk mengaktifkan tautan tamu.'),
      h('a', { class: 'tombol', href: `/checkout?undangan=${encodeURIComponent(undangan.id)}` }, 'Lanjut ke pembayaran'),
      p ? h('a', { class: 'tombol tombol-garis', href: `/bayar?pesanan=${encodeURIComponent(p.id)}` }, 'Lanjutkan pembayaran') : null,
    ].filter(Boolean));
  } else if (undangan.status === 'menunggu_bayar' && p) {
    aksiBawah.append(
      h('p', { class: 'kecil', style: 'margin: 0 0 12px; color: var(--teks-redup)' }, 'Pesanan menunggu pembayaran. Selesaikan sebelum batas waktu agar undangan aktif.'),
      h('a', { class: 'tombol', href: `/bayar?pesanan=${encodeURIComponent(p.id)}` }, 'Lanjutkan pembayaran'),
      h('a', { class: 'tombol tombol-garis', href: `/checkout?undangan=${encodeURIComponent(undangan.id)}` }, 'Ubah paket')
    );
  } else if (undangan.status === 'aktif') {
    aksiBawah.append(
      h('p', { class: 'kecil', style: 'margin: 0 0 12px; color: var(--teks-redup)' }, `Undangan aktif sampai ${tanggalPendek(undangan.aktif_sampai)}. Alamat undangan dikunci agar tautan tamu tetap sama; tema, gaya sampul, dan bagian masih bisa diubah lewat bagian Tampilan.`),
      h('a', { class: 'tombol', href: `/dashboard?undangan=${encodeURIComponent(undangan.id)}` }, 'Buka dashboard undangan'),
      h('a', { class: 'tombol tombol-garis', href: `/u/${undangan.slug}`, target: '_blank', rel: 'noopener' }, 'Lihat undangan aktif')
    );
  } else {
    aksiBawah.append(...[
      h('p', { class: 'kecil', style: 'margin: 0 0 12px; color: var(--teks-redup)' }, undangan.status === 'nonaktif' ? 'Undangan ini nonaktif. Hubungi admin bila perlu diaktifkan kembali.' : 'Masa aktif undangan sudah habis. Perpanjang dengan paket baru agar tautan tamu aktif kembali.'),
      undangan.status === 'kedaluwarsa' ? h('a', { class: 'tombol', href: `/checkout?undangan=${encodeURIComponent(undangan.id)}` }, 'Perpanjang undangan') : null,
    ].filter(Boolean));
  }
}

function pesanEditor(teks, jenis = 'galat') {
  const el = form.querySelector('#editor-pesan');
  if (!el) return;
  if (!teks) { el.hidden = true; el.replaceChildren(); return; }
  el.className = `bidang-${jenis}`;
  el.hidden = false;
  el.textContent = teks;
}

function tandaiKotor() {
  kotor = true;
  aturStatusSimpan('Belum disimpan', '');
  perbaruiJudul();
  jadwalkanPratinjau();
  clearTimeout(pewaktuSimpan);
  pewaktuSimpan = setTimeout(() => { simpan({ otomatis: true }); }, 1400);
}

function aturStatusSimpan(teks, kelas = '') {
  if (!statusSimpanEl) return;
  statusSimpanEl.textContent = teks;
  statusSimpanEl.className = 'status-simpan ' + kelas;
}

async function simpan({ otomatis = false } = {}) {
  if (sedangSimpan || !form) return false;
  if (!kotor && otomatis) return true;
  if (undangan.status === 'nonaktif') { aturStatusSimpan('Tidak bisa disimpan', 'galat'); return false; }
  clearTimeout(pewaktuSimpan);
  sedangSimpan = true;
  aturStatusSimpan('Menyimpan…');
  const data = bacaForm();
  const slugBaru = undangan.status === 'aktif' ? undefined : form.querySelector('[name="slug"]').value.trim().toLowerCase();
  try {
    const hasil = await api(`/app/api/undangan/${undangan.id}`, {
      metode: 'PUT',
      body: { data, ...(slugBaru !== undefined && slugBaru !== undangan.slug ? { slug: slugBaru } : {}) },
    });
    undangan = hasil.undangan;
    kotor = false;
    aturStatusSimpan(otomatis ? 'Tersimpan otomatis' : 'Tersimpan', 'sukses');
    pesanEditor('');
    aturGalatBidang(form);
    if (slugBaru !== undefined) {
      const fSlug = form.querySelector('[name="slug"]');
      if (fSlug) fSlug.value = undangan.slug;
    }
    const labelSlug = document.getElementById('info-slug');
    if (labelSlug) labelSlug.textContent = `/u/${undangan.slug}`;
    perbaruiJudul();
    perbaruiAksiBawah();
    return true;
  } catch (err) {
    aturStatusSimpan('Gagal menyimpan', 'galat');
    if (err instanceof GalatApi && err.status === 422) {
      pesanEditor(err.message, 'galat');
      if (err.data && err.data.galat) {
        const peta = {};
        for (const g of err.data.galat) {
          const el = form.querySelector(`[name="${CSS.escape(g.kolom)}"]`);
          if (el) peta[g.kolom] = g.pesan;
          const wadahBaris = g.kolom.match(/^(cerita|kalender|galeri)/);
          if (wadahBaris) {
            const detail = [...form.querySelectorAll('details')].find((x) => x.querySelector(`#wadah-${wadahBaris[1]}`));
            if (detail) detail.open = true;
          }
        }
        aturGalatBidang(form, peta);
      } else if (err.data && err.data.kolom === 'slug') {
        aturGalatBidang(form, { slug: err.message });
        const det = form.querySelector('#bagian-lain');
        if (det) det.open = true;
      }
    } else {
      pesanEditor(err.message || PESAN_GALAT_UMUM, 'galat');
    }
    if (!otomatis) beritahu(err.message || PESAN_GALAT_UMUM, { galat: true });
    return false;
  } finally {
    sedangSimpan = false;
  }
}

/* ---------- Kerangka halaman ---------- */
function rakitKerangka() {
  const akar = document.getElementById('editor-akar');
  judulEditor = h('h1', null, 'Editor undangan');
  lencanaStatus = h('span', { id: 'lencana-status' });
  statusSimpanEl = h('span', { class: 'status-simpan', role: 'status', 'aria-live': 'polite' }, '');

  const tombolSimpan = h('button', { type: 'button', class: 'tombol tombol-garis tombol-kecil', id: 'simpan-editor' }, 'Simpan');
  const tombolPratinjauSeluler = h('button', { type: 'button', class: 'tombol tombol-garis tombol-kecil tombol-pratinjau-seluler', id: 'buka-pratinjau' }, 'Pratinjau');
  const bilah = h('div', { class: 'editor-bilah' },
    h('div', { class: 'editor-judul' }, judulEditor, lencanaStatus),
    h('div', { class: 'editor-aksi' }, statusSimpanEl, tombolPratinjauSeluler, tombolSimpan)
  );

  form = rakitForm();
  const info = h('div', { class: 'panel', style: 'margin-bottom: 16px' },
    h('div', { class: 'panel-isi', style: 'padding: 14px 20px' },
      h('p', { class: 'kecil', style: 'margin:0; color: var(--teks-redup)' },
        'Templat: ', h('strong', null, templat.nama), ' · Alamat: ', h('code', { id: 'info-slug' }, `/u/${undangan.slug}`),
        ' · Isi formulir, lalu tekan ', h('strong', null, 'Simpan'), '. Perubahan juga tersimpan otomatis saat kamu berhenti mengetik.')
    )
  );
  aksiBawah = h('div', { class: 'panel', style: 'margin-top: 16px' }, h('div', { class: 'panel-isi', style: 'padding: 20px' }));

  const kiri = h('div', null, info, form, aksiBawah);
  const kanan = pasangPratinjau();
  akar.replaceChildren(bilah, h('div', { class: 'editor-kisi' }, kiri, kanan));

  tombolSimpan.addEventListener('click', async () => {
    tombolSibuk(tombolSimpan, true, 'Menyimpan…');
    await simpan({ otomatis: false });
    tombolSibuk(tombolSimpan, false);
    if (!kotor) beritahu('Undangan tersimpan.');
  });
  tombolPratinjauSeluler.addEventListener('click', () => {
    panelPratinjau.classList.add('terbuka');
    kirimPratinjau();
  });
  panelPratinjau.addEventListener('click', (e) => {
    if (e.target === panelPratinjau) panelPratinjau.classList.remove('terbuka');
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && panelPratinjau.classList.contains('terbuka')) panelPratinjau.classList.remove('terbuka');
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      simpan({ otomatis: false });
    }
  });
  window.addEventListener('beforeunload', (e) => {
    if (kotor) { e.preventDefault(); e.returnValue = ''; }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && kotor && !sedangSimpan) simpan({ otomatis: true });
  });

  perbaruiJudul();
  lencanaStatus.replaceChildren(lencana(undangan.status));
  const infoSlug = document.getElementById('info-slug');
  if (infoSlug) infoSlug.textContent = `/u/${undangan.slug}`;
  perbaruiAksiBawah();
  aturStatusSimpan(kotor ? 'Belum disimpan' : 'Semua perubahan tersimpan', '');
}

/* ---------- Memuat & memulai ---------- */
async function muatEditor(undanganId) {
  const akar = document.getElementById('editor-akar');
  akar.replaceChildren(keadaanMemuat('Menyiapkan editor…'));
  try {
    if (!katalog) katalog = await api('/app/api/publik/katalog');
    const [detail] = await Promise.all([
      undanganId ? api(`/app/api/undangan/${encodeURIComponent(undanganId)}`) : Promise.resolve(null),
    ]);
    if (detail) {
      undangan = detail.undangan;
      // Bila templat sudah tidak aktif di katalog publik, ambil dari daftar yang dikembalikan atau tampilkan apa adanya
      templat = (katalog.templat || []).find((t) => t.kode === undangan.templat_kode) || { kode: undangan.templat_kode, nama: undangan.templat_nama, tema: undangan.tema };
    } else {
      // Buat undangan baru: templat dari ?templat= atau ?templat_lanjut=
      const kodeTemplate = PARAM.get('templat') || '';
      const tplDipilih = (katalog.templat || []).find((t) => t.kode === kodeTemplate);
      if (!tplDipilih) {
        akar.replaceChildren(pilihTemplatDulu());
        return;
      }
      const hasil = await api('/app/api/undangan', { metode: 'POST', body: { templat_kode: tplDipilih.kode } });
      undangan = hasil.undangan;
      templat = tplDipilih;
      location.replace(`/editor?undangan=${encodeURIComponent(undangan.id)}`);
      return;
    }
    if (undangan.status === 'nonaktif') {
      akar.replaceChildren(keadaanKosong('Undangan nonaktif', 'Undangan ini tidak bisa diubah karena dananya sudah dikembalikan atau dinonaktifkan admin. Hubungi admin bila ada pertanyaan.',
        h('a', { class: 'tombol tombol-garis', href: '/dashboard' }, 'Kembali ke dashboard')));
      return;
    }
    siapPratinjau = false;
    tampilan = tampilanAwal(undangan.data);
    rakitKerangka();
  } catch (err) {
    akar.replaceChildren(keadaanGalat(err.message || 'Editor belum bisa dimuat.', h('button', { class: 'tombol tombol-garis', type: 'button', on: { click: () => location.reload() } }, 'Muat ulang')));
  }
}

function pilihTemplatDulu() {
  return h('div', { class: 'keadaan' },
    h('h3', null, 'Pilih templat terlebih dahulu'),
    h('p', null, 'Setiap undangan dimulai dari satu templat. Buka galeri, pilih suasana yang paling cocok, lalu tekan Pakai templat ini.'),
    h('a', { class: 'tombol', href: '/galeri' }, 'Buka galeri templat')
  );
}

async function mulai() {
  pengguna = await penggunaSaatIni();
  if (!wajibMasuk(pengguna, 'pelanggan')) return;
  const akar = document.getElementById('editor-akar');
  akar.before(await pasangKepala({ aktif: '' }));
  mulaiGerak();
  await muatEditor(PARAM.get('undangan') || '');
}

mulai();
