#!/usr/bin/env node
/* Membuat akun demo Undara di database (data/undara.db, atau UNDARA_DB bila diisi):
     - Admin demo   : admin.demo@undara.id / admin-demo-undara-2026
     - Pelanggan    : demo@undara.id / demo-pelanggan-2026
     - Undangan aktif contoh untuk pelanggan demo: /u/demo-rina-dimas (paket Premium) + 2 RSVP tamu.
   Aman dijalankan ulang: akun & undangan yang sudah ada tidak ditimpa.
   Jalankan: npm run demo:akun */
import path from 'node:path';
import { AKAR, bukaDb, migrasi, sekarang, idBaru, transaksi } from '../server/db.js';
import { seed } from '../server/seed.js';
import { hashSandi } from '../server/keamanan.js';
import { buatServer } from '../server/index.js';

export const AKUN_DEMO = {
  admin: { nama: 'Admin Demo', email: 'admin.demo@undara.id', sandi: 'admin-demo-undara-2026' },
  pelanggan: { nama: 'Rina Lestari', email: 'demo@undara.id', sandi: 'demo-pelanggan-2026' },
  slug: 'demo-rina-dimas',
  templat: 'kawung-marun',
  paket: 'premium',
};

function dataDemo() {
  return {
    judul: 'Undangan Pernikahan Rina & Dimas',
    deskripsi: 'Undangan pernikahan digital Rina Lestari dan Dimas Pratama.',
    mempelai: {
      wanita: { nama: 'Rina Lestari', panggilan: 'Rina', ortu: 'Putri Bapak Ahmad Suryadi dan Ibu Sari Wulandari' },
      pria: { nama: 'Dimas Pratama', panggilan: 'Dimas', ortu: 'Putra Bapak Budi Santoso dan Ibu Wati Rahayu' },
    },
    acara: {
      tanggal: 'Sabtu, 12 Juni 2027',
      waktu: '2027-06-12T08:00:00+07:00',
      akad: { label: 'Akad Nikah', jam: '08.00 WIB' },
      resepsi: { label: 'Resepsi', jam: '11.00 WIB' },
      lokasi: 'Gedung Serbaguna Melati, Jl. Merdeka No. 12, Bandung',
    },
    kalender: [
      { nama: 'Akad Nikah', mulai: '2027-06-12T08:00:00+07:00', selesai: '2027-06-12T10:00:00+07:00' },
      { nama: 'Resepsi', mulai: '2027-06-12T11:00:00+07:00', selesai: '2027-06-12T14:00:00+07:00' },
    ],
    cerita: [
      { waktu: '2019', teks: 'Pertemuan pertama di acara kampus, berawal dari pinjam-pinjam pulpen.' },
      { waktu: '2022', teks: 'Mulai sering jalan berdua, dari warung kopi dekat kampus sampai Kota Tua.' },
      { waktu: '2025', teks: 'Lamaran di depan keluarga besar, dengan doa dan restu mereka.' },
    ],
    galeri: [
      { src: 'https://picsum.photos/seed/undara-demo-1/800/1000', alt: 'Foto berdua di taman' },
      { src: 'https://picsum.photos/seed/undara-demo-2/800/1000', alt: 'Foto di pantai' },
      { src: 'https://picsum.photos/seed/undara-demo-3/800/1000', alt: 'Foto dengan keluarga' },
      { src: 'https://picsum.photos/seed/undara-demo-4/800/1000', alt: 'Foto di acara lamaran' },
    ],
    amplop: { bank: 'Bank Contoh', rekening: '1234567890', pemilik: 'Rina Lestari' },
    kontak: { nomorWA: '6281234567890' },
    catatan: 'Terima kasih telah menjadi bagian dari hari bahagia kami.',
    tampilan: { tema: 'kawung-marun', gaya: 'kawung', bagian: [] },
  };
}

const RSVP_CONTOH = [
  { nama: 'Budi Santoso', kehadiran: 'hadir', jumlah_tamu: 2, ucapan: 'Selamat menempuh hidup baru, semoga sakinah mawaddah warahmah.' },
  { nama: 'Sari Dewi', kehadiran: 'tidak_hadir', jumlah_tamu: 0, ucapan: 'Maaf belum bisa hadir. Doa terbaik untuk kalian berdua.' },
];

