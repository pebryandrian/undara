/* ===== KELOPAK MELATI jatuh perlahan =====
   Jumlah sengaja sedikit (6) dan hanya memakai transform + opacity supaya ringan di HP.
   Hanya tampil saat <html> berkelas .gerak; otomatis hilang pada mode "kurangi gerakan". */
import { h } from '../inti/elemen.js';

const KELOPAK = [
  { x: '8%', s: '14px', t: '22s', d: '-3s' },
  { x: '24%', s: '10px', t: '27s', d: '-14s' },
  { x: '46%', s: '12px', t: '25s', d: '-8s' },
  { x: '66%', s: '9px', t: '29s', d: '-19s' },
  { x: '82%', s: '14px', t: '24s', d: '-11s' },
  { x: '93%', s: '11px', t: '28s', d: '-5s' },
];

export function buatKelopak() {
  return h('div', { class: 'kelopak', 'aria-hidden': 'true' },
    KELOPAK.map((k) => h('i', { style: `--x:${k.x};--s:${k.s};--t:${k.t};--d:${k.d}` }))
  );
}
