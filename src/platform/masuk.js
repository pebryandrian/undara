/* Halaman masuk & daftar. Setelah berhasil, kembali ke ?lanjut= atau dashboard. */
import { api, penggunaSaatIni } from './api.js';
import { h, bidang, aturGalatBidang, tombolSibuk } from './ui.js';
import { mulaiGerak } from './gerak.js';

const PARAM = new URLSearchParams(location.search);
const lanjutAman = (() => {
  const l = PARAM.get('lanjut') || '';
  // Hanya izinkan jalur internal agar tidak menjadi open redirect.
  if (!l.startsWith('/') || l.startsWith('//') || l.includes('\\')) return '';
  return l;
})();

function tujuanSetelahMasuk(pengguna) {
  if (lanjutAman) return lanjutAman;
  return pengguna.peran === 'admin' ? '/admin' : '/dashboard';
}

function bagianMasuk(awalEmail = '', info = '') {
  const email = h('input', { id: 'email', name: 'email', type: 'email', autocomplete: 'email', required: true, value: awalEmail, placeholder: 'nama@contoh.com' });
  const sandi = h('input', { id: 'sandi', name: 'sandi', type: 'password', autocomplete: 'current-password', required: true, placeholder: 'Kata sandi' });
  const galat = h('div', { class: 'bidang-galat', role: 'alert', hidden: true });
  const tombol = h('button', { class: 'tombol tombol-penuh', type: 'submit' }, 'Masuk ke akun');
  const form = h('form', { novalidate: true, id: 'form-masuk' },
    info ? h('div', { class: 'bidang-info', role: 'status' }, info) : null,
    galat,
    bidang({ id: 'email', label: 'Email', kendali: email }),
    bidang({ id: 'sandi', label: 'Kata sandi', kendali: sandi }),
    h('p', { class: 'kecil', style: 'margin: -8px 0 18px; text-align: right' }, h('a', { href: '/masuk?mode=lupa', id: 'tautan-lupa-sandi' }, 'Lupa kata sandi?')),
    tombol,
    h('p', { class: 'kecil redup', style: 'margin-top: 16px; text-align:center' }, 'Belum punya akun? ', h('a', { href: '/masuk?mode=daftar' + (lanjutAman ? '&lanjut=' + encodeURIComponent(lanjutAman) : '') }, 'Daftar sekarang'))
  );
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    galat.hidden = true;
    aturGalatBidang(form);
    if (!email.value.trim() || !sandi.value) {
      galat.textContent = 'Isi email dan kata sandi terlebih dahulu.';
      galat.hidden = false;
      return;
    }
    tombolSibuk(tombol, true, 'Memeriksa…');
    try {
      const data = await api('/app/api/auth/masuk', { metode: 'POST', body: { email: email.value.trim(), sandi: sandi.value } });
      location.href = tujuanSetelahMasuk(data.pengguna);
    } catch (err) {
      galat.textContent = err.message;
      galat.hidden = false;
      if (err.data && err.data.kolom) aturGalatBidang(form, { [err.data.kolom]: err.message });
      tombolSibuk(tombol, false);
    }
  });
  return form;
}

/* Lupa kata sandi: kirim email berisi tautan reset. Jawaban server selalu sama untuk email
   terdaftar/tidak; di mode pengembangan tautan reset ikut ditampilkan agar bisa dicoba lokal. */
