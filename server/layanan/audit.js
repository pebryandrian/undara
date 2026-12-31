/* Jejak audit tindakan admin: pencatatan dan daftar berhalaman untuk tab Audit. */
import { idBaru, sekarang } from '../db.js';

function polaLike(kata) {
  return '%' + String(kata).replace(/[\\%_]/g, (c) => '\\' + c) + '%';
}

export function catatAudit(db, admin, aksi, { targetJenis = null, targetId = null, detail = {} } = {}) {
  const adminId = admin && admin.id ? admin.id : null;
  db.prepare(`INSERT INTO audit_admin (id, admin_id, aksi, target_jenis, target_id, detail, dibuat_pada)
    VALUES (?, ?, ?, ?, ?, ?, ?)`).run(
    idBaru('aud_'),
    adminId,
    String(aksi),
    targetJenis == null ? null : String(targetJenis),
    targetId == null ? null : String(targetId),
    detail == null ? null : JSON.stringify(detail),
    sekarang(),
  );
}

export function daftarAudit(db, { halaman = 1, batas = 20, q = '' } = {}) {
  let batasAman = Number.parseInt(batas, 10);
  if (!Number.isFinite(batasAman) || batasAman < 1) batasAman = 20;
  batasAman = Math.min(batasAman, 100);
  let halamanDiminta = Number.parseInt(halaman, 10);
  if (!Number.isFinite(halamanDiminta) || halamanDiminta < 1) halamanDiminta = 1;
  const kata = String(q || '').trim().slice(0, 80);
  const syarat = [];
  const nilai = [];
  if (kata) {
    const pola = polaLike(kata);
    syarat.push("(a.aksi LIKE ? ESCAPE '\\' OR a.target_jenis LIKE ? ESCAPE '\\' OR a.target_id LIKE ? ESCAPE '\\' OR a.detail LIKE ? ESCAPE '\\' OR u.nama LIKE ? ESCAPE '\\' OR u.email LIKE ? ESCAPE '\\')");
    nilai.push(pola, pola, pola, pola, pola, pola);
  }
  const klausa = syarat.length ? 'WHERE ' + syarat.join(' AND ') : '';
  const sumber = `FROM audit_admin a LEFT JOIN pengguna u ON u.id = a.admin_id ${klausa}`;
  const total = db.prepare(`SELECT COUNT(*) AS n ${sumber}`).get(...nilai).n;
  const halamanTotal = Math.max(1, Math.ceil(total / batasAman));
  const halamanAman = Math.min(halamanDiminta, halamanTotal);
  const catatan = db.prepare(`SELECT a.id, a.aksi, a.target_jenis, a.target_id, a.detail, a.dibuat_pada,
      a.admin_id, u.nama AS admin_nama, u.email AS admin_email
    ${sumber} ORDER BY a.dibuat_pada DESC, a.rowid DESC LIMIT ? OFFSET ?`)
    .all(...nilai, batasAman, (halamanAman - 1) * batasAman)
    .map((r) => {
      let detail = null;
      try { detail = r.detail ? JSON.parse(r.detail) : null; } catch { detail = { mentah: r.detail }; }
      return { ...r, detail };
    });
  return { catatan, total, halaman: halamanAman, batas: batasAman, halaman_total: halamanTotal };
}
