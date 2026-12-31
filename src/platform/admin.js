/* ===== ADMIN UNDARA: ringkasan, templat, paket, pesanan/pembayaran, undangan & RSVP ===== */
import { api, penggunaSaatIni, wajibMasuk, GalatApi } from './api.js';
import { h, rupiah, tanggalPanjang, tanggalPendek, lencana, keadaanMemuat, keadaanKosong, keadaanGalat, beritahu, bidang, aturGalatBidang, tombolSibuk, LABEL_STATUS, perangkapFokus } from './ui.js';
import { pasangKepala } from './tata.js';
import { mulaiGerak } from './gerak.js';
import { panelGantiSandi } from './akun.js';

let pengguna = null;
let tabAktif = 'ringkasan';
const BATAS_ADMIN = 10;
const statePesanan = { q: '', halaman: 1, status: 'semua' };
const stateUndangan = { q: '', halaman: 1 };
const stateAudit = { q: '', halaman: 1 };
let petaPesanan = new Map();
let petaUndanganAdmin = new Map();
let dialogAktif = null;

const TAB = [
  { id: 'ringkasan', label: 'Ringkasan' },
  { id: 'templat', label: 'Templat' },
  { id: 'paket', label: 'Paket & harga' },
  { id: 'pesanan', label: 'Pesanan & pembayaran' },
  { id: 'undangan', label: 'Undangan & RSVP' },
  { id: 'audit', label: 'Audit' },
];

const LABEL_AUDIT = {
  'templat.buat': 'Tambah templat',
  'templat.ubah': 'Ubah templat',
  'paket.buat': 'Tambah paket',
  'paket.ubah': 'Ubah paket',
  'pesanan.refund': 'Refund pesanan',
  'pesanan.kedaluwarsa': 'Tandai kedaluwarsa',
  'rsvp.sembunyikan': 'Sembunyikan ucapan',
  'rsvp.tampilkan': 'Tampilkan ucapan',
  'rsvp.hapus': 'Hapus RSVP',
  'undangan.ganti_templat': 'Ganti templat undangan',
  'admin.buat': 'Tambah admin',
};

function waktuAudit(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso || '';
  return `${tanggalPendek(iso)} ${d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}`;
}

function ringkasAudit(c) {
  const d = c.detail || {};
  switch (c.aksi) {
    case 'templat.buat': return d.nama ? `${d.nama} (${d.kode})` : (d.kode || '');
    case 'templat.ubah': {
      const ubah = Object.entries(d.perubahan || {}).map(([k, v]) => `${k}: ${v}`).join(', ');
      return `${d.nama || d.kode || ''}${ubah ? ' — ' + ubah : ''}`;
    }
    case 'paket.buat': return `${d.nama || d.kode || ''} · ${rupiah(d.harga || 0)}`;
    case 'paket.ubah': {
      const ubah = Object.entries(d.perubahan || {}).map(([k, v]) => `${k}: ${v}`).join(', ');
      return `${d.kode || ''}${ubah ? ' — ' + ubah : ''}`;
    }
    case 'pesanan.refund': return `${d.nomor || ''} · ${rupiah(d.jumlah || 0)}${d.alasan ? ' · ' + d.alasan : ''}`;
    case 'pesanan.kedaluwarsa': return d.nomor || '';
    case 'rsvp.sembunyikan':
    case 'rsvp.tampilkan':
    case 'rsvp.hapus': return `${d.nama || ''}${d.slug ? ' · /u/' + d.slug : ''}`;
    case 'undangan.ganti_templat': return `${d.slug || ''} · ${d.dari || '—'} → ${d.ke || '—'}`;
    case 'admin.buat': return `${d.nama || ''} (${d.email || ''})`;
    default: return c.detail ? JSON.stringify(d) : '';
  }
}

const LABEL_GAYA = { kawung: 'Kawung (lengkung klasik)', polos: 'Polos (minimalis)', bingkai: 'Bingkai (klasik berbingkai)' };

/* ---------- Dialog sederhana (dengan perangkap fokus) ---------- */
function bukaDialog({ judul, isi, aksi }) {
  if (dialogAktif) dialogAktif.tutup();
  else {
    const lama = document.querySelector('.dialog-cadangan');
    if (lama) lama.remove();
  }
  const kotak = h('div', { class: 'dialog-kotak', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'judul-dialog' },
    h('h2', { id: 'judul-dialog' }, judul),
    isi,
    h('div', { class: 'dialog-aksi' }, ...(aksi || []))
  );
  const latar = h('div', { class: 'dialog-cadangan' }, kotak);
  const trap = perangkapFokus(kotak);
  let dlg = null;
  const tutup = () => {
    latar.remove();
    document.removeEventListener('keydown', esc);
    trap.lepas();
    if (dialogAktif === dlg) dialogAktif = null;
  };
  const esc = (e) => { if (e.key === 'Escape') tutup(); };
  latar.addEventListener('click', (e) => { if (e.target === latar) tutup(); });
  document.addEventListener('keydown', esc);
  document.body.append(latar);
  dlg = { tutup, kotak };
  dialogAktif = dlg;
  const fokusAwal = kotak.querySelector('input, select, textarea, button');
  if (fokusAwal) fokusAwal.focus();
  return dlg;
}

/* Formulir pencarian admin: kirim langsung saat Enter/tombol Cari, atau otomatis setelah berhenti mengetik. */
function formCariAdmin({ id, nilai = '', placeholder, saatCari }) {
  const input = h('input', {
    type: 'search', id, name: 'q', value: nilai, maxlength: 80, placeholder, autocomplete: 'off',
    'aria-label': placeholder,
  });
  const tombol = h('button', { type: 'submit', class: 'tombol tombol-garis tombol-kecil' }, 'Cari');
  const form = h('form', { class: 'admin-cari', role: 'search' }, input, tombol);
  let pewaktu = null;
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    clearTimeout(pewaktu);
    saatCari(input.value.trim());
  });
  input.addEventListener('input', () => {
    clearTimeout(pewaktu);
    pewaktu = setTimeout(() => saatCari(input.value.trim()), 350);
  });
  return { form, input };
}

/* Navigasi halaman daftar admin. */
function pagerAdmin({ halaman, halamanTotal, total, satuan, saatHal }) {
  const info = h('span', { class: 'pager-info', id: 'pager-info', role: 'status', 'aria-live': 'polite' },
    `${total} ${satuan} · Hal ${halaman} dari ${halamanTotal}`);
  const mundur = h('button', { type: 'button', class: 'tombol tombol-garis tombol-kecil', id: 'pager-mundur', disabled: halaman <= 1, 'aria-label': 'Halaman sebelumnya' }, '‹ Sebelumnya');
  const maju = h('button', { type: 'button', class: 'tombol tombol-garis tombol-kecil', id: 'pager-maju', disabled: halaman >= halamanTotal, 'aria-label': 'Halaman berikutnya' }, 'Berikutnya ›');
  mundur.addEventListener('click', () => { if (halaman > 1) saatHal(halaman - 1); });
  maju.addEventListener('click', () => { if (halaman < halamanTotal) saatHal(halaman + 1); });
  return h('div', { class: 'pager', 'aria-label': 'Navigasi halaman' }, info, h('div', { class: 'pager-tombol' }, mundur, maju));
}

