/* Memuat & menerapkan tema dari tema/<nama>.json.
   Warna dan huruf ditulis sebagai variabel CSS di <html>, lalu semua CSS memakainya.
   Menambah tema baru cukup menambah berkas JSON di folder tema/ tanpa menyentuh file ini. */
const BERKAS = import.meta.glob('../../../tema/*.json', { eager: true, import: 'default' });

const TEMA = {};
for (const [jalur, isi] of Object.entries(BERKAS)) {
  const nama = jalur.split('/').pop().replace(/\.json$/i, '');
  if (nama.startsWith('_')) continue; // berkas contoh
  TEMA[nama] = isi;
}

export const TEMA_BAWAAN = 'kawung-marun';

/* Warna bawaan dipakai bila ada isian tema yang kosong atau tidak valid. */
const WARNA_CADANGAN = {
  latar: '#22090f',
  kartu: '#2e0f17',
  kartuTerang: '#4a1c27',
  emas: '#c9a45c',
  gading: '#f3e9d5',
  redup: '#c8b4a2',
  sorot: '#f0d99a',
  gelap: '#8a6a2c',
  garis: '#3a1016',
  pudar: '#12060a',
};
const HURUF_CADANGAN = {
  judul: "'Bodoni Moda', Didot, serif",
  isi: 'Jost, system-ui, sans-serif',
  nama: "'Pinyon Script', cursive",
  google: 'Bodoni+Moda:ital@0;1&family=Jost:wght@300;400&family=Pinyon+Script',
};

/* Variabel CSS untuk tiap warna tema. */
const VARIABEL_WARNA = {
  latar: '--latar',
  kartu: '--kartu',
  kartuTerang: '--kartu-terang',
  emas: '--emas',
  gading: '--gading',
  redup: '--redup',
  sorot: '--sorot',
  gelap: '--gelap',
  garis: '--garis',
  pudar: '--pudar',
};
const VARIABEL_HURUF = {
  judul: '--huruf-judul',
  isi: '--huruf-isi',
  nama: '--huruf-nama',
};

const POLA_WARNA = /^(#[0-9a-f]{3,8}|rgba?\(\s*[\d.]+%?\s*[,\s]\s*[\d.]+%?\s*[,\s]\s*[\d.]+%?(\s*[,/]\s*[\d.]+%?)?\s*\)|hsla?\(\s*[\d.]+(deg)?\s*[,\s]\s*[\d.]+%\s*[,\s]\s*[\d.]+%?(\s*[,/]\s*[\d.]+%?)?\s*\))$/i;

export function daftarTema() {
  return Object.keys(TEMA).sort();
}

export function ambilTema(nama) {
  const dipakai = TEMA[nama] ? nama : TEMA[TEMA_BAWAAN] ? TEMA_BAWAAN : Object.keys(TEMA)[0];
  const mentah = dipakai ? TEMA[dipakai] : {};
  const w = (mentah && mentah.warna) || {};
  const hu = (mentah && mentah.huruf) || {};
  const warna = {};
  for (const k of Object.keys(WARNA_CADANGAN)) {
    warna[k] = typeof w[k] === 'string' && POLA_WARNA.test(w[k].trim()) ? w[k].trim() : WARNA_CADANGAN[k];
  }
  const huruf = {};
  const amanHuruf = (v, cadangan) => (typeof v === 'string' && v.trim() && !/[{};<>]|url\(/i.test(v) ? v.trim() : cadangan);
  for (const k of Object.keys(HURUF_CADANGAN)) huruf[k] = amanHuruf(hu[k], HURUF_CADANGAN[k]);
  // "google": "" (sengaja dikosongkan) berarti tema memakai huruf sistem tanpa Google Fonts.
  if (typeof hu.google === 'string' && !hu.google.trim()) huruf.google = '';
  return { nama: dipakai || 'bawaan', diminta: nama || TEMA_BAWAAN, warna, huruf };
}

export function terapkanTema(tema, akar = document.documentElement) {
  const gaya = akar.style;
  for (const [k, v] of Object.entries(VARIABEL_WARNA)) gaya.setProperty(v, tema.warna[k]);
  for (const [k, v] of Object.entries(VARIABEL_HURUF)) gaya.setProperty(v, tema.huruf[k]);

  const metaWarna = document.querySelector('meta[name="theme-color"]');
  if (metaWarna) metaWarna.content = tema.warna.latar;

  // Muat huruf Google sesuai tema (bila tema memakai huruf lain).
  const google = tema.huruf.google && /^[A-Za-z0-9:;@&+=_.%,-]+$/.test(tema.huruf.google) ? tema.huruf.google : '';
  let tautan = document.head.querySelector('link[data-huruf-tema]');
  if (google) {
    if (!tautan) {
      tautan = document.createElement('link');
      tautan.rel = 'stylesheet';
      tautan.dataset.hurufTema = '1';
      document.head.append(tautan);
    }
    const alamat = 'https://fonts.googleapis.com/css2?family=' + google + '&display=swap';
    if (tautan.getAttribute('href') !== alamat) tautan.href = alamat;
  } else if (tautan) {
    tautan.remove();
  }
}
