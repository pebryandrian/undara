/* Utilitas tampilan bersama: format angka/tanggal, notifikasi, dan potongan komponen. */
import { h } from '../js/inti/elemen.js';

export { h };

export const rupiah = (n) => 'Rp' + Number(n || 0).toLocaleString('id-ID');

const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

export function tanggalPendek(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return `${d.getDate()} ${BULAN[d.getMonth()].slice(0, 3)} ${d.getFullYear()}`;
}

export function tanggalPanjang(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return `${d.getDate()} ${BULAN[d.getMonth()]} ${d.getFullYear()}, ${String(d.getHours()).padStart(2, '0')}.${String(d.getMinutes()).padStart(2, '0')}`;
}

export function tautanUndangan(slug) {
  return `${location.origin}/u/${slug}`;
}

export const LABEL_STATUS = {
  draf: 'Draf',
  menunggu_bayar: 'Menunggu pembayaran',
  aktif: 'Aktif',
  kedaluwarsa: 'Kedaluwarsa',
  nonaktif: 'Nonaktif',
  dibayar: 'Dibayar',
  dibatalkan: 'Dibatalkan',
  dikembalikan: 'Dana dikembalikan',
  menunggu: 'Menunggu',
  berhasil: 'Berhasil',
  gagal: 'Gagal',
  hadir: 'Hadir',
  tidak_hadir: 'Tidak hadir',
};

export function lencana(status, teks) {
  return h('span', { class: `lencana lencana-${status}` }, teks || LABEL_STATUS[status] || status);
}

let pewaktuNotif = null;
export function beritahu(pesan, { galat = false, lama = 3600 } = {}) {
  const lama1 = document.querySelector('.notifikasi');
  if (lama1) lama1.remove();
  const el = h('div', { class: `notifikasi${galat ? ' galat' : ''}`, role: galat ? 'alert' : 'status', 'aria-live': 'polite' }, pesan);
  document.body.append(el);
  clearTimeout(pewaktuNotif);
  pewaktuNotif = setTimeout(() => el.remove(), lama);
}

export function keadaanMemuat(pesan = 'Memuat…') {
  return h('div', { class: 'keadaan', role: 'status', 'aria-live': 'polite' }, h('span', { class: 'memuat' }, pesan));
}

export function keadaanKosong(judul, pesan, aksi) {
  return h('div', { class: 'keadaan' }, h('h3', null, judul), h('p', null, pesan), aksi || null);
}

export function keadaanGalat(pesan, aksi) {
  return h('div', { class: 'keadaan', role: 'alert' },
    h('h3', null, 'Ada yang tersendat'),
    h('p', null, pesan),
    aksi || null
  );
}

export function bidang({ id, label, petunjuk, kendali, galat }) {
  return h('div', { class: 'bidang' },
    h('label', { for: id }, label),
    kendali,
    petunjuk ? h('span', { class: 'petunjuk', id: `${id}-petunjuk` }, petunjuk) : null,
    h('span', { class: 'galat-bidang', id: `${id}-galat`, role: 'alert', hidden: true }, galat || '')
  );
}

export function aturGalatBidang(form, petaGalat = {}) {
  for (const el of form.querySelectorAll('[aria-invalid="true"]')) el.removeAttribute('aria-invalid');
  for (const el of form.querySelectorAll('.galat-bidang')) { el.hidden = true; el.textContent = ''; }
  for (const [nama, pesan] of Object.entries(petaGalat)) {
    const kendali = form.querySelector(`[name="${CSS.escape(nama)}"]`);
    if (!kendali) continue;
    kendali.setAttribute('aria-invalid', 'true');
    const wadah = kendali.closest('.bidang');
    const g = wadah && wadah.querySelector('.galat-bidang');
    if (g) { g.textContent = pesan; g.hidden = false; }
  }
}

/* Perangkap fokus untuk dialog: Tab/Shift+Tab berputar di dalam kotak dan fokus dikembalikan
   ke elemen pemicu saat dilepas. Mengembalikan { lepas } untuk dipanggil saat dialog ditutup. */
const FOKUSABEL = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
export function perangkapFokus(kotak) {
  const sebelumnya = document.activeElement;
  function kunci(e) {
    if (e.key !== 'Tab') return;
    const daftar = [...kotak.querySelectorAll(FOKUSABEL)].filter((el) => !el.hidden && el.offsetParent !== null);
    if (!daftar.length) { e.preventDefault(); return; }
    const pertama = daftar[0];
    const terakhir = daftar[daftar.length - 1];
    const aktif = document.activeElement;
    if (e.shiftKey) {
      if (aktif === pertama || !kotak.contains(aktif)) { e.preventDefault(); terakhir.focus(); }
    } else if (aktif === terakhir || !kotak.contains(aktif)) {
      e.preventDefault(); pertama.focus();
    }
  }
  document.addEventListener('keydown', kunci);
  return {
    lepas() {
      document.removeEventListener('keydown', kunci);
      if (sebelumnya && typeof sebelumnya.focus === 'function' && document.contains(sebelumnya)) sebelumnya.focus();
    },
  };
}

export function tombolSibuk(tombol, sibuk, teksSibuk) {
  if (!tombol) return;
  if (sibuk) {
    tombol.dataset.teksAsli = tombol.textContent;
    tombol.textContent = teksSibuk || 'Memproses…';
    tombol.disabled = true;
    tombol.setAttribute('aria-busy', 'true');
  } else {
    tombol.textContent = tombol.dataset.teksAsli || tombol.textContent;
    tombol.disabled = false;
    tombol.removeAttribute('aria-busy');
  }
}
