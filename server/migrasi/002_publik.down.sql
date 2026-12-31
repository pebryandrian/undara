-- Rollback 002: hapus indeks dan kolom yang ditambahkan.
DROP INDEX IF EXISTS idx_undangan_status;
ALTER TABLE pesanan DROP COLUMN catatan;
ALTER TABLE undangan DROP COLUMN judul;
