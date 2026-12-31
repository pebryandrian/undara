/* Halaman galeri templat: saring suasana, pilih templat, pratinjau hidup di bingkai ponsel. */
import { api } from './api.js';
import { h, keadaanMemuat, keadaanKosong, keadaanGalat } from './ui.js';
import { pasangKerangka } from './tata.js';
import { pratinjauTemplat, SAMPUL_TEMA } from './kartu.js';
import { segarkanGerak } from './gerak.js';

const PARAM = new URLSearchParams(location.search);

/* Data contoh untuk pratinjau hidup; nama disesuaikan agar tiap templat terasa berbeda. */
function dataContoh(templat) {
  const s = SAMPUL_TEMA[templat.tema] || SAMPUL_TEMA['kawung-marun'];
  return {
    judul: `Undangan Pernikahan ${s.kiri} & ${s.kanan}`,
    deskripsi: 'Pratinjau templat Undara.',
    mempelai: {
      wanita: { nama: `${s.kiri} Lestari`, panggilan: s.kiri, ortu: 'Putri Bapak Ahmad dan Ibu Sari' },
      pria: { nama: `${s.kanan} Pratama`, panggilan: s.kanan, ortu: 'Putra Bapak Budi dan Ibu Wati' },
    },
    acara: {
      tanggal: s.tanggal,
      waktu: '2027-06-12T08:00:00+07:00',
      akad: { label: 'Akad', jam: '08.00 WIB' },
      resepsi: { label: 'Resepsi', jam: '11.00 WIB' },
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

async function mulai() {
  await pasangKerangka({ aktif: '/galeri' });
  const wadahSaring = document.getElementById('saring');
  const wadah = document.getElementById('galeri-templat');
  const catatan = document.getElementById('catatan-galeri');
  wadah.append(keadaanMemuat('Memuat galeri templat…'));

  let katalog;
  try {
    katalog = await api('/app/api/publik/katalog');
  } catch (e) {
    wadah.replaceChildren(keadaanGalat(e.message || 'Katalog belum bisa dimuat. Periksa koneksi lalu muat ulang halaman.',
      h('button', { class: 'tombol tombol-garis', type: 'button', on: { click: () => location.reload() } }, 'Muat ulang')));
    return;
  }
  const templat = katalog.templat || [];
  const metaJumlah = document.getElementById('meta-jumlah');
  if (metaJumlah) metaJumlah.textContent = String(templat.length);
  if (!templat.length) {
    wadah.replaceChildren(keadaanKosong('Belum ada templat aktif', 'Admin sedang menyiapkan katalog. Kembali lagi beberapa saat lagi.',
      h('a', { class: 'tombol tombol-garis', href: '/' }, 'Kembali ke beranda')));
    return;
  }

  const diminta = PARAM.get('templat');
  let terpilih = templat.find((t) => t.kode === diminta) || templat[0];
  let saringan = PARAM.get('suasana') && PARAM.get('suasana') !== 'Semua' ? PARAM.get('suasana') : 'Semua';
  if (saringan !== 'Semua' && !templat.some((t) => t.suasana === saringan)) saringan = 'Semua';
  let iframe = null;
  let siap = false;

  // ---------- Panel pratinjau besar ----------
  const bingkai = h('div', { class: 'bingkai-ponsel' });
  const pilihTemplat = h('div', { class: 'saring', id: 'pilih-templat', role: 'group', 'aria-label': 'Pilih templat untuk dipratinjau', style: 'margin: 0; justify-content: center' });
  const ket = h('div', { class: 'pratinjau-keterangan' });
  const panel = h('section', { class: 'pratinjau-besar', 'aria-label': 'Pratinjau templat terpilih', 'data-reveal': 'skala' },
    h('div', { class: 'pratinjau-panggung' }, bingkai, pilihTemplat), ket);

  // ---------- Daftar templat ----------
  const daftarEl = h('div', { id: 'daftar-galeri' });
  const kepalaDaftar = h('div', { class: 'bab-head', style: 'margin-top: 56px' },
    h('div', { class: 'bab', 'data-reveal': '' },
      h('span', { class: 'bab-nomor' }, '02'),
      h('div', null,
        h('h2', null, 'Semua pilihan templat'),
        h('p', null, 'Tekan Lihat pratinjau untuk mencoba sampulnya, atau langsung Pakai untuk mulai mengisi undangan.')))
  );

  function kirimKePratinjau() {
    if (!iframe || !iframe.contentWindow) return;
    iframe.contentWindow.postMessage({
      jenis: 'undara:pratinjau',
      data: dataContoh(terpilih),
      tema: katalog.tema[terpilih.tema] || null,
    }, location.origin);
  }

  function gambarPratinjau({ muatUlang = false } = {}) {
    const tema = katalog.tema[terpilih.tema];
    if (muatUlang || !iframe) {
      siap = false;
      iframe = document.createElement('iframe');
      iframe.title = `Pratinjau templat ${terpilih.nama}`;
      iframe.src = '/u.html?pratinjau=1';
      iframe.loading = 'eager';
      bingkai.replaceChildren(h('div', { class: 'memuat-pratinjau' }, 'Menyiapkan pratinjau…'), iframe);
      iframe.addEventListener('load', () => {
        const m = bingkai.querySelector('.memuat-pratinjau');
        if (m) m.remove();
      });
    } else {
      kirimKePratinjau();
    }

    ket.replaceChildren(
      h('p', { class: 'etiket' }, terpilih.suasana || 'Templat'),
      h('h2', null, terpilih.nama),
      h('p', null, terpilih.deskripsi),
      h('ul', { class: 'daftar-fitur' },
        h('li', null, 'Warna: ' + (tema && tema.nama ? tema.nama : terpilih.tema)),
        h('li', null, 'Coba tekan Buka Undangan di pratinjau untuk melihat gerakan sampul.'),
        h('li', null, 'Huruf judul dan huruf nama ditata khusus untuk suasana ini.'),
        h('li', null, 'Bisa dipakai di paket Reguler maupun Premium.')
      ),
      h('div', { class: 'pratinjau-aksi' },
        h('a', { class: 'tombol', href: `/editor?templat=${encodeURIComponent(terpilih.kode)}` }, 'Pakai templat ini ', h('span', { class: 'panah', 'aria-hidden': 'true' }, '→')),
        h('a', { class: 'tombol tombol-garis', href: '/#harga' }, 'Lihat paket & harga')
      ),
      h('p', { class: 'pratinjau-catatan' }, 'Setelah undangan aktif, alamatnya dikunci agar tautan tamu tetap sama. Tema warna, gaya sampul, serta urutan dan bagian undangan tetap bisa diubah kapan saja lewat bagian Tampilan di editor.')
    );
    pilihTemplat.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.kode === terpilih.kode ? 'true' : 'false'));
  }

  function pilih(t) {
    if (terpilih.kode === t.kode) return;
    terpilih = t;
    gambarPratinjau();
  }

  function gambarPilihan() {
    pilihTemplat.replaceChildren(...templat.map((t) => {
      const b = h('button', { type: 'button', 'aria-pressed': t.kode === terpilih.kode ? 'true' : 'false', dataset: { kode: t.kode } }, t.nama);
      b.addEventListener('click', () => pilih(t));
      return b;
    }));
  }

  function kartuDaftar(t, i) {
    return h('article', { class: 'kartu-templat', 'data-tilt': '4', 'data-reveal': 'skala', style: `--tunda:${(i % 3) * 90}ms` },
      pratinjauTemplat(t, katalog.tema[t.tema], { indeks: i + 1 }),
      h('div', { class: 'templat-kaki' },
        h('h3', null, t.nama),
        h('p', null, t.deskripsi),
        h('div', { class: 'templat-kaki-bawah' },
          h('span', { class: 'lencana lencana-berkas' }, t.suasana || 'Templat'),
          h('div', { class: 'templat-aksi' },
            h('button', {
              type: 'button', class: 'tombol tombol-garis tombol-kecil',
              on: { click: () => { gambarPilihan(); pilih(t); gambarPratinjau(); panel.scrollIntoView({ behavior: 'smooth', block: 'start' }); } },
            }, 'Lihat pratinjau'),
            h('a', { class: 'tombol tombol-kecil', href: `/editor?templat=${encodeURIComponent(t.kode)}`, 'aria-label': `Pakai templat ${t.nama}` }, 'Pakai')
          )
        )
      )
    );
  }

  function gambarDaftar() {
    const daftar = saringan === 'Semua' ? templat : templat.filter((t) => (t.suasana || '') === saringan);
    if (!daftar.length) {
      daftarEl.replaceChildren(keadaanKosong('Tidak ada templat di suasana ini', 'Pilih saringan lain untuk melihat templat yang tersedia.', null));
      return;
    }
    daftarEl.replaceChildren(h('div', { class: 'kisi-katalog' }, daftar.map(kartuDaftar)));
    segarkanGerak(daftarEl);
  }

  // Pesan "siap" dari iframe pratinjau tiba di window induk, bukan di elemen iframe.
  window.addEventListener('message', (e) => {
    if (e.origin !== location.origin || !e.data || e.data.jenis !== 'undara:pratinjau-siap') return;
    if (!iframe || e.source !== iframe.contentWindow) return;
    siap = true;
    kirimKePratinjau();
  });

  // Saringan suasana (hanya bila ada lebih dari satu suasana selain "Semua")
  const suasana = ['Semua', ...new Set(templat.map((t) => t.suasana).filter(Boolean))];
  if (suasana.length > 2) {
    wadahSaring.replaceChildren(...suasana.map((s) => {
      const b = h('button', { type: 'button', 'aria-pressed': s === saringan ? 'true' : 'false' }, s);
      b.addEventListener('click', () => {
        saringan = s;
        wadahSaring.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', 'false'));
        b.setAttribute('aria-pressed', 'true');
        const daftarTampil = saringan === 'Semua' ? templat : templat.filter((t) => t.suasana === saringan);
        if (daftarTampil.length && !daftarTampil.includes(terpilih)) pilih(daftarTampil[0]);
        gambarDaftar();
      });
      return b;
    }));
  } else {
    wadahSaring.hidden = true;
  }

  catatan.textContent = `${templat.length} templat aktif tersedia. Harga paket tampil di halaman utama dan mengikuti pengaturan admin bila berubah.`;
  wadah.replaceChildren(panel, kepalaDaftar, daftarEl);
  gambarPilihan();
  gambarDaftar();
  gambarPratinjau({ muatUlang: true });
  segarkanGerak(wadah);
  void siap;
}

mulai();
