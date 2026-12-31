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

const SLUG_UNDANGAN = /^\/u\/([a-z0-9]+(?:-[a-z0-9]+)*)\/?$/;
const POLA_FOTO_UNGGAHAN = /^\/unggahan\/[a-f0-9]{32}\.(?:jpg|png|webp)$/;

function escHtml(nilai) {
  return String(nilai == null ? '' : nilai).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/* Data ringkas undangan aktif untuk meta pratinjau tautan (Open Graph / Twitter Card). */
function metaUndangan(db, slug) {
  if (!db) return null;
  let row;
  try {
    row = db.prepare(`SELECT u.slug, u.data, u.status FROM undangan u WHERE u.slug = ?`).get(slug);
  } catch { return null; }
  if (!row || row.status !== 'aktif') return null;
  let d;
  try { d = JSON.parse(row.data); } catch { return null; }
  const w = (d.mempelai && d.mempelai.wanita) || {};
  const p = (d.mempelai && d.mempelai.pria) || {};
  const kiri = String(w.panggilan || w.nama || '').trim();
  const kanan = String(p.panggilan || p.nama || '').trim();
  if (!kiri && !kanan) return null;
  const pasangan = `${kiri || 'Mempelai'} & ${kanan || 'Mempelai'}`;
  const tanggal = String((d.acara && d.acara.tanggal) || '').trim();
  const judul = String(d.judul || '').trim() || `Undangan Pernikahan ${pasangan}`;
  const deskripsi = String(d.deskripsi || '').trim()
    || `Undangan pernikahan ${pasangan}${tanggal ? ' — ' + tanggal : ''}. Buka tautan untuk melihat acara dan mengirim konfirmasi kehadiran.`;
  const galeri = Array.isArray(d.galeri) ? d.galeri : [];
  const foto = galeri.find((g) => g && typeof g.src === 'string' && g.src.trim());
  const sumber = foto ? foto.src.trim() : '';
  const gambar = POLA_FOTO_UNGGAHAN.test(sumber) || /^https:\/\//.test(sumber) ? sumber : '';
  return { judul, deskripsi, gambar, altGambar: (foto && foto.alt) || pasangan, slug: row.slug };
}

function sisipkanMeta(html, meta, origin) {
  const j = escHtml(meta.judul);
  const d = escHtml(meta.deskripsi);
  const url = escHtml(`${origin}/u/${meta.slug}`);
  const gambar = meta.gambar ? (/^https:\/\//.test(meta.gambar) ? meta.gambar : origin + meta.gambar) : '';
  html = html.replace(/<title>[^<]*<\/title>/i, `<title>${j}</title>`);
  html = html.replace(/<meta name="description" content="[^"]*">/i, `<meta name="description" content="${d}">`);
  const tambahan = [
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="Undara">`,
    `<meta property="og:title" content="${j}">`,
    `<meta property="og:description" content="${d}">`,
    `<meta property="og:url" content="${url}">`,
    gambar ? `<meta property="og:image" content="${escHtml(gambar)}">` : '',
    gambar ? `<meta property="og:image:alt" content="${escHtml(meta.altGambar)}">` : '',
    `<meta name="twitter:card" content="${gambar ? 'summary_large_image' : 'summary'}">`,
    `<meta name="twitter:title" content="${j}">`,
    `<meta name="twitter:description" content="${d}">`,
    gambar ? `<meta name="twitter:image" content="${escHtml(gambar)}">` : '',
  ].filter(Boolean).join('\n  ');
  return html.replace('</head>', `  ${tambahan}\n</head>`);
}

export function buatPelayanStatis(folder, { db = null, aman = false } = {}) {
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
    // Halaman tamu /u/<slug>: sisipkan judul, deskripsi, dan Open Graph sesuai data undangan agar
    // pratinjau tautan di WhatsApp/media sosial menampilkan nama mempelai dan foto galeri pertama.
    const slugCocok = rel === '/u.html' ? SLUG_UNDANGAN.exec(url.pathname) : null;
    if (slugCocok) {
      const meta = metaUndangan(db, slugCocok[1]);
      if (meta) {
        let html;
        try { html = fs.readFileSync(target, 'utf8'); } catch { return false; }
        const hostMentah = String(req.headers.host || 'localhost');
        const host = /^[a-z0-9.\-:[\]]+$/i.test(hostMentah) ? hostMentah : 'localhost';
        const protoHeader = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
        const proto = protoHeader === 'https' || protoHeader === 'http' ? protoHeader : (aman ? 'https' : 'http');
        const isi = Buffer.from(sisipkanMeta(html, meta, `${proto}://${host}`), 'utf8');
        res.writeHead(200, { ...kepala, 'Content-Length': isi.length });
        if (req.method === 'HEAD') { res.end(); return true; }
        res.end(isi);
        return true;
      }
    }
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