/* Membuat akun demo pada db yang sudah terbuka. Mengembalikan ringkasan status tiap bagian. */
export async function buatAkunDemo(db) {
  const hasil = { admin: 'dilewati', pelanggan: 'dilewati', undangan: 'dilewati', rsvp: 0, idUndangan: '' };
  const waktu = sekarang();

  if (!db.prepare('SELECT 1 FROM pengguna WHERE email = ?').get(AKUN_DEMO.admin.email)) {
    db.prepare(`INSERT INTO pengguna (id, peran, nama, email, telepon, sandi_hash, dibuat_pada)
      VALUES (?, 'admin', ?, ?, NULL, ?, ?)`)
      .run(idBaru('usr_'), AKUN_DEMO.admin.nama, AKUN_DEMO.admin.email, hashSandi(AKUN_DEMO.admin.sandi), waktu);
    hasil.admin = 'dibuat';
  }

  // Akun pelanggan, undangan, pembayaran, dan RSVP dibuat lewat rute API yang sama dengan aplikasi,
  // memakai server sementara di port acak dan database yang sama.
  const { server } = buatServer({ db, folderStatis: path.join(AKAR, 'tidak-ada-folder-statis') });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const dasar = `http://127.0.0.1:${server.address().port}`;
  let cookie = '';

  async function panggil(metode, jalur, body) {
    const kepala = {};
    if (cookie) kepala.Cookie = cookie;
    if (body !== undefined) kepala['Content-Type'] = 'application/json';
    const res = await fetch(dasar + jalur, {
      method: metode, headers: kepala, body: body === undefined ? undefined : JSON.stringify(body),
    });
    const m = (res.headers.get('set-cookie') || '').match(/undara_sesi=([^;]*)/);
    if (m) cookie = `undara_sesi=${m[1]}`;
    const teks = await res.text();
    let json = null;
    try { json = teks ? JSON.parse(teks) : null; } catch { json = null; }
    return { status: res.status, json, teks };
  }

  try {
    const pelangganAda = db.prepare('SELECT 1 FROM pengguna WHERE email = ?').get(AKUN_DEMO.pelanggan.email);
    if (!pelangganAda) {
      const r = await panggil('POST', '/app/api/auth/daftar', {
        nama: AKUN_DEMO.pelanggan.nama, email: AKUN_DEMO.pelanggan.email, sandi: AKUN_DEMO.pelanggan.sandi, setuju: true,
      });
      if (r.status !== 201) throw new Error('Gagal membuat akun pelanggan demo: ' + ((r.json && r.json.galat) || r.teks));
      hasil.pelanggan = 'dibuat';
    } else {
      const r = await panggil('POST', '/app/api/auth/masuk', { email: AKUN_DEMO.pelanggan.email, sandi: AKUN_DEMO.pelanggan.sandi });
      if (r.status !== 200) {
        hasil.pelanggan = 'sudah ada (sandi berbeda — lewati pembuatan undangan)';
        return hasil;
      }
    }

    const daftar = await panggil('GET', '/app/api/undangan');
    const milik = (daftar.json && daftar.json.undangan) || [];
    const adaDemo = milik.find((u) => u.slug === AKUN_DEMO.slug);
    if (adaDemo) {
      hasil.idUndangan = adaDemo.id;
    } else if (db.prepare('SELECT 1 FROM undangan WHERE slug = ?').get(AKUN_DEMO.slug)) {
      hasil.undangan = 'slug sudah dipakai undangan lain';
    } else {
      const buat = await panggil('POST', '/app/api/undangan', { templat_kode: AKUN_DEMO.templat, slug: AKUN_DEMO.slug });
      if (buat.status !== 201) throw new Error('Gagal membuat undangan demo: ' + ((buat.json && buat.json.galat) || buat.teks));
      const id = buat.json.undangan.id;
      hasil.idUndangan = id;

      const simpan = await panggil('PUT', `/app/api/undangan/${id}`, { data: dataDemo() });
      if (simpan.status !== 200) throw new Error('Gagal menyimpan data undangan demo: ' + ((simpan.json && simpan.json.galat) || simpan.teks));

      const co = await panggil('POST', `/app/api/undangan/${id}/checkout`, { paket_kode: AKUN_DEMO.paket });
      if (co.status !== 201) throw new Error('Gagal checkout undangan demo: ' + ((co.json && co.json.galat) || co.teks));
      const bayar = await panggil('POST', `/app/api/pembayaran/${co.json.pembayaran.referensi}/simulasi`, { tipe: 'berhasil' });
      if (bayar.status !== 200) throw new Error('Gagal membayar undangan demo: ' + ((bayar.json && bayar.json.galat) || bayar.teks));
      hasil.undangan = 'dibuat';
    }

    if (hasil.idUndangan) {
      const undangan = db.prepare('SELECT id, status FROM undangan WHERE id = ?').get(hasil.idUndangan);
      const jumlah = db.prepare('SELECT COUNT(*) AS n FROM rsvp WHERE undangan_id = ?').get(hasil.idUndangan).n;
      if (undangan && undangan.status === 'aktif' && jumlah === 0) {
        for (const tamu of RSVP_CONTOH) {
          const r = await panggil('POST', `/app/api/undangan/${AKUN_DEMO.slug}/rsvp`, tamu);
          if (r.status === 201) hasil.rsvp += 1;
        }
      }
    }
    return hasil;
  } finally {
    await new Promise((r) => server.close(r));
  }
}

