/* ===== KISAH KAMI: linimasa cerita pasangan =====
   Kosongkan "cerita": [] di data pelanggan untuk menyembunyikan bagian ini. */
import { h } from '../inti/elemen.js';

export function buatCerita(data) {
  const bagian = h('section', { 'data-reveal': '' }, h('h2', null, 'Kisah Kami'));
  if (!data.cerita.length) {
    bagian.hidden = true;
    return { el: bagian };
  }
  bagian.append(
    h('ol', { class: 'timeline' },
      data.cerita.map((c) => h('li', null, h('time', null, c.waktu), h('p', null, c.teks)))
    )
  );
  return { el: bagian };
}
