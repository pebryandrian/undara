/* ===== RSVP TERSIMPAN: formulir tamu tanpa akun ===== */
import { h } from '../inti/elemen.js';

export function buatRsvpTersimpan({ slug, namaTamu = '', kirim, awal = null } = {}) {
  const nama = h('input', { id: 'nama', name: 'nama', autocomplete: 'name', maxlength: 80, required: true, placeholder: 'Nama kamu' });
  if (namaTamu) nama.value = namaTamu;
  const hadir = h('select', { id: 'hadir', name: 'kehadiran', required: true },
    h('option', { value: 'hadir' }, 'Insya Allah hadir'),
    h('option', { value: 'tidak_hadir' }, 'Mendoakan dari jauh')
  );
  const jumlahBidang = h('div', { class: 'bidang-tamu' },
    h('label', { for: 'jumlah' }, 'Jumlah tamu (termasuk kamu)'),
    h('select', { id: 'jumlah', name: 'jumlah_tamu' },
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => h('option', { value: String(n) }, `${n} orang`))
    )
  );
  const ucapan = h('textarea', { id: 'ucapan', name: 'ucapan', rows: 3, maxlength: 500, placeholder: 'Ucapan dan doa untuk mempelai' });
  const pesanGalat = h('p', { class: 'galat-tamu', role: 'alert', hidden: true });
  const pesanSukses = h('div', { class: 'sukses-tamu', role: 'status', hidden: true });
  const tombol = h('button', { type: 'submit' }, 'Kirim konfirmasi');

  const form = h('form', { id: 'rsvp', class: 'form-tamu', novalidate: true },
    h('div', { class: 'bidang-tamu' }, h('label', { for: 'nama' }, 'Nama'), nama),
    h('div', { class: 'bidang-tamu' }, h('label', { for: 'hadir' }, 'Kehadiran'), hadir),
    jumlahBidang,
    h('div', { class: 'bidang-tamu' }, h('label', { for: 'ucapan' }, 'Ucapan (boleh dikosongkan)'), ucapan),
    pesanGalat,
    tombol,
    pesanSukses
  );

  function perbaruiJumlah() {
    jumlahBidang.hidden = hadir.value !== 'hadir';
  }
  hadir.addEventListener('change', perbaruiJumlah);
  perbaruiJumlah();

  function tampilSukses(rsvp, ringkasan) {
    form.querySelectorAll('.bidang-tamu, button[type="submit"]').forEach((el) => { el.hidden = true; });
    pesanGalat.hidden = true;
    pesanSukses.hidden = false;
    pesanSukses.replaceChildren(
      h('strong', null, 'Terima kasih, ' + rsvp.nama + '.'),
      h('span', null, rsvp.kehadiran === 'hadir'
        ? `Konfirmasi kehadiranmu (${rsvp.jumlah_tamu} orang) sudah tercatat.`
        : 'Doa dan ucapanmu sudah tercatat.'),
      ringkasan ? h('small', null, `Tercatat ${ringkasan.hadir} tamu hadir · ${ringkasan.total_tamu} orang · ${ringkasan.tidak_hadir} mendoakan dari jauh`) : null
    );
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    pesanGalat.hidden = true;
    const data = {
      nama: nama.value.trim(),
      kehadiran: hadir.value,
      jumlah_tamu: hadir.value === 'hadir' ? Number(jumlah.value) : 0,
      ucapan: ucapan.value.trim(),
    };
    if (!data.nama) { pesanGalat.textContent = 'Tulis namamu dulu, ya.'; pesanGalat.hidden = false; nama.focus(); return; }
    if (typeof kirim !== 'function') { pesanGalat.textContent = 'Formulir belum siap. Muat ulang halaman lalu coba lagi.'; pesanGalat.hidden = false; return; }
    tombol.disabled = true;
    const teksAsli = tombol.textContent;
    tombol.textContent = 'Mengirim…';
    try {
      const hasil = await kirim(data);
      tampilSukses(hasil.rsvp, hasil.ringkasan);
      if (typeof awal?.saatSukses === 'function') awal.saatSukses(hasil);
    } catch (err) {
      pesanGalat.textContent = (err && err.message) || 'Konfirmasi belum terkirim. Periksa koneksi lalu coba lagi.';
      pesanGalat.hidden = false;
      tombol.disabled = false;
      tombol.textContent = teksAsli;
    }
  });

  return { el: form, form, nama };
}
