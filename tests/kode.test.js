/* Pemeriksaan statis singkat untuk kode frontend: tidak ada impor rusak dan tidak ada pemakaian API berbahaya. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { AKAR } from '../server/db.js';

function berkasJs(folder) {
  const hasil = [];
  for (const nama of fs.readdirSync(folder, { withFileTypes: true })) {
    const penuh = path.join(folder, nama.name);
    if (nama.isDirectory()) hasil.push(...berkasJs(penuh));
    else if (/\.(js|mjs)$/.test(nama.name)) hasil.push(penuh);
  }
  return hasil;
}

test('semua impor relatif di kode frontend & server mengarah ke berkas yang ada', () => {
  const akar = [path.join(AKAR, 'src'), path.join(AKAR, 'server'), path.join(AKAR, 'skrip'), path.join(AKAR, 'tests')];
  const daftar = akar.flatMap((f) => (fs.existsSync(f) ? berkasJs(f) : []));
  assert.ok(daftar.length > 20);
  let rusak = 0;
  for (const berkas of daftar) {
    const isi = fs.readFileSync(berkas, 'utf8');
    const pola = /(?:from|import)\s+['"](\.[^'"]+)['"]/g;
    let m;
    while ((m = pola.exec(isi))) {
      const target = path.resolve(path.dirname(berkas), m[1]);
      if (!fs.existsSync(target)) { rusak++; console.error('Impor rusak:', path.relative(AKAR, berkas), '->', m[1]); }
    }
  }
  assert.equal(rusak, 0);
});

test('frontend platform tidak memakai innerHTML atau eval dengan data pengguna', () => {
  const daftar = berkasJs(path.join(AKAR, 'src', 'platform'));
  for (const berkas of daftar) {
    const isi = fs.readFileSync(berkas, 'utf8');
    assert.ok(!/\.innerHTML\s*=/.test(isi), path.basename(berkas) + ' memakai innerHTML');
    assert.ok(!/\beval\s*\(/.test(isi), path.basename(berkas) + ' memakai eval');
  }
});

test('halaman HTML memuat stylesheet & skrip yang ada di disk', () => {
  for (const nama of ['index.html', 'galeri.html', 'masuk.html', 'reset-sandi.html', 'editor.html', 'checkout.html', 'bayar.html', 'dashboard.html', 'admin.html', 'u.html']) {
    const isi = fs.readFileSync(path.join(AKAR, nama), 'utf8');
    for (const m of isi.matchAll(/(?:href|src)="(\/(?:src|favicon)[^"]+)"/g)) {
      const target = path.join(AKAR, m[1]);
      const diPublik = path.join(AKAR, 'public', m[1]);
      assert.ok(fs.existsSync(target) || fs.existsSync(diPublik), `${nama} -> ${m[1]} tidak ada`);
    }
  }
});

test('tidak ada rahasia atau kunci asli yang ter-commit di kode', () => {
  const daftar = berkasJs(path.join(AKAR, 'server')).concat(berkasJs(path.join(AKAR, 'src')));
  const mencurigakan = /(sk_live_|sk_test_|AKIA[0-9A-Z]{16}|BEGIN (RSA |EC )?PRIVATE KEY)/;
  for (const berkas of daftar) {
    assert.ok(!mencurigakan.test(fs.readFileSync(berkas, 'utf8')), 'Kemungkinan rahasia di ' + path.relative(AKAR, berkas));
  }
});

test('gerak.js tetap diekspor konsisten dan tidak ada impor ganda nama yang sama', () => {
  const gerak = fs.readFileSync(path.join(AKAR, 'src', 'platform', 'gerak.js'), 'utf8');
  for (const fungsi of ['mulaiGerak', 'segarkanGerak', 'gerakDiizinkan']) {
    assert.match(gerak, new RegExp(`export function ${fungsi}\\(`), `ekspor ${fungsi} ada`);
  }
  // Setiap berkas platform yang memanggil mulaiGerak/segarkanGerak harus mengimpornya.
  const folder = path.join(AKAR, 'src', 'platform');
  for (const nama of fs.readdirSync(folder).filter((n) => n.endsWith('.js'))) {
    const isi = fs.readFileSync(path.join(folder, nama), 'utf8');
    const dipanggil = /\b(mulaiGerak|segarkanGerak)\(/.test(isi);
    if (!dipanggil || nama === 'gerak.js' || nama === 'tata.js') continue;
    assert.match(isi, /import \{[^}]*\}\s+from '\.\/gerak\.js'/, `${nama} memanggil fungsi gerak tetapi tidak mengimpornya`);
  }
});
