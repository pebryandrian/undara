/* ===== RSVP: konfirmasi kehadiran lewat WhatsApp ===== */
import { h } from '../inti/elemen.js';

export function buatRsvp(data, { namaTamu = '' } = {}) {
  const nama = h('input', { id: 'nama', 'aria-label': 'Nama', placeholder: 'Nama', required: true });
  if (namaTamu) nama.value = namaTamu;

  const hadir = h('select', { id: 'hadir', 'aria-label': 'Kehadiran' },
    h('option', null, 'Hadir'),
    h('option', null, 'Belum bisa hadir')
  );
  const ucapan = h('textarea', { id: 'ucapan', 'aria-label': 'Ucapan', rows: 3, placeholder: 'Ucapan dan doa' });
  const tautanWa = h('a', { id: 'wa', target: '_blank', rel: 'noopener', hidden: true },
    'Ketuk di sini jika WhatsApp tidak terbuka');

  const form = h('form', { id: 'rsvp' },
    nama,
    hadir,
    ucapan,
    h('button', { type: 'submit' }, 'Lanjut ke WhatsApp')
  );

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const pesan = `Halo, saya ${nama.value}.\nKehadiran: ${hadir.value}\nUcapan: ${ucapan.value}`;
    const url = 'https://wa.me/' + data.kontak.nomorWA + '?text=' + encodeURIComponent(pesan);
    tautanWa.href = url;
    tautanWa.hidden = false;
    window.open(url, '_blank');
  });

  const el = h('section', { 'data-reveal': '' },
    h('h2', null, 'Konfirmasi Kehadiran'),
    form,
    h('p', { class: 'tautan-cadangan' }, tautanWa)
  );

  return { el, nama };
}
