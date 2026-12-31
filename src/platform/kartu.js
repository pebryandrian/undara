/* Kartu templat dengan pratinjau poster berwarna sesuai tema. Dipakai di beranda dan galeri. */
import { h } from './ui.js';

const POLA_WARNA = /^#[0-9a-f]{3,6}$/i;

function warnaAman(nilai, cadangan) {
  const s = String(nilai || '').trim();
  return POLA_WARNA.test(s) && (s.length === 4 || s.length === 7) ? s : cadangan;
}

/* Motif kawung sebagai data URI, diwarnai mengikuti emas tema. */
function motifKawung(warna) {
  const c = encodeURIComponent(warna);
  return `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='44' height='44' viewBox='0 0 56 56'%3E%3Cg fill='none' stroke='${c}' stroke-width='1'%3E%3Cg stroke-opacity='.30'%3E%3Cpath d='M28 0c9 9 9 19 0 28C19 19 19 9 28 0zM28 28c9 9 9 19 0 28-9-9-9-19 0-28zM0 28c9-9 19-9 28 0-9 9-19 9-28 0zM56 28c-9 9-19 9-28 0 9-9 19-9 28 0z'/%3E%3C/g%3E%3Cg stroke-opacity='.18'%3E%3Cpath d='M0 0c9 9 9 19 0 28M56 0c-9 9-9 19 0 28M0 56c9-9 19-9 28 0M56 56c-9-9-19-9-28 0'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E")`;
}

export function gayaTemaLengkap(tema) {
  const w = (tema && tema.warna) || {};
  const hu = (tema && tema.huruf) || {};
  const emas = warnaAman(w.emas, '#c9a45c');
  return {
    '--c-latar': warnaAman(w.latar, '#22090f'),
    '--c-kartu': warnaAman(w.kartu, '#2e0f17'),
    '--c-kartu-terang': warnaAman(w.kartuTerang, '#4a1c27'),
    '--c-emas': emas,
    '--c-gading': warnaAman(w.gading, '#f3e9d5'),
    '--c-redup': warnaAman(w.redup, '#c8b4a2'),
    '--c-sorot': warnaAman(w.sorot, '#f0d99a'),
    '--c-gelap': warnaAman(w.gelap, '#8a6a2c'),
    '--c-judul': String(hu.judul || "'Bodoni Moda', Georgia, serif").replace(/[;{}<>]/g, ''),
    '--c-isi': String(hu.isi || "Jost, system-ui, sans-serif").replace(/[;{}<>]/g, ''),
    '--c-nama': String(hu.nama || "'Pinyon Script', cursive").replace(/[;{}<>]/g, ''),
    '--c-motif': motifKawung(emas),
  };
}

export function keGaya(obj) {
  return Object.entries(obj).map(([k, v]) => `${k}:${v}`).join(';');
}

export const SAMPUL_TEMA = {
  'kawung-marun': { kiri: 'Rina', kanan: 'Dimas', tanggal: 'Sabtu, 12 Juni 2027', inisial: 'R\u2009&\u2009D' },
  'senja-ungu': { kiri: 'Ayu', kanan: 'Bima', tanggal: 'Sabtu, 18 September 2027', inisial: 'A\u2009&\u2009B' },
  'daun-sage': { kiri: 'Nadia', kanan: 'Raka', tanggal: 'Minggu, 10 Oktober 2027', inisial: 'N\u2009&\u2009R' },
  'biru-laut': { kiri: 'Sekar', kanan: 'Arga', tanggal: 'Sabtu, 24 April 2027', inisial: 'S\u2009&\u2009A' },
  'terakota': { kiri: 'Laras', kanan: 'Bagas', tanggal: 'Sabtu, 9 Oktober 2027', inisial: 'L\u2009&\u2009B' },
  'malam-emas': { kiri: 'Kirana', kanan: 'Danu', tanggal: 'Sabtu, 20 November 2027', inisial: 'K\u2009&\u2009D' },
};

export function pratinjauTemplat(templat, tema, { indeks = null } = {}) {
  const p = SAMPUL_TEMA[templat.tema] || SAMPUL_TEMA['kawung-marun'];
  return h('div', { class: 'templat-pratinjau', style: keGaya(gayaTemaLengkap(tema)), 'aria-hidden': 'true', 'data-gaya': templat.gaya || 'kawung' },
    indeks != null ? h('span', { class: 'templat-indeks' }, String(indeks).padStart(2, '0')) : null,
    h('div', { class: 'templat-pintu' },
      h('div', { class: 'templat-segel' }, p.inisial),
      h('p', { class: 'templat-label-kecil' }, 'Undangan Pernikahan'),
      h('p', { class: 'templat-nama-besar' }, p.kiri, h('br'), '& ' + p.kanan),
      h('p', { class: 'templat-label-kecil' }, p.tanggal)
    )
  );
}

export function kartuTemplat(templat, tema, { tautan = true, indeks = null, ringkas = false } = {}) {
  const aksi = tautan ? h('div', { class: 'templat-aksi' },
    h('a', {
      class: 'tombol tombol-garis tombol-kecil',
      href: `/galeri?templat=${encodeURIComponent(templat.kode)}`,
      'aria-label': `Pratinjau templat ${templat.nama}`,
    }, 'Pratinjau'),
    h('a', { class: 'tombol tombol-kecil', href: `/editor?templat=${encodeURIComponent(templat.kode)}`, 'aria-label': `Pakai templat ${templat.nama}` }, 'Pakai')
  ) : null;
  // Kartu ringkas (beranda): cukup nama, gaya sampul, dan aksi — deskripsi panjang hanya di galeri.
  const kaki = ringkas
    ? h('div', { class: 'templat-kaki templat-kaki-ringkas' },
      h('div', { class: 'templat-judul' },
        h('h3', null, templat.nama),
        h('span', { class: 'lencana lencana-berkas' }, 'gaya ' + (templat.gaya || 'kawung'))
      ),
      h('div', { class: 'templat-kaki-bawah' }, aksi)
    )
    : h('div', { class: 'templat-kaki' },
      h('h3', null, templat.nama),
      h('p', null, templat.deskripsi),
      h('div', { class: 'templat-kaki-bawah' },
        h('span', { class: 'lencana lencana-berkas' }, templat.suasana || 'Templat'),
        aksi
      )
    );
  return h('article', { class: 'kartu-templat', 'data-tilt': '4', 'data-reveal': 'skala' },
    pratinjauTemplat(templat, tema, { indeks }),
    kaki
  );
}
