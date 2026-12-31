/* Memeriksa aturan desain yang bisa diukur: kontras teks, token, dan gerak yang menghormati pengguna. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { AKAR } from '../server/db.js';

function terang(hex) {
  const n = hex.replace('#', '');
  const penuh = n.length === 3 ? n.split('').map((c) => c + c).join('') : n;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(penuh.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function kontras(a, b) {
  const [l1, l2] = [terang(a), terang(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

test('pasangan warna utama memenuhi kontras minimal 4.5:1', () => {
  const pasangan = [
    ['teks di latar', '#1c1112', '#f4ecdc', 4.5],
    ['teks di permukaan', '#1c1112', '#fcf8ef', 4.5],
    ['teks redup di latar', '#67574f', '#f4ecdc', 4.5],
    ['teks redup di permukaan', '#67574f', '#fcf8ef', 4.5],
    ['aksen di latar', '#6e1622', '#f4ecdc', 4.5],
    ['aksen di permukaan', '#6e1622', '#fcf8ef', 4.5],
    ['teks tombol di aksen', '#ffffff', '#6e1622', 4.5],
    ['teks tombol utama hover', '#ffffff', '#4b0e17', 4.5],
    ['aksen di aksen-lembut', '#6e1622', '#f0ddd5', 4.5],
    ['bahaya di permukaan', '#a32119', '#fcf8ef', 4.5],
    ['sukses di permukaan', '#1c6240', '#fcf8ef', 4.5],
    ['emas gelap di permukaan', '#7d5a1f', '#fcf8ef', 4.5],
    ['lencana aktif', '#14512f', '#e1efe6', 4.5],
    ['lencana menunggu', '#664200', '#faeccf', 4.5],
    ['lencana bahaya', '#7c1a14', '#f8e3df', 4.5],
    ['teks di area tinta', '#f4ecdc', '#12080a', 4.5],
    ['teks redup di area tinta', '#cbbcab', '#12080a', 4.5],
    ['emas terang di area tinta', '#f0dca8', '#12080a', 4.5],
    ['tinta di emas', '#12080a', '#c9a45c', 4.5],
    ['tinta di emas terang', '#12080a', '#f0dca8', 4.5],
    ['gading di tinta-2', '#f4ecdc', '#1c0c10', 4.5],
    ['redup gelap di tinta-2', '#cbbcab', '#1c0c10', 4.5],
    ['peringatan di permukaan', '#7a4f00', '#fcf8ef', 4.5],
    ['teks galat di latar bahaya', '#7c1a14', '#f8e3df', 4.5],
    ['teks info di latar sukses', '#144a2f', '#e1efe6', 4.5],
    ['teks peringatan di latar kuning', '#5c3a00', '#faeccf', 4.5],
  ];
  for (const [nama, depan, belakang, minimal] of pasangan) {
    const rasio = kontras(depan, belakang);
    assert.ok(rasio >= minimal, `${nama}: ${rasio.toFixed(2)}:1 < ${minimal}:1 (${depan} di ${belakang})`);
  }
});

test('semua berkas tema di folder tema/ memenuhi kontras teks minimal 4.5:1', () => {
  const folder = path.join(AKAR, 'tema');
  const berkas = fs.readdirSync(folder).filter((n) => n.endsWith('.json') && !n.startsWith('_'));
  assert.ok(berkas.length >= 6, 'minimal 6 tema tersedia');
  const pasangan = [
    ['gading di latar', 'gading', 'latar'],
    ['redup di latar', 'redup', 'latar'],
    ['emas di latar', 'emas', 'latar'],
    ['latar di atas emas (tombol)', 'latar', 'emas'],
    ['gading di kartu', 'gading', 'kartu'],
    ['redup di kartu', 'redup', 'kartu'],
    ['emas di kartu', 'emas', 'kartu'],
    ['latar di atas sorot (segel)', 'latar', 'sorot'],
  ];
  for (const nama of berkas) {
    const tema = JSON.parse(fs.readFileSync(path.join(folder, nama), 'utf8'));
    for (const [label, depan, belakang] of pasangan) {
      const a = tema.warna && tema.warna[depan];
      const b = tema.warna && tema.warna[belakang];
      assert.ok(a && b, `${nama}: warna ${depan}/${belakang} ada`);
      const rasio = kontras(a, b);
      assert.ok(rasio >= 4.5, `${nama} — ${label}: ${rasio.toFixed(2)}:1 < 4.5:1 (${a} di ${b})`);
    }
  }
});

test('komponen interaktif utama punya gaya fokus terlihat', () => {
  const ui = fs.readFileSync(path.join(AKAR, 'src', 'platform', 'ui.css'), 'utf8');
  assert.match(ui, /:focus-visible\s*\{[^}]*outline:\s*2px solid/);
  assert.match(ui, /prefers-reduced-motion:\s*reduce/);
  assert.match(ui, /\.lewati\b/);
});

test('ukuran font isi kendali formulir minimal 16px (tidak memicu zoom di iOS)', () => {
  const ui = fs.readFileSync(path.join(AKAR, 'src', 'platform', 'ui.css'), 'utf8');
  assert.match(ui, /\.bidang input[^{]*\{[^}]*font:\s*400 16px/);
});

test('semua token warna/radius/spasi didefinisikan sebagai variabel', () => {
  const ui = fs.readFileSync(path.join(AKAR, 'src', 'platform', 'ui.css'), 'utf8');
  for (const v of ['--latar', '--permukaan', '--teks', '--teks-redup', '--aksen', '--bahaya', '--sukses', '--garis', '--r-1', '--s-4', '--font-judul', '--font-isi', '--tinta', '--gading', '--emas']) {
    assert.ok(ui.includes(v + ':'), 'token ' + v);
  }
});

test('semua animasi baru dimatikan atau dipersingkat pada prefers-reduced-motion', () => {
  const ui = fs.readFileSync(path.join(AKAR, 'src', 'platform', 'ui.css'), 'utf8');
  const kerja = fs.readFileSync(path.join(AKAR, 'src', 'platform', 'kerja.css'), 'utf8');
  const jualan = fs.readFileSync(path.join(AKAR, 'src', 'platform', 'jualan.css'), 'utf8');
  const gerak = fs.readFileSync(path.join(AKAR, 'src', 'platform', 'gerak.js'), 'utf8');
  assert.match(ui, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(kerja, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(gerak, /prefers-reduced-motion: reduce/);
  // Pita berjalan dihentikan untuk pengguna yang meminta kurangi gerakan.
  const pengurangan = ui.split('@media (prefers-reduced-motion: reduce)').pop();
  assert.match(pengurangan, /animation-duration:\s*\.01ms/);
  assert.match(jualan, /\.pita-rel\s*\{[^}]*animation:/);
});

test('animasi hanya memakai properti yang ramah render (transform/opacity/filter/clip-path)', () => {
  const berkas = ['ui.css', 'jualan.css', 'jualan-lanjut.css', 'tampilan-baru.css', 'kerja.css', 'pratinjau.css'].map((n) => path.join(AKAR, 'src', 'platform', n));
  const terlarang = /@keyframes\s+[\w-]+\s*\{[^}]*(?:width|height|top|left|margin|padding)\s*:/g;
  for (const f of berkas) {
    const isi = fs.readFileSync(f, 'utf8');
    const cocok = isi.match(terlarang);
    assert.equal(cocok, null, path.basename(f) + ' menganimasikan properti tata letak: ' + (cocok && cocok[0]));
  }
});
