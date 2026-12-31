/* ===== DASHBOARD PELANGGAN: daftar undangan, status pesanan, tautan, rekap RSVP ===== */
import { api, penggunaSaatIni, wajibMasuk } from './api.js';
import { h, bidang, rupiah, tanggalPendek, tautanUndangan, lencana, keadaanMemuat, keadaanKosong, keadaanGalat, beritahu, LABEL_STATUS } from './ui.js';
import { pasangKepala } from './tata.js';
import { mulaiGerak, segarkanGerak } from './gerak.js';
import { pratinjauTemplat } from './kartu.js';

const PARAM = new URLSearchParams(location.search);
let pengguna = null;
let katalog = null;

function templatDariUndangan(u) {
  return (katalog && katalog.templat || []).find((t) => t.kode === u.templat_kode) || { kode: u.templat_kode, nama: u.templat_nama, tema: u.tema };
}

function judulUndangan(u) {
  return u.data.judul || `Undangan ${u.data.mempelai.wanita.panggilan || 'Mempelai'} & ${u.data.mempelai.pria.panggilan || 'Mempelai'}`;
}

function namaPasangan(u) {
  const w = u.data.mempelai.wanita; const p = u.data.mempelai.pria;
  const kiri = w.panggilan || w.nama || 'Mempelai wanita';
  const kanan = p.panggilan || p.nama || 'Mempelai pria';
  return `${kiri} & ${kanan}`;
}

function statusPesanUntuk(u) {
  const p = u.pesanan_terakhir;
  if (!p) return null;
  if (p.status === 'dibayar' && u.status === 'aktif') return null;
  const peta = {
    menunggu_bayar: { teks: `Menunggu pembayaran ${rupiah(p.harga)}. Selesaikan sebelum ${tanggalPendek(p.kedaluwarsa_pada)}.`, aksi: { label: 'Lanjutkan pembayaran', href: `/bayar?pesanan=${encodeURIComponent(p.id)}`, utama: true } },
    kedaluwarsa: { teks: 'Pesanan terakhir kedaluwarsa sebelum dibayar. Buat pesanan baru untuk mengaktifkan undangan.', aksi: { label: 'Buat pesanan baru', href: `/checkout?undangan=${encodeURIComponent(u.id)}`, utama: true } },
    dibatalkan: { teks: 'Pesanan terakhir dibatalkan.', aksi: { label: 'Pilih paket lagi', href: `/checkout?undangan=${encodeURIComponent(u.id)}`, utama: false } },
    dikembalikan: { teks: 'Dana pesanan terakhir sudah dikembalikan. Undangan tidak aktif.', aksi: null },
  };
  return peta[p.status] || null;
}

