-- 001: skema awal Undara
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS pengguna (
  id TEXT PRIMARY KEY,
  peran TEXT NOT NULL CHECK (peran IN ('pelanggan', 'admin')),
  nama TEXT NOT NULL CHECK (length(nama) BETWEEN 1 AND 80),
  email TEXT NOT NULL UNIQUE CHECK (email = lower(email)),
  telepon TEXT,
  sandi_hash TEXT NOT NULL,
  dibuat_pada TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sesi (
  id TEXT PRIMARY KEY,
  pengguna_id TEXT NOT NULL REFERENCES pengguna(id) ON DELETE CASCADE,
  kedaluwarsa_pada TEXT NOT NULL,
  dibuat_pada TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sesi_pengguna ON sesi(pengguna_id);
CREATE INDEX IF NOT EXISTS idx_sesi_kedaluwarsa ON sesi(kedaluwarsa_pada);

CREATE TABLE IF NOT EXISTS templat (
  id TEXT PRIMARY KEY,
  kode TEXT NOT NULL UNIQUE CHECK (kode GLOB '[a-z0-9]*' AND kode NOT GLOB '*[^a-z0-9-]*'),
  nama TEXT NOT NULL,
  deskripsi TEXT NOT NULL,
  suasana TEXT NOT NULL,
  tema TEXT NOT NULL,
  pratinjau TEXT,
  aktif INTEGER NOT NULL DEFAULT 1 CHECK (aktif IN (0, 1)),
  urutan INTEGER NOT NULL DEFAULT 0,
  dibuat_pada TEXT NOT NULL,
  diubah_pada TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS paket (
  kode TEXT PRIMARY KEY CHECK (kode GLOB '[a-z0-9]*' AND kode NOT GLOB '*[^a-z0-9-]*'),
  nama TEXT NOT NULL,
  harga INTEGER NOT NULL CHECK (harga > 0),
  masa_aktif_hari INTEGER NOT NULL CHECK (masa_aktif_hari > 0),
  batas_foto INTEGER NOT NULL CHECK (batas_foto BETWEEN 0 AND 4),
  fitur TEXT NOT NULL,
  aktif INTEGER NOT NULL DEFAULT 1 CHECK (aktif IN (0, 1)),
  urutan INTEGER NOT NULL DEFAULT 0,
  diubah_pada TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS undangan (
  id TEXT PRIMARY KEY,
  pengguna_id TEXT NOT NULL REFERENCES pengguna(id) ON DELETE RESTRICT,
  templat_id TEXT NOT NULL REFERENCES templat(id) ON DELETE RESTRICT,
  slug TEXT NOT NULL UNIQUE CHECK (length(slug) BETWEEN 3 AND 60 AND slug GLOB '[a-z0-9]*' AND slug NOT GLOB '*[^a-z0-9-]*'),
  status TEXT NOT NULL CHECK (status IN ('draf', 'menunggu_bayar', 'aktif', 'kedaluwarsa', 'nonaktif')),
  data TEXT NOT NULL CHECK (json_valid(data)),
  aktif_sampai TEXT,
  dibuat_pada TEXT NOT NULL,
  diubah_pada TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_undangan_pengguna ON undangan(pengguna_id);
CREATE INDEX IF NOT EXISTS idx_undangan_templat ON undangan(templat_id);

CREATE TABLE IF NOT EXISTS pesanan (
  id TEXT PRIMARY KEY,
  nomor TEXT NOT NULL UNIQUE,
  pengguna_id TEXT NOT NULL REFERENCES pengguna(id) ON DELETE RESTRICT,
  undangan_id TEXT NOT NULL REFERENCES undangan(id) ON DELETE RESTRICT,
  paket_kode TEXT NOT NULL,
  paket_nama TEXT NOT NULL,
  harga INTEGER NOT NULL CHECK (harga > 0),
  masa_aktif_hari INTEGER NOT NULL CHECK (masa_aktif_hari > 0),
  batas_foto INTEGER NOT NULL CHECK (batas_foto BETWEEN 0 AND 4),
  status TEXT NOT NULL CHECK (status IN ('menunggu_bayar', 'dibayar', 'dibatalkan', 'kedaluwarsa', 'dikembalikan')),
  kedaluwarsa_pada TEXT NOT NULL,
  dibayar_pada TEXT,
  dibuat_pada TEXT NOT NULL,
  diubah_pada TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_pesanan_pengguna ON pesanan(pengguna_id);
CREATE INDEX IF NOT EXISTS idx_pesanan_status ON pesanan(status);
CREATE INDEX IF NOT EXISTS idx_pesanan_undangan ON pesanan(undangan_id);
-- Satu undangan hanya boleh punya satu pesanan yang menunggu pembayaran.
CREATE UNIQUE INDEX IF NOT EXISTS idx_pesanan_satu_menunggu ON pesanan(undangan_id) WHERE status = 'menunggu_bayar';

CREATE TABLE IF NOT EXISTS pembayaran (
  id TEXT PRIMARY KEY,
  pesanan_id TEXT NOT NULL REFERENCES pesanan(id) ON DELETE RESTRICT,
  penyedia TEXT NOT NULL,
  referensi TEXT NOT NULL UNIQUE,
  jumlah INTEGER NOT NULL CHECK (jumlah >= 0),
  status TEXT NOT NULL CHECK (status IN ('menunggu', 'berhasil', 'gagal', 'kedaluwarsa', 'dibatalkan', 'dikembalikan')),
  alasan_gagal TEXT,
  dibuat_pada TEXT NOT NULL,
  diubah_pada TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_pembayaran_pesanan ON pembayaran(pesanan_id);

CREATE TABLE IF NOT EXISTS webhook_masuk (
  id TEXT PRIMARY KEY,
  penyedia TEXT NOT NULL,
  referensi TEXT NOT NULL,
  tipe TEXT NOT NULL,
  muatan TEXT NOT NULL,
  diterima_pada TEXT NOT NULL,
  UNIQUE (penyedia, referensi, tipe, muatan)
);

CREATE TABLE IF NOT EXISTS rsvp (
  id TEXT PRIMARY KEY,
  undangan_id TEXT NOT NULL REFERENCES undangan(id) ON DELETE CASCADE,
  nama TEXT NOT NULL CHECK (length(nama) BETWEEN 1 AND 80),
  kehadiran TEXT NOT NULL CHECK (kehadiran IN ('hadir', 'tidak_hadir')),
  jumlah_tamu INTEGER NOT NULL CHECK (jumlah_tamu BETWEEN 0 AND 10),
  ucapan TEXT CHECK (ucapan IS NULL OR length(ucapan) <= 500),
  alamat_ip_hash TEXT NOT NULL,
  dibuat_pada TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_rsvp_undangan ON rsvp(undangan_id, dibuat_pada);

CREATE TABLE IF NOT EXISTS percobaan (
  kunci TEXT PRIMARY KEY,
  jumlah INTEGER NOT NULL CHECK (jumlah >= 0),
  reset_pada TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS migrasi (
  nomor TEXT PRIMARY KEY,
  diterapkan_pada TEXT NOT NULL
);
