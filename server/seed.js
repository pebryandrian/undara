/* Mengisi katalog awal: 3 templat, 2 paket, dan akun admin dari pengaturan lingkungan.
   Aman dijalankan berulang: data yang sudah ada tidak ditimpa. */
import { sekarang, idBaru, transaksi } from './db.js';
import { hashSandi } from './keamanan.js';

export const TEMPLAT_AWAL = [
  {
    kode: 'kawung-marun',
    nama: 'Kawung Marun',
    suasana: 'Mewah klasik',
    tema: 'kawung-marun',
    gaya: 'kawung',
    deskripsi: 'Marun tua, emas, dan pintu kawung bersegel. Untuk pernikahan bernuansa adat yang tenang dan berwibawa.',
    urutan: 1,
  },
  {
    kode: 'senja-ungu',
    nama: 'Senja Ungu',
    suasana: 'Romantis',
    tema: 'senja-ungu',
    gaya: 'kawung',
    deskripsi: 'Ungu senja dengan aksen emas hangat dan huruf nama yang melengkung lembut. Cocok untuk acara sore hingga malam.',
    urutan: 2,
  },
  {
    kode: 'daun-sage',
    nama: 'Daun Sage',
    suasana: 'Segar alami',
    tema: 'daun-sage',
    gaya: 'kawung',
    deskripsi: 'Hijau sage yang sejuk dengan sentuhan gading. Pas untuk pesta kebun dan pernikahan di ruang terbuka.',
    urutan: 3,
  },
  {
    kode: 'samudra-biru',
    nama: 'Samudra Biru',
    suasana: 'Tenang luas',
    tema: 'biru-laut',
    gaya: 'polos',
    deskripsi: 'Biru laut dalam dan garis tunggal yang lapang. Untuk pernikahan yang tenang dan memberi ruang pada cerita kalian.',
    urutan: 4,
  },
  {
    kode: 'terakota-pagi',
    nama: 'Terakota Pagi',
    suasana: 'Hangat alami',
    tema: 'terakota',
    gaya: 'bingkai',
    deskripsi: 'Terakota dan krem yang hangat di dalam bingkai klasik. Pas untuk acara siang di halaman rumah.',
    urutan: 5,
  },
  {
    kode: 'malam-emas',
    nama: 'Malam Emas',
    suasana: 'Elegan malam',
    tema: 'malam-emas',
    gaya: 'kawung',
    deskripsi: 'Hitam pekat dan emas untuk resepsi malam yang khidmat dan berkelas.',
    urutan: 6,
  },
];

export const PAKET_AWAL = [
  {
    kode: 'reguler',
    nama: 'Reguler',
    harga: 99000,
    masa_aktif_hari: 180,
    batas_foto: 2,
    fitur: ['Semua templat', 'Galeri hingga 2 foto', 'RSVP tanpa batas tamu', 'Amplop digital & simpan kalender', 'Aktif 180 hari'],
    urutan: 1,
  },
  {
    kode: 'premium',
    nama: 'Premium',
    harga: 199000,
    masa_aktif_hari: 365,
    batas_foto: 4,
    fitur: ['Semua fitur Reguler', 'Galeri hingga 4 foto', 'Aktif 365 hari'],
    urutan: 2,
  },
];

export function seed(db, { adminEmail, adminSandi, adminNama = 'Admin Undara' } = {}) {
  const waktu = sekarang();
  transaksi(db, () => {
    const adaTemplat = db.prepare('SELECT 1 FROM templat WHERE kode = ?');
    const tambahT = db.prepare(`INSERT INTO templat (id, kode, nama, deskripsi, suasana, tema, gaya, pratinjau, aktif, urutan, dibuat_pada, diubah_pada)
      VALUES (?, ?, ?, ?, ?, ?, ?, NULL, 1, ?, ?, ?)`);
    for (const t of TEMPLAT_AWAL) {
      if (!adaTemplat.get(t.kode)) tambahT.run(idBaru('tpl_'), t.kode, t.nama, t.deskripsi, t.suasana, t.tema, t.gaya || 'kawung', t.urutan, waktu, waktu);
    }

    const adaPaket = db.prepare('SELECT 1 FROM paket WHERE kode = ?');
    const tambahP = db.prepare(`INSERT INTO paket (kode, nama, harga, masa_aktif_hari, batas_foto, fitur, aktif, urutan, diubah_pada)
      VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`);
    for (const p of PAKET_AWAL) {
      if (!adaPaket.get(p.kode)) tambahP.run(p.kode, p.nama, p.harga, p.masa_aktif_hari, p.batas_foto, JSON.stringify(p.fitur), p.urutan, waktu);
    }

    if (adminEmail && adminSandi) {
      const email = String(adminEmail).trim().toLowerCase();
      if (!db.prepare('SELECT 1 FROM pengguna WHERE email = ?').get(email)) {
        if (String(adminSandi).length < 12) throw new Error('Sandi admin minimal 12 karakter.');
        db.prepare(`INSERT INTO pengguna (id, peran, nama, email, telepon, sandi_hash, dibuat_pada)
          VALUES (?, 'admin', ?, ?, NULL, ?, ?)`).run(idBaru('usr_'), adminNama, email, hashSandi(adminSandi), waktu);
      }
    }
  });
}