function bagianLupa() {
  const bungkus = h('div', { id: 'panel-lupa' });
  const email = h('input', { id: 'email', name: 'email', type: 'email', autocomplete: 'email', required: true, placeholder: 'nama@contoh.com' });
  const galat = h('div', { class: 'bidang-galat', role: 'alert', hidden: true });
  const tombol = h('button', { class: 'tombol tombol-penuh', type: 'submit' }, 'Kirim tautan reset');
  const form = h('form', { novalidate: true, id: 'form-lupa-sandi' },
    galat,
    bidang({ id: 'email', label: 'Email akun', kendali: email, petunjuk: 'Bila email terdaftar, kami kirim tautan untuk membuat kata sandi baru.' }),
    tombol,
    h('p', { class: 'kecil redup', style: 'margin-top: 16px; text-align: center' },
      h('a', { href: '/masuk', id: 'kembali-masuk' }, 'Kembali ke halaman masuk'))
  );
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    galat.hidden = true;
    aturGalatBidang(form);
    const nilai = email.value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nilai)) {
      galat.textContent = 'Format email belum benar. Contoh: nama@contoh.com';
      galat.hidden = false;
      aturGalatBidang(form, { email: galat.textContent });
      return;
    }
    tombolSibuk(tombol, true, 'Mengirim…');
    try {
      const data = await api('/app/api/auth/lupa-sandi', { metode: 'POST', body: { email: nilai } });
      const tautanDev = data.pratinjau && data.pratinjau.tautan;
      bungkus.replaceChildren(
        h('div', { class: 'bidang-info', role: 'status' }, data.pesan || 'Jika email terdaftar, tautan reset sudah dikirim.'),
        tautanDev ? h('div', { class: 'bidang-info', style: 'margin-top: 12px' },
          h('strong', null, 'Mode pengembangan. '), 'Email tidak benar-benar dikirim. ',
          h('a', { href: tautanDev, id: 'tautan-reset-dev' }, 'Buka tautan reset kata sandi')) : null,
        h('p', { style: 'margin-top: 16px' }, h('a', { class: 'tombol tombol-penuh', href: '/masuk' }, 'Kembali ke halaman masuk'))
      );
    } catch (err) {
      galat.textContent = err.message;
      galat.hidden = false;
      if (err.data && err.data.kolom) aturGalatBidang(form, { [err.data.kolom]: err.message });
      tombolSibuk(tombol, false);
    }
  });
  bungkus.append(form);
  return bungkus;
}

function bagianDaftar() {
  const nama = h('input', { id: 'nama', name: 'nama', autocomplete: 'name', required: true, maxlength: 80, placeholder: 'Nama lengkap' });
  const email = h('input', { id: 'email', name: 'email', type: 'email', autocomplete: 'email', required: true, placeholder: 'nama@contoh.com' });
  const sandi = h('input', { id: 'sandi', name: 'sandi', type: 'password', autocomplete: 'new-password', required: true, minlength: 8, placeholder: 'Minimal 8 karakter' });
  const setuju = h('input', { id: 'setuju', name: 'setuju', type: 'checkbox' });
  const galat = h('div', { class: 'bidang-galat', role: 'alert', hidden: true });
  const tombol = h('button', { class: 'tombol tombol-penuh', type: 'submit' }, 'Buat akun');
  const form = h('form', { novalidate: true, id: 'form-daftar' },
    galat,
    bidang({ id: 'nama', label: 'Nama lengkap', kendali: nama }),
    bidang({ id: 'email', label: 'Email', kendali: email, petunjuk: 'Dipakai untuk masuk dan menerima informasi pesanan.' }),
    bidang({ id: 'sandi', label: 'Kata sandi', kendali: sandi, petunjuk: 'Minimal 8 karakter. Gunakan kombinasi yang tidak mudah ditebak.' }),
          h('label', { class: 'pilihan-centang', for: 'setuju', style: 'margin-bottom: 20px' }, setuju, h('span', null, 'Saya setuju data akun ini disimpan untuk mengelola undangan dan pesanan saya.')),
    tombol,
    h('p', { class: 'kecil redup', style: 'margin-top: 16px; text-align:center' }, 'Sudah punya akun? ', h('a', { href: '/masuk' + (lanjutAman ? '?lanjut=' + encodeURIComponent(lanjutAman) : '') }, 'Masuk di sini'))
  );
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    galat.hidden = true;
    aturGalatBidang(form);
    const salah = {};
    if (nama.value.trim().length < 2) salah.nama = 'Nama lengkap minimal 2 karakter.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim())) salah.email = 'Format email belum benar. Contoh: nama@contoh.com';
    if (sandi.value.length < 8) salah.sandi = 'Kata sandi minimal 8 karakter.';
    if (Object.keys(salah).length) {
      aturGalatBidang(form, salah);
      galat.textContent = 'Ada isian yang perlu diperbaiki. Periksa tanda di bawah kolom terkait.';
      galat.hidden = false;
      return;
    }
    if (!setuju.checked) {
      galat.textContent = 'Centang persetujuan agar kami bisa menyimpan data akunmu.';
      galat.hidden = false;
      setuju.focus();
      return;
    }
    tombolSibuk(tombol, true, 'Membuat akun…');
    try {
      const data = await api('/app/api/auth/daftar', { metode: 'POST', body: { nama: nama.value.trim(), email: email.value.trim(), sandi: sandi.value, setuju: true } });
      location.href = tujuanSetelahMasuk(data.pengguna);
    } catch (err) {
      galat.textContent = err.message;
      galat.hidden = false;
      if (err.data && err.data.kolom) aturGalatBidang(form, { [err.data.kolom]: err.message });
      tombolSibuk(tombol, false);
    }
  });
  return form;
}

