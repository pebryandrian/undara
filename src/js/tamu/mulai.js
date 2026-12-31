/* ===== TITIK MULAI UNDANGAN TAMU (dari database) =====
   Dipakai di /u/<slug> dan di iframe pratinjau editor (/u/pratinjau?pratinjau=1).
   Alur: baca slug dari lokasi -> minta data undangan aktif -> pasang tema -> susun bagian -> RSVP. */
import '../../css/dasar.css';
import '../../css/gerak.css';
import '../../css/pembuka.css';
import '../../css/lengkung.css';
import '../../css/mempelai.css';
import '../../css/acara.css';
import '../../css/galeri.css';
import '../../css/rsvp.css';
import '../../css/tamu.css';
import '../../css/tamu-pratinjau.css';
import '../../css/gaya.css';

import { h } from '../inti/elemen.js';
import { terapkanTema, TEMA_BAWAAN } from '../inti/tema.js';
import { mulaiGerak, gerakAktif } from '../inti/gerak.js';
import { namaTamu } from '../inti/tamu.js';

import { buatPembuka } from '../bagian/pembuka.js';
import { buatLengkung, buatMempelai } from '../bagian/mempelai.js';
import { buatCerita } from '../bagian/cerita.js';
import { buatHitungMundur } from '../bagian/hitungMundur.js';
import { buatAcara } from '../bagian/acara.js';
import { buatGaleri } from '../bagian/galeri.js';
import { buatRsvpTersimpan } from '../bagian/rsvpApi.js';
import { buatAmplop } from '../bagian/amplop.js';
import { buatPenutup } from '../bagian/penutup.js';
import { buatKelopak } from '../bagian/kelopak.js';
import { siapkanMusik, mulaiMusik } from '../bagian/musik.js';

const PARAM = new URLSearchParams(location.search);
const MODE_PRATINJAU = PARAM.has('pratinjau');

/* Gaya tata letak (lihat src/css/gaya.css) dan bagian undangan yang bisa diatur pelanggan. */
const GAYA_SAH = ['kawung', 'polos', 'bingkai'];
const BAGIAN_URUTAN = ['mempelai', 'cerita', 'hitung', 'acara', 'galeri', 'rsvp', 'amplop'];

/* Urutan & status tampil bagian undangan. Data lama tanpa tampilan memakai urutan bawaan, semua tampil. */
export function normalisasiBagian(masukan) {
  const bawaan = BAGIAN_URUTAN.map((id) => ({ id, tampil: true }));
  if (!Array.isArray(masukan)) return bawaan;
  const hasil = [];
  const dilihat = new Set();
  for (const b of masukan) {
    const id = b && typeof b === 'object' ? String(b.id || '') : '';
    if (!BAGIAN_URUTAN.includes(id) || dilihat.has(id)) continue;
    dilihat.add(id);
    hasil.push({ id, tampil: b.tampil !== false });
  }
  for (const id of BAGIAN_URUTAN) if (!dilihat.has(id)) hasil.push({ id, tampil: true });
  return hasil;
}

function susunKonten(data, peta) {
  const urutan = ['lengkung', ...data.tampilan.bagian.filter((b) => b.tampil).map((b) => b.id), 'penutup'];
  return h('main', { id: 'konten', tabIndex: -1 }, ...urutan.map((id) => peta[id]).filter(Boolean));
}

