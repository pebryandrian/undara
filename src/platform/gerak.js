/* ===== GERAK: animasi halaman platform =====
   Semua efek di sini hanya aktif bila perangkat tidak meminta "kurangi gerakan".
   - gulir muncul: [data-reveal] mendapat kelas .tampak saat masuk layar
   - kepala situs: kelas .tergulir setelah halaman digulir + bilah kemajuan gulir
   - paralaks: [data-paralaks="0.2"] menggeser elemen & [data-paralaks-bg] untuk latar
   - magnetik: [data-magnetik] mengikuti arah kursor sedikit (khusus mouse)
   - tilt: [data-tilt] memiringkan kartu mengikuti kursor
   - hitung: [data-hitung] angka naik saat pertama terlihat
   - sorot: [data-sorot] titik cahaya mengikuti kursor di dalam kartu
   - tepi: [data-tepi] garis atas kartu tumbuh saat tampil (dipakai paket harga) */
const mediaGerak = window.matchMedia('(prefers-reduced-motion: reduce)');
const mediaHover = window.matchMedia('(hover: hover) and (pointer: fine)');

export function gerakDiizinkan() {
  return !mediaGerak.matches;
}

let pengamat = null;
let pengamatHitung = null;
let sudahPasang = false;

function pastikanPengamat() {
  if (pengamat || typeof IntersectionObserver === 'undefined') return pengamat;
  pengamat = new IntersectionObserver((entri) => {
    for (const e of entri) {
      if (!e.isIntersecting) continue;
      e.target.classList.add('tampak');
      pengamat.unobserve(e.target);
    }
  }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
  return pengamat;
}

function amatiUlang(akar = document) {
  const io = pastikanPengamat();
  const daftar = akar.querySelectorAll('[data-reveal]:not(.tampak), .garis-gambar:not(.tampak), .baris-judul:not(.tampak), [data-tepi]:not(.tampak)');
  if (!io) { daftar.forEach((el) => el.classList.add('tampak')); return; }
  daftar.forEach((el) => {
    // Elemen yang sudah berada di layar (mis. setelah navigasi) langsung tampil.
    const r = el.getBoundingClientRect();
    if (r.top < window.innerHeight * 0.92 && r.bottom > 0) el.classList.add('tampak');
    else io.observe(el);
  });
}

/* Angka yang naik dari 0 ke nilai akhir saat pertama terlihat. */
function siapkanHitung(akar = document) {
  const daftar = akar.querySelectorAll('[data-hitung]:not([data-hitung-siap])');
  if (!daftar.length) return;
  if (!pengamatHitung && typeof IntersectionObserver !== 'undefined') {
    pengamatHitung = new IntersectionObserver((entri) => {
      for (const e of entri) {
        if (!e.isIntersecting) continue;
        pengamatHitung.unobserve(e.target);
        jalankanHitung(e.target);
      }
    }, { threshold: 0.4 });
  }
  daftar.forEach((el) => {
    el.dataset.hitungSiap = '1';
    if (!pengamatHitung) { el.textContent = el.dataset.hitung; return; }
    pengamatHitung.observe(el);
  });
}

function jalankanHitung(el) {
  const akhir = Number(el.dataset.hitung) || 0;
  const awalan = el.dataset.awalan || '';
  const akhiran = el.dataset.akhiran || '';
  const format = el.dataset.format === 'ribu' ? (n) => Math.round(n).toLocaleString('id-ID') : (n) => String(Math.round(n));
  if (!gerakDiizinkan() || akhir === 0) { el.textContent = awalan + format(akhir) + akhiran; return; }
  const durasi = Math.min(1400, 500 + Math.abs(akhir) * 18);
  const mulai = performance.now();
  function langkah(t) {
    const p = Math.min(1, (t - mulai) / durasi);
    const eased = 1 - Math.pow(1 - p, 3);
    el.textContent = awalan + format(akhir * eased) + akhiran;
    if (p < 1) requestAnimationFrame(langkah);
  }
  requestAnimationFrame(langkah);
}

/* Paralaks ringan dengan satu loop requestAnimationFrame. */
let daftarParalaks = [];
let rafParalaks = 0;
function gambarParalaks() {
  rafParalaks = 0;
  if (!gerakDiizinkan() || window.innerWidth < 720) {
    daftarParalaks.forEach((el) => el.style.setProperty('--geser', '0px'));
    return;
  }
  const tinggi = window.innerHeight;
  const pusat = tinggi / 2;
  for (const el of daftarParalaks) {
    const r = el.getBoundingClientRect();
    if (r.bottom < -240 || r.top > tinggi + 240) continue;
    const kecepatan = Number(el.dataset.paralaks) || 0.15;
    const tengah = r.top + r.height / 2;
    const geser = (pusat - tengah) * kecepatan;
    el.style.setProperty('--geser', geser.toFixed(1) + 'px');
  }
}

/* Latar bersih bergerak sangat lambat mengikuti gulir (motif kawung di area hero & tinta). */
let lapisanParalaksBg = [];
function gambarParalaksBg() {
  if (!gerakDiizinkan()) { lapisanParalaksBg.forEach((el) => el.style.setProperty('--latar-geser', '0px')); return; }
  const y = window.scrollY;
  for (const el of lapisanParalaksBg) {
    const kecepatan = Number(el.dataset.paralaksBg) || 0.12;
    el.style.setProperty('--latar-geser', (y * kecepatan).toFixed(1) + 'px');
  }
}
function mintaParalaks() {
  if (rafParalaks) return;
  rafParalaks = requestAnimationFrame(() => { gambarParalaks(); gambarParalaksBg(); perbaruiBilahGulir(); });
}

function siapkanParalaks(akar = document) {
  akar.querySelectorAll('[data-paralaks]').forEach((el) => { if (!daftarParalaks.includes(el)) daftarParalaks.push(el); });
  akar.querySelectorAll('[data-paralaks-bg]').forEach((el) => { if (!lapisanParalaksBg.includes(el)) lapisanParalaksBg.push(el); });
  mintaParalaks();
}

/* Bilah kemajuan gulir di puncak halaman (di dalam kepala situs). */
function perbaruiBilahGulir() {
  const bilah = document.getElementById('bilah-gulir');
  if (!bilah) return;
  const doc = document.documentElement;
  const total = doc.scrollHeight - window.innerHeight;
  const rasio = total > 0 ? Math.min(1, Math.max(0, window.scrollY / total)) : 0;
  bilah.style.transform = `scaleX(${rasio.toFixed(4)})`;
}

/* Tombol magnetik: bergeser sedikit ke arah kursor lalu kembali (hanya perangkat dengan mouse). */
function siapkanMagnetik(akar = document) {
  if (!mediaHover.matches) return;
  akar.querySelectorAll('[data-magnetik]').forEach((el) => {
    if (el.dataset.magnetikSiap) return;
    el.dataset.magnetikSiap = '1';
    const kekuatan = Number(el.dataset.magnetik) || 6;
    el.addEventListener('pointermove', (e) => {
      if (!gerakDiizinkan()) return;
      const r = el.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width - 0.5) * 2 * kekuatan;
      const y = ((e.clientY - r.top) / r.height - 0.5) * 2 * kekuatan;
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    });
    el.addEventListener('pointerleave', () => { el.style.transform = ''; });
  });
}

