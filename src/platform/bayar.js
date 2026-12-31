/* ===== PEMBAYARAN SANDBOX: tampilkan tagihan, simulasi berhasil/gagal/kedaluwarsa, status akhir ===== */
import { api, penggunaSaatIni, wajibMasuk } from './api.js';
import { h, rupiah, tanggalPanjang, tanggalPendek, tautanUndangan, keadaanMemuat, keadaanKosong, keadaanGalat, lencana, tombolSibuk, beritahu } from './ui.js';
import { pasangKepala } from './tata.js';
import { mulaiGerak } from './gerak.js';

const PARAM = new URLSearchParams(location.search);
let pengguna = null;
let pesananId = '';
let data = null; // { pesanan, undangan }

function pembayaranMenunggu() {
  return (data.pesanan.pembayaran || []).find((p) => p.status === 'menunggu') || null;
}

function rakitStatusAkhir() {
  const { pesanan, undangan } = data;
  const akar = document.getElementById('bayar-akar');
  const kotak = h('div', { class: 'bayar-kotak' });

  if (pesanan.status === 'dibayar') {
    const tautan = tautanUndangan(undangan.slug);
    const salin = async () => {
      try { await navigator.clipboard.writeText(tautan); beritahu('Tautan undangan disalin.'); }
      catch { beritahu('Tidak bisa menyalin otomatis. Pilih dan salin tautan secara manual.', { galat: true }); }
    };
    const inputTautan = h('input', { class: 'kendali', id: 'tautan-undangan', readonly: true, value: tautan, 'aria-label': 'Tautan undangan' });
    inputTautan.addEventListener('focus', () => inputTautan.select());
    kotak.append(
      h('div', { class: 'panel' },
        h('div', { class: 'bayar-sukses' },
          h('div', { class: 'tanda-sukses', 'aria-hidden': 'true' }, '✓'),
          h('p', { class: 'etiket', style: 'justify-content:center' }, 'Pembayaran berhasil'),
          h('h1', { style: 'font-size:2rem' }, 'Undanganmu sudah aktif'),
          h('p', { class: 'redup' }, `Tautan ini bisa langsung dibuka tamu sampai ${tanggalPendek(undangan.aktif_sampai)}. Tambahkan ?to=Nama%20Tamu di belakangnya untuk menulis nama tamu di sampul.`),
          h('div', { class: 'tautan-salin' }, inputTautan, h('button', { type: 'button', class: 'tombol', id: 'salin-tautan', on: { click: salin } }, 'Salin tautan')),
          h('div', { style: 'display:flex; gap:12px; flex-wrap:wrap; justify-content:center; margin-top:24px' },
            h('a', { class: 'tombol', href: `/u/${undangan.slug}`, target: '_blank', rel: 'noopener' }, 'Buka undangan'),
            h('a', { class: 'tombol tombol-garis', href: `/dashboard?undangan=${encodeURIComponent(undangan.id)}` }, 'Ke dashboard undangan')
          )
        )
      )
    );
    return kotak;
  }

  if (pesanan.status === 'menunggu_bayar') {
    const bayar = pembayaranMenunggu();
    if (!bayar) {
      // Percobaan sebelumnya gagal/kedaluwarsa: buat transaksi baru atas pesanan yang sama.
      const coba = h('button', { type: 'button', class: 'tombol', id: 'coba-bayar-lagi' }, 'Coba bayar lagi');
      coba.addEventListener('click', () => {
        tombolSibuk(coba, true, 'Menyiapkan tagihan…');
        api(`/app/api/pesanan/${encodeURIComponent(pesananId)}/bayar`, { metode: 'POST', body: {} })
          .then(() => muat())
          .catch((err) => { beritahu(err.message || 'Tagihan baru belum bisa dibuat.', { galat: true }); tombolSibuk(coba, false); });
      });
      kotak.append(
        h('div', { class: 'panel' },
          h('div', { class: 'panel-isi', style: 'padding: 40px 32px; text-align:center' },
            h('p', { class: 'etiket', style: 'justify-content:center' }, 'Pembayaran sebelumnya belum berhasil'),
            h('h2', { style: 'font-size: 1.75rem' }, 'Coba bayar lagi'),
            h('p', { class: 'redup' }, 'Tidak ada dana yang ditarik. Tekan tombol di bawah untuk membuat tagihan baru dengan nominal yang sama.'),
            h('p', { class: 'kecil redup' }, `Total tagihan ${rupiah(pesanan.harga)} · pesanan ${pesanan.nomor}`),
            coba
          )
        )
      );
      return kotak;
    }
    const aksi = h('div', { class: 'bayar-simulasi' });
    const tombolBerhasil = h('button', { type: 'button', class: 'tombol', id: 'simulasi-berhasil' }, `Bayar sekarang · ${rupiah(bayar.jumlah)}`);
    const tombolGagal = h('button', { type: 'button', class: 'tombol tombol-bahaya', id: 'simulasi-gagal' }, 'Simulasikan pembayaran gagal');
    const tombolKedaluwarsa = h('button', { type: 'button', class: 'tombol tombol-garis', id: 'simulasi-kedaluwarsa' }, 'Simulasikan pembayaran kedaluwarsa');
    const pesan = h('div', { class: 'bidang-galat', role: 'alert', hidden: true });

    async function simulasi(tipe, tombol) {
      pesan.hidden = true;
      tombolSibuk(tombol, true, 'Memproses…');
      try {
        const hasil = await api(`/app/api/pembayaran/${encodeURIComponent(bayar.referensi)}/simulasi`, { metode: 'POST', body: { tipe } });
        if (tipe === 'berhasil' && hasil.status === 'berhasil' && !hasil.perlu_tindakan) {
          beritahu('Pembayaran berhasil. Undangan aktif.');
        } else if (tipe === 'berhasil' && hasil.perlu_tindakan) {
          beritahu('Pembayaran tercatat, tetapi pesanan sudah lewat batas waktu. Admin akan menindaklanjuti.', { galat: true, lama: 5000 });
        } else if (tipe === 'gagal') {
          beritahu('Pembayaran gagal disimulasikan. Kamu bisa mencoba lagi.', { galat: true });
        } else if (tipe === 'kedaluwarsa') {
          beritahu('Pembayaran kedaluwarsa disimulasikan.', { galat: true });
        }
        await muat();
      } catch (err) {
        pesan.textContent = err.message || 'Simulasi gagal. Coba lagi.';
        pesan.hidden = false;
        tombolSibuk(tombol, false);
      }
    }
    tombolBerhasil.addEventListener('click', () => simulasi('berhasil', tombolBerhasil));
    tombolGagal.addEventListener('click', () => simulasi('gagal', tombolGagal));
    tombolKedaluwarsa.addEventListener('click', () => simulasi('kedaluwarsa', tombolKedaluwarsa));
    aksi.append(tombolBerhasil, tombolGagal, tombolKedaluwarsa, pesan);

    kotak.append(
      h('div', { class: 'panel' },
        h('div', { class: 'bayar-nominal' },
          h('span', { class: 'label-kecil' }, 'Total tagihan'),
          h('b', null, rupiah(bayar.jumlah)),
          h('p', { class: 'kecil redup', style: 'margin:0' }, `Pesanan ${pesanan.nomor} · ${pesanan.paket_nama} · bayar sebelum ${tanggalPanjang(pesanan.kedaluwarsa_pada)}`)
        ),
        h('div', { class: 'panel-isi' },
          h('div', { class: 'bidang-peringatan', role: 'note' },
            h('strong', null, 'Mode sandbox. '), 'Ini halaman pembayaran tiruan untuk mencoba alur. Tidak ada uang sungguhan yang ditarik. Pilih salah satu tombol di bawah untuk melihat reaksi sistem.'
          ),
          aksi,
          h('p', { class: 'kecil redup', style: 'margin: 16px 0 0; text-align:center' }, 'Referensi transaksi: ', h('code', null, bayar.referensi)),
          h('div', { style: 'display:flex; gap:8px; flex-wrap:wrap; justify-content:center; margin-top:16px' },
            h('button', { type: 'button', class: 'tombol tombol-garis tombol-kecil', id: 'cek-status' }, 'Cek status pembayaran'),
            h('button', { type: 'button', class: 'tombol tombol-kedua tombol-kecil', id: 'batalkan-pesanan' }, 'Batalkan pesanan')
          )
        )
      )
    );
    return kotak;
  }

  // Status lain: dibatalkan, kedaluwarsa, dikembalikan
  const peta = {
    dibatalkan: { judul: 'Pesanan dibatalkan', isi: 'Pesanan ini sudah dibatalkan. Kamu bisa membuat pesanan baru dari editor kapan saja.' },
    kedaluwarsa: { judul: 'Batas pembayaran terlewati', isi: 'Pesanan kedaluwarsa karena belum dibayar dalam 24 jam. Buat pesanan baru untuk mengaktifkan undangan.' },
    dikembalikan: { judul: 'Dana sudah dikembalikan', isi: 'Pesanan ini sudah dikembalikan dananya. Undangan tidak aktif; hubungi admin bila perlu bantuan.' },
  };
  const teks = peta[pesanan.status] || { judul: 'Pesanan tidak bisa dibayar', isi: 'Status pesanan ini tidak lagi menunggu pembayaran.' };
  kotak.append(
    h('div', { class: 'panel' },
      h('div', { class: 'panel-isi', style: 'padding: 40px 32px; text-align:center' },
        h('p', { class: 'etiket', style: 'justify-content:center' }, 'Status pesanan'),
        h('h1', { style: 'font-size: 2rem' }, teks.judul),
        h('p', { class: 'redup' }, teks.isi),
        pesanan.catatan ? h('p', { class: 'kecil redup' }, 'Catatan: ' + pesanan.catatan) : null,
        h('div', { style: 'display:flex; gap:12px; flex-wrap:wrap; justify-content:center; margin-top:20px' },
          pesanan.status === 'dikembalikan' ? null : h('a', { class: 'tombol', href: `/editor?undangan=${encodeURIComponent(undangan.id)}` }, 'Kembali ke editor'),
          h('a', { class: 'tombol tombol-garis', href: '/dashboard' }, 'Ke dashboard')
        )
      )
    )
  );
  return kotak;
}