async function mulai() {
  const kotak = document.getElementById('kotak-auth');
  mulaiGerak();
  const sekarang = await penggunaSaatIni();
  if (sekarang) { location.replace(tujuanSetelahMasuk(sekarang)); return; }

  const modeAwal = PARAM.get('mode') === 'daftar' ? 'daftar' : PARAM.get('mode') === 'lupa' ? 'lupa' : 'masuk';
  let mode = modeAwal;
  const tabMasuk = h('button', { type: 'button', role: 'tab', id: 'tab-masuk', 'aria-controls': 'panel-auth' }, 'Masuk');
  const tabDaftar = h('button', { type: 'button', role: 'tab', id: 'tab-daftar', 'aria-controls': 'panel-auth' }, 'Daftar');
  const panel = h('div', { id: 'panel-auth', role: 'tabpanel' });
  const judul = h('h2', { id: 'judul-kotak', style: 'margin-bottom: 8px; font-size: clamp(2rem, 3.2vw, 2.6rem)' }, 'Selamat datang kembali');
  const lede = h('p', { class: 'redup', style: 'margin-bottom: 24px' }, 'Masuk untuk melanjutkan undanganmu.');

  function gambar() {
    tabMasuk.setAttribute('aria-selected', mode === 'masuk' ? 'true' : 'false');
    tabDaftar.setAttribute('aria-selected', mode === 'daftar' ? 'true' : 'false');
    panel.setAttribute('aria-labelledby', mode === 'daftar' ? 'tab-daftar' : mode === 'masuk' ? 'tab-masuk' : 'judul-kotak');
    if (mode === 'masuk') {
      judul.textContent = 'Selamat datang kembali';
      lede.textContent = 'Masuk untuk melanjutkan undanganmu.';
      const infoReset = PARAM.get('reset') === '1' ? 'Kata sandi berhasil diganti. Silakan masuk dengan kata sandi baru.' : '';
      panel.replaceChildren(bagianMasuk('', infoReset));
    } else if (mode === 'lupa') {
      judul.textContent = 'Lupa kata sandi';
      lede.textContent = 'Masukkan email akunmu. Kami kirim tautan untuk membuat kata sandi baru.';
      panel.replaceChildren(bagianLupa());
    } else {
      judul.textContent = 'Buat akun Undara';
      lede.textContent = 'Gratis membuat akun. Kamu membayar hanya saat memilih paket.';
      panel.replaceChildren(bagianDaftar());
    }
    const fokus = panel.querySelector('input');
    if (fokus) fokus.focus({ preventScroll: true });
  }
  tabMasuk.addEventListener('click', () => { mode = 'masuk'; gambar(); });
  tabDaftar.addEventListener('click', () => { mode = 'daftar'; gambar(); });

  kotak.replaceChildren(
    judul,
    lede,
    h('div', { class: 'tab-daftar', role: 'tablist', 'aria-label': 'Pilih masuk atau daftar' }, tabMasuk, tabDaftar),
    panel
  );
  kotak.classList.add('tampak', 'data-masuk');
  kotak.style.animation = 'turun .5s var(--kurva)';
  gambar();
  // Animasi masuk kolom kiri
  const sisi = document.querySelector('.auth-sisi');
  if (sisi) {
    sisi.querySelectorAll('h1, p, li').forEach((el, i) => {
      el.style.animation = `naik-sisi .9s var(--kurva) ${120 + i * 110}ms both`;
    });
  }
}

mulai();
