/* Utilitas HTTP kecil: router sederhana, pembaca body, dan respons JSON. */

export class HttpError extends Error {
  constructor(status, pesan, detail) {
    super(pesan);
    this.status = status;
    this.detail = detail || null;
  }
}

export function buatRouter() {
  const daftar = [];
  function tambah(metode, pola, handler) {
    const bagian = pola.split('/').filter(Boolean);
    daftar.push({ metode, bagian, handler });
  }
  function cari(metode, pathname) {
    const jalur = pathname.replace(/\/+$/, '') || '/';
    const segmen = jalur.split('/').filter(Boolean);
    for (const r of daftar) {
      if (r.metode !== metode || r.bagian.length !== segmen.length) continue;
      const params = {};
      let cocok = true;
      for (let i = 0; i < r.bagian.length; i++) {
        const pola = r.bagian[i];
        if (pola.startsWith(':')) {
          try { params[pola.slice(1)] = decodeURIComponent(segmen[i]); } catch { cocok = false; break; }
        } else if (pola !== segmen[i]) { cocok = false; break; }
      }
      if (cocok) return { handler: r.handler, params };
    }
    return null;
  }
  return { tambah, cari };
}

export function bacaMentah(req, batas = 64 * 1024) {
  return new Promise((resolve, reject) => {
    const potongan = [];
    let ukuran = 0;
    let selesai = false;
    req.on('data', (c) => {
      if (selesai) return;
      ukuran += c.length;
      if (ukuran > batas) {
        selesai = true;
        reject(new HttpError(413, 'Data yang dikirim terlalu besar.'));
        req.resume();
        return;
      }
      potongan.push(c);
    });
    req.on('end', () => { if (!selesai) { selesai = true; resolve(Buffer.concat(potongan)); } });
    req.on('error', (e) => { if (!selesai) { selesai = true; reject(e); } });
  });
}

export function parseJson(mentah) {
  if (!mentah || !mentah.length) return {};
  let nilai;
  try { nilai = JSON.parse(mentah.toString('utf8')); } catch { throw new HttpError(400, 'Format data tidak valid.'); }
  if (nilai === null || typeof nilai !== 'object' || Array.isArray(nilai)) {
    throw new HttpError(400, 'Format data tidak valid.');
  }
  return nilai;
}

export function parseCookie(header = '') {
  const hasil = {};
  for (const bagian of String(header).split(';')) {
    const i = bagian.indexOf('=');
    if (i < 0) continue;
    const kunci = bagian.slice(0, i).trim();
    if (!kunci) continue;
    let nilai = bagian.slice(i + 1).trim();
    try { nilai = decodeURIComponent(nilai); } catch { /* biarkan apa adanya */ }
    hasil[kunci] = nilai;
  }
  return hasil;
}

export function kirimJson(res, status, body, headers = {}) {
  if (status === 204) {
    res.writeHead(204, headers);
    res.end();
    return;
  }
  const isi = Buffer.from(JSON.stringify(body), 'utf8');
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': isi.length,
    'Cache-Control': 'no-store',
    ...headers,
  });
  res.end(isi);
}

/* Alamat asal publik (protokol + host) untuk tautan di email & meta Open Graph.
   Menghormati URL publik eksplisit, header X-Forwarded-Proto, dan mode HTTPS (UNDARA_AMAN=1). */
export function asalPublik(req, { aman = false, urlPublik = '' } = {}) {
  if (urlPublik) return String(urlPublik).replace(/\/+$/, '');
  const hostMentah = String((req && req.headers && req.headers.host) || 'localhost');
  const host = /^[a-z0-9.\-:[\]]+$/i.test(hostMentah) ? hostMentah : 'localhost';
  const protoHeader = String((req && req.headers && req.headers['x-forwarded-proto']) || '').split(',')[0].trim().toLowerCase();
  const proto = protoHeader === 'https' || protoHeader === 'http' ? protoHeader : (aman ? 'https' : 'http');
  return `${proto}://${host}`;
}

export function kirimTeks(res, status, teks, tipe = 'text/plain; charset=utf-8') {
  const isi = Buffer.from(teks, 'utf8');
  res.writeHead(status, { 'Content-Type': tipe, 'Content-Length': isi.length });
  res.end(isi);
}