/* ---------- Ringkasan ---------- */
async function tabRingkasan(wadah) {
  wadah.replaceChildren(keadaanMemuat('Memuat ringkasan…'));
  try {
    const r = await api('/app/api/admin/ringkasan');
    wadah.replaceChildren(
      h('div', { class: 'ringkasan-angka', style: 'grid-template-columns: repeat(4, minmax(0, 1fr)); margin-bottom: 0' },
        h('div', null, h('b', null, rupiah(r.pendapatan)), h('span', null, 'Total pendapatan (dibayar)')),
        h('div', null, h('b', null, String(r.menunggu_bayar)), h('span', null, 'Pesanan menunggu bayar')),
        h('div', null, h('b', null, String(r.undangan_aktif)), h('span', null, `Undangan aktif dari ${r.undangan}`)),
        h('div', null, h('b', null, String(r.pengguna)), h('span', null, 'Pelanggan terdaftar')),
        h('div', null, h('b', null, String(r.templat_aktif)), h('span', null, `Templat aktif dari ${r.templat}`)),
        h('div', null, h('b', null, String(r.paket_aktif)), h('span', null, 'Paket aktif')),
        h('div', null, h('b', null, String(r.pesanan)), h('span', null, 'Total pesanan')),
        h('div', null, h('b', null, 'Sandbox'), h('span', null, 'Mode pembayaran'))
      ),
      h('div', { class: 'panel', style: 'margin-top: 24px' },
        h('div', { class: 'panel-kepala' }, h('h2', null, 'Catatan operasional')),
        h('div', { class: 'panel-isi' },
          h('p', { class: 'redup' }, 'Pesanan yang pembayarannya masuk setelah batas waktu tetap ditandai kedaluwarsa dan muncul di tab Pesanan dengan catatan untuk ditindaklanjuti. Gunakan tombol Refund pada pesanan tersebut untuk mengembalikan dana.'),
          h('p', { class: 'redup', style: 'margin:0' }, 'Perubahan harga atau masa aktif paket hanya berlaku untuk pesanan baru. Pesanan lama memakai harga yang tersimpan saat checkout.')
        )
      ),
      panelGantiSandi()
    );
  } catch (err) {
    wadah.replaceChildren(keadaanGalat(err.message || 'Ringkasan belum bisa dimuat.'));
  }
}

