/* ===== AMPLOP DIGITAL: rekening & tombol salin ===== */
import { h } from '../inti/elemen.js';

export function buatAmplop(data) {
  const rekening = h('strong', { id: 'rek', class: 'rekening' }, data.amplop.rekening);
  const tombol = h('button', { type: 'button', id: 'salin' }, 'Salin nomor');

  tombol.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(data.amplop.rekening);
      tombol.textContent = 'Tersalin';
    } catch (e) {
      try {
        const pilihan = window.getSelection();
        pilihan.selectAllChildren(rekening);
      } catch (e2) { /* biarkan teks tetap terlihat */ }
      tombol.textContent = 'Tekan lama untuk menyalin';
    }
  });

  const el = h('section', { 'data-reveal': '' },
    h('h2', null, 'Amplop Digital'),
    h('p', null, 'Doa restu Anda sudah sangat berarti.'),
    h('p', null,
      h('span', null, data.amplop.bank), h('br'),
      rekening, h('br'),
      'a.n. ', h('span', null, data.amplop.pemilik)
    ),
    tombol
  );

  return { el, tombol };
}