/* Menyamakan bentuk data dari database dengan yang diharapkan modul bagian undangan. */
export function normalisasiData(d = {}) {
  const teks = (v) => (v == null ? '' : String(v).trim());
  const daftar = (v) => (Array.isArray(v) ? v : []);
  const w = (d.mempelai && d.mempelai.wanita) || {};
  const p = (d.mempelai && d.mempelai.pria) || {};
  const a = d.acara || {};
  const akad = a.akad || {};
  const resepsi = a.resepsi || {};
  const amp = d.amplop || {};
  const kontak = d.kontak || {};
  const tampilan = (d.tampilan && typeof d.tampilan === 'object') ? d.tampilan : {};
  const temaPilihan = teks(tampilan.tema) || teks(d.tema);
  return {
    judul: teks(d.judul) || `Undangan Pernikahan ${teks(w.panggilan) || 'Mempelai'} & ${teks(p.panggilan) || 'Mempelai'}`.trim(),
    deskripsi: teks(d.deskripsi),
    tema: temaPilihan || TEMA_BAWAAN,
    tampilan: {
      tema: temaPilihan,
      gaya: GAYA_SAH.includes(tampilan.gaya) ? tampilan.gaya : 'kawung',
      bagian: normalisasiBagian(tampilan.bagian),
    },
    wanita: { nama: teks(w.nama), panggilan: teks(w.panggilan) || teks(w.nama).split(' ')[0] || '', ortu: teks(w.ortu) },
    pria: { nama: teks(p.nama), panggilan: teks(p.panggilan) || teks(p.nama).split(' ')[0] || '', ortu: teks(p.ortu) },
    tanggal: teks(a.tanggal),
    waktu: teks(a.waktu),
    akad: { label: teks(akad.label) || 'Akad', jam: teks(akad.jam) },
    resepsi: { label: teks(resepsi.label) || 'Resepsi', jam: teks(resepsi.jam) },
    lokasi: teks(a.lokasi),
    kalender: daftar(d.kalender).map((k) => ({ nama: teks(k && k.nama), mulai: teks(k && k.mulai), selesai: teks(k && k.selesai) })).filter((k) => k.mulai),
    cerita: daftar(d.cerita).map((c) => ({ waktu: teks(c && c.waktu), teks: teks(c && c.teks) })).filter((c) => c.waktu || c.teks),
    galeri: daftar(d.galeri).map((g, i) => ({ src: teks(g && g.src), alt: teks(g && g.alt) || ('Foto ' + (i + 1)) })),
    amplop: { bank: teks(amp.bank), rekening: teks(amp.rekening), pemilik: teks(amp.pemilik) },
    kontak: { nomorWA: teks(kontak.nomorWA).replace(/[^\d]/g, '') },
    catatan: teks(d.catatan) || 'Terima kasih telah menjadi bagian dari hari bahagia kami.',
  };
}

function slugDariLokasi() {
  const segmen = location.pathname.split('/').filter(Boolean);
  if (segmen[0] === 'u' && segmen[1]) {
    try { return decodeURIComponent(segmen[1]).toLowerCase(); } catch { return segmen[1].toLowerCase(); }
  }
  return '';
}

async function muatPublik(slug) {
  const res = await fetch(`/app/api/undangan/${encodeURIComponent(slug)}/publik`, { headers: { Accept: 'application/json' } });
  let data = null;
  try { data = await res.json(); } catch { data = null; }
  if (!res.ok) {
    const galat = new Error((data && data.galat) || 'Undangan belum aktif atau tidak ditemukan.');
    galat.status = res.status;
    throw galat;
  }
  return data;
}

function pesanHalaman(judul, isi, tautan) {
  const akar = document.getElementById('aplikasi') || document.body;
  akar.replaceChildren(h('main', { class: 'tamu-pesan' }, h('div', null,
    h('h1', null, judul),
    h('p', null, isi),
    tautan ? h('p', null, h('a', { href: tautan.href }, tautan.label)) : null
  )));
}

