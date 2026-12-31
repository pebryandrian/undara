/* ===== HITUNG MUNDUR menuju hari bahagia ===== */
import { h } from '../inti/elemen.js';

const SATUAN = [['Hari', 86400], ['Jam', 3600], ['Menit', 60], ['Detik', 1]];

export function buatHitungMundur(data) {
  const kotak = h('div', { class: 'hitung' });
  const bagian = h('section', { 'data-reveal': '' },
    h('h2', null, 'Menuju Hari Bahagia'),
    kotak
  );

  const target = new Date(data.waktu).getTime();

  function tick() {
    let s = isNaN(target) ? 0 : Math.max(0, Math.floor((target - Date.now()) / 1000));
    kotak.replaceChildren(...SATUAN.map(([label, n]) => {
      const v = Math.floor(s / n);
      s %= n;
      return h('div', null, h('b', null, v), label);
    }));
  }

  tick();
  setInterval(tick, 1000);
  return { el: bagian };
}
