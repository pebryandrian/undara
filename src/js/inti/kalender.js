/* Membuat berkas kalender (.ics) dari data pelanggan, sepenuhnya di perangkat tamu. */
function esc(s) {
  return String(s || '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/;/g, '\\;').replace(/,/g, '\\,');
}

function waktuISO(s) {
  const d = new Date(s);
  if (isNaN(d)) return '';
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

export function buatICS(data) {
  const baris = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Undangan Kawung//ID', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  const pasangan = data.wanita.nama + ' & ' + data.pria.nama;
  const cap = waktuISO(Date.now());
  data.kalender.forEach((a, i) => {
    const mulai = waktuISO(a.mulai);
    const selesai = waktuISO(a.selesai || a.mulai);
    if (!mulai) return;
    baris.push(
      'BEGIN:VEVENT',
      'UID:' + Date.now() + '-' + i + '@undangan.local',
      'DTSTAMP:' + cap,
      'DTSTART:' + mulai,
      'DTEND:' + (selesai || mulai),
      'SUMMARY:' + esc((a.nama || 'Acara') + ' - ' + pasangan),
      'LOCATION:' + esc(data.lokasi),
      'DESCRIPTION:' + esc('Undangan pernikahan ' + pasangan),
      'END:VEVENT'
    );
  });
  if (!baris.includes('BEGIN:VEVENT')) return '';
  baris.push('END:VCALENDAR');
  return baris.join('\r\n') + '\r\n';
}

export function namaBerkasICS(data) {
  const inti = ('undangan-' + data.wanita.nama + '-' + data.pria.nama)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60)
    .replace(/-+$/, '');
  return (inti || 'undangan-acara') + '.ics';
}

/* Dipanggil dari tombol. Mengembalikan Promise berisi status untuk teks tombol. */
export function simpanKalender(data) {
  const isi = buatICS(data);
  if (!isi) return Promise.resolve('Tanggal acara belum diatur');
  const namaBerkas = namaBerkasICS(data);

  const unduh = () => {
    try {
      const url = URL.createObjectURL(new Blob([isi], { type: 'text/calendar;charset=utf-8' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = namaBerkas;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      return 'File kalender diunduh';
    } catch (e) {
      return 'Perangkat tidak mendukung';
    }
  };

  // Di HP yang mendukung, utamakan lembar bagikan (bisa langsung ke aplikasi kalender).
  try {
    const file = new File([isi], namaBerkas, { type: 'text/calendar;charset=utf-8' });
    let bisa = false;
    if (navigator.canShare && navigator.share) {
      try { bisa = navigator.canShare({ files: [file] }); } catch (e) { bisa = false; }
    }
    if (bisa) {
      return navigator.share({ files: [file], title: 'Simpan ke kalender' })
        .then(() => 'Acara siap disimpan')
        .catch((err) => (!err || err.name !== 'AbortError' ? unduh() : ''));
    }
  } catch (e) { /* lanjut ke unduhan biasa */ }
  return Promise.resolve(unduh());
}
