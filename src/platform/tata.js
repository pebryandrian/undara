/* ===== UNDARA: kerangka halaman publik =====
   Kepala situs (sticky, menu seluler beranimasi) dan kaki situs. */
import { h } from '../js/inti/elemen.js';
import { penggunaSaatIni } from './api.js';
import { mulaiGerak } from './gerak.js';

const NAV = [
  { href: '/#cara-kerja', label: 'Cara kerja' },
  { href: '/galeri', label: 'Templat' },
  { href: '/#harga', label: 'Harga' },
];

export function merek({ href = '/' } = {}) {
  return h('a', { class: 'merek', href, 'aria-label': 'Undara — beranda' },
    h('span', { class: 'merek-tanda', 'aria-hidden': 'true' }),
    h('span', null, 'Undara')
  );
}

export async function pasangKepala({ aktif = '', tanpaAuth = false } = {}) {
  const pengguna = await penggunaSaatIni();
  const saklar = h('button', {
    type: 'button', class: 'saklar-nav', 'aria-expanded': 'false', 'aria-controls': 'nav-utama', 'aria-label': 'Buka menu navigasi',
  }, h('i', { 'aria-hidden': 'true' }), 'Menu');
  const nav = h('nav', { class: 'nav-utama', id: 'nav-utama', 'aria-label': 'Navigasi utama' },
    ...NAV.map((n) => h('a', { href: n.href, 'aria-current': aktif === n.href ? 'page' : null }, n.label))
  );
  const aksi = h('div', { class: 'aksi-kepala' });
  if (!tanpaAuth) {
    if (pengguna) {
      aksi.append(...[
        pengguna.peran === 'admin' ? h('a', { class: 'tombol tombol-kedua tombol-kecil', href: '/admin' }, 'Admin') : null,
        h('a', { class: 'tombol tombol-garis tombol-kecil', href: '/dashboard' }, 'Dashboard'),
        h('button', { type: 'button', class: 'tombol tombol-kedua tombol-kecil', id: 'keluar-kepala' }, 'Keluar'),
      ].filter(Boolean));
    } else {
      aksi.append(
        h('a', { class: 'tombol tombol-kedua tombol-kecil', href: '/masuk' }, 'Masuk'),
        h('a', { class: 'tombol tombol-kecil', href: '/masuk?mode=daftar' }, 'Mulai gratis', h('span', { class: 'panah', 'aria-hidden': 'true' }, '→'))
      );
    }
  }
  const kepala = h('header', { class: 'kepala' },
    h('div', { class: 'wadah kepala-dalam' }, merek(), saklar, nav, aksi)
  );
  saklar.addEventListener('click', () => {
    const buka = !kepala.classList.contains('terbuka');
    kepala.classList.toggle('terbuka', buka);
    saklar.setAttribute('aria-expanded', buka ? 'true' : 'false');
    saklar.setAttribute('aria-label', buka ? 'Tutup menu navigasi' : 'Buka menu navigasi');
    const label = saklar.querySelector('span') || saklar.lastChild;
    if (label && label.nodeType === 3) label.textContent = buka ? 'Tutup' : 'Menu';
  });
  const tombolKeluar = aksi.querySelector('#keluar-kepala');
  if (tombolKeluar) {
    tombolKeluar.addEventListener('click', async () => {
      try { await fetch('/app/api/auth/keluar', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: '{}' }); } catch { /* diarahkan saja */ }
      location.href = '/';
    });
  }
  return kepala;
}

export function pasangKaki() {
  return h('footer', { class: 'kaki' },
    h('div', { class: 'wadah' },
      h('div', { class: 'kaki-atas' },
        h('div', null,
          merek(),
          h('p', { style: 'margin-top: 20px' }, 'Undangan pernikahan digital yang tenang dan berkarakter. Pilih templat, isi cerita kalian, lalu bagikan satu tautan kepada tamu tercinta.')
        ),
        h('nav', { class: 'kaki-nav', 'aria-label': 'Tautan kaki' },
          h('a', { class: 'tautan-tumbuh', href: '/galeri' }, 'Galeri templat'),
          h('a', { class: 'tautan-tumbuh', href: '/#harga' }, 'Paket & harga'),
          h('a', { class: 'tautan-tumbuh', href: '/#cara-kerja' }, 'Cara kerja'),
          h('a', { class: 'tautan-tumbuh', href: '/masuk' }, 'Masuk'),
          h('a', { class: 'tautan-tumbuh', href: '/masuk?mode=daftar' }, 'Daftar'),
          h('a', { class: 'tautan-tumbuh', href: '/privasi' }, 'Kebijakan privasi'),
          h('a', { class: 'tautan-tumbuh', href: '/syarat' }, 'Syarat layanan')
        )
      ),
      h('div', { class: 'kaki-bawah' },
        h('span', null, '© ' + new Date().getFullYear() + ' Undara. Dibuat untuk hari yang berarti.'),
        h('span', null, 'Pembayaran di versi ini memakai mode sandbox.')
      )
    )
  );
}

/* Memasang kepala, isi, kaki, lalu menyalakan animasi halaman. */
export async function pasangKerangka({ aktif = '', tanpaAuth = false, kaki = true, gerak = true } = {}) {
  const kepala = await pasangKepala({ aktif, tanpaAuth });
  const isi = document.getElementById('halaman');
  if (isi) isi.before(kepala);
  if (kaki && isi && !document.querySelector('.kaki')) isi.after(pasangKaki());
  if (gerak) mulaiGerak();
  return kepala;
}
