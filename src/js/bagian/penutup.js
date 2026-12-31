/* ===== PENUTUP ===== */
import { h } from '../inti/elemen.js';

export function buatPenutup(data) {
  return {
    el: h('p', { 'data-reveal': '' },
      'Terima kasih.', h('br'),
      h('small', null, data.catatan)
    ),
  };
}
