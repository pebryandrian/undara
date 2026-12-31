-- 005: moderasi ucapan tamu (sembunyikan dari halaman tamu tanpa menghapus data).
ALTER TABLE rsvp ADD COLUMN disembunyikan INTEGER NOT NULL DEFAULT 0 CHECK (disembunyikan IN (0, 1));
