-- 002: akses undangan aktif untuk tamu + pembayaran sandbox
-- Tamu hanya butuh slug untuk membaca undangan aktif; kolom ini memudahkan query publik.
ALTER TABLE undangan ADD COLUMN judul TEXT NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS idx_undangan_status ON undangan(status);

-- Alasan refund/gagal di pesanan (opsional, dicatat admin).
ALTER TABLE pesanan ADD COLUMN catatan TEXT;
