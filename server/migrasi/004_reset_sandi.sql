-- 004: token reset kata sandi. Token asli hanya dikirim ke pengguna; database menyimpan hash SHA-256.
CREATE TABLE IF NOT EXISTS reset_sandi (
  id TEXT PRIMARY KEY,
  pengguna_id TEXT NOT NULL REFERENCES pengguna(id) ON DELETE CASCADE,
  kedaluwarsa_pada TEXT NOT NULL,
  dipakai_pada TEXT,
  dibuat_pada TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_reset_sandi_pengguna ON reset_sandi(pengguna_id);
CREATE INDEX IF NOT EXISTS idx_reset_sandi_kedaluwarsa ON reset_sandi(kedaluwarsa_pada);
