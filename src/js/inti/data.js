/* Memuat data pelanggan dari pelanggan/<slug>.json.
   Berkas JSON diimpor oleh Vite saat build, lalu dinormalkan agar bagian-bagian
   undangan selalu menerima bentuk data yang sama walau ada isian yang kosong. */
const BERKAS = import.meta.glob('../../../pelanggan/*.json', { eager: true, import: 'default' });

const DATA = {};
for (const [jalur, isi] of Object.entries(BERKAS)) {
  const slug = jalur.split('/').pop().replace(/\.json$/i, '');
  if (slug.startsWith('_')) continue; // berkas contoh tidak dijadikan pelanggan
  DATA[slug] = isi;
}

export function daftarPelanggan() {
  return Object.keys(DATA).sort();
}

export function slugDariLokasi(lokasi = window.location, dikenal = DATA) {
  const meta = document.querySelector('meta[name="pelanggan"]');
  const dariMeta = meta && meta.content ? meta.content.trim() : '';
  if (dariMeta && (!Object.keys(dikenal).length || dikenal[dariMeta])) return dariMeta;
  const segmen = lokasi.pathname.split('/').filter(Boolean);
  const terakhir = segmen.length ? segmen[segmen.length - 1].replace(/\.html?$/i, '') : '';
  if (dikenal[terakhir]) return terakhir;
  if (dariMeta) return dariMeta;
  throw new Error('Slug pelanggan tidak ditemukan. Pastikan <meta name="pelanggan" content="..."> terisi dan pelanggan/<slug>.json ada.');
}

export function muatData(slug) {
  const mentah = DATA[slug];
  if (!mentah) {
    throw new Error('Data pelanggan "' + slug + '" tidak ditemukan di folder pelanggan/.');
  }
  return normalisasi(mentah, slug);
}

const teks = (v) => (v == null ? '' : String(v).trim());
const daftar = (v) => (Array.isArray(v) ? v : []);

function normalisasi(d, slug) {
  const w = d.mempelai && d.mempelai.wanita ? d.mempelai.wanita : {};
  const p = d.mempelai && d.mempelai.pria ? d.mempelai.pria : {};
  const a = d.acara || {};
  const akad = a.akad || {};
  const resepsi = a.resepsi || {};
  const amp = d.amplop || {};
  const kontak = d.kontak || {};

  const wanita = {
    nama: teks(w.nama),
    panggilan: teks(w.panggilan) || teks(w.nama).split(' ')[0] || '',
    ortu: teks(w.ortu),
  };
  const pria = {
    nama: teks(p.nama),
    panggilan: teks(p.panggilan) || teks(p.nama).split(' ')[0] || '',
    ortu: teks(p.ortu),
  };

  return {
    slug,
    judul: teks(d.judul) || ('Undangan Pernikahan ' + wanita.panggilan + ' & ' + pria.panggilan),
    deskripsi: teks(d.deskripsi),
    tema: teks(d.tema) || 'kawung-marun',
    wanita,
    pria,
    tanggal: teks(a.tanggal),
    waktu: teks(a.waktu),
    akad: { label: teks(akad.label) || 'Akad', jam: teks(akad.jam) },
    resepsi: { label: teks(resepsi.label) || 'Resepsi', jam: teks(resepsi.jam) },
    lokasi: teks(a.lokasi),
    kalender: daftar(d.kalender)
      .map((k) => ({ nama: teks(k && k.nama), mulai: teks(k && k.mulai), selesai: teks(k && k.selesai) }))
      .filter((k) => k.mulai),
    cerita: daftar(d.cerita)
      .map((c) => ({ waktu: teks(c && c.waktu), teks: teks(c && c.teks) }))
      .filter((c) => c.waktu || c.teks),
    galeri: daftar(d.galeri)
      .map((g, i) => ({ src: teks(g && g.src), alt: teks(g && g.alt) || ('Foto ' + (i + 1)) }))
      .filter((g) => g.src || g.alt),
    amplop: { bank: teks(amp.bank), rekening: teks(amp.rekening), pemilik: teks(amp.pemilik) },
    kontak: { nomorWA: teks(kontak.nomorWA).replace(/[^\d]/g, '') },
    catatan: teks(d.catatan) || 'Contoh undangan, semua data fiktif.',
  };
}
