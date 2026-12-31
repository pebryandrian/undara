/* Halaman verifikasi email: membaca token dari ?token= lalu mengonfirmasi ke server. */
import { api } from './api.js';
import { h } from './ui.js';
import { mulaiGerak } from './gerak.js';

const PARAM = new URLSearchParams(location.search);
const token = PARAM.get('token') || '';
const kotak = document.getElementById('kotak-verifikasi');

function tampil(judul, lede, isi) {
  kotak.replaceChildren(
    h('h2', { id: 'judul-verifikasi', style: 'margin-bottom: 8px; font-size: clamp(2rem, 3.2vw, 2.6rem)' }, judul),
    h('p', { class: 'redup', style: 'margin-bottom: 24px' }, lede),
    isi,
  );
  kotak.classList.add('tampak', 'data-masuk');
}

function tampilSukses(pesan) {
  tampil('Email berhasil diverifikasi', pesan || 'Terima kasih. Email akun Undaramu sudah terverifikasi.', h('div', null,
    h('a', { class: 'tombol tombol-penuh', href: '/dashboard', id: 'ke-dashboard' }, 'Buka dashboard')
  ));
}

function tampilTidakBerlaku(pesan) {
  tampil('Tautan verifikasi tidak berlaku', pesan || 'Tautan verifikasi email tidak valid atau sudah kedaluwarsa.', h('div', null,
    h('p', null, 'Masuk ke dashboard lalu tekan "Kirim ulang email verifikasi" untuk mendapatkan tautan baru.'),
    h('a', { class: 'tombol tombol-penuh', href: '/dashboard', id: 'ke-dashboard-lagi' }, 'Ke dashboard')
  ));
}

mulaiGerak();
if (!token) {
  tampilTidakBerlaku('Tautan verifikasi email tidak lengkap. Minta tautan baru dari dashboard.');
} else {
  tampil('Memverifikasi email…', 'Sebentar, kami memeriksa tautan verifikasimu.', h('p', { class: 'redup' }, 'Memuat…'));
  api('/app/api/auth/verifikasi-email', { metode: 'POST', body: { token } })
    .then((data) => tampilSukses(data.pesan))
    .catch((err) => {
      if (err.data && err.data.kolom === 'token') { tampilTidakBerlaku(err.message); return; }
      tampil('Verifikasi belum berhasil', err.message || 'Terjadi kesalahan saat memverifikasi email.', h('div', null,
        h('p', null, 'Muat ulang halaman ini atau minta tautan baru dari dashboard.'),
        h('a', { class: 'tombol tombol-penuh', href: '/dashboard' }, 'Ke dashboard')
      ));
    });
}
