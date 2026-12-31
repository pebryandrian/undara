-- 008: verifikasi email pelanggan. Token asli hanya dikirim ke email; database menyimpan hash SHA-256.
ALTER TABLE pengguna ADD COLUMN email_terverifikasi_pada TEXT;
CREATE TABLE IF NOT EXISTS verifikasi_email (
  id TEXT PRIMARY KEY,
  pengguna_id TEXT NOT NULL REFERENCES pengguna(id) ON DELETE CASCADE,
  kedaluwarsa_pada TEXT NOT NULL,
  dipakai_pada TEXT,
  dibuat_pada TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_verifikasi_email_pengguna ON verifikasi_email(pengguna_id);
CREATE INDEX IF NOT EXISTS idx_verifikasi_email_kedaluwarsa ON verifikasi_email(kedaluwarsa_pada);
