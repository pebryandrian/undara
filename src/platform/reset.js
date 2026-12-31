/* Halaman atur ulang kata sandi: membaca token dari ?token= lalu menyimpan kata sandi baru. */
import { api } from './api.js';
import { h, bidang, aturGalatBidang, tombolSibuk } from './ui.js';
import { mulaiGerak } from './gerak.js';

const PARAM = new URLSearchParams(location.search);
const token = PARAM.get('token') || '';
const kotak = document.getElementById('kotak-reset');

function tampil(judul, lede, isi) {
  kotak.replaceChildren(
    h('h2', { id: 'judul-reset', style: 'margin-bottom: 8px; font-size: clamp(2rem, 3.2vw, 2.6rem)' }, judul),
    h('p', { class: 'redup', style: 'margin-bottom: 24px' }, lede),
    isi
  );
  kotak.classList.add('tampak', 'data-masuk');
}

function tampilSukses(pesan) {
  tampil('Kata sandi berhasil diganti', pesan || 'Silakan masuk dengan kata sandi baru.', h('div', null,
    h('a', { class: 'tombol tombol-penuh', href: '/masuk?reset=1', id: 'ke-masuk-baru' }, 'Masuk dengan kata sandi baru')
  ));
}

function tampilTidakBerlaku(pesan) {
  tampil('Tautan reset tidak berlaku', pesan || 'Tautan reset kata sandi tidak valid atau sudah kedaluwarsa.', h('div', null,
    h('p', null, 'Minta tautan baru dari halaman lupa kata sandi.'),
    h('a', { class: 'tombol tombol-penuh', href: '/masuk?mode=lupa', id: 'minta-tautan-baru' }, 'Minta tautan baru')
  ));
}

function tampilForm() {
  const sandi = h('input', { id: 'sandi', name: 'sandi', type: 'password', autocomplete: 'new-password', required: true, minlength: 8, placeholder: 'Minimal 8 karakter' });
  const ulang = h('input', { id: 'sandi-ulang', name: 'sandi_ulang', type: 'password', autocomplete: 'new-password', required: true, minlength: 8, placeholder: 'Ulangi kata sandi baru' });
  const galat = h('div', { class: 'bidang-galat', role: 'alert', hidden: true });
  const tombol = h('button', { class: 'tombol tombol-penuh', type: 'submit' }, 'Simpan kata sandi baru');
  const form = h('form', { id: 'form-reset-sandi', novalidate: true },
    galat,
    bidang({ id: 'sandi', label: 'Kata sandi baru', kendali: sandi, petunjuk: 'Minimal 8 karakter. Gunakan kombinasi yang tidak mudah ditebak.' }),
    bidang({ id: 'sandi-ulang', label: 'Ulangi kata sandi baru', kendali: ulang }),
    tombol,
    h('p', { class: 'kecil redup', style: 'margin-top: 16px; text-align: center' }, h('a', { href: '/masuk' }, 'Kembali ke halaman masuk'))
  );
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    galat.hidden = true;
    aturGalatBidang(form);
    const salah = {};
    if (sandi.value.length < 8) salah.sandi = 'Kata sandi baru minimal 8 karakter.';
    if (ulang.value !== sandi.value) salah.sandi_ulang = 'Ulangi kata sandi baru dengan sama.';
    if (Object.keys(salah).length) {
      aturGalatBidang(form, salah);
      galat.textContent = 'Ada isian yang perlu diperbaiki. Periksa tanda di bawah kolom terkait.';
      galat.hidden = false;
      return;
    }
    tombolSibuk(tombol, true, 'Menyimpan…');
    try {
      const data = await api('/app/api/auth/reset-sandi', { metode: 'POST', body: { token, sandi: sandi.value } });
      tampilSukses(data.pesan);
    } catch (err) {
      if (err.data && err.data.kolom === 'token') { tampilTidakBerlaku(err.message); return; }
      galat.textContent = err.message;
      galat.hidden = false;
      if (err.data && err.data.kolom) aturGalatBidang(form, { [err.data.kolom]: err.message });
      tombolSibuk(tombol, false);
    }
  });
  tampil('Buat kata sandi baru', 'Masukkan kata sandi baru untuk akun Undara-mu.', form);
  sandi.focus({ preventScroll: true });
}

mulaiGerak();
if (!token) {
  tampilTidakBerlaku('Tautan reset kata sandi tidak lengkap. Minta tautan baru dari halaman lupa kata sandi.');
} else {
  tampilForm();
}
