/* ===== TITIK MULAI UNDANGAN =====
   Alur: cari slug pelanggan dari <meta name="pelanggan"> -> muat data JSON -> muat tema
   -> susun semua bagian -> jalankan animasi -> tangani tombol "Buka Undangan". */
import '../../css/dasar.css';
import '../../css/gerak.css';
import '../../css/pembuka.css';
import '../../css/lengkung.css';
import '../../css/mempelai.css';
import '../../css/acara.css';
import '../../css/galeri.css';
import '../../css/rsvp.css';

import { h } from './elemen.js';
import { slugDariLokasi, muatData } from './data.js';
import { ambilTema, terapkanTema } from './tema.js';
import { mulaiGerak, gerakAktif } from './gerak.js';
import { namaTamu } from './tamu.js';

import { buatPembuka } from '../bagian/pembuka.js';
import { buatLengkung, buatMempelai } from '../bagian/mempelai.js';
import { buatCerita } from '../bagian/cerita.js';
import { buatHitungMundur } from '../bagian/hitungMundur.js';
import { buatAcara } from '../bagian/acara.js';
import { buatGaleri } from '../bagian/galeri.js';
import { buatRsvp } from '../bagian/rsvp.js';
import { buatAmplop } from '../bagian/amplop.js';
import { buatPenutup } from '../bagian/penutup.js';
import { buatKelopak } from '../bagian/kelopak.js';
import { siapkanMusik, mulaiMusik } from '../bagian/musik.js';

function gagal(pesan) {
  const wadah = document.getElementById('aplikasi') || document.body;
  wadah.replaceChildren(h('p', { class: 'noscript' }, pesan));
}

function mulai() {
  const akar = document.getElementById('aplikasi');
  if (!akar) return;

  let slug, data;
  try {
    slug = slugDariLokasi();
    data = muatData(slug);
  } catch (e) {
    console.error(e);
    gagal('Undangan belum dapat dibuka. Periksa pengaturan pelanggan.');
    return;
  }

  // Tema: warna & huruf dari tema/<nama>.json
  try {
    terapkanTema(ambilTema(data.tema));
  } catch (e) {
    console.warn('Tema gagal dimuat, memakai warna bawaan.', e);
  }

  document.title = data.judul;
  const metaDesk = document.querySelector('meta[name="description"]');
  if (metaDesk && data.deskripsi) metaDesk.content = data.deskripsi;

  const tamu = namaTamu();

  // 1) Sampul
  const sampul = buatPembuka(data, { tamu });

  // 2) Isi undangan
  const galeri = buatGaleri(data);
  const konten = h('main', { id: 'konten', tabIndex: -1 },
    buatLengkung(data).el,
    buatMempelai(data).el,
    buatCerita(data).el,
    buatHitungMundur(data).el,
    buatAcara(data).el,
    galeri.el,
    buatRsvp(data, { namaTamu: tamu }).el,
    buatAmplop(data).el,
    buatPenutup(data).el
  );
  konten.inert = true;

  const tombolMusik = h('button', { type: 'button', id: 'musik', 'aria-label': 'Putar atau jeda musik', hidden: true }, 'Jeda musik');
  siapkanMusik(tombolMusik);

  akar.replaceChildren(sampul.el, konten, galeri.lb || '', tombolMusik, buatKelopak());

  // 3) Animasi sesuai izin perangkat ("kurangi gerakan")
  mulaiGerak();

  // 4) Buka undangan: segel retak -> pecah -> pintu terbuka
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
    sampul.tombol.textContent = 'Membuka\u2026';
    setTimeout(() => { sampul.el.classList.add('pecah'); bukaPintu(); }, 460);
  });

  // Bersihkan pewaktu bila halaman ditinggalkan
  window.addEventListener('pagehide', () => { if (pewaktuTulis) clearTimeout(pewaktuTulis); }, { once: true });
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mulai, { once: true });
else mulai();
