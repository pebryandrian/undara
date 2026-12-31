-- 007: jejak audit tindakan admin (katalog, pesanan, moderasi RSVP, ganti templat).
CREATE TABLE IF NOT EXISTS audit_admin (
  id TEXT PRIMARY KEY,
  admin_id TEXT REFERENCES pengguna(id) ON DELETE SET NULL,
  aksi TEXT NOT NULL,
  target_jenis TEXT,
  target_id TEXT,
  detail TEXT,
  dibuat_pada TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_audit_admin_waktu ON audit_admin(dibuat_pada);
CREATE INDEX IF NOT EXISTS idx_audit_admin_admin ON audit_admin(admin_id);
