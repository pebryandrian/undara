-- Rollback 001: hapus semua tabel (hanya untuk lingkungan pengembangan; ini menghapus data).
DROP TABLE IF EXISTS rsvp;
DROP TABLE IF EXISTS webhook_masuk;
DROP TABLE IF EXISTS pembayaran;
DROP TABLE IF EXISTS pesanan;
DROP TABLE IF EXISTS undangan;
DROP TABLE IF EXISTS paket;
DROP TABLE IF EXISTS templat;
DROP TABLE IF EXISTS sesi;
DROP TABLE IF EXISTS percobaan;
DROP TABLE IF EXISTS pengguna;
DROP TABLE IF EXISTS migrasi;