async function muat() {
  const akar = document.getElementById('bayar-akar');
  try {
    data = await api(`/app/api/pesanan/${encodeURIComponent(pesananId)}`);
  } catch (err) {
    akar.replaceChildren(keadaanGalat(err.message || 'Pesanan belum bisa dimuat.', h('a', { class: 'tombol tombol-garis', href: '/dashboard' }, 'Kembali ke dashboard')));
    return;
  }
  const { pesanan, undangan } = data;
  const kepala = h('div', { class: 'kerja-kepala' },
    h('p', { class: 'etiket' }, 'Pembayaran'),
    h('h1', null, pesanan.status === 'dibayar' ? 'Terima kasih, pembayaran diterima' : 'Selesaikan pembayaran'),
    h('p', null, 'Undangan: ', h('a', { href: `/editor?undangan=${encodeURIComponent(undangan.id)}` }, undangan.judul || undangan.slug), ' · ', lencana(pesanan.status))
  );
  const kotak = rakitStatusAkhir();
  akar.replaceChildren(h('div', { class: 'bayar-kotak' }, kepala), kotak);
}

async function mulai() {
  pengguna = await penggunaSaatIni();
  if (!wajibMasuk(pengguna, 'pelanggan')) return;
  const akar = document.getElementById('bayar-akar');
  akar.before(await pasangKepala({ aktif: '' }));
  akar.replaceChildren(keadaanMemuat('Memuat tagihan…'));
  mulaiGerak();
  pesananId = PARAM.get('pesanan') || '';
  if (!pesananId) {
    akar.replaceChildren(keadaanKosong('Belum ada pesanan', 'Buka halaman ini dari checkout atau dashboard.', h('a', { class: 'tombol', href: '/dashboard' }, 'Ke dashboard')));
    return;
  }
  // Satu listener klik untuk tombol "cek status" & "batalkan" yang dibuat ulang.
  document.getElementById('bayar-akar').addEventListener('click', (e) => {
    const cek = e.target.closest('#cek-status');
    const batal = e.target.closest('#batalkan-pesanan');
    if (cek) { muat().then(() => beritahu('Status terbaru sudah dimuat.')); return; }
    if (!batal) return;
    tombolSibuk(batal, true, 'Membatalkan…');
    api(`/app/api/pesanan/${encodeURIComponent(pesananId)}/batal`, { metode: 'POST', body: {} })
      .then(() => { beritahu('Pesanan dibatalkan.'); return muat(); })
      .catch((err) => { beritahu(err.message || 'Pesanan belum bisa dibatalkan.', { galat: true }); tombolSibuk(batal, false); });
  });
  await muat();
}

mulai();