/* Kartu miring mengikuti kursor (3D halus). */
function siapkanTilt(akar = document) {
  if (!mediaHover.matches) return;
  akar.querySelectorAll('[data-tilt]').forEach((el) => {
    if (el.dataset.tiltSiap) return;
    el.dataset.tiltSiap = '1';
    const maks = Number(el.dataset.tilt) || 6;
    el.style.transformStyle = 'preserve-3d';
    el.addEventListener('pointermove', (e) => {
      if (!gerakDiizinkan()) return;
      const r = el.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width - 0.5;
      const py = (e.clientY - r.top) / r.height - 0.5;
      el.style.setProperty('--tilt-x', `${(px * maks).toFixed(2)}deg`);
      el.style.setProperty('--tilt-y', `${(-py * maks).toFixed(2)}deg`);
      el.style.setProperty('--tilt-aktif', '1');
    });
    el.addEventListener('pointerleave', () => {
      el.style.setProperty('--tilt-x', '0deg');
      el.style.setProperty('--tilt-y', '0deg');
      el.style.setProperty('--tilt-aktif', '0');
    });
  });
}

/* Titik sorot yang mengikuti kursor di dalam kartu (untuk efek kilau lembut). */
function siapkanSorot(akar = document) {
  if (!mediaHover.matches) return;
  akar.querySelectorAll('[data-sorot]').forEach((el) => {
    if (el.dataset.sorotSiap) return;
    el.dataset.sorotSiap = '1';
    el.addEventListener('pointermove', (e) => {
      if (!gerakDiizinkan()) return;
      const r = el.getBoundingClientRect();
      el.style.setProperty('--sorot-x', `${(((e.clientX - r.left) / r.width) * 100).toFixed(1)}%`);
      el.style.setProperty('--sorot-y', `${(((e.clientY - r.top) / r.height) * 100).toFixed(1)}%`);
    });
  });
}

