/* ===== ACARA: jadwal, lokasi, peta, dan simpan ke kalender ===== */
import { h } from '../inti/elemen.js';
import { simpanKalender } from '../inti/kalender.js';

const LABEL_KALENDER = 'Simpan ke Kalender';

export function buatAcara(data) {
  const peta = h('a', {
    class: 'tombol',
    id: 'peta',
    target: '_blank',
    rel: 'noopener',
    href: 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(data.lokasi),
  }, 'Buka Google Maps');

  const tombolKalender = h('button', { type: 'button', id: 'kalender' }, LABEL_KALENDER);
  if (!data.kalender.length) tombolKalender.hidden = true;

  let sibuk = false;
  tombolKalender.addEventListener('click', async () => {
    if (sibuk) return;
    sibuk = true;
    let pesan = '';
    try { pesan = await simpanKalender(data); } catch (e) { pesan = ''; }
    sibuk = false;
    if (!pesan) return; // mis. tamu menutup lembar bagikan
    tombolKalender.textContent = pesan;
    setTimeout(() => { tombolKalender.textContent = LABEL_KALENDER; }, 2600);
  });

  const el = h('section', { 'data-reveal': '' },
    h('h2', null, 'Acara'),
    h('p', null, data.tanggal),
    h('p', null,
      h('strong', null, data.akad.label), ' ', h('span', null, data.akad.jam),
      h('br'),
      h('strong', null, data.resepsi.label), ' ', h('span', null, data.resepsi.jam)
    ),
    h('p', null, data.lokasi),
    peta,
    h('div', { class: 'aksi' }, tombolKalender)
  );

  return { el, tombolKalender };
}