/* ---------- Templat ---------- */
async function tabTemplat(wadah) {
  wadah.replaceChildren(keadaanMemuat('Memuat templat…'));
  let data;
  try { data = await api('/app/api/admin/templat'); } catch (err) { wadah.replaceChildren(keadaanGalat(err.message)); return; }

  function formTemplat(t = null) {
    const edit = !!t;
    const nama = h('input', { id: 't-nama', name: 'nama', value: t ? t.nama : '', maxlength: 80, required: true });
    const kode = h('input', { id: 't-kode', name: 'kode', value: t ? t.kode : '', maxlength: 40, placeholder: 'mis. biru-laut', disabled: edit });
    const suasana = h('input', { id: 't-suasana', name: 'suasana', value: t ? t.suasana : '', maxlength: 60, placeholder: 'Mewah klasik' });
    const tema = h('select', { id: 't-tema', name: 'tema' }, ...data.tema_tersedia.map((x) => h('option', { value: x, selected: t && t.tema === x }, x)));
    const gaya = h('select', { id: 't-gaya', name: 'gaya' },
      ...(data.gaya_tersedia || ['kawung', 'polos', 'bingkai']).map((x) => h('option', { value: x, selected: (t ? (t.gaya || 'kawung') : 'kawung') === x }, LABEL_GAYA[x] || x)));
    const urutan = h('input', { id: 't-urutan', name: 'urutan', type: 'number', min: 0, max: 9999, value: t ? String(t.urutan) : '0' });
    const deskripsi = h('textarea', { id: 't-deskripsi', name: 'deskripsi', maxlength: 400, rows: 3 });
    deskripsi.value = t ? t.deskripsi : '';
    const aktif = h('input', { id: 't-aktif', name: 'aktif', type: 'checkbox', checked: t ? !!t.aktif : true });
    const galat = h('div', { class: 'bidang-galat', role: 'alert', hidden: true });
    const form = h('form', { class: 'form-admin', novalidate: true },
      galat,
      h('div', { class: 'penuh' }, bidang({ id: 't-nama', label: 'Nama templat', kendali: nama })),
      h('div', null, bidang({ id: 't-kode', label: 'Kode templat', kendali: kode, petunjuk: edit ? 'Kode tidak bisa diubah.' : 'Huruf kecil, angka, dan tanda hubung. Tidak bisa diubah setelah dibuat.' })),
      h('div', null, bidang({ id: 't-suasana', label: 'Suasana', kendali: suasana, petunjuk: 'Dipakai sebagai saringan dan lencana di galeri.' })),
      h('div', null, bidang({ id: 't-tema', label: 'Tema warna & huruf', kendali: tema, petunjuk: 'Berkas tema di folder tema/. Tema tidak bisa diubah setelah dibuat.' })),
      h('div', null, bidang({ id: 't-gaya', label: 'Gaya sampul', kendali: gaya, petunjuk: 'Tata letak bawaan templat. Pelanggan bisa menggantinya sendiri di editor.' })),
      h('div', null, bidang({ id: 't-urutan', label: 'Urutan tampil', kendali: urutan })),
      h('div', { class: 'penuh' }, bidang({ id: 't-deskripsi', label: 'Deskripsi', kendali: deskripsi })),
      h('label', { class: 'pilihan-centang penuh', for: 't-aktif', style: 'margin-bottom: 16px' }, aktif, h('span', null, 'Aktif dan tampil di galeri pelanggan'))
    );
    return { form, galat, nama, kode, suasana, tema, gaya, urutan, deskripsi, aktif };
  }

  function bukaForm(t = null) {
    const { form, galat, nama, kode, suasana, tema, gaya, urutan, deskripsi, aktif } = formTemplat(t);
    const simpan = h('button', { type: 'button', class: 'tombol' }, t ? 'Simpan perubahan' : 'Tambah templat');
    const batal = h('button', { type: 'button', class: 'tombol tombol-garis' }, 'Batal');
    const dlg = bukaDialog({ judul: t ? `Ubah templat ${t.nama}` : 'Tambah templat', isi: form, aksi: [batal, simpan] });
    batal.addEventListener('click', dlg.tutup);
    simpan.addEventListener('click', async () => {
      galat.hidden = true;
      aturGalatBidang(form);
      const body = {
        nama: nama.value.trim(), suasana: suasana.value.trim(), urutan: Number(urutan.value) || 0,
        deskripsi: deskripsi.value.trim(), aktif: aktif.checked, gaya: gaya.value,
      };
      if (!t) { body.kode = kode.value.trim(); body.tema = tema.value; }
      tombolSibuk(simpan, true, 'Menyimpan…');
      try {
        if (t) { body.urutan = Number(urutan.value) || 0; await api(`/app/api/admin/templat/${encodeURIComponent(t.id)}`, { metode: 'PUT', body }); }
        else await api('/app/api/admin/templat', { metode: 'POST', body });
        dlg.tutup();
        beritahu(t ? 'Templat diperbarui.' : 'Templat baru ditambahkan.');
        await tabTemplat(wadah);
      } catch (err) {
        galat.textContent = err.message;
        galat.hidden = false;
        if (err.data && err.data.kolom) aturGalatBidang(form, { [err.data.kolom]: err.message });
        tombolSibuk(simpan, false);
      }
    });
  }

  const daftar = data.templat || [];
  wadah.replaceChildren(
    h('div', { class: 'panel' },
      h('div', { class: 'panel-kepala' }, h('h2', null, `Templat (${daftar.length})`), h('button', { type: 'button', class: 'tombol tombol-kecil', id: 'tambah-templat' }, '+ Tambah templat')),
      daftar.length ? h('div', { class: 'tabel-gulir' }, h('table', { class: 'tabel' },
        h('thead', null, h('tr', null, h('th', null, 'Urutan'), h('th', null, 'Nama'), h('th', null, 'Kode'), h('th', null, 'Tema'), h('th', null, 'Gaya'), h('th', null, 'Suasana'), h('th', null, 'Dipakai'), h('th', null, 'Status'), h('th', null, 'Aksi'))),
        h('tbody', null, daftar.map((t) => h('tr', null,
          h('td', null, String(t.urutan)),
          h('td', null, h('strong', null, t.nama), h('br'), h('span', { class: 'kecil redup', style: 'white-space: normal; display:inline-block; max-width: 34ch' }, t.deskripsi)),
          h('td', null, h('code', null, t.kode)),
          h('td', null, t.tema),
          h('td', null, t.gaya || 'kawung'),
          h('td', null, t.suasana),
          h('td', null, `${t.dipakai} undangan`),
          h('td', null, lencana(t.aktif ? 'aktif' : 'nonaktif', t.aktif ? 'Aktif' : 'Nonaktif')),
          h('td', null, h('span', { class: 'sel-aksi' },
            h('button', { type: 'button', class: 'tombol tombol-garis tombol-kecil', dataset: { ubahTemplat: t.id } }, 'Ubah'),
            h('button', { type: 'button', class: 'tombol tombol-garis tombol-kecil', dataset: { toggleTemplat: t.id } }, t.aktif ? 'Nonaktifkan' : 'Aktifkan')
          ))
        )))
      )) : h('div', { class: 'panel-isi' }, keadaanKosong('Belum ada templat', 'Tambahkan minimal satu templat agar pelanggan bisa membuat undangan.', null))
    ),
    h('p', { class: 'kecil redup', style: 'margin-top: 16px' }, 'Templat tidak dihapus agar undangan lama tetap bisa dibuka. Nonaktifkan templat untuk menyembunyikannya dari galeri dan pilihan pelanggan baru.')
  );

  wadah.querySelector('#tambah-templat')?.addEventListener('click', () => bukaForm(null));
  wadah.addEventListener('click', async (e) => {
    const ubah = e.target.closest('[data-ubah-templat]');
    if (ubah) { bukaForm(daftar.find((x) => x.id === ubah.dataset.ubahTemplat)); return; }
    const toggle = e.target.closest('[data-toggle-templat]');
    if (toggle) {
      const t = daftar.find((x) => x.id === toggle.dataset.toggleTemplat);
      if (!t) return;
      tombolSibuk(toggle, true, 'Menyimpan…');
      try {
        await api(`/app/api/admin/templat/${encodeURIComponent(t.id)}`, { metode: 'PUT', body: { aktif: !t.aktif } });
        beritahu(t.aktif ? `Templat ${t.nama} dinonaktifkan.` : `Templat ${t.nama} diaktifkan.`);
        await tabTemplat(wadah);
      } catch (err) {
        beritahu(err.message, { galat: true });
        tombolSibuk(toggle, false);
      }
    }
  });
}

