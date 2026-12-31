-- 006: riwayat perubahan templat undangan oleh admin (audit ringan, ikut terhapus bila undangan dihapus).
CREATE TABLE riwayat_templat (
  id TEXT PRIMARY KEY,
  undangan_id TEXT NOT NULL REFERENCES undangan(id) ON DELETE CASCADE,
  templat_lama_id TEXT REFERENCES templat(id),
  templat_baru_id TEXT NOT NULL REFERENCES templat(id),
  diubah_oleh TEXT REFERENCES pengguna(id),
  dibuat_pada TEXT NOT NULL
);
CREATE INDEX riwayat_templat_undangan ON riwayat_templat(undangan_id, dibuat_pada);
