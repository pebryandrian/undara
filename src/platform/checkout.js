/* ===== CHECKOUT: pilih paket, periksa ringkasan, buat pesanan, lanjut ke pembayaran ===== */
import { api, penggunaSaatIni, wajibMasuk, GalatApi } from './api.js';
import { h, rupiah, keadaanMemuat, keadaanKosong, keadaanGalat, lencana, tombolSibuk, beritahu } from './ui.js';
import { pasangKepala } from './tata.js';
import { mulaiGerak } from './gerak.js';

const PARAM = new URLSearchParams(location.search);
let pengguna = null;
let katalog = null;
let undangan = null;
let pilihPaket = '';

function rakitRingkasanPaket(paket) {
  const p = undangan.pesanan_terakhir;
  const foto = (undangan.data.galeri || []).filter((g) => g.src).length;
  return h('div', { class: 'ringkasan-bayar' },
    h('div', { class: 'panel' },
      h('div', { class: 'panel-kepala' }, h('h2', null, 'Ringkasan pesanan')),
      h('div', { class: 'panel-isi' },
        h('div', { class: 'ringkasan-baris' }, h('span', null, 'Undangan'), h('strong', null, undangan.judul || 'Undangan tanpa judul')),
        h('div', { class: 'ringkasan-baris' }, h('span', null, 'Alamat tamu'), h('code', null, `/u/${undangan.slug}`)),
        h('div', { class: 'ringkasan-baris' }, h('span', null, 'Templat'), h('span', null, undangan.templat_nama)),
        h('div', { class: 'ringkasan-baris' }, h('span', null, 'Paket'), h('span', null, paket ? paket.nama : 'Belum dipilih')),
        h('div', { class: 'ringkasan-baris' }, h('span', null, 'Masa aktif'), h('span', null, paket ? paket.masa_aktif_hari + ' hari' : '—')),
        h('div', { class: 'ringkasan-baris' }, h('span', null, 'Foto terisi'), h('span', null, `${foto}${paket ? ' dari ' + paket.batas_foto : ''}`)),
        h('div', { class: 'ringkasan-total' }, h('span', null, 'Total bayar'), h('b', null, rupiah(paket ? paket.harga : 0)))
      )
    ),
    h('p', { class: 'kecil redup', style: 'margin-top: 16px' }, 'Harga dan masa aktif dikunci saat pesanan dibuat. Pembayaran di versi ini memakai simulasi sandbox.')
  );
}

function gambarHalaman() {
  const akar = document.getElementById('checkout-akar');
  const paketAktif = (katalog.paket || []);
  const terpilih = paketAktif.find((p) => p.kode === pilihPaket) || null;
  const foto = (undangan.data.galeri || []).filter((g) => g.src).length;
  const galat = h('div', { class: 'bidang-galat', role: 'alert', hidden: true });
  const info = h('div', { class: 'bidang-info', role: 'status', hidden: true });

  const tombolBayar = h('button', { type: 'button', class: 'tombol tombol-penuh', id: 'buat-pesanan', disabled: !terpilih }, terpilih ? `Lanjut bayar ${rupiah(terpilih.harga)}` : 'Pilih paket dulu');
  const tombolSibukLama = () => tombolSibuk(tombolBayar, false);

    const ringkasanWadah = h('div', { id: 'ringkasan-wadah' }, rakitRingkasanPaket(terpilih));

  function perbarui() {
    const p = paketAktif.find((x) => x.kode === pilihPaket);
    ringkasanWadah.replaceChildren(rakitRingkasanPaket(p || null));
    tombolBayar.disabled = !p;
    tombolBayar.textContent = p ? `Lanjut bayar ${rupiah(p.harga)}` : 'Pilih paket dulu';
    galat.hidden = true;
    info.hidden = true;
    // Peringatan jumlah foto
    if (p && foto > p.batas_foto) {
      info.className = 'bidang-peringatan';
      info.textContent = `Undanganmu punya ${foto} foto, sedangkan paket ${p.nama} memuat hingga ${p.batas_foto} foto. Kurangi foto di editor atau pilih paket lain.`;
      info.hidden = false;
    }
  }

  const pilihan = h('div', { class: 'pilihan-paket', role: 'radiogroup', 'aria-label': 'Pilih paket' },
    paketAktif.map((p) => {
      const radio = h('input', { type: 'radio', name: 'paket', value: p.kode, checked: p.kode === pilihPaket });
      radio.addEventListener('change', () => { pilihPaket = p.kode; perbarui(); });
      return h('label', { class: 'paket-pilih' },
        radio,
        h('div', { class: 'paket-pilih-isi' },
          h('span', { class: 'tanda-pilih', 'aria-hidden': 'true' }),
          h('div', null,
            h('h3', null, p.nama, h('span', { class: 'lencana lencana-berkas', style: 'vertical-align: middle; margin-left: 8px' }, `Aktif ${p.masa_aktif_hari} hari`)),
            h('p', null, `Galeri hingga ${p.batas_foto} foto · semua templat`),
            h('ul', { class: 'paket-fitur' }, (p.fitur || []).map((f) => h('li', null, f)))
          ),
          h('span', { class: 'paket-harga' }, rupiah(p.harga))
        )
      );
    })
  );

  tombolBayar.addEventListener('click', async () => {
    if (!terpilih) return;
    galat.hidden = true; info.hidden = true;
    tombolSibuk(tombolBayar, true, 'Membuat pesanan…');
    try {
      const hasil = await api(`/app/api/undangan/${undangan.id}/checkout`, { metode: 'POST', body: { paket_kode: terpilih.kode } });
      if (hasil.pakai_ulang) {
        // Pesanan menunggu pembayaran sudah ada; lanjutkan ke halaman bayar pesanan itu.
        location.href = `/bayar?pesanan=${encodeURIComponent(hasil.pesanan.id)}`;
        return;
      }
      location.href = `/bayar?pesanan=${encodeURIComponent(hasil.pesanan.id)}`;
    } catch (err) {
      galat.textContent = err.message || 'Pesanan belum bisa dibuat. Coba lagi.';
      galat.hidden = false;
      if (err instanceof GalatApi && err.status === 422 && err.data && err.data.kurang) {
        const daftar = h('ul', { style: 'margin: 8px 0 0; padding-left: 18px' },
          err.data.kurang.map((k) => h('li', null, h('a', { href: `/editor?undangan=${encodeURIComponent(undangan.id)}#${k.kolom.split('.').slice(0, 2).join('-')}` }, k.pesan))));
        galat.append(daftar);
      }
      tombolSibukLama();
    }
  });

  const psn = undangan.pesanan_terakhir;
  akar.replaceChildren(...[
    h('div', { class: 'kerja-kepala', 'data-reveal': '' },
      h('p', { class: 'etiket' }, 'Checkout'),
      h('h1', null, 'Pilih paket untuk mengaktifkan undanganmu'),
      h('p', null, 'Sekali bayar, undangan langsung aktif setelah pembayaran berhasil. Kamu masih bisa mengubah isi undangan selama masa aktif.')
    ),
    psn && psn.status === 'menunggu_bayar' ? h('div', { class: 'bidang-info', role: 'status' },
      'Ada pesanan yang masih menunggu pembayaran. Melanjutkan akan memakai pesanan yang sama beserta harga yang sudah dikunci. ',
      h('a', { href: `/bayar?pesanan=${encodeURIComponent(psn.id)}` }, 'Lanjutkan pembayaran')) : null,
    galat, info,
    h('div', { class: 'checkout-kisi' },
      h('div', null, pilihan),
      h('div', { class: 'checkout-kolom' },
        ringkasanWadah,
        h('div', { class: 'checkout-aksi' }, tombolBayar),
        h('p', { class: 'kecil redup', style: 'margin: 0' },
          'Butuh menyesuaikan isi dulu? ', h('a', { href: `/editor?undangan=${encodeURIComponent(undangan.id)}` }, 'Kembali ke editor'), '.')
      )
    ),
  ].filter(Boolean));
  perbarui();
}