/* ---------- Paket ---------- */
async function tabPaket(wadah) {
  wadah.replaceChildren(keadaanMemuat('Memuat paket…'));
  let data;
  try { data = await api('/app/api/admin/paket'); } catch (err) { wadah.replaceChildren(keadaanGalat(err.message)); return; }
  const daftar = data.paket || [];

  function bukaForm(p = null) {
    const edit = !!p;
    const nama = h('input', { id: 'p-nama', name: 'nama', value: p ? p.nama : '', maxlength: 60, required: true });
    const kode = h('input', { id: 'p-kode', name: 'kode', value: p ? p.kode : '', maxlength: 40, placeholder: 'mis. hemat', disabled: edit });
    const harga = h('input', { id: 'p-harga', name: 'harga', type: 'number', min: 1, step: 1, value: p ? String(p.harga) : '', required: true });
    const masa = h('input', { id: 'p-masa', name: 'masa_aktif_hari', type: 'number', min: 1, max: 3650, step: 1, value: p ? String(p.masa_aktif_hari) : '180', required: true });
    const batas = h('input', { id: 'p-batas', name: 'batas_foto', type: 'number', min: 0, max: 4, step: 1, value: p ? String(p.batas_foto) : '2', required: true });
    const urutan = h('input', { id: 'p-urutan', name: 'urutan', type: 'number', min: 0, max: 9999, value: p ? String(p.urutan) : '0' });
    const fitur = h('textarea', { id: 'p-fitur', name: 'fitur', rows: 4, placeholder: 'Satu fitur per baris' });
    fitur.value = p ? (p.fitur || []).join('\n') : '';
    const aktif = h('input', { id: 'p-aktif', name: 'aktif', type: 'checkbox', checked: p ? !!p.aktif : true });
    const galat = h('div', { class: 'bidang-galat', role: 'alert', hidden: true });
    const form = h('form', { class: 'form-admin', novalidate: true },
      galat,
      h('div', null, bidang({ id: 'p-nama', label: 'Nama paket', kendali: nama })),
      h('div', null, bidang({ id: 'p-kode', label: 'Kode paket', kendali: kode, petunjuk: edit ? 'Kode tidak bisa diubah.' : 'Huruf kecil, angka, dan tanda hubung.' })),
      h('div', null, bidang({ id: 'p-harga', label: 'Harga (rupiah, angka bulat)', kendali: harga, petunjuk: 'Contoh: 99000 untuk Rp99.000. Tanpa titik atau koma.' })),
      h('div', null, bidang({ id: 'p-masa', label: 'Masa aktif (hari)', kendali: masa, petunjuk: 'Dihitung sejak pembayaran berhasil.' })),
      h('div', null, bidang({ id: 'p-batas', label: 'Batas foto galeri', kendali: batas, petunjuk: 'Angka 0–4.' })),
      h('div', null, bidang({ id: 'p-urutan', label: 'Urutan tampil', kendali: urutan })),
      h('div', { class: 'penuh' }, bidang({ id: 'p-fitur', label: 'Fitur (satu per baris)', kendali: fitur })),
      h('label', { class: 'pilihan-centang penuh', for: 'p-aktif', style: 'margin-bottom: 16px' }, aktif, h('span', null, 'Aktif dan bisa dipilih pelanggan'))
    );
    const simpan = h('button', { type: 'button', class: 'tombol' }, edit ? 'Simpan perubahan' : 'Tambah paket');
    const batal = h('button', { type: 'button', class: 'tombol tombol-garis' }, 'Batal');
    const dlg = bukaDialog({ judul: edit ? `Ubah paket ${p.nama}` : 'Tambah paket', isi: form, aksi: [batal, simpan] });
    batal.addEventListener('click', dlg.tutup);
    simpan.addEventListener('click', async () => {
      galat.hidden = true; aturGalatBidang(form);
      const body = {
        nama: nama.value.trim(), urutan: Number(urutan.value) || 0, aktif: aktif.checked,
        fitur: fitur.value.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 12),
      };
      const salah = {};
      // Harga & angka harus bulat: konversi hanya bila teksnya bulat murni.
      const angkaBulat = (teks, label, kunci) => {
        const s = String(teks).trim();
        if (!/^\d+$/.test(s)) { salah[kunci] = `${label} harus angka bulat tanpa titik atau koma.`; return null; }
        return Number(s);
      };
      const hrg = angkaBulat(harga.value, 'Harga', 'harga');
      const msa = angkaBulat(masa.value, 'Masa aktif', 'masa_aktif_hari');
      const bts = angkaBulat(batas.value, 'Batas foto', 'batas_foto');
      if (hrg !== null) body.harga = hrg;
      if (msa !== null) body.masa_aktif_hari = msa;
      if (bts !== null) body.batas_foto = bts;
      if (!edit) body.kode = kode.value.trim();
      if (Object.keys(salah).length) {
        aturGalatBidang(form, salah);
        galat.textContent = 'Ada isian yang perlu diperbaiki.';
        galat.hidden = false;
        return;
      }
      tombolSibuk(simpan, true, 'Menyimpan…');
      try {
        if (edit) await api(`/app/api/admin/paket/${encodeURIComponent(p.kode)}`, { metode: 'PUT', body });
        else await api('/app/api/admin/paket', { metode: 'POST', body });
        dlg.tutup();
        beritahu(edit ? 'Paket diperbarui. Pesanan lama tidak berubah.' : 'Paket baru ditambahkan.');
        await tabPaket(wadah);
      } catch (err) {
        galat.textContent = err.message; galat.hidden = false;
        if (err.data && err.data.kolom) aturGalatBidang(form, { [err.data.kolom]: err.message });
        tombolSibuk(simpan, false);
      }
    });
  }

  wadah.replaceChildren(
    h('div', { class: 'panel' },
      h('div', { class: 'panel-kepala' }, h('h2', null, `Paket (${daftar.length})`), h('button', { type: 'button', class: 'tombol tombol-kecil', id: 'tambah-paket' }, '+ Tambah paket')),
      daftar.length ? h('div', { class: 'tabel-gulir' }, h('table', { class: 'tabel' },
        h('thead', null, h('tr', null, h('th', null, 'Paket'), h('th', null, 'Harga'), h('th', null, 'Masa aktif'), h('th', null, 'Batas foto'), h('th', null, 'Dipakai'), h('th', null, 'Status'), h('th', null, 'Aksi'))),
        h('tbody', null, daftar.map((p) => h('tr', null,
          h('td', null, h('strong', null, p.nama), h('br'), h('code', { class: 'kecil' }, p.kode)),
          h('td', null, rupiah(p.harga)),
          h('td', null, `${p.masa_aktif_hari} hari`),
          h('td', null, `${p.batas_foto} foto`),
          h('td', null, `${p.dipakai} pesanan`),
          h('td', null, lencana(p.aktif ? 'aktif' : 'nonaktif', p.aktif ? 'Aktif' : 'Nonaktif')),
          h('td', null, h('span', { class: 'sel-aksi' },
            h('button', { type: 'button', class: 'tombol tombol-garis tombol-kecil', dataset: { ubahPaket: p.kode } }, 'Ubah'),
            h('button', { type: 'button', class: 'tombol tombol-garis tombol-kecil', dataset: { togglePaket: p.kode } }, p.aktif ? 'Nonaktifkan' : 'Aktifkan')
          ))
        )))
      )) : h('div', { class: 'panel-isi' }, keadaanKosong('Belum ada paket', 'Tambahkan minimal satu paket agar pelanggan bisa membayar undangan.', null))
    ),
    h('p', { class: 'kecil redup', style: 'margin-top: 16px' }, 'Harga baru berlaku untuk pesanan berikutnya. Pesanan yang sudah dibuat tetap memakai harga, masa aktif, dan batas foto saat checkout.')
  );

  wadah.querySelector('#tambah-paket')?.addEventListener('click', () => bukaForm(null));
  wadah.addEventListener('click', async (e) => {
    const ubah = e.target.closest('[data-ubah-paket]');
    if (ubah) { bukaForm(daftar.find((x) => x.kode === ubah.dataset.ubahPaket)); return; }
    const toggle = e.target.closest('[data-toggle-paket]');
    if (toggle) {
      const p = daftar.find((x) => x.kode === toggle.dataset.togglePaket);
      if (!p) return;
      tombolSibuk(toggle, true, 'Menyimpan…');
      try {
        await api(`/app/api/admin/paket/${encodeURIComponent(p.kode)}`, { metode: 'PUT', body: { aktif: !p.aktif } });
        beritahu(p.aktif ? `Paket ${p.nama} dinonaktifkan.` : `Paket ${p.nama} diaktifkan.`);
        await tabPaket(wadah);
      } catch (err) {
        beritahu(err.message, { galat: true });
        tombolSibuk(toggle, false);
      }
    }
  });
}

