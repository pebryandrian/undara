/* Ekspor CSV rekap RSVP: BOM UTF-8 + CRLF agar terbaca benar di Excel/Google Sheets,
   kutip ganda di-escape, dan sel berawalan karakter formula dinetralkan dengan awalan '. */
const AWAL_FORMULA = /^[=+\-@\t\r]/;

export function selCsv(nilai) {
  let teks = nilai == null ? '' : String(nilai);
  // Cegah formula injection: Excel/Sheets mengeksekusi sel yang diawali = + - @ (atau tab/CR).
  if (AWAL_FORMULA.test(teks)) teks = "'" + teks;
  if (/[",\r\n]/.test(teks) || /^\s|\s$/.test(teks)) {
    return '"' + teks.replace(/"/g, '""') + '"';
  }
  return teks;
}

export function csvRsvp(daftar) {
  const baris = ['No,Nama,Kehadiran,Jumlah Tamu,Ucapan,Dikirim'];
  daftar.forEach((r, i) => {
    baris.push([
      String(i + 1),
      selCsv(r.nama),
      selCsv(r.kehadiran === 'hadir' ? 'Hadir' : 'Tidak hadir'),
      String(Number(r.jumlah_tamu) || 0),
      selCsv(r.ucapan || ''),
      selCsv(r.dibuat_pada || ''),
    ].join(','));
  });
  return '\uFEFF' + baris.join('\r\n') + '\r\n';
}

export function namaBerkasAman(nama) {
  return String(nama || 'ekspor.csv').replace(/[^a-zA-Z0-9._-]/g, '_');
}

export function kirimCsv(res, namaBerkas, isi) {
  const isiBita = Buffer.from(isi, 'utf8');
  res.writeHead(200, {
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': `attachment; filename="${namaBerkasAman(namaBerkas)}"`,
    'Content-Length': isiBita.length,
    'Cache-Control': 'no-store',
  });
  res.end(isiBita);
}
