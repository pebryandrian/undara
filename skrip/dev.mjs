#!/usr/bin/env node
/* Menjalankan mode pengembangan sekaligus: server API (port 3001) + Vite dev server (:5173).
   Vite meneruskan /app/api ke API di port 3001 (lihat vite.config.js). Satu perintah, dua proses;
   bila salah satu berhenti, yang lain ikut dihentikan. */
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const akar = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const portApi = Number(process.env.UNDARA_API_PORT || 3001);
const vite = path.join(akar, 'node_modules', 'vite', 'bin', 'vite.js');
const server = path.join(akar, 'server', 'index.js');

const proses = [];

function mulai(nama, perintah, argumen, env) {
  // Tanpa shell: proses anak adalah node.exe langsung, sehingga kill() ikut menghentikannya.
  const anak = spawn(perintah, argumen, {
    cwd: akar,
    env: { ...process.env, ...env },
    stdio: 'inherit',
    shell: false,
  });
  anak.on('exit', (kode) => {
    if (anak._selesai) return;
    anak._selesai = true;
    for (const lain of proses) {
      if (lain !== anak && !lain._selesai) {
        lain._selesai = true;
        try { lain.kill(); } catch { /* sudah berhenti */ }
      }
    }
    process.exitCode = kode ?? 0;
  });
  proses.push(anak);
  console.log(`[dev] ${nama} dijalankan (pid ${anak.pid})`);
  return anak;
}

function hentikanSemua() {
  for (const anak of proses) {
    if (anak._selesai) continue;
    anak._selesai = true;
    try { anak.kill(); } catch { /* abaikan */ }
  }
}
process.on('SIGINT', () => { hentikanSemua(); process.exit(0); });
process.on('SIGTERM', () => { hentikanSemua(); process.exit(0); });

async function apiSudahJalan() {
  try {
    const res = await fetch(`http://localhost:${portApi}/app/api/kesehatan`, { signal: AbortSignal.timeout(1200) });
    return res.ok;
  } catch {
    return false;
  }
}

if (await apiSudahJalan()) {
  console.log(`[dev] API sudah berjalan di :${portApi}; memakai proses yang ada.`);
} else {
  mulai('API', process.execPath, [server], { PORT: String(portApi), UNDARA_MODE_DEV: '1' });
}
mulai('Vite', process.execPath, [vite], { UNDARA_API: `http://localhost:${portApi}` });
