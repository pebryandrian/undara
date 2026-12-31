#!/usr/bin/env node
/* Cek kesehatan server Undara untuk pemantauan/cron.
   Jalankan: npm run kesehatan -- https://domainmu.id   (atau env UNDARA_URL; bawaan http://127.0.0.1:3000)
   Opsi: --json (keluaran JSON), --timeout <ms> (bawaan 5000). Keluar 0 bila sehat, 1 bila gagal. */
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export async function cekKesehatan(url = process.env.UNDARA_URL || 'http://127.0.0.1:3000', { timeoutMs = 5000 } = {}) {
  const dasar = String(url || '').replace(/\/+$/, '');
  const target = `${dasar}/app/api/kesehatan`;
  try {
    const res = await fetch(target, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(Math.max(100, Number(timeoutMs) || 5000)),
    });
    let data = null;
    try { data = await res.json(); } catch { data = null; }
    if (!res.ok || !data || data.ok !== true) {
      return { sehat: false, target, status: res.status, galat: (data && data.galat) || `HTTP ${res.status}`, data };
    }
    return { sehat: true, target, status: res.status, data };
  } catch (e) {
    return { sehat: false, target, status: 0, galat: (e && e.message) || 'tidak dapat terhubung', data: null };
  }
}

const langsung = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (langsung) {
  const args = process.argv.slice(2);
  const json = args.includes('--json');
  const iTimeout = args.indexOf('--timeout');
  const timeoutMs = iTimeout >= 0 ? Number(args[iTimeout + 1]) : 5000;
  const url = args.find((a, i) => !a.startsWith('--') && (iTimeout < 0 || i !== iTimeout + 1)) || process.env.UNDARA_URL || 'http://127.0.0.1:3000';
  const hasil = await cekKesehatan(url, { timeoutMs });
  if (json) console.log(JSON.stringify(hasil));
  else if (hasil.sehat) console.log(`SEHAT ${hasil.target} (HTTP ${hasil.status}, basis data ${hasil.data.basis_data || 'ok'})`);
  else console.error(`GAGAL ${hasil.target} — ${hasil.galat}`);
  process.exit(hasil.sehat ? 0 : 1);
}
