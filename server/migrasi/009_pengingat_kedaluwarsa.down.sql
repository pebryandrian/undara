-- Rollback 009: hapus penanda pengingat kedaluwarsa.
ALTER TABLE undangan DROP COLUMN pengingat_kedaluwarsa_untuk;
ALTER TABLE undangan DROP COLUMN pengingat_kedaluwarsa_pada;
