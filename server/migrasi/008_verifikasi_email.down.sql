-- Rollback 008: hapus token verifikasi email dan kolom status verifikasi.
DROP TABLE verifikasi_email;
ALTER TABLE pengguna DROP COLUMN email_terverifikasi_pada;
