/* Musik latar: melodi sederhana buatan browser (Web Audio API), tanpa berkas audio.
   Untuk memakai lagu berlisensi sendiri, taruh berkasnya di public/musik/ lalu ganti
   isi mulaiMusik() dengan pemutar <audio> biasa. */
const NADA = [523, 659, 784, 659, 587, 698, 880, 698];

let ctx = null;
let pewaktu = null;
let langkah = 0;
let tombol = null;
let onUbah = null;

function bunyi() {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  const t = ctx.currentTime;
  o.frequency.value = NADA[langkah++ % NADA.length];
  g.gain.setValueAtTime(0.001, t);
  g.gain.exponentialRampToValueAtTime(0.07, t + 0.05);
  g.gain.exponentialRampToValueAtTime(0.001, t + 1.2);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + 1.3);
}

function mainkan(nyala) {
  clearInterval(pewaktu);
  pewaktu = null;
  if (nyala) {
    ctx.resume();
    pewaktu = setInterval(bunyi, 600);
  }
  if (tombol) {
    tombol.textContent = nyala ? 'Jeda musik' : 'Putar musik';
    tombol.style.opacity = nyala ? '1' : '.5';
    tombol.setAttribute('aria-pressed', nyala ? 'true' : 'false');
  }
  if (onUbah) onUbah(nyala);
}

export function siapkanMusik(elTombol, { saatBerubah } = {}) {
  tombol = elTombol;
  onUbah = saatBerubah || null;
  tombol.onclick = () => mainkan(!pewaktu);
}

/* Dipanggil saat tamu menekan "Buka Undangan" (isyarat pengguna diperlukan browser untuk audio). */
export function mulaiMusik() {
  const A = window.AudioContext || window.webkitAudioContext;
  if (!tombol || !A) return;
  try {
    ctx = new A();
    tombol.hidden = false;
    mainkan(true);
  } catch (e) { /* tanpa audio, undangan tetap berjalan */ }
}

export function musikMenyala() {
  return !!pewaktu;
}

export function jedaMusik() {
  if (pewaktu && ctx) ctx.suspend();
}

export function lanjutMusik() {
  if (pewaktu && ctx) ctx.resume();
}