function kartuUndangan(u) {
  const tpl = templatDariUndangan(u);
  const pesan = statusPesanUntuk(u);
  const tautan = tautanUndangan(u.slug);
  const aksi = [];

  if (u.status === 'aktif') {
    aksi.push(
      h('a', { class: 'tombol', href: `/u/${u.slug}`, target: '_blank', rel: 'noopener' }, 'Buka undangan'),
      h('button', { type: 'button', class: 'tombol tombol-garis', dataset: { salin: tautan } }, 'Salin tautan'),
      h('a', { class: 'tombol tombol-garis', href: `/dashboard?undangan=${encodeURIComponent(u.id)}#bagikan` }, 'Bagikan'),
      h('a', { class: 'tombol tombol-garis', href: `/editor?undangan=${encodeURIComponent(u.id)}` }, 'Edit isi'),
      h('a', { class: 'tombol tombol-garis', href: `/dashboard?undangan=${encodeURIComponent(u.id)}#rsvp` }, 'Lihat RSVP')
    );
  } else if (u.status === 'draf') {
    aksi.push(
      h('a', { class: 'tombol', href: `/editor?undangan=${encodeURIComponent(u.id)}` }, 'Lanjut isi undangan'),
      h('a', { class: 'tombol tombol-garis', href: `/checkout?undangan=${encodeURIComponent(u.id)}` }, 'Pilih paket & bayar')
    );
  } else if (u.status === 'menunggu_bayar') {
    aksi.push(
      h('a', { class: 'tombol', href: `/bayar?pesanan=${encodeURIComponent(u.pesanan_terakhir.id)}` }, 'Lanjutkan pembayaran'),
      h('a', { class: 'tombol tombol-garis', href: `/editor?undangan=${encodeURIComponent(u.id)}` }, 'Edit isi')
    );
  } else if (u.status === 'kedaluwarsa') {
    aksi.push(
      h('a', { class: 'tombol', href: `/checkout?undangan=${encodeURIComponent(u.id)}` }, 'Perpanjang undangan'),
      h('a', { class: 'tombol tombol-garis', href: `/editor?undangan=${encodeURIComponent(u.id)}` }, 'Lihat isi')
    );
  } else if (u.status === 'nonaktif') {
    aksi.push(h('a', { class: 'tombol tombol-garis', href: `/editor?undangan=${encodeURIComponent(u.id)}` }, 'Lihat isi'));
  }

  const r = u.ringkasan_rsvp || { hadir: 0, total_tamu: 0, tidak_hadir: 0 };
  return h('article', { class: 'kartu-undangan', 'data-reveal': 'skala' },
    h('div', { class: 'kartu-undangan-atas' },
      h('div', { class: 'kartu-undangan-thumb' }, pratinjauTemplat(tpl, katalog.tema[tpl.tema])),
      h('div', { class: 'kartu-undangan-isi' },
        h('h3', null, judulUndangan(u)),
        h('p', null, `${namaPasangan(u)} · ${u.templat_nama}`),
        h('div', { class: 'kartu-undangan-meta' },
          lencana(u.status),
          h('span', { class: 'kecil redup' }, `/u/${u.slug}`)
        ),
        pesan ? h('p', { class: 'kecil', style: 'margin-top: 8px; color: var(--peringatan)' }, pesan.teks) : null
      )
    ),
    h('div', { class: 'kartu-undangan-statistik', 'aria-label': 'Rekap RSVP' },
      h('div', null, h('b', null, String(r.hadir)), h('span', null, 'Hadir')),
      h('div', null, h('b', null, String(r.total_tamu)), h('span', null, 'Orang')),
      h('div', null, h('b', null, String(r.tidak_hadir)), h('span', null, 'Doa jauh'))
    ),
    h('div', { class: 'kartu-undangan-kaki' }, ...aksi)
  );
}

function daftarPesanan(pesanan) {
  const panel = h('div', { class: 'panel' },
    h('div', { class: 'panel-kepala' }, h('h2', null, 'Pesanan & pembayaran'), h('span', { class: 'kecil redup' }, 'Harga dan status tersimpan per pesanan')),
    pesanan.length
      ? h('ul', { class: 'daftar-pesanan-singkat' }, pesanan.map((p) => h('li', null,
        h('div', null,
          h('strong', null, p.nomor), ' · ', h('span', { class: 'redup' }, `${p.paket_nama} · ${rupiah(p.harga)}`),
          h('br'),
          h('span', { class: 'kecil redup' }, `Dibuat ${tanggalPendek(p.dibuat_pada)}${p.dibayar_pada ? ' · Dibayar ' + tanggalPendek(p.dibayar_pada) : ''}`)
        ),
        h('div', { style: 'display:flex; gap:8px; align-items:center; flex-wrap:wrap' },
          lencana(p.status),
          ['menunggu_bayar', 'dibayar'].includes(p.status) ? h('a', { class: 'tombol tombol-garis tombol-kecil', href: `/bayar?pesanan=${encodeURIComponent(p.id)}` }, p.status === 'menunggu_bayar' ? 'Bayar' : 'Lihat detail') : null
        )
      )))
      : h('div', { class: 'panel-isi' }, h('p', { class: 'redup', style: 'margin:0' }, 'Belum ada pesanan. Pesanan muncul setelah kamu memilih paket di checkout.'))
  );
  return panel;
}

