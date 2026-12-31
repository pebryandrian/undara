/* Pembungkus fetch API Undara. Semua permintaan memakai cookie sesi same-origin. */
export class GalatApi extends Error {
  constructor(pesan, status, data) {
    super(pesan);
    this.status = status;
    this.data = data || {};
  }
}

export async function api(jalur, { metode = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch(jalur, {
      method: metode,
      credentials: 'same-origin',
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : {},
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new GalatApi('Tidak dapat terhubung ke server. Periksa koneksi internet lalu coba lagi.', 0);
  }
  let data = null;
  const teks = await res.text();
  try { data = teks ? JSON.parse(teks) : null; } catch { data = null; }
  if (!res.ok) {
    // Balasan 404 tanpa JSON biasanya berarti halaman dibuka lewat server statis (mis. `vite preview`
    // atau penyaji berkas biasa), yang hanya menyajikan dist/ tanpa rute /app/api.
    let pesan = data && data.galat;
    if (!pesan) {
      pesan = res.status === 404
        ? 'Layanan Undara tidak ditemukan di alamat ini. Buka situs lewat server Undara (npm start), bukan server statis atau vite preview.'
        : `Permintaan gagal (${res.status}). Coba beberapa saat lagi.`;
    }
    throw new GalatApi(pesan, res.status, data);
  }
  return data;
}

export async function penggunaSaatIni() {
  try {
    const data = await api('/app/api/auth/saya');
    return data.pengguna || null;
  } catch {
    return null;
  }
}

export function jalurMasuk(lanjut) {
  const tujuan = lanjut || (location.pathname + location.search + location.hash);
  return `/masuk?lanjut=${encodeURIComponent(tujuan)}`;
}

export function wajibMasuk(pengguna, peran = 'pelanggan') {
  if (!pengguna) {
    location.replace(jalurMasuk());
    return false;
  }
  if (peran === 'admin' && pengguna.peran !== 'admin') {
    location.replace('/dashboard');
    return false;
  }
  return true;
}