/* ---------- Pesanan & pembayaran ---------- */
function bukaRefund(o) {
  const alasan = h('textarea', { id: 'alasan-refund', rows: 3, maxlength: 200, placeholder: 'Contoh: Pelanggan membatalkan acara.' });
  const galat = h('div', { class: 'bidang-galat', role: 'alert', hidden: true });
  const isi = h('div', null,
    h('p', null, `Kembalikan dana pesanan `, h('strong', null, o.nomor), ` sebesar `, h('strong', null, rupiah(o.harga)), `? Undangan `, h('code', null, `/u/${o.undangan_slug}`), ' akan dinonaktifkan dan tautan tamu berhenti berfungsi.'),
    galat,
    bidang({ id: 'alasan-refund', label: 'Alasan pengembalian dana', kendali: alasan, petunjuk: 'Minimal 5 karakter. Disimpan pada catatan pesanan.' })
  );
  const konfirmasi = h('button', { type: 'button', class: 'tombol tombol-bahaya' }, 'Kembalikan dana');
  const batal = h('button', { type: 'button', class: 'tombol tombol-garis' }, 'Batal');
  const dlg = bukaDialog({ judul: 'Refund pesanan', isi, aksi: [batal, konfirmasi] });
  batal.addEventListener('click', dlg.tutup);
  konfirmasi.addEventListener('click', async () => {
    galat.hidden = true;
    if (alasan.value.trim().length < 5) { galat.textContent = 'Tulis alasan pengembalian dana minimal 5 karakter.'; galat.hidden = false; alasan.focus(); return; }
    tombolSibuk(konfirmasi, true, 'Memproses refund…');
    try {
      await api(`/app/api/admin/pesanan/${encodeURIComponent(o.id)}/refund`, { metode: 'POST', body: { alasan: alasan.value.trim() } });
      dlg.tutup();
      beritahu('Dana dikembalikan. Undangan dinonaktifkan.');
      await tabPesanan(document.getElementById('admin-isi'));
    } catch (err) {
      galat.textContent = err.message; galat.hidden = false; tombolSibuk(konfirmasi, false);
    }
  });
}

