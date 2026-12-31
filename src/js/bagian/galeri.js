/* ===== GALERI: geser, titik, dan perbesar foto =====
   Bagian ini terdiri dari:
   - strip foto yang bisa digeser (satu foto per layar, scroll-snap)
   - tombol panah, titik penunjuk, dan dukungan tombol arah papan ketik
   - dialog layar penuh untuk memperbesar (zoom 2,4x, geser, klik ganda, usap)
   Peramban lama tanpa scroll-snap otomatis memakai kisi 2 kolom. */
import { h, $ } from '../inti/elemen.js';
import { alamatAset } from '../inti/aset.js';
import { gerakAktif } from '../inti/gerak.js';

export function buatGaleri(data) {
  const daftar = data.galeri.map((g) => ({ src: alamatAset(g.src), alt: g.alt }));
  const bagian = h('section', { 'data-reveal': '' }, h('h2', null, 'Galeri'));
  if (!daftar.length) {
    bagian.hidden = true;
    return { el: bagian };
  }
  const n = daftar.length;
  const presisi = !!(window.CSS && CSS.supports && CSS.supports('scroll-snap-type', 'x mandatory'));

  const trek = h('div', { class: 'galeri-trek', id: 'galeri-trek', role: 'group', 'aria-label': 'Geser untuk melihat foto lain' });
  const titikWadah = h('div', { class: 'titik', id: 'galeri-titik', role: 'group', 'aria-label': 'Pilih foto' });
  const info = h('p', { class: 'galeri-info', id: 'galeri-info', 'aria-live': 'polite' });
  const prev = h('button', { type: 'button', id: 'galeri-prev', 'aria-label': 'Foto sebelumnya' }, '\u2190');
  const next = h('button', { type: 'button', id: 'galeri-next', 'aria-label': 'Foto berikutnya' }, '\u2192');
  const nav = h('div', { class: 'galeri-nav' }, prev, titikWadah, next);
  const wadah = h('div', { class: 'galeri', id: 'galeri', role: 'region', 'aria-roledescription': 'galeri', 'aria-label': 'Galeri foto', tabIndex: 0 }, trek, nav, info);

  function placeholder(g, i) {
    const teks = [g.alt];
    if (!g.src) teks.push(h('small', null, 'Contoh foto'));
    return h('span', { class: 'foto-kosong' }, teks);
  }

  function isiSlide(g, i) {
    const isi = g.src
      ? h('img', {
          class: 'foto', src: g.src, alt: g.alt, decoding: 'async', loading: i ? 'lazy' : 'eager',
          on: { error: (e) => e.target.replaceWith(placeholder(g, i)) },
        })
      : placeholder(g, i);
    let tombol;
    tombol = h('button', { type: 'button', 'aria-label': 'Perbesar foto ' + (i + 1) + ' dari ' + n, on: { click: () => buka(i, tombol) } }, isi);
    return tombol;
  }

  if (presisi) {
    daftar.forEach((g, i) => trek.append(h('figure', { class: 'galeri-slide' }, isiSlide(g, i))));
  } else {
    // Peramban lama tanpa scroll-snap: tampilkan semua foto dalam kisi yang tetap bisa diperbesar
    trek.setAttribute('style', 'display:grid;grid-template-columns:1fr 1fr;gap:12px;overflow:visible;border:0;background:none');
    daftar.forEach((g, i) => trek.append(h('div', null, isiSlide(g, i))));
    nav.hidden = true;
    info.textContent = 'Ketuk foto untuk memperbesar.';
  }

  let aktif = -1;
  let mulaiX = null;
  let langkah = 0;
  const bulat = new Map();
  const jarak = () => {
    const s = trek.querySelector('.galeri-slide');
    return s ? s.getBoundingClientRect().width + 16 : trek.clientWidth;
  };

  function ke(i, halus) {
    if (n < 2) return;
    i = ((i % n) + n) % n;
    if (presisi) trek.scrollTo({ left: i * jarak(), behavior: halus && gerakAktif() ? 'smooth' : 'auto' });
  }

  function tandai(i) {
    if (i === aktif) return;
    aktif = i;
    bulat.forEach((b, k) => b.setAttribute('aria-current', k === i ? 'true' : 'false'));
    prev.disabled = i === 0;
    next.disabled = i === n - 1;
    info.textContent = 'Foto ' + (i + 1) + ' dari ' + n + (n > 1 ? ' \u00b7 geser atau ketuk untuk memperbesar' : ' \u00b7 ketuk untuk memperbesar');
  }

  if (presisi) {
    if (n > 1) {
      daftar.forEach((g, i) => {
        const b = h('button', { type: 'button', 'aria-label': 'Lihat foto ' + (i + 1), 'aria-current': 'false', on: { click: () => ke(i, true) } });
        bulat.set(i, b);
        titikWadah.append(b);
      });
      prev.onclick = () => ke(aktif - 1, true);
      next.onclick = () => ke(aktif + 1, true);
      let raf = 0;
      trek.addEventListener('scroll', () => {
        if (raf) return;
        raf = requestAnimationFrame(() => {
          raf = 0;
          const j = jarak();
          if (j > 0) tandai(Math.max(0, Math.min(n - 1, Math.round(trek.scrollLeft / j))));
        });
      }, { passive: true });
      trek.addEventListener('pointerdown', (e) => { mulaiX = e.clientX; langkah = trek.scrollLeft; }, { passive: true });
      trek.addEventListener('pointerup', (e) => {
        if (mulaiX === null || Math.abs(e.clientX - mulaiX) < 8) { mulaiX = null; langkah = 0; return; }
        // Geser satu foto per usapan, termasuk bila trek sudah mentok di ujung
        const geser = langkah - trek.scrollLeft;
        if (Math.abs(geser) > 4) ke(Math.round(geser / jarak()), true);
        mulaiX = null;
        langkah = 0;
      });
      trek.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowRight') { ke(aktif + 1, true); e.preventDefault(); }
        else if (e.key === 'ArrowLeft') { ke(aktif - 1, true); e.preventDefault(); }
      });
      window.addEventListener('resize', () => { ke(aktif < 0 ? 0 : aktif, false); if (aktif < 0) tandai(0); }, { passive: true });
      if (typeof ResizeObserver !== 'undefined') {
        const ro = new ResizeObserver(() => { if (trek.clientWidth && aktif >= 0) ke(aktif, false); });
        ro.observe(trek);
      }
      tandai(0);
    } else {
      prev.hidden = true;
      next.hidden = true;
      tandai(0);
    }
  }

  /* ---------- Perbesar foto (dialog) ---------- */
  const bingkai = h('div', { class: 'layar-foto-bingkai', id: 'lb-bingkai' });
  const lbInfo = h('p', { class: 'layar-foto-info', id: 'lb-info' });
  const lbPrev = h('button', { type: 'button', id: 'lb-prev', 'aria-label': 'Foto sebelumnya' }, '\u2190');
  const lbZoom = h('button', { type: 'button', id: 'lb-zoom', 'aria-label': 'Perbesar foto' }, 'Perbesar');
  const lbNext = h('button', { type: 'button', id: 'lb-next', 'aria-label': 'Foto berikutnya' }, '\u2192');
  const lbTutup = h('button', { type: 'button', id: 'lb-tutup', 'aria-label': 'Tutup foto' }, 'Tutup');
  const lbBar = h('div', { class: 'layar-foto-bar' }, lbPrev, lbZoom, lbNext, lbTutup);
  const lb = h('div', { class: 'layar-foto', id: 'lb', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Perbesar foto', hidden: true, tabIndex: -1 },
    h('div', { class: 'layar-foto-panggung' }, bingkai), lbInfo, lbBar);
  lb.tabIndex = -1;

  let lbIndex = 0;
  let skala = 1;
  let tx = 0;
  let ty = 0;
  let asal = null;

  function terapkan() {
    bingkai.style.transform = skala > 1 ? 'translate(' + tx + 'px,' + ty + 'px) scale(' + skala + ')' : '';
    bingkai.classList.toggle('zoom', skala > 1);
  }
  function resetZoom() { skala = 1; tx = 0; ty = 0; terapkan(); }
  function aturZoom() {
    const bisa = !!bingkai.querySelector('img');
    lbZoom.disabled = !bisa;
    lbZoom.hidden = !bisa;
    lbZoom.textContent = 'Perbesar';
    lbZoom.setAttribute('aria-label', 'Perbesar foto');
  }
  function gambarLb(g, i) {
    if (g.src) {
      const img = h('img', {
        src: g.src, alt: g.alt, draggable: false,
        on: { error: () => { img.replaceWith(placeholder(g, i)); aturZoom(); } },
      });
      bingkai.replaceChildren(img);
    } else {
      bingkai.replaceChildren(placeholder(g, i));
    }
    aturZoom();
  }
  function tampilLb(i) {
    lbIndex = ((i % n) + n) % n;
    resetZoom();
    gambarLb(daftar[lbIndex], lbIndex);
    lbInfo.textContent = 'Foto ' + (lbIndex + 1) + ' dari ' + n;
    lbPrev.disabled = lbIndex === 0;
    lbNext.disabled = lbIndex === n - 1;
    if (presisi) ke(lbIndex, false);
  }
  function buka(i, tombolAsal) {
    asal = tombolAsal || null;
    tampilLb(i);
    lb.hidden = false;
    document.querySelector('main').inert = true;
    const musik = document.getElementById('musik');
    if (musik) musik.inert = true;
    lb.focus({ preventScroll: true });
    document.documentElement.classList.add('terkunci');
  }
  function tutup() {
    if (lb.hidden) return;
    lb.hidden = true;
    resetZoom();
    document.querySelector('main').inert = false;
    const musik = document.getElementById('musik');
    if (musik) musik.inert = false;
    document.documentElement.classList.remove('terkunci');
    const fokus = asal && asal.isConnected ? asal : trek.querySelector('button');
    if (fokus) fokus.focus({ preventScroll: true });
  }

  lbZoom.onclick = () => {
    skala = skala > 1 ? 1 : 2.4;
    tx = 0;
    ty = 0;
    terapkan();
    lbZoom.textContent = skala > 1 ? 'Perkecil' : 'Perbesar';
    lbZoom.setAttribute('aria-label', skala > 1 ? 'Perkecil foto' : 'Perbesar foto');
  };
  lbPrev.onclick = () => tampilLb(lbIndex - 1);
  lbNext.onclick = () => tampilLb(lbIndex + 1);
  lbTutup.onclick = tutup;
  lb.addEventListener('click', (e) => { if (e.target === lb || e.target.classList.contains('layar-foto-panggung')) tutup(); });
  bingkai.addEventListener('dblclick', () => { if (!lbZoom.disabled) lbZoom.click(); });

  // Geser foto saat diperbesar
  let tekan = null;
  bingkai.addEventListener('pointerdown', (e) => {
    if (skala <= 1) return;
    tekan = { x: e.clientX - tx, y: e.clientY - ty, id: e.pointerId };
    try { bingkai.setPointerCapture(e.pointerId); } catch (err) { /* abaikan */ }
  });
  bingkai.addEventListener('pointermove', (e) => {
    if (tekan && e.pointerId === tekan.id) { tx = e.clientX - tekan.x; ty = e.clientY - tekan.y; terapkan(); }
  });
  const lepas = () => { tekan = null; };
  bingkai.addEventListener('pointerup', lepas);
  bingkai.addEventListener('pointercancel', lepas);

  // Usap kiri/kanan di dialog untuk pindah foto (hanya saat belum diperbesar)
  let sentuhX = null;
  lb.addEventListener('touchstart', (e) => { if (skala <= 1 && e.touches.length === 1) sentuhX = e.touches[0].clientX; }, { passive: true });
  lb.addEventListener('touchend', (e) => {
    if (sentuhX === null || skala > 1) return;
    const dx = e.changedTouches[0].clientX - sentuhX;
    sentuhX = null;
    if (Math.abs(dx) > 48) {
      if (dx < 0 && lbIndex < n - 1) tampilLb(lbIndex + 1);
      else if (dx > 0 && lbIndex > 0) tampilLb(lbIndex - 1);
    }
  }, { passive: true });

  document.addEventListener('keydown', (e) => {
    if (lb.hidden) return;
    if (e.key === 'Escape') { tutup(); e.preventDefault(); }
    else if (e.key === 'ArrowRight') { tampilLb(lbIndex + 1); e.preventDefault(); }
    else if (e.key === 'ArrowLeft') { tampilLb(lbIndex - 1); e.preventDefault(); }
    else if (e.key === 'Tab') {
      // Jaga fokus tetap di dalam dialog
      const fokus = [...lbBar.querySelectorAll('button:not([disabled]):not([hidden])')];
      if (!fokus.length) return;
      const awal = fokus[0];
      const akhir = fokus[fokus.length - 1];
      if (e.shiftKey && (document.activeElement === awal || !lb.contains(document.activeElement))) { akhir.focus(); e.preventDefault(); }
      else if (!e.shiftKey && (document.activeElement === akhir || !lb.contains(document.activeElement))) { awal.focus(); e.preventDefault(); }
    }
  });

  // Dialog perbesar foto diletakkan di luar <main> (dikembalikan lewat { lb })
  // agar tidak ikut terkunci (inert) saat foto dibuka.
  bagian.append(wadah);
  return { el: bagian, lb };
}
