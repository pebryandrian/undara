/* Nama tamu dari alamat: ?to=Budi%20Santoso atau #Budi-Santoso */
export function namaTamu(lokasi = window.location) {
  let tamu = new URLSearchParams(lokasi.search).get('to');
  if (!tamu && lokasi.hash.length > 1) tamu = lokasi.hash.slice(1).replace(/-/g, ' ');
  try { tamu = decodeURIComponent(tamu || ''); } catch (e) { /* biarkan apa adanya */ }
  return tamu.trim().slice(0, 80);
}
