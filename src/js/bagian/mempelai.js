/* ===== LENGKUNGAN & MEMPELAI: pembuka lengkung kawung & bagian kedua mempelai ===== */
import { h } from '../inti/elemen.js';

export function buatLengkung(data) {
  return {
    el: h('section', { class: 'pembuka' },
      h('div', { class: 'melati', 'aria-hidden': 'true' }, Array.from({ length: 7 }, () => h('i'))),
      h('div', { class: 'lengkung' },
        h('p', null, 'Kami akan menikah'),
        h('h2', { class: 'nama-besar tulis' },
          h('span', null, data.wanita.panggilan),
          h('span', null, '& ' + data.pria.panggilan)
        ),
        h('p', null, data.tanggal)
      )
    ),
  };
}

export function buatMempelai(data) {
  return {
    el: h('section', { 'data-reveal': '' },
      h('h2', null, 'Mempelai'),
      h('h3', null, data.wanita.nama),
      h('p', null, data.wanita.ortu),
      h('p', { class: 'nama-besar mempelai-ampel' }, '&'),
      h('h3', null, data.pria.nama),
      h('p', null, data.pria.ortu)
    ),
  };
}
