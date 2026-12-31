/* Panel keamanan akun: ganti kata sandi (dipakai dashboard pelanggan & admin). */
import { api } from './api.js';
import { h, bidang, aturGalatBidang, tombolSibuk, beritahu } from './ui.js';

export function panelGantiSandi({ id = 'keamanan' } = {}) {
  const lama = h('input', { id: 'sandi-lama', name: 'sandi_lama', type: 'password', autocomplete: 'current-password', required: true, placeholder: 'Kata sandi saat ini' });
  const baru = h('input', { id: 'sandi-baru', name: 'sandi_baru', type: 'password', autocomplete: 'new-password', required: true, minlength: 8, placeholder: 'Minimal 8 karakter' });
  const ulang = h('input', { id: 'sandi-ulang', name: 'sandi_ulang', type: 'password', autocomplete: 'new-password', required: true, minlength: 8, placeholder: 'Ulangi kata sandi baru' });
  const galat = h('div', { class: 'bidang-galat', role: 'alert', hidden: true });
  const info = h('div', { class: 'bidang-info', role: 'status', hidden: true });
  const tombol = h('button', { type: 'submit', class: 'tombol' }, 'Ganti kata sandi');
  const form = h('form', { id: 'form-ganti-sandi', class: 'form-akun', novalidate: true },
    galat,
    info,
    bidang({ id: 'sandi-lama', label: 'Kata sandi saat ini', kendali: lama }),
    bidang({
      id: 'sandi-baru', label: 'Kata sandi baru', kendali: baru,
      petunjuk: 'Minimal 8 karakter. Setelah diganti, semua sesi di perangkat lain otomatis dikeluarkan.',
    }),
    bidang({ id: 'sandi-ulang', label: 'Ulangi kata sandi baru', kendali: ulang }),
    tombol
  );

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    galat.hidden = true;
    info.hidden = true;
    aturGalatBidang(form);
    const salah = {};
    if (!lama.value) salah.sandi_lama = 'Kata sandi saat ini wajib diisi.';
    if (baru.value.length < 8) salah.sandi_baru = 'Kata sandi baru minimal 8 karakter.';
    if (ulang.value !== baru.value) salah.sandi_ulang = 'Ulangi kata sandi baru dengan sama.';
    if (Object.keys(salah).length) {
      aturGalatBidang(form, salah);
      galat.textContent = 'Ada isian yang perlu diperbaiki. Periksa tanda di bawah kolom terkait.';
      galat.hidden = false;
      return;
    }
    tombolSibuk(tombol, true, 'Menyimpan…');
    try {
      const data = await api('/app/api/auth/ganti-sandi', { metode: 'POST', body: { sandi_lama: lama.value, sandi_baru: baru.value } });
      form.reset();
      info.textContent = data.pesan || 'Kata sandi berhasil diganti.';
      info.hidden = false;
      beritahu('Kata sandi berhasil diganti.');
    } catch (err) {
      galat.textContent = err.message;
      galat.hidden = false;
      if (err.data && err.data.kolom) aturGalatBidang(form, { [err.data.kolom]: err.message });
    } finally {
      tombolSibuk(tombol, false);
    }
  });

  return h('div', { class: 'panel', id, style: 'margin-top: 24px' },
    h('div', { class: 'panel-kepala' }, h('h2', null, 'Keamanan akun'), h('span', { class: 'kecil redup' }, 'Ganti kata sandi')),
    h('div', { class: 'panel-isi' }, form)
  );
}
