/* Mengatur semua animasi berdasarkan izin perangkat.
   - Jika perangkat mengizinkan gerak: pasang kelas .gerak dan amati bagian [data-reveal].
   - Jika "kurangi gerakan" aktif / browser tidak mendukung: tanpa animasi, semua langsung tampil. */
const media = window.matchMedia('(prefers-reduced-motion: reduce)');
const akar = document.documentElement;

let aktif = false;
let pengamat = null;

function didukung() {
  return !media.matches
    && typeof IntersectionObserver !== 'undefined'
    && !!(window.CSS && CSS.supports)
    && CSS.supports('clip-path', 'inset(0px)')
    && CSS.supports('animation', 'x 1s');
}

function mulaiPengamat() {
  try {
    if (!pengamat) {
      pengamat = new IntersectionObserver((entri) => {
        for (const e of entri) {
          if (e.isIntersecting) {
            e.target.classList.add('tampak');
            if (pengamat) pengamat.unobserve(e.target);
          }
        }
      }, { threshold: 0.08, rootMargin: '0px 0px -6% 0px' });
    }
    document.querySelectorAll('[data-reveal]:not(.tampak)').forEach((s) => pengamat.observe(s));
    return true;
  } catch (e) {
    return false;
  }
}

function perbarui() {
  aktif = didukung() && mulaiPengamat();
  akar.classList.toggle('gerak', aktif);
  if (!aktif) {
    if (pengamat) { pengamat.disconnect(); pengamat = null; }
    document.querySelectorAll('[data-reveal]').forEach((s) => s.classList.add('tampak'));
  }
}

export function mulaiGerak() {
  perbarui();
  if (media.addEventListener) media.addEventListener('change', perbarui);
  else if (media.addListener) media.addListener(perbarui);
  akar.classList.add('terkunci');
  return aktif;
}

export function gerakAktif() {
  return aktif;
}