/* Menghapus akun demo (admin & pelanggan demo) beserta seluruh undangan, pesanan, pembayaran,
   RSVP, sesi, dan token resetnya. Akun lain tidak disentuh. Dipakai `npm run demo:hapus`. */
export function hapusAkunDemo(db) {
  const hasil = { pengguna: 0, undangan: 0, pesanan: 0, pembayaran: 0, rsvp: 0 };
  transaksi(db, () => {
    for (const email of [AKUN_DEMO.admin.email, AKUN_DEMO.pelanggan.email]) {
      const pengguna = db.prepare('SELECT id FROM pengguna WHERE email = ?').get(email);
      if (!pengguna) continue;
      const daftarUndangan = db.prepare('SELECT id FROM undangan WHERE pengguna_id = ?').all(pengguna.id);
      for (const un of daftarUndangan) {
        const daftarPesanan = db.prepare('SELECT id FROM pesanan WHERE undangan_id = ?').all(un.id);
        for (const order of daftarPesanan) {
          hasil.pembayaran += db.prepare('DELETE FROM pembayaran WHERE pesanan_id = ?').run(order.id).changes;
        }
        hasil.pesanan += db.prepare('DELETE FROM pesanan WHERE undangan_id = ?').run(un.id).changes;
        hasil.rsvp += db.prepare('DELETE FROM rsvp WHERE undangan_id = ?').run(un.id).changes;
        hasil.undangan += db.prepare('DELETE FROM undangan WHERE id = ?').run(un.id).changes;
      }
      db.prepare('DELETE FROM reset_sandi WHERE pengguna_id = ?').run(pengguna.id);
      db.prepare('DELETE FROM sesi WHERE pengguna_id = ?').run(pengguna.id);
      hasil.pengguna += db.prepare('DELETE FROM pengguna WHERE id = ?').run(pengguna.id).changes;
    }
  });
  return hasil;
}

const langsung = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
if (langsung) {
  const db = bukaDb();
  migrasi(db);
  seed(db, {});
  try {
    const hasil = await buatAkunDemo(db);
    const lokasi = process.env.UNDARA_DB || path.join(AKAR, 'data', 'undara.db');
    console.log(`Database: ${lokasi}`);
    console.log(`  Admin demo : ${hasil.admin}`);
    console.log(`  Pelanggan  : ${hasil.pelanggan}`);
    console.log(`  Undangan   : ${hasil.undangan}${hasil.idUndangan ? ` (${hasil.idUndangan})` : ''}`);
    console.log(`  RSVP tamu  : ${hasil.rsvp} ditambahkan`);
    console.log('');
    console.log('Akun demo:');
    console.log(`  Admin     : ${AKUN_DEMO.admin.email} / ${AKUN_DEMO.admin.sandi}   -> /admin`);
    console.log(`  Pelanggan : ${AKUN_DEMO.pelanggan.email} / ${AKUN_DEMO.pelanggan.sandi}   -> /dashboard, /editor`);
    console.log(`  Tamu      : /u/${AKUN_DEMO.slug}?to=Nama%20Tamu`);
  } finally {
    db.close();
  }
}