async function mulai() {
  pengguna = await penggunaSaatIni();
  if (!wajibMasuk(pengguna, 'pelanggan')) return;
  const akar = document.getElementById('checkout-akar');
  akar.before(await pasangKepala({ aktif: '' }));
  akar.replaceChildren(keadaanMemuat('Menyiapkan checkout…'));
  mulaiGerak();

  const id = PARAM.get('undangan');
  if (!id) {
    akar.replaceChildren(keadaanKosong('Undangan belum dipilih', 'Buka checkout dari editor undangan yang ingin diaktifkan.', h('a', { class: 'tombol', href: '/dashboard' }, 'Ke dashboard')));
    return;
  }
  try {
    const [k, d] = await Promise.all([api('/app/api/publik/katalog'), api(`/app/api/undangan/${encodeURIComponent(id)}`)]);
    katalog = k; undangan = d.undangan;
    if (!katalog.paket.length) {
      akar.replaceChildren(keadaanKosong('Belum ada paket aktif', 'Admin sedang menyiapkan paket. Coba lagi beberapa saat lagi.', h('a', { class: 'tombol tombol-garis', href: '/dashboard' }, 'Kembali ke dashboard')));
      return;
    }
    if (undangan.status === 'aktif') {
      akar.replaceChildren(keadaanKosong('Undangan ini sudah aktif', 'Tidak perlu membayar lagi. Buka dashboard untuk melihat tautan dan RSVP tamu.', h('a', { class: 'tombol', href: `/dashboard?undangan=${encodeURIComponent(undangan.id)}` }, 'Buka dashboard undangan')));
      return;
    }
    if (undangan.status === 'nonaktif') {
      akar.replaceChildren(keadaanKosong('Undangan ini nonaktif', 'Undangan yang dananya sudah dikembalikan tidak bisa diaktifkan kembali lewat checkout. Hubungi admin bila perlu bantuan.', h('a', { class: 'tombol tombol-garis', href: '/dashboard' }, 'Kembali ke dashboard')));
      return;
    }
    // Preselect paket pesanan yang masih menunggu bayar
    const menunggu = undangan.pesanan_terakhir && undangan.pesanan_terakhir.status === 'menunggu_bayar' ? undangan.pesanan_terakhir.paket_kode : '';
    pilihPaket = katalog.paket.some((p) => p.kode === menunggu) ? menunggu : katalog.paket[0].kode;
    gambarHalaman();
  } catch (err) {
    akar.replaceChildren(keadaanGalat(err.message || 'Checkout belum bisa dimuat.', h('a', { class: 'tombol tombol-garis', href: '/dashboard' }, 'Kembali ke dashboard')));
  }
}

mulai();