/* ---------- Mode pratinjau editor: data dikirim lewat postMessage, sampul tetap bisa dicoba ---------- */
function mulaiPratinjau() {
  document.documentElement.classList.add('pratinjau');
  const akar = document.getElementById('aplikasi');
  const root = document.documentElement;
  let bersihkan = null;
  let sudahDibuka = false;

  function gambar(pesan) {
    if (bersihkan) { bersihkan(); bersihkan = null; }
    akar.replaceChildren();
    document.body.classList.remove('dibuka');
    root.classList.remove('terkunci', 'tulis-selesai');

    const d = normalisasiData((pesan && pesan.data) || {});
    const tema = (pesan && pesan.tema) || null;
    if (tema) terapkanTema({ nama: tema.nama || 'pratinjau', warna: tema.warna || {}, huruf: tema.huruf || {} });
    root.dataset.gaya = d.tampilan.gaya;

    if (!d.wanita.panggilan && !d.pria.panggilan) {
      akar.append(h('div', { class: 'pratinjau-kosong' },
        h('p', null, 'Isi nama panggilan kedua mempelai di sebelah kiri. Pratinjau akan muncul di sini dan ikut berubah saat kamu mengetik.')));
      return;
    }

    document.title = d.judul;
    const sampul = buatPembuka(d, { tamu: '' });
    const galeri = buatGaleri(d);
    const konten = susunKonten(d, {
      lengkung: buatLengkung(d).el,
      mempelai: buatMempelai(d).el,
      cerita: buatCerita(d).el,
      hitung: buatHitungMundur(d).el,
      acara: buatAcara(d).el,
      galeri: galeri.el,
      rsvp: buatRsvpTersimpan({ slug: 'pratinjau', namaTamu: '' }).el,
      amplop: buatAmplop(d).el,
      penutup: buatPenutup(d).el,
    });

    function bukaSegera() {
      sudahDibuka = true;
      root.classList.remove('terkunci');
      document.body.classList.add('dibuka');
      sampul.el.hidden = true;
      sampul.el.inert = true;
      sampul.el.classList.add('buka');
      konten.inert = false;
      window.scrollTo(0, 0);
    }
    konten.inert = true;
    if (sudahDibuka) bukaSegera();
    else {
      root.classList.add('terkunci');
      sampul.tombol.addEventListener('click', bukaSegera);
    }

    akar.replaceChildren(sampul.el, konten, galeri.lb || '');
    bersihkan = () => { if (galeri.lb) galeri.lb.remove(); };
    // Formulir RSVP di pratinjau tidak mengirim ke mana pun.
    const formPratinjau = akar.querySelector('#rsvp');
    if (formPratinjau) {
      formPratinjau.addEventListener('submit', (e) => {
        e.preventDefault();
        const pesanEl = formPratinjau.querySelector('.galat-tamu');
        if (pesanEl) { pesanEl.textContent = 'Ini hanya pratinjau. Tamu bisa mengirim RSVP setelah undangan aktif dan dibuka lewat tautannya.'; pesanEl.hidden = false; }
      });
    }
  }

  window.addEventListener('message', (e) => {
    if (e.origin !== location.origin) return;
    // Induk bisa meminta ulang sinyal "siap" bila pesan awal terlewat sebelum listener terpasang.
    if (e.data && e.data.jenis === 'undara:ping') {
      window.parent.postMessage({ jenis: 'undara:pratinjau-siap' }, location.origin);
      return;
    }
    if (!e.data || e.data.jenis !== 'undara:pratinjau') return;
    gambar(e.data);
  });
  window.parent.postMessage({ jenis: 'undara:pratinjau-siap' }, location.origin);
}

