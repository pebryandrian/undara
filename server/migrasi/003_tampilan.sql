-- 003: gaya tata letak templat (kawung / polos / bingkai).
-- Tema & urutan bagian undangan disimpan di data JSON undangan (data.tampilan), jadi tidak perlu kolom baru.
ALTER TABLE templat ADD COLUMN gaya TEXT NOT NULL DEFAULT 'kawung';