/* Panel "Bagikan ke tamu": tautan /u/<slug> (bisa + ?to=Nama tamu) dan tombol kirim WhatsApp. */
function panelBagikan(u) {
  const pasangan = namaPasangan(u);
  const dasar = tautanUndangan(u.slug);
  const nama = h('input', { id: 'nama-tamu-bagikan', type: 'text', maxlength: 80, placeholder: 'Contoh: Budi Santoso', autocomplete: 'off' });
  const keluaran = h('input', { id: 'tautan-tamu', type: 'text', readonly: true, value: dasar, 'aria-label': 'Tautan undangan untuk tamu' });
  const wa = h('a', { id: 'kirim-wa', class: 'tombol', target: '_blank', rel: 'noopener', href: '#' }, 'Kirim via WhatsApp ', h('span', { class: 'panah', 'aria-hidden': 'true' }, '→'));
  const salin = h('button', { type: 'button', class: 'tombol tombol-garis', dataset: { salin: dasar } }, 'Salin tautan');

  function perbarui() {
    const namaTamu = nama.value.trim();
    const tautan = namaTamu ? `${dasar}?to=${encodeURIComponent(namaTamu)}` : dasar;
    keluaran.value = tautan;
    salin.dataset.salin = tautan;
    const teks = `Undangan pernikahan ${pasangan}${namaTamu ? ` untuk ${namaTamu}` : ''}: ${tautan}`;
    wa.href = `https://wa.me/?text=${encodeURIComponent(teks)}`;
  }
  nama.addEventListener('input', perbarui);
  perbarui();

  return h('div', { class: 'panel', id: 'bagikan', style: 'margin-top: 24px' },
    h('div', { class: 'panel-kepala' }, h('h2', null, 'Bagikan ke tamu'),
      h('span', { class: 'kecil redup' }, 'Tautan bisa disesuaikan dengan nama tamu')),
    h('div', { class: 'panel-isi bagikan-isi' },
      bidang({
        id: 'nama-tamu-bagikan', label: 'Nama tamu (opsional)', kendali: nama,
        petunjuk: 'Nama ini tampil di sampul undangan tamu sebagai "Kepada Yth."',
      }),
      bidang({
        id: 'tautan-tamu', label: 'Tautan undangan', kendali: keluaran,
        petunjuk: 'Salin atau kirim lewat WhatsApp. Pratinjau tautan di WhatsApp memakai nama mempelai dan foto galeri pertama.',
      }),
      h('div', { class: 'bagikan-aksi' }, wa, salin)
    )
  );
}

async function panelRsvp(undanganId) {
  const wadah = h('div', { class: 'panel', id: 'rsvp', style: 'margin-top: 24px' });
  wadah.append(h('div', { class: 'panel-kepala' }, h('h2', null, 'RSVP & ucapan tamu')), h('div', { class: 'panel-isi' }, keadaanMemuat('Memuat RSVP…')));
  try {
    const data = await api(`/app/api/undangan/${encodeURIComponent(undanganId)}/rsvp`);
    const r = data.ringkasan;
    const unduh = h('a', { id: 'unduh-rsvp', class: 'tombol tombol-garis tombol-kecil', href: `/app/api/undangan/${encodeURIComponent(undanganId)}/rsvp.csv`, download: '' }, 'Unduh CSV');
    wadah.replaceChildren(
      h('div', { class: 'panel-kepala' }, h('h2', null, 'RSVP & ucapan tamu'),
        h('div', { class: 'panel-kepala-kanan' },
          h('span', { class: 'kecil redup' }, `${r.hadir} hadir · ${r.total_tamu} orang · ${r.tidak_hadir} tidak hadir`),
          unduh)),
      data.daftar.length
        ? h('div', { class: 'tabel-gulir' }, h('table', { class: 'tabel' },
          h('thead', null, h('tr', null, h('th', null, 'Nama'), h('th', null, 'Kehadiran'), h('th', null, 'Ucapan'), h('th', null, 'Dikirim'))),
          h('tbody', null, data.daftar.map((x) => h('tr', null,
            h('td', null, x.nama),
            h('td', null, x.kehadiran === 'hadir' ? `Hadir · ${x.jumlah_tamu} orang` : 'Tidak hadir'),
            h('td', { style: 'white-space: normal; min-width: 220px; text-align: left' }, x.ucapan || '—'),
            h('td', { style: 'text-align: left' }, tanggalPendek(x.dibuat_pada))
          )))
        ))
        : h('div', { class: 'panel-isi' }, h('p', { class: 'redup', style: 'margin:0' }, 'Belum ada tamu yang mengirim RSVP. Bagikan tautan undanganmu agar tamu bisa mengonfirmasi kehadiran.'))
    );
  } catch (err) {
    wadah.replaceChildren(h('div', { class: 'panel-kepala' }, h('h2', null, 'RSVP & ucapan tamu')), h('div', { class: 'panel-isi' }, keadaanGalat(err.message || 'RSVP belum bisa dimuat.')));
  }
  return wadah;
}

