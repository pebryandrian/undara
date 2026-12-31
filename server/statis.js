/* Pelayan berkas statis hasil build (dist/) dengan URL bersih:
   /galeri -> galeri.html, /u/<slug> -> u.html. */
import fs from 'node:fs';
import path from 'node:path';

const TIPE = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.ics': 'text/calendar; charset=utf-8',
};

const CSP_DASAR = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob: https:",
  "connect-src 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join('; ');

/* Halaman platform tidak boleh dibingkai situs lain. Halaman undangan tamu (u.html) boleh dibingkai
   oleh halaman Undara sendiri karena dipakai sebagai pratinjau hidup di galeri dan editor. */
const CSP = CSP_DASAR + "; frame-ancestors 'none'";
const CSP_UNDANGAN = CSP_DASAR + "; frame-ancestors 'self'";

export function buatPelayanStatis(folder) {
  const akar = path.resolve(folder);

  function berkasAman(relatif) {
    const calon = path.resolve(akar, '.' + relatif);
    if (calon !== akar && !calon.startsWith(akar + path.sep)) return null;
    return calon;
  }

  function pilih(pathname) {
    let rel;
    try { rel = decodeURIComponent(pathname); } catch { return null; }
    if (rel.includes('\0')) return null;
    if (rel === '/' || rel === '') rel = '/index.html';
    // Undangan tamu: /u/<slug> (slug tunggal, tanpa garis miring tambahan)
    if (/^\/u\/[a-z0-9]+(?:-[a-z0-9]+)*\/?$/.test(rel)) return '/u.html';
    if (rel.endsWith('/')) rel += 'index.html';
    const punyaEkstensi = path.posix.extname(rel) !== '';
    if (!punyaEkstensi) {
      const coba = berkasAman(rel + '.html');
      if (coba && fs.existsSync(coba)) return rel + '.html';
      rel = rel + '/index.html';
    }
    return rel;
  }

  return async function layani(req, res, url) {
    const rel = pilih(url.pathname);
    if (!rel) return false;
    const target = berkasAman(rel);
    if (!target) return false;
    let info;
    try { info = fs.statSync(target); } catch { return false; }
    if (!info.isFile()) return false;
    const ekstensi = path.extname(target).toLowerCase();
    const tipe = TIPE[ekstensi] || 'application/octet-stream';
    const kepala = {
      'Content-Type': tipe,
      'Content-Length': info.size,
      'Cache-Control': rel.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
    };
    if (ekstensi === '.html') kepala['Content-Security-Policy'] = rel === '/u.html' ? CSP_UNDANGAN : CSP;
    res.writeHead(200, kepala);
    if (req.method === 'HEAD') { res.end(); return true; }
    await new Promise((resolve) => {
      const aliran = fs.createReadStream(target);
      aliran.on('error', () => { res.end(); resolve(); });
      aliran.on('end', resolve);
      aliran.pipe(res);
    });
    return true;
  };
}