async function tabPesanan(wadah) {
  wadah.replaceChildren();
  const state = statePesanan;
  let urutan = 0;

  const { form: formCari } = formCariAdmin({
    id: 'cari-pesanan', nilai: state.q, placeholder: 'Cari nomor, nama, email, atau slug…',
    saatCari: (nilai) => { if (nilai === state.q) return; state.q = nilai; state.halaman = 1; muat(); },
  });

  const tombolSaring = [];
  const saring = h('div', { class: 'saring', role: 'group', 'aria-label': 'Saring status pesanan', style: 'margin-bottom: 16px' });
  for (const [k, l] of [['semua', 'Semua'], ['menunggu_bayar', 'Menunggu bayar'], ['dibayar', 'Dibayar'], ['kedaluwarsa', 'Kedaluwarsa'], ['dikembalikan', 'Dikembalikan'], ['dibatalkan', 'Dibatalkan']]) {
    const b = h('button', { type: 'button', 'aria-pressed': state.status === k ? 'true' : 'false' }, l);
    b.addEventListener('click', () => {
      state.status = k; state.halaman = 1;
      tombolSaring.forEach((x) => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
      muat();
    });
    tombolSaring.push(b);
    saring.append(b);
  }

  const hasil = h('div');
  wadah.replaceChildren(formCari, saring, hasil);

  function aksiPesanan(o) {
    const aksi = [];
    if (o.status === 'menunggu_bayar') {
      aksi.push(h('button', { type: 'button', class: 'tombol tombol-garis tombol-kecil', dataset: { kedaluwarsa: o.id } }, 'Tandai kedaluwarsa'));
    }
    const adaBerhasil = o.pembayaran.some((p) => p.status === 'berhasil');
    if (adaBerhasil && ['dibayar', 'kedaluwarsa'].includes(o.status)) {
      aksi.push(h('button', { type: 'button', class: 'tombol tombol-bahaya tombol-kecil', dataset: { refund: o.id } }, 'Refund'));
    }
    return h('span', { class: 'sel-aksi' }, aksi.length ? aksi : h('span', { class: 'kecil redup' }, '—'));
  }

  async function muat() {
    const saya = ++urutan;
    hasil.replaceChildren(keadaanMemuat('Memuat pesanan…'));
    const params = new URLSearchParams({ batas: String(BATAS_ADMIN), halaman: String(state.halaman) });
    if (state.q) params.set('q', state.q);
    if (state.status !== 'semua') params.set('status', state.status);
    let data;
    try { data = await api('/app/api/admin/pesanan?' + params.toString()); }
    catch (err) { if (saya === urutan) hasil.replaceChildren(keadaanGalat(err.message)); return; }
    if (saya !== urutan) return;
    const daftar = data.pesanan || [];
    petaPesanan = new Map(daftar.map((o) => [o.id, o]));
    const total = Number(data.total) || 0;
    const halaman = data.halaman || 1;
    const halamanTotal = data.halaman_total || 1;
    hasil.replaceChildren(
      h('div', { class: 'panel' },
        h('div', { class: 'panel-kepala' }, h('h2', null, `Pesanan (${total})`), h('span', { class: 'kecil redup' }, `Terbaru di atas · ${BATAS_ADMIN} per halaman`)),
        daftar.length ? h('div', { class: 'tabel-gulir' }, h('table', { class: 'tabel' },
          h('thead', null, h('tr', null, h('th', null, 'Nomor & tanggal'), h('th', null, 'Pelanggan'), h('th', null, 'Undangan'), h('th', null, 'Paket'), h('th', null, 'Harga'), h('th', null, 'Status'), h('th', null, 'Pembayaran'), h('th', null, 'Aksi'))),
          h('tbody', null, daftar.map((o) => h('tr', null,
            h('td', null, h('strong', null, o.nomor), h('br'), h('span', { class: 'kecil redup' }, `Dibuat ${tanggalPendek(o.dibuat_pada)}`), o.dibayar_pada ? h('br') : null, o.dibayar_pada ? h('span', { class: 'kecil redup' }, `Dibayar ${tanggalPendek(o.dibayar_pada)}`) : null),
            h('td', null, o.pengguna_nama, h('br'), h('span', { class: 'kecil redup' }, o.pengguna_email)),
            h('td', null, h('a', { href: `/u/${o.undangan_slug}`, target: '_blank', rel: 'noopener' }, '/' + o.undangan_slug), h('br'), h('span', { class: 'kecil redup' }, LABEL_STATUS[o.undangan.status] || o.undangan.status)),
            h('td', null, o.paket_nama, h('br'), h('span', { class: 'kecil redup' }, `${o.masa_aktif_hari} hari · ${o.batas_foto} foto`)),
            h('td', null, rupiah(o.harga)),
            h('td', null, lencana(o.status), o.catatan ? h('div', { class: 'kecil redup', style: 'white-space: normal; max-width: 30ch; margin-top: 4px; text-align: left' }, o.catatan) : null),
            h('td', null, o.pembayaran.length ? o.pembayaran.map((p) => h('div', { style: 'margin-bottom: 4px' }, lencana(p.status), ' ', h('span', { class: 'kecil redup' }, `${rupiah(p.jumlah)} · ${p.penyedia}`), p.alasan_gagal ? h('div', { class: 'kecil redup', style: 'white-space: normal; max-width: 28ch; text-align: left' }, p.alasan_gagal) : null)) : h('span', { class: 'kecil redup' }, 'Belum ada')),
            h('td', null, aksiPesanan(o))
          )))
        )) : h('div', { class: 'panel-isi' }, keadaanKosong('Tidak ada pesanan yang cocok', 'Ubah kata kunci pencarian atau saringan status untuk melihat pesanan lain.', null)),
        pagerAdmin({ halaman, halamanTotal, total, satuan: 'pesanan', saatHal: (h) => { state.halaman = h; muat(); } }),
        h('div', { class: 'panel-isi', style: 'border-top: 1px solid var(--garis)' },
          h('p', { class: 'kecil redup', style: 'margin:0' }, 'Refund di mode sandbox langsung dianggap selesai: pembayaran dan pesanan berstatus dikembalikan, undangan dinonaktifkan. Refund juga tersedia untuk pesanan kedaluwarsa yang pembayarannya telat masuk.'))
      )
    );
  }

  await muat();
}

/* ---------- Undangan & RSVP ---------- */
async function tabUndangan(wadah) {
  wadah.replaceChildren();
  const state = stateUndangan;
  let urutan = 0;

  const { form: formCari } = formCariAdmin({
    id: 'cari-undangan', nilai: state.q, placeholder: 'Cari slug, judul, pelanggan, atau templat…',
    saatCari: (nilai) => { if (nilai === state.q) return; state.q = nilai; state.halaman = 1; muat(); },
  });

  const hasil = h('div');
  wadah.replaceChildren(formCari, hasil);

  async function muat() {
    const saya = ++urutan;
    hasil.replaceChildren(keadaanMemuat('Memuat undangan…'));
    const params = new URLSearchParams({ batas: String(BATAS_ADMIN), halaman: String(state.halaman) });
    if (state.q) params.set('q', state.q);
    let data;
    try { data = await api('/app/api/admin/undangan?' + params.toString()); }
    catch (err) { if (saya === urutan) hasil.replaceChildren(keadaanGalat(err.message)); return; }
    if (saya !== urutan) return;
    const daftar = data.undangan || [];
    petaUndanganAdmin = new Map(daftar.map((u) => [u.id, u]));
    const total = Number(data.total) || 0;
    const halaman = data.halaman || 1;
    const halamanTotal = data.halaman_total || 1;
    hasil.replaceChildren(
      h('div', { class: 'panel' },
        h('div', { class: 'panel-kepala' }, h('h2', null, `Undangan (${total})`), h('span', { class: 'kecil redup' }, 'Lihat RSVP untuk moderasi ucapan & unduh CSV · Ganti templat untuk undangan aktif')),
        daftar.length ? h('div', { class: 'tabel-gulir' }, h('table', { class: 'tabel' },
          h('thead', null, h('tr', null, h('th', null, 'Undangan'), h('th', null, 'Pelanggan'), h('th', null, 'Templat'), h('th', null, 'Status'), h('th', null, 'Aktif sampai'), h('th', null, 'Aksi'))),
          h('tbody', null, daftar.map((u) => h('tr', null,
            h('td', null, h('strong', null, u.judul || u.slug), h('br'), h('code', { class: 'kecil' }, '/u/' + u.slug)),
            h('td', null, u.pengguna_nama, h('br'), h('span', { class: 'kecil redup' }, u.pengguna_email)),
            h('td', null, u.templat_nama),
            h('td', null, lencana(u.status)),
            h('td', null, u.aktif_sampai ? tanggalPendek(u.aktif_sampai) : '—'),
            h('td', null, h('span', { class: 'sel-aksi' },
              h('button', { type: 'button', class: 'tombol tombol-garis tombol-kecil', dataset: { gantiTemplat: u.id }, 'aria-label': `Ganti templat undangan ${u.judul || u.slug}` }, 'Ganti templat'),
              h('button', { type: 'button', class: 'tombol tombol-garis tombol-kecil', dataset: { lihatRsvp: u.id } }, 'Lihat RSVP')
            ))
          )))
        )) : h('div', { class: 'panel-isi' }, keadaanKosong('Tidak ada undangan yang cocok', 'Ubah kata kunci pencarian atau kosongkan kolom cari untuk melihat semua undangan.', null)),
        pagerAdmin({ halaman, halamanTotal, total, satuan: 'undangan', saatHal: (h) => { state.halaman = h; muat(); } })
      )
    );
  }

  await muat();
}

/* ---------- Audit admin ---------- */
async function tabAudit(wadah) {
  wadah.replaceChildren();
  const state = stateAudit;
  let urutan = 0;

  const { form: formCari } = formCariAdmin({
    id: 'cari-audit', nilai: state.q, placeholder: 'Cari aksi, admin, target, atau detail…',
    saatCari: (nilai) => { if (nilai === state.q) return; state.q = nilai; state.halaman = 1; muat(); },
  });
  const hasil = h('div');
  wadah.replaceChildren(formCari, hasil);

  async function muat() {
    const saya = ++urutan;
    hasil.replaceChildren(keadaanMemuat('Memuat catatan audit…'));
    const params = new URLSearchParams({ batas: String(BATAS_ADMIN), halaman: String(state.halaman) });
    if (state.q) params.set('q', state.q);
    let data;
    try { data = await api('/app/api/admin/audit?' + params.toString()); }
    catch (err) { if (saya === urutan) hasil.replaceChildren(keadaanGalat(err.message)); return; }
    if (saya !== urutan) return;
    const daftar = data.catatan || [];
    const total = Number(data.total) || 0;
    const halaman = data.halaman || 1;
    const halamanTotal = data.halaman_total || 1;
    hasil.replaceChildren(
      h('div', { class: 'panel' },
        h('div', { class: 'panel-kepala' }, h('h2', null, `Audit admin (${total})`), h('span', { class: 'kecil redup' }, `Tindakan admin terbaru di atas · ${BATAS_ADMIN} per halaman`)),
        daftar.length ? h('div', { class: 'tabel-gulir' }, h('table', { class: 'tabel' },
          h('thead', null, h('tr', null, h('th', null, 'Waktu'), h('th', null, 'Admin'), h('th', null, 'Aksi'), h('th', null, 'Target'), h('th', null, 'Detail'))),
          h('tbody', null, daftar.map((c) => h('tr', null,
            h('td', { style: 'white-space: nowrap; text-align: left' }, waktuAudit(c.dibuat_pada)),
            h('td', null, c.admin_nama || '—', c.admin_email ? h('div', null, h('span', { class: 'kecil redup' }, c.admin_email)) : null),
            h('td', null, h('strong', null, LABEL_AUDIT[c.aksi] || c.aksi)),
            h('td', null, c.target_jenis ? `${c.target_jenis} / ${c.target_id || '—'}` : '—'),
            h('td', { style: 'white-space: normal; min-width: 220px; text-align: left' }, ringkasAudit(c) || '—')
          )))
        )) : h('div', { class: 'panel-isi' }, keadaanKosong('Belum ada catatan audit', 'Tindakan admin seperti mengubah katalog, refund, moderasi ucapan, dan ganti templat akan tercatat di sini.', null)),
        pagerAdmin({ halaman, halamanTotal, total, satuan: 'catatan', saatHal: (h) => { state.halaman = h; muat(); } })
      )
    );
  }

  await muat();
}

async function bukaGantiTemplat(u) {
  let data;
  let riwayat = [];
  try {
    const [d, r] = await Promise.all([
      api('/app/api/admin/templat'),
      api(`/app/api/admin/undangan/${encodeURIComponent(u.id)}/templat/riwayat`),
    ]);
    data = d;
    riwayat = r.riwayat || [];
  } catch (err) { beritahu(err.message, { galat: true }); return; }
  const daftarTemplat = data.templat || [];
  const pilih = h('select', { id: 'ganti-templat-pilih', name: 'templat_kode' },
    ...daftarTemplat.map((t) => h('option', { value: t.kode, selected: t.kode === u.templat_kode }, `${t.nama}${t.aktif ? '' : ' (nonaktif)'}`))
  );
  const daftarRiwayat = riwayat.length
    ? h('ul', { class: 'daftar-pesanan-singkat', id: 'riwayat-templat', style: 'border: 1px solid var(--garis); border-radius: 4px; max-height: 26vh; overflow: auto; margin: 6px 0 0' },
      riwayat.map((r) => h('li', null,
        h('div', { style: 'text-align: left' },
          h('div', null, `${r.templat_lama_nama || '—'} → ${r.templat_baru_nama}`),
          h('div', { class: 'kecil redup' }, `${tanggalPendek(r.dibuat_pada)}${r.diubah_oleh_nama ? ` · ${r.diubah_oleh_nama}` : ''}`)
        )
      )))
    : h('p', { class: 'kecil redup', id: 'riwayat-templat', style: 'margin: 6px 0 0' }, 'Belum ada riwayat perubahan templat untuk undangan ini.');
  const isi = h('div', null,
    h('p', null, 'Ganti templat untuk undangan ', h('strong', null, u.judul || u.slug), ' (', h('code', null, `/u/${u.slug}`), ')?'),
    h('p', { class: 'kecil redup' }, 'Tema dan gaya yang sudah dipilih pelanggan di editor tetap dipertahankan. Undangan yang belum mengatur tema/gaya akan mengikuti templat baru. Alamat /u/ dan status undangan tidak berubah.'),
    bidang({ id: 'ganti-templat-pilih', label: 'Templat baru', kendali: pilih }),
    h('h3', { class: 'sub-judul' }, 'Riwayat perubahan templat'),
    daftarRiwayat
  );
  const batal = h('button', { type: 'button', class: 'tombol tombol-garis' }, 'Batal');
  const simpan = h('button', { type: 'button', class: 'tombol' }, 'Ganti templat');
  const dlg = bukaDialog({ judul: 'Ganti templat undangan', isi, aksi: [batal, simpan] });
  batal.addEventListener('click', dlg.tutup);
  simpan.addEventListener('click', async () => {
    tombolSibuk(simpan, true, 'Menyimpan…');
    try {
      await api(`/app/api/admin/undangan/${encodeURIComponent(u.id)}/templat`, { metode: 'PUT', body: { templat_kode: pilih.value } });
      dlg.tutup();
      beritahu('Templat undangan diganti.');
      await tabUndangan(document.getElementById('admin-isi'));
    } catch (err) {
      beritahu(err.message, { galat: true });
      tombolSibuk(simpan, false);
    }
  });
}

function bukaRsvp(undangan, ringkasan, daftar) {
  const baris = (r) => h('li', { class: r.disembunyikan ? 'baris-tersembunyi' : null },
    h('div', { style: 'text-align:left; flex: 1' },
      h('strong', null, r.nama), ' ', h('span', { class: 'lencana lencana-' + r.kehadiran }, r.kehadiran === 'hadir' ? `Hadir · ${r.jumlah_tamu} orang` : 'Tidak hadir'),
      r.disembunyikan ? h('span', { class: 'lencana lencana-draf', style: 'margin-left: 6px' }, 'Disembunyikan') : null,
      r.ucapan ? h('div', { style: 'white-space: normal; margin-top: 4px; font-size: 14px' }, r.ucapan) : null,
      h('div', { class: 'kecil redup' }, tanggalPanjang(r.dibuat_pada))
    ),
    h('span', { class: 'sel-aksi' },
      h('button', { type: 'button', class: 'tombol tombol-garis tombol-kecil', dataset: { sembunyiRsvpAdmin: r.id, sembunyikan: r.disembunyikan ? '0' : '1' } }, r.disembunyikan ? 'Tampilkan' : 'Sembunyikan'),
      h('button', { type: 'button', class: 'tombol tombol-bahaya tombol-kecil', dataset: { hapusRsvpAdmin: r.id } }, 'Hapus')
    )
  );
  const isi = h('div', null,
    h('p', null, h('strong', null, `${ringkasan.hadir} tamu hadir`), ` · ${ringkasan.total_tamu} orang · ${ringkasan.tidak_hadir} mendoakan dari jauh · ${ringkasan.total} RSVP`),
    ringkasan.disembunyikan ? h('p', { class: 'kecil redup' }, `${ringkasan.disembunyikan} RSVP disembunyikan dari halaman tamu.`) : null,
    daftar.length
      ? h('ul', { class: 'daftar-pesanan-singkat', style: 'border: 1px solid var(--garis); border-radius: 4px; max-height: 50vh; overflow: auto' }, daftar.map(baris))
      : h('p', { class: 'redup' }, 'Belum ada RSVP untuk undangan ini.')
  );
  const unduh = h('a', { class: 'tombol', href: `/app/api/admin/undangan/${encodeURIComponent(undangan.id)}/rsvp.csv`, download: '' }, 'Unduh CSV');
  const tutup = h('button', { type: 'button', class: 'tombol tombol-garis' }, 'Tutup');
  const dlg = bukaDialog({ judul: 'Rekap RSVP', isi, aksi: [unduh, tutup] });
  tutup.addEventListener('click', dlg.tutup);

  async function muatUlangDialog() {
    try {
      const data = await api(`/app/api/admin/undangan/${encodeURIComponent(undangan.id)}/rsvp`);
      bukaRsvp(data.undangan, data.ringkasan, data.daftar || []);
    } catch (err) { beritahu(err.message, { galat: true }); }
  }

  dlg.kotak.addEventListener('click', async (e) => {
    const sembunyi = e.target.closest('[data-sembunyi-rsvp-admin]');
    if (sembunyi) {
      const akanSembunyi = sembunyi.dataset.sembunyikan === '1';
      tombolSibuk(sembunyi, true, 'Menyimpan…');
      try {
        await api(`/app/api/admin/undangan/${encodeURIComponent(undangan.id)}/rsvp/${encodeURIComponent(sembunyi.dataset.sembunyiRsvpAdmin)}/sembunyikan`, { metode: 'POST', body: { sembunyikan: akanSembunyi } });
        beritahu(akanSembunyi ? 'Ucapan disembunyikan dari halaman tamu.' : 'Ucapan ditampilkan kembali di halaman tamu.');
        await muatUlangDialog();
      } catch (err) { beritahu(err.message, { galat: true }); tombolSibuk(sembunyi, false); }
      return;
    }
    const hapus = e.target.closest('[data-hapus-rsvp-admin]');
    if (hapus) {
      const r = daftar.find((x) => x.id === hapus.dataset.hapusRsvpAdmin);
      dlg.tutup();
      const batal = h('button', { type: 'button', class: 'tombol tombol-garis' }, 'Batal');
      const ya = h('button', { type: 'button', class: 'tombol tombol-bahaya' }, 'Hapus RSVP');
      const konfirm = bukaDialog({
        judul: 'Hapus RSVP tamu?',
        isi: h('p', null, 'RSVP dari ', h('strong', null, (r && r.nama) || 'tamu'), ' akan dihapus permanen dan tidak lagi dihitung di rekap.'),
        aksi: [batal, ya],
      });
      batal.addEventListener('click', () => { konfirm.tutup(); muatUlangDialog(); });
      ya.addEventListener('click', async () => {
        tombolSibuk(ya, true, 'Menghapus…');
        try {
          await api(`/app/api/admin/undangan/${encodeURIComponent(undangan.id)}/rsvp/${encodeURIComponent(hapus.dataset.hapusRsvpAdmin)}`, { metode: 'DELETE', body: {} });
          konfirm.tutup();
          beritahu('RSVP dihapus.');
          await muatUlangDialog();
        } catch (err) { beritahu(err.message, { galat: true }); tombolSibuk(ya, false); }
      });
    }
  });
}

/* ---------- Kerangka tab ---------- */
async function bukaTab(id) {
  tabAktif = id;
  const wadah = document.getElementById('admin-isi');
  document.querySelectorAll('#tab-admin button').forEach((b) => b.setAttribute('aria-selected', b.dataset.tab === id ? 'true' : 'false'));
  if (id === 'ringkasan') await tabRingkasan(wadah);
  else if (id === 'templat') await tabTemplat(wadah);
  else if (id === 'paket') await tabPaket(wadah);
  else if (id === 'pesanan') await tabPesanan(wadah);
  else if (id === 'undangan') await tabUndangan(wadah);
  else if (id === 'audit') await tabAudit(wadah);
}

async function mulai() {
  pengguna = await penggunaSaatIni();
  if (!wajibMasuk(pengguna, 'admin')) return;
  const akar = document.getElementById('admin-akar');
  akar.before(await pasangKepala({ aktif: '' }));
  mulaiGerak();

  const tabBar = h('div', { class: 'tab-admin', id: 'tab-admin', role: 'tablist', 'aria-label': 'Bagian admin' });
  const isi = h('div', { id: 'admin-isi' });
  akar.replaceChildren(
    h('div', { class: 'kerja-kepala' },
      h('div', { class: 'kerja-kepala-baris' },
        h('div', null,
          h('p', { class: 'etiket' }, 'Admin'),
          h('h1', null, 'Kelola Undara'),
          h('p', null, 'Atur katalog, awasi pesanan dan pembayaran, moderasi ucapan, serta telusuri jejak audit.')
        ),
        h('span', { class: 'etalase' }, 'Meja kerja admin')
      )
    ),
    tabBar,
    isi
  );
  for (const t of TAB) {
    const b = h('button', { type: 'button', role: 'tab', id: 'tab-' + t.id, dataset: { tab: t.id }, 'aria-selected': 'false', 'aria-controls': 'admin-isi' }, t.label);
    b.addEventListener('click', () => bukaTab(t.id));
    tabBar.append(b);
  }

  // Delegasi klik untuk tabel (templat, paket, pesanan, undangan)
  akar.addEventListener('click', async (e) => {
    const r = e.target.closest('[data-refund]');
    if (r) {
      const o = petaPesanan.get(r.dataset.refund);
      if (o) bukaRefund(o);
      else beritahu('Pesanan tidak ditemukan. Muat ulang tab Pesanan.', { galat: true });
      return;
    }
    const k = e.target.closest('[data-kedaluwarsa]');
    if (k) {
      tombolSibuk(k, true, 'Memproses…');
      try {
        await api(`/app/api/admin/pesanan/${encodeURIComponent(k.dataset.kedaluwarsa)}/kedaluwarsa`, { metode: 'POST', body: {} });
        beritahu('Pesanan ditandai kedaluwarsa.');
        await tabPesanan(document.getElementById('admin-isi'));
      } catch (err) { beritahu(err.message, { galat: true }); tombolSibuk(k, false); }
      return;
    }
    const g = e.target.closest('[data-ganti-templat]');
    if (g) {
      const u = petaUndanganAdmin.get(g.dataset.gantiTemplat);
      if (u) await bukaGantiTemplat(u);
      else beritahu('Undangan tidak ditemukan. Muat ulang tab Undangan.', { galat: true });
      return;
    }
    const v = e.target.closest('[data-lihat-rsvp]');
    if (v) {
      try {
        const data = await api(`/app/api/admin/undangan/${encodeURIComponent(v.dataset.lihatRsvp)}/rsvp`);
        bukaRsvp(data.undangan, data.ringkasan, data.daftar || []);
      } catch (err) { beritahu(err.message, { galat: true }); }
    }
  });

  await bukaTab('ringkasan');
}

mulai();
