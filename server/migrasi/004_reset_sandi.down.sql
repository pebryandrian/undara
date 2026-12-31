-- Rollback 004: hapus tabel token reset kata sandi.
DROP INDEX IF EXISTS idx_reset_sandi_kedaluwarsa;
DROP INDEX IF EXISTS idx_reset_sandi_pengguna;
DROP TABLE IF EXISTS reset_sandi;
