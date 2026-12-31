/* ===== PEMBUKA: pintu kawung, segel emas, nama, dan tamu undangan =====
   Modul ini hanya menyusun tampilan sampul. Alur membuka pintu (musik, kunci gulir,
   fokus) diatur di src/js/inti/mulai.js agar mudah dirawat. */
import { h, svg } from '../inti/elemen.js';

const RETAK = `
  <svg class="retak" viewBox="0 0 100 100" aria-hidden="true">
    <path pathLength="100" d="M52 0 L46 18 L55 31 L47 47 L57 60 L49 78 L53 100"/>
    <path pathLength="100" d="M47 47 L36 53 L31 64"/>
    <path pathLength="100" d="M55 31 L67 37 L72 49"/>
  </svg>`;

export function buatPembuka(data, { tamu = '' } = {}) {
  const inisial =
    (data.wanita.panggilan.charAt(0) || '') + '\u2009&\u2009' + (data.pria.panggilan.charAt(0) || '');

  const segel = h('div', { class: 'segel', 'aria-hidden': 'true' },
    h('i', { class: 'belah-kiri' }, inisial),
    h('i', { class: 'belah-kanan' }, inisial),
    svg(RETAK)
  );

  const namaTamu = h('strong', { id: 'tamu' }, tamu || 'Tamu Undangan');
  const tombol = h('button', { type: 'button', id: 'buka' }, 'Buka Undangan');

  const el = h('div', { class: 'sampul', id: 'sampul' },
    h('div', { class: 'pintu pintu-kiri' }),
    h('div', { class: 'pintu pintu-kanan' }),
    h('div', { class: 'sampul-depan' },
      h('div', { class: 'papan' },
        segel,
        h('p', null, 'Undangan Pernikahan'),
        h('h1', { class: 'nama-besar tulis' },
          h('span', null, data.wanita.panggilan),
          h('span', null, '& ' + data.pria.panggilan)
        ),
        h('p', null, 'Kepada Yth.', h('br'), namaTamu),
        tombol
      )
    )
  );

  return { el, tombol, namaTamu };
}