async function mulai() {
  pengguna = await penggunaSaatIni();
  if (!wajibMasuk(pengguna, 'pelanggan')) return;
  const akar = document.getElementById('dashboard-akar');
  akar.before(await pasangKepala({ aktif: '' }));
  akar.replaceChildren(keadaanMemuat('Memuat dashboard…'));
  mulaiGerak();

  try {
    const [k, semuaUndangan, semuaPesanan] = await Promise.all([
      api('/app/api/publik/katalog'),
      api('/app/api/undangan'),
      api('/app/api/pesanan'),
    ]);
    katalog = k;
    const undangan = semuaUndangan.undangan || [];
    const pesanan = semuaPesanan.pesanan || [];
    const pilihan = PARAM.get('undangan');
    const sorot = undangan.find((u) => u.id === pilihan) || null;

    const totalHadir = undangan.reduce((n, u) => n + ((u.ringkasan_rsvp && u.ringkasan_rsvp.hadir) || 0), 0);
    const totalTamu = undangan.reduce((n, u) => n + ((u.ringkasan_rsvp && u.ringkasan_rsvp.total_tamu) || 0), 0);
    const aktif = undangan.filter((u) => u.status === 'aktif').length;

    const tombolBaru = h('a', { class: 'tombol', href: '/galeri' }, 'Buat undangan baru ', h('span', { class: 'panah', 'aria-hidden': 'true' }, '→'));
    const kepala = h('div', { class: 'dashboard-kepala' },
      h('p', { class: 'etiket' }, 'Dashboard'),
      h('div', { class: 'kerja-kepala-baris' },
        h('div', null,
          h('h1', null, 'Halo, ', h('em', null, pengguna.nama.split(' ')[0] + '.')),
          h('p', null, 'Kelola undangan, pantau pesanan, dan lihat konfirmasi tamu di satu tempat.')
        ),
        tombolBaru
      )
    );

    const angka = h('div', { class: 'ringkasan-angka', 'data-reveal': '' },
      h('div', null, h('b', { 'data-hitung': String(undangan.length) }, String(undangan.length)), h('span', null, 'Undangan')),
      h('div', null, h('b', { 'data-hitung': String(aktif) }, String(aktif)), h('span', null, 'Sedang aktif')),
      h('div', null, h('b', { 'data-hitung': String(totalHadir) }, String(totalHadir)), h('span', null, 'Tamu hadir')),
      h('div', null, h('b', { 'data-hitung': String(totalTamu) }, String(totalTamu)), h('span', null, 'Total orang'))
    );

    const daftarUndangan = undangan.length
      ? h('div', { class: 'kisi-undangan' }, undangan.map(kartuUndangan))
      : h('div', { class: 'panel' }, h('div', { class: 'panel-isi' },
        keadaanKosong('Belum ada undangan', 'Mulai dari galeri templat: pilih suasana yang paling terasa seperti kalian, lalu isi undangan sambil melihat pratinjaunya.',
          h('div', { style: 'display:flex; gap:12px; justify-content:center; flex-wrap:wrap; margin-top:16px' },
            h('a', { class: 'tombol', href: '/galeri' }, 'Buka galeri templat'),
            h('a', { class: 'tombol tombol-garis', href: '/#harga' }, 'Lihat paket & harga')))
      ));

    akar.replaceChildren(...[
      kepala,
      angka,
      h('div', { class: 'kepala-bagian', style: 'margin-bottom: 16px; display:flex; flex-wrap:wrap; align-items:end; justify-content:space-between; gap:12px' },
        h('div', null, h('p', { class: 'etiket' }, 'Undangan saya'), h('h2', { style: 'margin:0' }, 'Undanganmu')),
        undangan.length ? h('button', { type: 'button', class: 'tombol tombol-garis tombol-kecil', id: 'muat-ulang' }, 'Muat ulang status') : null
      ),
      daftarUndangan,
      sorot && sorot.status === 'aktif' ? panelBagikan(sorot) : null,
      sorot ? await panelRsvp(sorot.id) : null,
      h('div', { style: 'margin-top: 32px' }, daftarPesanan(pesanan))
    ].filter(Boolean));

    const muatUlang = document.getElementById('muat-ulang');
    if (muatUlang) muatUlang.addEventListener('click', () => location.reload());
    segarkanGerak(akar);

    akar.addEventListener('click', async (e) => {
      const salin = e.target.closest('[data-salin]');
      if (!salin) return;
      try {
        await navigator.clipboard.writeText(salin.dataset.salin);
        beritahu('Tautan undangan disalin. Tempel di WhatsApp atau media sosial.');
      } catch {
        beritahu('Tidak bisa menyalin otomatis. Buka undangan lalu salin tautan dari bilah alamat.', { galat: true });
      }
    });
  } catch (err) {
    akar.replaceChildren(keadaanGalat(err.message || 'Dashboard belum bisa dimuat.', h('button', { class: 'tombol tombol-garis', type: 'button', on: { click: () => location.reload() } }, 'Muat ulang')));
  }
}

mulai();
