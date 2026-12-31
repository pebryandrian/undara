-- 009: penanda pengingat kedaluwarsa undangan agar email pengingat tidak dikirim berulang.
ALTER TABLE undangan ADD COLUMN pengingat_kedaluwarsa_pada TEXT;
ALTER TABLE undangan ADD COLUMN pengingat_kedaluwarsa_untuk TEXT;
