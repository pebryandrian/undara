import crypto from 'node:crypto';

/* Kata sandi memakai scrypt bawaan Node (bukan kripto buatan sendiri).
   Format tersimpan: scrypt$N$r$p$saltHex$hashHex */
const N = 16384, R = 8, P = 1, PANJANG = 64;

export function hashSandi(sandi) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(sandi), salt, PANJANG, { N, r: R, p: P }).toString('hex');
  return `scrypt$${N}$${R}$${P}$${salt}$${hash}`;
}

export function cekSandi(sandi, tersimpan) {
  try {
    const bagian = String(tersimpan).split('$');
    if (bagian.length !== 6 || bagian[0] !== 'scrypt') return false;
    const n = Number(bagian[1]), r = Number(bagian[2]), p = Number(bagian[3]);
    const salt = bagian[4], hashAsli = Buffer.from(bagian[5], 'hex');
    if (!Number.isInteger(n) || !Number.isInteger(r) || !Number.isInteger(p) || !salt || !hashAsli.length) return false;
    const hash = crypto.scryptSync(String(sandi), salt, hashAsli.length, { N: n, r, p });
    return crypto.timingSafeEqual(hash, hashAsli);
  } catch {
    return false;
  }
}

export const tokenAcak = (byte = 32) => crypto.randomBytes(byte).toString('base64url');
export const sha256Hex = (teks) => crypto.createHash('sha256').update(String(teks)).digest('hex');

export function tandaTanganWebhook(mentah, rahasia) {
  const isi = Buffer.isBuffer(mentah) ? mentah : Buffer.from(String(mentah), 'utf8');
  return 'sha256=' + crypto.createHmac('sha256', String(rahasia)).update(isi).digest('hex');
}

export function verifikasiTandaTangan(mentah, header, rahasia) {
  const diterima = String(header || '').trim();
  if (!/^sha256=[0-9a-f]{64}$/i.test(diterima)) return false;
  const diharapkan = tandaTanganWebhook(mentah, rahasia);
  const a = Buffer.from(diterima.toLowerCase(), 'utf8');
  const b = Buffer.from(diharapkan, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function hashIp(ip, rahasia) {
  return crypto.createHmac('sha256', String(rahasia)).update(String(ip || '')).digest('hex');
}

export function alamatIp(req) {
  return (req.socket && req.socket.remoteAddress) || 'tidak-diketahui';
}

export function cookieSesi(token, { aman = false, maxAge = 14 * 24 * 3600 } = {}) {
  const bagian = [`undara_sesi=${encodeURIComponent(token)}`, 'HttpOnly', 'SameSite=Lax', 'Path=/', `Max-Age=${maxAge}`];
  if (aman) bagian.push('Secure');
  return bagian.join('; ');
}

export function cookieHapus({ aman = false } = {}) {
  const bagian = ['undara_sesi=', 'HttpOnly', 'SameSite=Lax', 'Path=/', 'Max-Age=0'];
  if (aman) bagian.push('Secure');
  return bagian.join('; ');
}