async function mulaiTamu() {
  const akar = document.getElementById('aplikasi');
  if (!akar) return;
  const slug = slugDariLokasi();
  if (!slug) {
    pesanHalaman('Undangan belum bisa dibuka', 'Alamat undangan tidak dikenali. Periksa kembali tautan yang kamu terima.', { href: '/', label: 'Kembali ke beranda Undara' });
    return;
  }
  akar.replaceChildren(h('main', { class: 'tamu-pesan' }, h('div', null, h('p', { class: 'memuat' }, 'Membuka undangan…'))));

  let muatan;
  try {
    muatan = await muatPublik(slug);
  } catch (e) {
    if (e.status === 404) {
      pesanHalaman('Undangan belum bisa dibuka', e.message, { href: '/', label: 'Kembali ke beranda Undara' });
    } else {
      pesanHalaman('Koneksi tersendat', 'Undangan belum bisa dimuat. Periksa koneksi internet lalu muat ulang halaman ini.', null);
    }
    return;
  }

  const tema = muatan.tema || { nama: 'Bawaan', warna: {}, huruf: {} };
  terapkanTema({ nama: tema.nama || 'Tema', warna: tema.warna || {}, huruf: tema.huruf || {} });
  const tampilanData = (muatan.data && muatan.data.tampilan && typeof muatan.data.tampilan === 'object') ? muatan.data.tampilan : {};
  const data = normalisasiData({
    ...muatan.data,
    tampilan: { ...tampilanData, gaya: muatan.gaya || tampilanData.gaya || '' },
  });
  document.documentElement.dataset.gaya = data.tampilan.gaya;
  document.title = data.judul;
  const metaDesk = document.querySelector('meta[name="description"]');
  if (metaDesk && data.deskripsi) metaDesk.content = data.deskripsi;

  const tamu = namaTamu();
  const sampul = buatPembuka(data, { tamu });
  const galeri = buatGaleri(data);

  // Ringkasan & ucapan tamu diperbarui setelah RSVP baru terkirim
  const ringkasanEl = h('div', { class: 'ringkasan-tamu', 'aria-live': 'polite' });
  const daftarEl = h('ul', { class: 'daftar-ucapan' });
  const galatUcapan = h('p', { class: 'galat-tamu', role: 'alert', hidden: true });
  const tombolUcapan = h('button', { type: 'button', class: 'tombol-ucapan-lagi', id: 'muat-ucapan', hidden: true }, 'Lihat semua ucapan');
  const UCAPAN_BATAS = 5;
  let ucapanKini = (muatan.ucapan || []).slice();
  let ucapanTotal = Number.isFinite(Number(muatan.ucapan_total)) ? Number(muatan.ucapan_total) : ucapanKini.length;
  let memuatUcapan = false;

  function perbaruiTombolUcapan() {
    const sisa = Math.max(0, ucapanTotal - ucapanKini.length);
    tombolUcapan.hidden = sisa <= 0;
    if (sisa > 0) {
      tombolUcapan.textContent = ucapanKini.length === 0 || sisa === ucapanTotal
        ? `Lihat semua ucapan (${ucapanTotal})`
        : `Tampilkan lebih banyak (${sisa} lagi)`;
    }
  }

  async function muatUcapanLagi() {
    if (memuatUcapan) return;
    memuatUcapan = true;
    galatUcapan.hidden = true;
    tombolUcapan.disabled = true;
    tombolUcapan.setAttribute('aria-busy', 'true');
    tombolUcapan.textContent = 'Memuat ucapan…';
    const halaman = Math.max(1, Math.floor(ucapanKini.length / UCAPAN_BATAS) + 1);
    try {
      const res = await fetch(`/app/api/undangan/${encodeURIComponent(slug)}/ucapan?halaman=${halaman}&batas=${UCAPAN_BATAS}`, { headers: { Accept: 'application/json' } });
      let data = null;
      try { data = await res.json(); } catch { data = null; }
      if (!res.ok || !data) throw new Error((data && data.galat) || 'Ucapan belum bisa dimuat. Coba lagi.');
      const ada = new Set(ucapanKini.map((u) => u.id));
      for (const u of data.ucapan || []) {
        if (!u || ada.has(u.id)) continue;
        ucapanKini.push(u);
        ada.add(u.id);
      }
      if (Number.isFinite(Number(data.total))) ucapanTotal = Number(data.total);
      gambarUcapan(ucapanKini);
    } catch (err) {
      galatUcapan.textContent = (err && err.message) || 'Ucapan belum bisa dimuat. Coba lagi.';
      galatUcapan.hidden = false;
    } finally {
      memuatUcapan = false;
      tombolUcapan.disabled = false;
      tombolUcapan.removeAttribute('aria-busy');
      perbaruiTombolUcapan();
    }
  }
  tombolUcapan.addEventListener('click', muatUcapanLagi);

  function gambarRingkasan(ringkasan) {
    ringkasanEl.replaceChildren(
      h('div', null, h('b', null, String(ringkasan.hadir)), h('span', null, 'Tamu hadir')),
      h('div', null, h('b', null, String(ringkasan.total_tamu)), h('span', null, 'Total orang')),
      h('div', null, h('b', null, String(ringkasan.tidak_hadir)), h('span', null, 'Doa dari jauh'))
    );
  }
  function gambarUcapan(daftar) {
    daftarEl.replaceChildren();
    if (!daftar || !daftar.length) {
      daftarEl.append(h('li', { class: 'kosong-ucapan' }, 'Belum ada ucapan. Jadilah yang pertama mengirim doa untuk mempelai.'));
      perbaruiTombolUcapan();
      return;
    }
    for (const u of daftar) {
      daftarEl.append(h('li', null,
        h('strong', null, u.nama),
        h('div', { class: 'ucapan-meta' },
          h('span', { class: 'ucapan-tanda' }, u.kehadiran === 'hadir' ? `Hadir · ${u.jumlah_tamu} orang` : 'Mendoakan dari jauh')
        ),
        u.ucapan ? h('p', null, u.ucapan) : null
      ));
    }
    perbaruiTombolUcapan();
  }
  gambarRingkasan(muatan.ringkasan || { hadir: 0, total_tamu: 0, tidak_hadir: 0 });
  gambarUcapan(ucapanKini);

  const rsvp = buatRsvpTersimpan({
    slug,
    namaTamu: tamu,
    kirim: async (dataRsvp) => {
      let res;
      try {
        res = await fetch(`/app/api/undangan/${encodeURIComponent(slug)}/rsvp`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(dataRsvp),
        });
      } catch {
        throw new Error('Tidak dapat terhubung ke server. Periksa koneksi lalu coba lagi.');
      }
      let isi = null;
      try { isi = await res.json(); } catch { isi = null; }
      if (!res.ok) throw new Error((isi && isi.galat) || 'Konfirmasi belum terkirim. Coba lagi.');
      return isi;
    },
    awal: {
      saatSukses: (hasil) => {
        gambarRingkasan(hasil.ringkasan);
        if (hasil.rsvp) {
          ucapanKini = [{ ...hasil.rsvp }, ...ucapanKini];
          ucapanTotal += 1;
          gambarUcapan(ucapanKini);
        }
      },
    },
  });

  const bagianRsvp = h('section', { 'data-reveal': '' },
    h('h2', null, 'Konfirmasi Kehadiran'),
    h('p', null, 'Bantu kami menyiapkan tempat terbaik untukmu.'),
    ringkasanEl,
    rsvp.el,
    h('h3', { style: 'margin-top: 40px' }, 'Ucapan & Doa'),
    daftarEl,
    galatUcapan,
    tombolUcapan
  );

  const konten = susunKonten(data, {
    lengkung: buatLengkung(data).el,
    mempelai: buatMempelai(data).el,
    cerita: buatCerita(data).el,
    hitung: buatHitungMundur(data).el,
    acara: buatAcara(data).el,
    galeri: galeri.el,
    rsvp: bagianRsvp,
    amplop: buatAmplop(data).el,
    penutup: buatPenutup(data).el,
  });
  konten.append(h('p', { class: 'tamu-kaki' }, 'Diundangkan dengan ', h('a', { href: '/' }, 'Undara')));
  konten.inert = true;

  const tombolMusik = h('button', { type: 'button', id: 'musik', 'aria-label': 'Putar atau jeda musik', hidden: true }, 'Jeda musik');
  siapkanMusik(tombolMusik);

  akar.replaceChildren(sampul.el, konten, galeri.lb || '', tombolMusik, buatKelopak());
  mulaiGerak();

  let membuka = false;
  let pewaktuTulis = null;
  sampul.tombol.addEventListener('click', () => {
    if (membuka) return;
    membuka = true;
    mulaiMusik();
    const bukaPintu = () => {
      document.documentElement.classList.remove('terkunci');
      document.body.classList.add('dibuka');
      sampul.el.classList.add('buka');
      sampul.el.inert = true;
      konten.inert = false;
      window.scrollTo(0, 0);
      if (gerakAktif()) pewaktuTulis = setTimeout(() => document.documentElement.classList.add('tulis-selesai'), 3800);
      setTimeout(() => {
        sampul.el.hidden = true;
        konten.focus({ preventScroll: true });
      }, gerakAktif() ? 1900 : 80);
    };
    if (!gerakAktif()) { bukaPintu(); return; }
    sampul.el.classList.add('retak');
    sampul.tombol.disabled = true;
    sampul.tombol.textContent = 'Membuka…';
    setTimeout(() => { sampul.el.classList.add('pecah'); bukaPintu(); }, 460);
  });
  window.addEventListener('pagehide', () => { if (pewaktuTulis) clearTimeout(pewaktuTulis); }, { once: true });
}

if (MODE_PRATINJAU) mulaiPratinjau();
else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mulaiTamu, { once: true });
else mulaiTamu();