/* Kepala situs menandai dirinya saat halaman tergulir. */
function siapkanKepala() {
  const kepala = document.querySelector('.kepala');
  if (!kepala) return;
  if (!document.getElementById('bilah-gulir')) {
    const bilah = document.createElement('span');
    bilah.id = 'bilah-gulir';
    bilah.className = 'bilah-gulir';
    bilah.setAttribute('aria-hidden', 'true');
    kepala.append(bilah);
  }
  const perbarui = () => {
    kepala.classList.toggle('tergulir', window.scrollY > 10);
    perbaruiBilahGulir();
  };
  perbarui();
  window.addEventListener('scroll', perbarui, { passive: true });
}

function saatMediaBerubah() {
  document.documentElement.classList.toggle('gerak_html', gerakDiizinkan());
  if (!gerakDiizinkan()) {
    document.querySelectorAll('[data-reveal], .garis-gambar, .baris-judul, [data-tepi]').forEach((el) => el.classList.add('tampak'));
    daftarParalaks.forEach((el) => el.style.setProperty('--geser', '0px'));
    lapisanParalaksBg.forEach((el) => el.style.setProperty('--latar-geser', '0px'));
  } else {
    mintaParalaks();
  }
}

/* Dipanggil sekali di setiap halaman setelah kerangka terpasang. */
export function mulaiGerak() {
  if (sudahPasang) { amatiUlang(); siapkanHitung(); return; }
  sudahPasang = true;
  document.documentElement.classList.toggle('gerak_html', gerakDiizinkan());
  siapkanKepala();
  amatiUlang();
  siapkanHitung();
  siapkanParalaks();
  siapkanMagnetik();
  siapkanTilt();
  siapkanSorot();
  window.addEventListener('scroll', mintaParalaks, { passive: true });
  window.addEventListener('resize', mintaParalaks, { passive: true });
  if (mediaGerak.addEventListener) mediaGerak.addEventListener('change', saatMediaBerubah);
  else if (mediaGerak.addListener) mediaGerak.addListener(saatMediaBerubah);
}

/* Untuk konten yang dibuat belakangan (hasil fetch / tab): pasang efek pada elemen baru. */
export function segarkanGerak(akar = document) {
  if (!sudahPasang) return;
  amatiUlang(akar);
  siapkanHitung(akar);
  siapkanParalaks(akar);
  siapkanMagnetik(akar);
  siapkanTilt(akar);
  siapkanSorot(akar);
}
