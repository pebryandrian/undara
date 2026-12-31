/* ===== PENUTUP ===== */
import { h } from '../inti/elemen.js';

export function buatPenutup(data) {
  const tombol = h('button', { type: 'button', id: 'bagikan-undangan' }, 'Bagikan undangan');
  tombol.addEventListener('click', async () => {
    const url = location.origin + location.pathname;
    const judul = document.title || 'Undangan Pernikahan';
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: judul, url });
        return;
      } catch (e) {
        if (e && e.name === 'AbortError') return;
      }
    }
    window.open('https://wa.me/?text=' + encodeURIComponent(`${judul}: ${url}`), '_blank', 'noopener');
  });

  return {
    el: h('section', { class: 'penutup', 'data-reveal': '' },
      h('p', null, 'Terima kasih.', h('br'), h('small', null, data.catatan)),
      h('p', { class: 'penutup-bagikan' }, tombol)
    ),
  };
}
